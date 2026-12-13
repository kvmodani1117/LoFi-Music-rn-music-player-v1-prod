import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLibrary } from '../library/LibraryProvider';
import { usePlayer } from '../player/PlayerProvider';
import { useTrackActions } from '../components/Sheets';
import TrackRow from '../components/TrackRow';
import { useBottomInset } from '../components/TabBar';
import { EmptyState, GhostButton, GradientButton, PressableScale, Screen } from '../components/ui';
import { colors, radius } from '../theme';

const LIBRARY_SOURCE = { type: 'library', id: 'all', title: 'All songs' };

export default function LibraryScreen() {
  const { tracks, loading, permissionDenied, refresh, importSongs } = useLibrary();
  const { playList, shufflePlay, currentTrack, playing, source } = usePlayer();
  const { openTrackActions } = useTrackActions();
  const bottomInset = useBottomInset();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return q ? tracks.filter((t) => t.title.toLowerCase().includes(q)) : tracks;
  }, [tracks, deferredQuery]);

  const listSource = useMemo(
    () => (deferredQuery.trim() ? { type: 'search', id: deferredQuery.trim(), title: 'Search' } : LIBRARY_SOURCE),
    [deferredQuery]
  );

  const onImport = useCallback(async () => {
    const n = await importSongs();
    if (n > 0) Alert.alert('Imported', `${n} song${n > 1 ? 's' : ''} added to your library.`);
  }, [importSongs]);

  const activeId = currentTrack?.id;
  const renderItem = useCallback(
    ({ item, index }) => (
      <TrackRow
        track={item}
        active={item.id === activeId}
        playing={playing}
        onPress={() => playList(filtered, index, listSource)}
        onMore={() => openTrackActions(item)}
      />
    ),
    [activeId, playing, playList, filtered, listSource, openTrackActions]
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <View>
          <Text style={styles.kicker}>{tracks.length} songs</Text>
          <Text style={styles.title}>Library</Text>
        </View>
        <PressableScale onPress={onImport} haptic style={styles.importBtn} accessibilityLabel="Import songs">
          <Ionicons name="add" size={22} color={colors.text} />
        </PressableScale>
      </View>

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search songs"
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          selectionColor={colors.accent}
          returnKeyType="search"
          autoCorrect={false}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {filtered.length > 0 ? (
        <View style={styles.actions}>
          <GradientButton
            style={styles.flex}
            label="Play"
            icon={<Ionicons name="play" size={18} color="#fff" />}
            onPress={() => playList(filtered, 0, listSource)}
          />
          <GhostButton
            style={styles.flex}
            label="Shuffle"
            icon={<Ionicons name="shuffle" size={18} color={colors.text} />}
            onPress={() => shufflePlay(filtered, listSource)}
          />
        </View>
      ) : null}
    </View>
  );

  const empty = loading ? (
    <ActivityIndicator color={colors.accent} style={{ marginTop: 60 }} />
  ) : query ? (
    <EmptyState icon={<Ionicons name="search" size={40} color={colors.textMuted} />} title="No matches" message={`Nothing found for “${query}”.`} />
  ) : (
    <EmptyState
      icon={<Ionicons name="musical-notes" size={48} color={colors.accent} />}
      title="Your library is empty"
      message={
        Platform.OS === 'ios'
          ? 'Tap Import to add songs from the Files app or iCloud Drive.\n\nTip: you can also drag music into Files → On My iPhone → Lofi Music.'
          : permissionDenied
            ? 'Allow access to music & audio so Lofi Music can find the songs on your phone.'
            : 'No songs found on this phone yet. Tap Import to add some.'
      }
    >
      <View style={{ height: 8 }} />
      {permissionDenied ? (
        <GhostButton label="Open settings" onPress={() => Linking.openSettings()} />
      ) : null}
      <GradientButton label="Import songs" icon={<Ionicons name="download-outline" size={18} color="#fff" />} onPress={onImport} />
    </EmptyState>
  );

  return (
    <Screen>
      <FlatList
        data={filtered}
        keyExtractor={(t) => t.id}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={{ paddingBottom: bottomInset }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        windowSize={11}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={colors.accent} />}
        extraData={source}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  kicker: { color: colors.accent, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  title: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  importBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15.5, paddingVertical: 0 },
  actions: { flexDirection: 'row', gap: 12 },
});
