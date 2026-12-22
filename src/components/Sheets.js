import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { shareTrack } from '../share/shareTrack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { artFor } from '../artwork';
import { useLibrary } from '../library/LibraryProvider';
import { usePlayer } from '../player/PlayerProvider';
import { colors, radius } from '../theme';
import { Artwork, GradientButton } from './ui';

/**
 * Runs an action only after a BottomSheet has fully closed.
 *
 * iOS cannot present a file picker, share sheet, alert or another modal while a modal is still
 * on screen or being dismissed; it silently ignores the request. So actions that open one of
 * those must wait for the sheet's `onHidden`.
 *
 *   const [afterClose, onHidden] = useAfterClose();
 *   afterClose(() => openPicker()); setVisible(false);
 *   <BottomSheet visible={visible} onHidden={onHidden} />
 */
export function useAfterClose() {
  const pending = useRef(null);
  const afterClose = useCallback((fn) => {
    pending.current = fn;
  }, []);
  const onHidden = useCallback(() => {
    const fn = pending.current;
    pending.current = null;
    if (fn) fn();
  }, []);
  return [afterClose, onHidden];
}

/** Animated bottom sheet built on RN Modal (no extra native dependency). */
export function BottomSheet({ visible, onClose, onHidden, children }) {
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const hiddenRef = useRef(onHidden);
  hiddenRef.current = onHidden;
  const hiddenTimer = useRef(null);

  // Fires once per close: from the native dismiss event on iOS, with a timer as a fallback.
  const notifyHidden = useCallback(() => {
    if (!hiddenTimer.current) return;
    clearTimeout(hiddenTimer.current);
    hiddenTimer.current = null;
    hiddenRef.current?.();
  }, []);

  useEffect(() => {
    if (visible) {
      clearTimeout(hiddenTimer.current);
      hiddenTimer.current = null;
      setMounted(true);
    }
    Animated.spring(anim, { toValue: visible ? 1 : 0, useNativeDriver: true, bounciness: 2, speed: 18 }).start(
      ({ finished }) => {
        if (!finished || visible) return;
        setMounted(false);
        hiddenTimer.current = setTimeout(notifyHidden, Platform.OS === 'ios' ? 400 : 0);
      }
    );
  }, [visible, anim, notifyHidden]);

  useEffect(() => () => clearTimeout(hiddenTimer.current), []);

  return (
    <Modal
      transparent
      visible={mounted}
      onDismiss={notifyHidden}
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          { paddingBottom: insets.bottom + 12 },
          { transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }] },
        ]}
      >
        <View style={styles.handle} />
        {children}
      </Animated.View>
    </Modal>
  );
}

export function SheetOption({ icon, label, onPress, danger }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.surface }]}>
      <Ionicons name={icon} size={22} color={danger ? colors.danger : colors.text} />
      <Text style={[styles.optionText, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

/** Small dialog asking for a name (new playlist / rename). */
export function PromptModal({ visible, title, initialValue = '', confirmLabel = 'Save', onSubmit, onClose }) {
  const [text, setText] = useState(initialValue);
  useEffect(() => {
    if (visible) setText(initialValue);
  }, [visible, initialValue]);
  const submit = () => {
    if (!text.trim()) return onClose();
    onSubmit(text.trim());
  };
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.promptWrap}>
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} />
        <View style={styles.prompt}>
          <Text style={styles.promptTitle}>{title}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            placeholder="Playlist name"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            onSubmitEditing={submit}
            returnKeyType="done"
            selectionColor={colors.accent}
          />
          <View style={styles.promptBtns}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <GradientButton label={confirmLabel} onPress={submit} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---- Track actions (shared by every screen) -------------------------------------------------

const TrackActionsContext = createContext(null);
export const useTrackActions = () => useContext(TrackActionsContext);

export function TrackActionsProvider({ children }) {
  const lib = useLibrary();
  const player = usePlayer();
  const [toast, setToast] = useState(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);

  const showToast = useCallback(
    (text) => {
      clearTimeout(toastTimer.current);
      setToast(text);
      Animated.spring(toastAnim, { toValue: 1, useNativeDriver: true, bounciness: 6 }).start();
      toastTimer.current = setTimeout(() => {
        Animated.timing(toastAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setToast(null));
      }, 1800);
    },
    [toastAnim]
  );
  const [state, setState] = useState(null); // { track, playlistId, mode: 'menu' | 'pick' }
  const [prompt, setPrompt] = useState(null); // { trackId }

  const open = useCallback((track, opts = {}) => setState({ track, playlistId: opts.playlistId, mode: 'menu' }), []);
  const close = () => setState(null);
  const [afterClose, onHidden] = useAfterClose();
  // Close the sheet, then run `fn` once it is gone (needed for anything that opens a new screen).
  const closeThen = (fn) => {
    afterClose(fn);
    close();
  };

  const share = (track, mode) => closeThen(() => shareTrack(track, mode));

  const addTo = (playlist) => {
    const added = lib.addToPlaylist(playlist.id, track.id);
    if (added) close();
    else closeThen(() => Alert.alert('Already there', `This song is already in “${playlist.title}”.`));
  };

  // Keep showing the last content while the sheet animates closed.
  const lastState = useRef(null);
  if (state) lastState.current = state;
  const view = state ?? lastState.current;
  const track = view?.track;
  const isFav = track ? lib.favouriteIds.has(track.id) : false;

  return (
    <TrackActionsContext.Provider value={{ openTrackActions: open }}>
      {children}
      <BottomSheet visible={!!state} onClose={close} onHidden={onHidden}>
        {track ? (
          <View style={styles.sheetHeader}>
            <Artwork source={artFor(track.id)} size={52} rounded={radius.sm} />
            <Text numberOfLines={2} style={styles.sheetTitle}>{track.title}</Text>
          </View>
        ) : null}
        {view?.mode === 'menu' && track ? (
          <View>
            <SheetOption
              icon="play-skip-forward-outline"
              label="Play next"
              onPress={() => {
                const r = player.playNext(track);
                close();
                if (r === 'queued') showToast('Playing next');
              }}
            />
            <SheetOption
              icon="list-outline"
              label="Add to queue"
              onPress={() => {
                const r = player.addToQueue(track);
                close();
                if (r === 'queued') showToast('Added to queue');
              }}
            />
            <SheetOption
              icon={isFav ? 'heart' : 'heart-outline'}
              label={isFav ? 'Remove from Favourites' : 'Add to Favourites'}
              onPress={() => {
                lib.toggleFavourite(track.id);
                close();
              }}
            />
            <SheetOption icon="add-circle-outline" label="Add to playlist" onPress={() => setState((s) => ({ ...s, mode: 'pick' }))} />
            {view.playlistId ? (
              <SheetOption
                icon="remove-circle-outline"
                label="Remove from this playlist"
                onPress={() => {
                  lib.removeFromPlaylist(view.playlistId, track.id);
                  close();
                }}
              />
            ) : null}
            <SheetOption icon="image-outline" label="Share with cover" onPress={() => share(track, 'card')} />
            <SheetOption icon="musical-note-outline" label="Share audio only" onPress={() => share(track, 'audio')} />
            {track.source === 'app' ? (
              <SheetOption
                icon="trash-outline"
                label="Delete from app"
                danger
                onPress={() =>
                  closeThen(() =>
                    Alert.alert('Delete song?', `“${track.title}” will be removed from Lofi Music.`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => lib.deleteAppTrack(track) },
                    ])
                  )
                }
              />
            ) : null}
          </View>
        ) : null}
        {view?.mode === 'pick' ? (
          <ScrollView style={{ maxHeight: 360 }}>
            <SheetOption
              icon="add"
              label="New playlist…"
              onPress={() => {
                const trackId = track.id;
                closeThen(() => setPrompt({ trackId }));
              }}
            />
            {lib.playlists.map((p) => (
              <SheetOption key={p.id} icon={p.id === 'fav' ? 'heart' : 'albums-outline'} label={`${p.title}  ·  ${p.trackIds.length}`} onPress={() => addTo(p)} />
            ))}
          </ScrollView>
        ) : null}
      </BottomSheet>
      <PromptModal
        visible={!!prompt}
        title="New playlist"
        confirmLabel="Create"
        onClose={() => setPrompt(null)}
        onSubmit={(name) => {
          lib.createPlaylist(name, prompt?.trackId);
          setPrompt(null);
        }}
      />
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              opacity: toastAnim,
              transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
            },
          ]}
        >
          <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
          <Text style={styles.toastText}>{toast}</Text>
        </Animated.View>
      ) : null}
    </TrackActionsContext.Provider>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.55)' },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    top: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: '#2A1A40',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    elevation: 20,
    zIndex: 1000,
  },
  toastText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#1A1029',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, paddingBottom: 12, marginBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sheetTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, paddingVertical: 14, borderRadius: radius.md },
  optionText: { color: colors.text, fontSize: 16, fontWeight: '500' },
  promptWrap: { flex: 1, justifyContent: 'center', padding: 24 },
  prompt: { backgroundColor: '#1A1029', borderRadius: radius.lg, padding: 20, gap: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  promptTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  input: { color: colors.text, fontSize: 16, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12 },
  promptBtns: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 12 },
  cancelText: { color: colors.textDim, fontWeight: '700', fontSize: 15 },
});
