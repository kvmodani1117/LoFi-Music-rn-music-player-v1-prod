import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  useAudioPlaylistStatus,
} from 'expo-audio';
import { artFor } from '../artwork';
import { useLibrary } from '../library/LibraryProvider';
import { KEYS, loadJSON, saveJSON, shuffleArray } from '../utils';

/**
 * Playback engine.
 *
 * Uses expo-audio's native AudioPlaylist: the whole queue lives on the native side, so
 * next / previous / auto-advance keep working from the lock screen, Control Center,
 * the Android media notification, headphones and CarPlay/Bluetooth — even when JS is asleep.
 */

const PlayerContext = createContext(null);
export const usePlayer = () => useContext(PlayerContext);

const MAX_QUEUE = 500; // keeps the native queue light for very large libraries
const REPEAT_TO_LOOP = { all: 'all', one: 'single', off: 'none' };
const LOCK_SCREEN_OPTIONS = { showNextTrack: true, showPreviousTrack: true };

const artUriCache = new Map();
async function artworkUrlFor(track) {
  const mod = artFor(track.id);
  if (artUriCache.has(mod)) return artUriCache.get(mod);
  try {
    const asset = Asset.fromModule(mod);
    await asset.downloadAsync();
    const uri = asset.localUri || asset.uri;
    artUriCache.set(mod, uri);
    return uri;
  } catch {
    return undefined;
  }
}

async function metadataFor(track) {
  return {
    title: track.title,
    artist: 'Lofi Music',
    artworkUrl: await artworkUrlFor(track),
  };
}

function windowAround(list, index) {
  if (list.length <= MAX_QUEUE) return { list, index };
  const start = Math.max(0, Math.min(index - 50, list.length - MAX_QUEUE));
  return { list: list.slice(start, start + MAX_QUEUE), index: index - start };
}

export function PlayerProvider({ children }) {
  const { trackMap, tracks: libraryTracks, rememberDuration } = useLibrary();

  const playerRef = useRef(null);
  if (!playerRef.current) {
    playerRef.current = createAudioPlaylist({ loop: 'all', updateInterval: 500 });
  }
  const player = playerRef.current;

  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState('all');
  const [source, setSource] = useState(null); // { type: 'library' | 'playlist', id, title }

  const queueRef = useRef([]);
  const indexRef = useRef(-1);
  const originalRef = useRef([]); // un-shuffled list the queue was built from
  const sourceRef = useRef(null);
  const lockScreenActive = useRef(false);
  const pendingSeek = useRef(null);
  const lastPersist = useRef(0);
  const notifAsked = useRef(false);
  const sourceLenRef = useRef(0); // length of the list the queue was built from (before queue edits)

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] ?? null : null;

  // ---- audio session ------------------------------------------------------------------------
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix', // required for lock screen controls
    }).catch(() => {});
    return () => {
      try {
        player.clearLockScreenControls();
        player.destroy();
      } catch {}
    };
  }, [player]);

  // ---- session persistence ------------------------------------------------------------------
  const persistSession = useCallback((position) => {
    const q = queueRef.current;
    if (!q.length) return;
    saveJSON(KEYS.session, {
      queueIds: q.map((t) => t.id),
      originalIds: originalRef.current.map((t) => t.id),
      index: indexRef.current,
      position: position ?? 0,
      source: sourceRef.current,
      sourceLen: sourceLenRef.current,
    });
  }, []);

  const updateLockScreen = useCallback(
    async (track) => {
      if (!track) return;
      const meta = await metadataFor(track);
      try {
        if (!lockScreenActive.current) {
          player.setActiveForLockScreen(true, meta, LOCK_SCREEN_OPTIONS);
          lockScreenActive.current = true;
        } else {
          player.updateLockScreenMetadata(meta);
        }
      } catch (e) {
        console.warn('lock screen', e?.message);
      }
    },
    [player]
  );

  const onIndexChanged = useCallback(
    (idx) => {
      if (idx === indexRef.current) return;
      indexRef.current = idx;
      setCurrentIndex(idx);
      updateLockScreen(queueRef.current[idx]);
      persistSession(0);
    },
    [persistSession, updateLockScreen]
  );

  // ---- native events ------------------------------------------------------------------------
  useEffect(() => {
    const trackSub = player.addListener('trackChanged', ({ currentIndex: idx }) => onIndexChanged(idx));
    const statusSub = player.addListener('playlistStatusUpdate', (s) => {
      if (typeof s.playing === 'boolean') setPlaying(s.playing);
      if (typeof s.currentIndex === 'number' && s.currentIndex >= 0) onIndexChanged(s.currentIndex);

      // Resume position after restoring a session — only once the right track is loaded.
      const ps = pendingSeek.current;
      if (ps && s.isLoaded && s.currentIndex === ps.index) {
        pendingSeek.current = null;
        player.seekTo(ps.position).catch(() => {});
      }
      const track = queueRef.current[indexRef.current];
      if (track && s.isLoaded && s.duration > 0 && !track.duration) {
        rememberDuration(track.id, Math.round(s.duration));
      }
      const now = Date.now();
      if (s.currentTime != null && now - lastPersist.current > 5000) {
        lastPersist.current = now;
        persistSession(s.currentTime);
      }
    });
    return () => {
      trackSub.remove();
      statusSub.remove();
    };
  }, [player, onIndexChanged, persistSession, rememberDuration]);

  // ---- loading a queue ----------------------------------------------------------------------
  const loadQueue = useCallback(
    (list, index, { autoplay, position } = {}) => {
      const win = windowAround(list, index);
      player.pause();
      player.clear();
      for (const t of win.list) player.add({ uri: t.uri, name: t.title });
      queueRef.current = win.list;
      indexRef.current = win.index;
      setQueue(win.list);
      setCurrentIndex(win.index);
      player.skipTo(win.index);
      pendingSeek.current = position > 0 ? { index: win.index, position } : null;
      if (autoplay) player.play();
      updateLockScreen(win.list[win.index]);
      persistSession(position ?? 0);
    },
    [player, persistSession, updateLockScreen]
  );

  // Android 13+ only shows the media notification (play/pause/next) if notifications are allowed.
  const askNotificationPermission = useCallback(() => {
    if (Platform.OS !== 'android' || notifAsked.current) return;
    notifAsked.current = true;
    requestNotificationPermissionsAsync().catch(() => {});
  }, []);

  /** Play `tracks` starting at `startIndex`. `src` describes where the list came from. */
  const playList = useCallback(
    (tracks, startIndex = 0, src = { type: 'library', id: 'all', title: 'All songs' }) => {
      if (!tracks?.length) return;
      askNotificationPermission();
      const target = tracks[startIndex];

      // Same list already loaded → just jump to the song (no reload, no gap).
      const sameSource =
        sourceRef.current?.type === src.type &&
        sourceRef.current?.id === src.id &&
        sourceLenRef.current === tracks.length;
      if (sameSource) {
        const qi = queueRef.current.findIndex((t) => t.id === target.id);
        if (qi >= 0) {
          if (qi === indexRef.current) {
            player.playing ? player.pause() : player.play();
          } else {
            player.skipTo(qi);
            player.play();
            onIndexChanged(qi);
          }
          return;
        }
      }

      sourceRef.current = src;
      setSource(src);
      originalRef.current = tracks;
      sourceLenRef.current = tracks.length;
      let list = tracks;
      let idx = startIndex;
      if (shuffle) {
        list = [target, ...shuffleArray(tracks.filter((_, i) => i !== startIndex))];
        idx = 0;
      }
      loadQueue(list, idx, { autoplay: true });
    },
    [shuffle, loadQueue, player, onIndexChanged, askNotificationPermission]
  );

  const shufflePlay = useCallback(
    (tracks, src) => {
      if (!tracks?.length) return;
      askNotificationPermission();
      sourceRef.current = src;
      setSource(src);
      originalRef.current = tracks;
      sourceLenRef.current = tracks.length;
      setShuffle(true);
      saveJSON(KEYS.settings, { shuffle: true, repeat });
      loadQueue(shuffleArray(tracks), 0, { autoplay: true });
    },
    [loadQueue, repeat, askNotificationPermission]
  );

  // ---- queue editing -------------------------------------------------------------------------
  const setQueueState = useCallback((list) => {
    queueRef.current = list;
    setQueue(list);
    persistSession(player.currentTime);
  }, [player, persistSession]);

  /** Play this song right after the current one. Returns 'started' if nothing was playing. */
  const playNext = useCallback(
    (track) => {
      if (!queueRef.current.length) {
        playList([track], 0, { type: 'queue', id: track.id, title: 'Queue' });
        return 'started';
      }
      const at = indexRef.current + 1;
      player.insert({ uri: track.uri, name: track.title }, at);
      const list = [...queueRef.current];
      list.splice(at, 0, track);
      const oi = originalRef.current.findIndex((t) => t.id === queueRef.current[indexRef.current]?.id);
      const orig = [...originalRef.current];
      orig.splice(oi + 1, 0, track);
      originalRef.current = orig;
      setQueueState(list);
      return 'queued';
    },
    [player, playList, setQueueState]
  );

  /** Add this song to the end of the queue. */
  const addToQueue = useCallback(
    (track) => {
      if (!queueRef.current.length) {
        playList([track], 0, { type: 'queue', id: track.id, title: 'Queue' });
        return 'started';
      }
      player.add({ uri: track.uri, name: track.title });
      originalRef.current = [...originalRef.current, track];
      setQueueState([...queueRef.current, track]);
      return 'queued';
    },
    [player, playList, setQueueState]
  );

  /** Remove an upcoming song from the queue (the playing song can't be removed). */
  const removeFromQueue = useCallback(
    (index) => {
      // Only upcoming songs: removing earlier ones would shift the native current index.
      if (index <= indexRef.current || index >= queueRef.current.length) return;
      const removed = queueRef.current[index];
      player.remove(index);
      const list = queueRef.current.filter((_, i) => i !== index);
      originalRef.current = originalRef.current.filter((t) => t !== removed);
      setQueueState(list);
    },
    [player, setQueueState]
  );

  /** Jump to a song that is already in the queue. */
  const skipToIndex = useCallback(
    (index) => {
      if (index < 0 || index >= queueRef.current.length) return;
      player.skipTo(index);
      player.play();
      onIndexChanged(index);
    },
    [player, onIndexChanged]
  );

  const togglePlay = useCallback(() => {
    if (!queueRef.current.length) {
      if (libraryTracks.length) playList(libraryTracks, 0);
      return;
    }
    askNotificationPermission();
    player.playing ? player.pause() : player.play();
  }, [player, libraryTracks, playList, askNotificationPermission]);

  const next = useCallback(() => player.next(), [player]);

  const previous = useCallback(() => {
    // Like every music app: restart the song if we're more than 3s in.
    if (player.currentTime > 3) player.seekTo(0).catch(() => {});
    else player.previous();
  }, [player]);

  const seekTo = useCallback((seconds) => player.seekTo(seconds).catch(() => {}), [player]);

  const toggleShuffle = useCallback(() => {
    const nextShuffle = !shuffle;
    setShuffle(nextShuffle);
    saveJSON(KEYS.settings, { shuffle: nextShuffle, repeat });
    const current = queueRef.current[indexRef.current];
    const original = originalRef.current;
    if (!current || original.length < 2) return;

    // Rebuild the upcoming order but keep the current song playing where it is.
    const wasPlaying = player.playing;
    const position = player.currentTime;
    let list;
    let idx;
    if (nextShuffle) {
      list = [current, ...shuffleArray(original.filter((t) => t.id !== current.id))];
      idx = 0;
    } else {
      list = original;
      idx = Math.max(0, original.findIndex((t) => t.id === current.id));
    }
    loadQueue(list, idx, { autoplay: wasPlaying, position });
  }, [shuffle, repeat, player, loadQueue]);

  const cycleRepeat = useCallback(() => {
    const order = ['all', 'one', 'off'];
    const nextRepeat = order[(order.indexOf(repeat) + 1) % order.length];
    setRepeat(nextRepeat);
    player.loop = REPEAT_TO_LOOP[nextRepeat];
    saveJSON(KEYS.settings, { shuffle, repeat: nextRepeat });
  }, [repeat, shuffle, player]);

  // ---- restore last session (paused, at the last position) ----------------------------------
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || trackMap.size === 0) return;
    restored.current = true;
    (async () => {
      const settings = await loadJSON(KEYS.settings, {});
      if (typeof settings.shuffle === 'boolean') setShuffle(settings.shuffle);
      if (settings.repeat) {
        setRepeat(settings.repeat);
        player.loop = REPEAT_TO_LOOP[settings.repeat] ?? 'all';
      }
      const s = await loadJSON(KEYS.session, null);
      if (!s?.queueIds?.length) return;
      const list = s.queueIds.map((id) => trackMap.get(id)).filter(Boolean);
      if (!list.length) return;
      const savedCurrent = s.queueIds[s.index];
      let idx = list.findIndex((t) => t.id === savedCurrent);
      const position = idx >= 0 ? s.position : 0;
      if (idx < 0) idx = 0;
      originalRef.current = (s.originalIds ?? s.queueIds).map((id) => trackMap.get(id)).filter(Boolean);
      sourceLenRef.current = s.sourceLen ?? originalRef.current.length;
      sourceRef.current = s.source ?? null;
      setSource(s.source ?? null);
      loadQueue(list, idx, { autoplay: false, position });
    })();
  }, [trackMap, player, loadQueue]);

  const value = useMemo(
    () => ({
      player,
      queue,
      currentIndex,
      currentTrack,
      playing,
      shuffle,
      repeat,
      source,
      playList,
      shufflePlay,
      togglePlay,
      next,
      previous,
      seekTo,
      toggleShuffle,
      cycleRepeat,
      playNext,
      addToQueue,
      removeFromQueue,
      skipToIndex,
    }),
    [
      player, queue, currentIndex, currentTrack, playing, shuffle, repeat, source, playList,
      shufflePlay, togglePlay, next, previous, seekTo, toggleShuffle, cycleRepeat,
      playNext, addToQueue, removeFromQueue, skipToIndex,
    ]
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

/** Live position/duration. Only components that show progress should use this (it ticks every 500ms). */
export function useProgress() {
  const { player } = usePlayer();
  const s = useAudioPlaylistStatus(player);
  return { position: s.currentTime || 0, duration: s.duration || 0, buffering: s.isBuffering };
}
