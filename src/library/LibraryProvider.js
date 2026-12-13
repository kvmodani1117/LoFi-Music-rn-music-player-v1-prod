import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as SplashScreen from 'expo-splash-screen';
import { KEYS, loadJSON, saveJSON, titleFromFilename } from '../utils';

/**
 * Where songs come from:
 *  - Android: the device media library (every song on the phone) + songs imported into the app.
 *  - iOS: Apple does not let apps read the Music app library as plain files, so songs live in the
 *    app's own Documents folder. You add them with the "Import" button (Files app / iCloud Drive),
 *    or by dragging them into "Lofi Music" in the Files app or Finder.
 */

const AUDIO_EXT =
  Platform.OS === 'ios'
    ? /\.(mp3|m4a|m4b|aac|wav|aif|aiff|caf|flac|mp4|alac)$/i
    : /\.(mp3|m4a|m4b|aac|wav|flac|ogg|oga|opus|mp4|amr|3gp|mid|midi|wma)$/i;

const MIN_DURATION_SEC = 15; // skip ringtones / notification sounds on Android
// Folders that hold call recordings, voice memos and system sounds, not music.
const NON_MUSIC_DIRS =
  /\/(Recordings|Call|Voice Recorder|Sounds|Ringtones|Notifications|Alarms|DCIM|WhatsApp Voice Notes|Android\/media\/com\.whatsapp\/WhatsApp\/Media\/WhatsApp Voice Notes)\//i;

const LibraryContext = createContext(null);
export const useLibrary = () => useContext(LibraryContext);

function musicDir() {
  const dir = new Directory(Paths.document, 'Music');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function scanDir(dir, out, depth = 0) {
  let items = [];
  try {
    items = dir.list();
  } catch {
    return;
  }
  for (const item of items) {
    if (item instanceof Directory) {
      if (depth < 4 && !item.name.startsWith('.')) scanDir(item, out, depth + 1);
    } else if (AUDIO_EXT.test(item.name)) {
      out.push(item);
    }
  }
}

function scanAppFiles(durations) {
  musicDir();
  const files = [];
  scanDir(Paths.document, files);
  return files.map((f) => ({
    id: `file:${f.uri}`,
    uri: f.uri,
    title: titleFromFilename(f.name),
    duration: durations[`file:${f.uri}`] || 0,
    source: 'app',
    addedAt: f.modificationTime || 0,
  }));
}

async function scanMediaLibrary() {
  if (Platform.OS !== 'android') return { tracks: [], denied: false };
  // Lazy require: the native module is only linked on Android (see package.json autolinking).
  const MediaLibrary = require('expo-media-library/legacy');
  let perm = await MediaLibrary.getPermissionsAsync(false, ['audio']);
  if (!perm.granted && perm.canAskAgain) {
    perm = await MediaLibrary.requestPermissionsAsync(false, ['audio']);
  }
  if (!perm.granted) return { tracks: [], denied: true };

  const tracks = [];
  let after;
  // Page through the library so big collections don't block the JS thread in one go.
  for (;;) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: 'audio',
      first: 500,
      after,
      sortBy: [['modificationTime', false]],
    });
    for (const a of page.assets) {
      if (a.duration && a.duration < MIN_DURATION_SEC) continue;
      if (NON_MUSIC_DIRS.test(decodeURIComponent(a.uri || ''))) continue;
      tracks.push({
        id: `ml:${a.id}`,
        uri: a.uri,
        title: titleFromFilename(a.filename),
        duration: a.duration || 0,
        source: 'device',
        addedAt: a.modificationTime || 0,
      });
    }
    if (!page.hasNextPage) break;
    after = page.endCursor;
  }
  return { tracks, denied: false };
}

export function LibraryProvider({ children }) {
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [playlists, setPlaylists] = useState([]);
  const playlistsRef = useRef([]);
  const durationsRef = useRef({});

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const durations = durationsRef.current;
      const [{ tracks: device, denied }, app] = await Promise.all([
        scanMediaLibrary().catch(() => ({ tracks: [], denied: false })),
        Promise.resolve().then(() => scanAppFiles(durations)),
      ]);
      setPermissionDenied(denied);
      const all = [...app, ...device].sort((a, b) => b.addedAt - a.addedAt);
      setTracks(all);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      durationsRef.current = await loadJSON(KEYS.durations, {});
      const saved = await loadJSON(KEYS.playlists, null);
      const initial = saved ?? [{ id: 'fav', title: 'Favourites', trackIds: [], createdAt: Date.now() }];
      playlistsRef.current = initial;
      setPlaylists(initial);
      await refresh();
    })().finally(() => SplashScreen.hideAsync().catch(() => {}));
    // Safety net: never keep the splash longer than 4s (e.g. a huge library on first scan).
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, [refresh]);

  // Playlists are kept in a ref too, so callers can read the result synchronously.
  const persistPlaylists = useCallback((updater) => {
    const next = typeof updater === 'function' ? updater(playlistsRef.current) : updater;
    playlistsRef.current = next;
    setPlaylists(next);
    saveJSON(KEYS.playlists, next);
    return next;
  }, []);

  const importSongs = useCallback(async () => {
    try {
      const res = await File.pickFileAsync({ multipleFiles: true, mimeTypes: ['audio/*'] });
      if (res.canceled || !res.result?.length) return 0;
      const dir = musicDir();
      let count = 0;
      for (const picked of res.result) {
        try {
          const target = new File(dir, picked.name);
          if (target.exists) continue;
          await picked.copy(target);
          count++;
        } catch (e) {
          console.warn('import failed', picked?.name, e?.message);
        }
      }
      await refresh();
      return count;
    } catch (e) {
      Alert.alert('Import failed', e?.message ?? 'Could not import the selected files.');
      return 0;
    }
  }, [refresh]);

  const deleteAppTrack = useCallback(
    async (track) => {
      if (track.source !== 'app') return;
      try {
        new File(track.uri).delete();
      } catch (e) {
        Alert.alert('Could not delete', e?.message);
        return;
      }
      persistPlaylists((prev) =>
        prev.map((p) => ({ ...p, trackIds: p.trackIds.filter((id) => id !== track.id) }))
      );
      setTracks((prev) => prev.filter((t) => t.id !== track.id));
    },
    [persistPlaylists]
  );

  // Imported files have no duration until played once; the player reports it back here.
  const rememberDuration = useCallback((id, duration) => {
    if (!id || !duration || durationsRef.current[id] === duration) return;
    durationsRef.current = { ...durationsRef.current, [id]: duration };
    saveJSON(KEYS.durations, durationsRef.current);
    setTracks((prev) => prev.map((t) => (t.id === id && !t.duration ? { ...t, duration } : t)));
  }, []);

  const createPlaylist = useCallback(
    (title, firstTrackId) => {
      const p = {
        id: `pl_${Date.now()}`,
        title: title.trim(),
        trackIds: firstTrackId ? [firstTrackId] : [],
        createdAt: Date.now(),
      };
      persistPlaylists((prev) => [...prev, p]);
      return p;
    },
    [persistPlaylists]
  );

  const renamePlaylist = useCallback(
    (id, title) => persistPlaylists((prev) => prev.map((p) => (p.id === id ? { ...p, title } : p))),
    [persistPlaylists]
  );

  const deletePlaylist = useCallback(
    (id) => persistPlaylists((prev) => prev.filter((p) => p.id !== id)),
    [persistPlaylists]
  );

  /** Returns false if the track was already in the playlist. */
  const addToPlaylist = useCallback(
    (playlistId, trackId) => {
      let added = false;
      persistPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId || p.trackIds.includes(trackId)) return p;
          added = true;
          return { ...p, trackIds: [...p.trackIds, trackId] };
        })
      );
      return added;
    },
    [persistPlaylists]
  );

  const removeFromPlaylist = useCallback(
    (playlistId, trackId) =>
      persistPlaylists((prev) =>
        prev.map((p) =>
          p.id === playlistId ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) } : p
        )
      ),
    [persistPlaylists]
  );

  const toggleFavourite = useCallback(
    (trackId) =>
      persistPlaylists((prev) => {
        const hasFav = prev.some((p) => p.id === 'fav');
        const base = hasFav
          ? prev
          : [{ id: 'fav', title: 'Favourites', trackIds: [], createdAt: Date.now() }, ...prev];
        return base.map((p) => {
          if (p.id !== 'fav') return p;
          const has = p.trackIds.includes(trackId);
          return { ...p, trackIds: has ? p.trackIds.filter((i) => i !== trackId) : [...p.trackIds, trackId] };
        });
      }),
    [persistPlaylists]
  );

  const trackMap = useMemo(() => {
    const m = new Map();
    for (const t of tracks) m.set(t.id, t);
    return m;
  }, [tracks]);

  const favouriteIds = useMemo(
    () => new Set(playlists.find((p) => p.id === 'fav')?.trackIds ?? []),
    [playlists]
  );

  /**
   * Restore playlists from a JSON backup. Understands both this app's export format and the
   * old v1 app's AsyncStorage "playlist" value. Songs are matched by media id, then file path,
   * then title, so a backup also works after songs were moved or re-scanned.
   */
  const importPlaylistsBackup = useCallback(async () => {
    try {
      const res = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/*', '*/*'] });
      if (res.canceled || !res.result) return null;
      const data = JSON.parse(await res.result.text());
      const lists = Array.isArray(data) ? data : data?.playlists;
      if (!Array.isArray(lists)) throw new Error('This file is not a Lofi Music playlist backup.');

      const byId = new Map(tracks.map((t) => [t.id, t]));
      const byUri = new Map(tracks.map((t) => [t.uri, t]));
      const byTitle = new Map(tracks.map((t) => [t.title.toLowerCase(), t]));
      const find = (s) => {
        if (!s) return null;
        const id = s.id != null ? String(s.id) : '';
        return (
          byId.get(id) ||
          byId.get(`ml:${id}`) ||
          (s.uri && byUri.get(s.uri)) ||
          byTitle.get(String(s.title || titleFromFilename(s.filename || s.uri || '')).toLowerCase()) ||
          null
        );
      };

      let matched = 0;
      let missing = 0;
      const next = playlistsRef.current.map((p) => ({ ...p, trackIds: [...p.trackIds] }));
      for (const l of lists) {
        const title = String(l.title || 'Imported').trim();
        const songs = l.tracks || l.audios || [];
        const ids = [];
        for (const s of songs) {
          const t = find(s);
          if (t) ids.push(t.id);
          else missing++;
        }
        matched += ids.length;
        const isFav = l.id === 'fav' || /^my favou?rites?$/i.test(title) || /^favou?rites$/i.test(title);
        let target = isFav
          ? next.find((p) => p.id === 'fav')
          : next.find((p) => p.title.toLowerCase() === title.toLowerCase());
        if (!target) {
          target = isFav
            ? { id: 'fav', title: 'Favourites', trackIds: [], createdAt: Date.now() }
            : { id: `pl_${Date.now()}_${next.length}`, title, trackIds: [], createdAt: Date.now() };
          next.push(target);
        }
        for (const id of ids) if (!target.trackIds.includes(id)) target.trackIds.push(id);
      }
      persistPlaylists(next);
      return { playlists: lists.length, matched, missing };
    } catch (e) {
      Alert.alert('Import failed', e?.message ?? 'Could not read the backup file.');
      return null;
    }
  }, [tracks, persistPlaylists]);

  /** Save all playlists to a JSON file and open the share sheet (Drive, WhatsApp, Files...). */
  const exportPlaylistsBackup = useCallback(async () => {
    const payload = {
      app: 'lofi-music',
      version: 2,
      exportedAt: new Date().toISOString(),
      playlists: playlistsRef.current.map((p) => ({
        id: p.id,
        title: p.title,
        tracks: p.trackIds.map((id) => {
          const t = trackMap.get(id);
          return { id, uri: t?.uri, title: t?.title };
        }),
      })),
    };
    try {
      const file = new File(Paths.cache, `lofi-playlists-${new Date().toISOString().slice(0, 10)}.json`);
      if (file.exists) file.delete();
      file.create();
      await file.write(JSON.stringify(payload, null, 1));
      const Sharing = require('expo-sharing');
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save playlist backup' });
    } catch (e) {
      Alert.alert('Export failed', e?.message);
    }
  }, [trackMap]);

  const value = useMemo(
    () => ({
      tracks,
      trackMap,
      loading,
      permissionDenied,
      playlists,
      favouriteIds,
      refresh,
      importSongs,
      deleteAppTrack,
      rememberDuration,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addToPlaylist,
      removeFromPlaylist,
      toggleFavourite,
      importPlaylistsBackup,
      exportPlaylistsBackup,
    }),
    [
      tracks, trackMap, loading, permissionDenied, playlists, favouriteIds, refresh, importSongs,
      deleteAppTrack, rememberDuration, createPlaylist, renamePlaylist, deletePlaylist,
      addToPlaylist, removeFromPlaylist, toggleFavourite, importPlaylistsBackup, exportPlaylistsBackup,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}
