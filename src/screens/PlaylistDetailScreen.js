import React, { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLibrary } from '../library/LibraryProvider';
import { usePlayer } from '../player/PlayerProvider';
import { BottomSheet, PromptModal, SheetOption, useAfterClose, useTrackActions } from '../components/Sheets';
import TrackRow from '../components/TrackRow';
import { useBottomInset } from '../components/TabBar';
import { EmptyState, GhostButton, GradientButton, PressableScale, Screen } from '../components/ui';
import { colors } from '../theme';
import { formatTime } from '../utils';
import { PlaylistCover } from './PlaylistsScreen';

export default function PlaylistDetailScreen({ route, navigation }) {
  const { id } = route.params;
  const { playlists, trackMap, renamePlaylist, deletePlaylist } = useLibrary();
  const { playList, shufflePlay, currentTrack, playing } = usePlayer();
  const { openTrackActions } = useTrackActions();
  const bottomInset = useBottomInset();
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [afterClose, onMenuHidden] = useAfterClose();
  // Dialogs can only open once the menu sheet is fully gone (iOS).
  const closeMenuThen = (fn) => {
    afterClose(fn);
    setMenu(false);
  };

  const playlist = playlists.find((p) => p.id === id);
  const tracks = useMemo(
    () => (playlist ? playlist.trackIds.map((tid) => trackMap.get(tid)).filter(Boolean) : []),
    [playlist, trackMap]
  );
  const total = tracks.reduce((s, t) => s + (t.duration || 0), 0);
  const src = useMemo(() => ({ type: 'playlist', id, title: playlist?.title }), [id, playlist?.title]);

  const activeId = currentTrack?.id;
  const renderItem = useCallback(
    ({ item, index }) => (
      <TrackRow
        track={item}
        active={item.id === activeId}
        playing={playing}
        onPress={() => playList(tracks, index, src)}
        onMore={() => openTrackActions(item, { playlistId: id })}
      />
    ),
    [activeId, playing, playList, tracks, src, openTrackActions, id]
  );

  if (!playlist) return <Screen />;

  return (
    <Screen>
      <View style={styles.topBar}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </PressableScale>
        {playlist.id !== 'fav' ? (
          <PressableScale onPress={() => setMenu(true)} style={styles.iconBtn} hitSlop={8}>
            <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
          </PressableScale>
        ) : null}
      </View>
      <FlatList
        data={tracks}
        keyExtractor={(t) => t.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: bottomInset }}
        ListHeaderComponent={
          <View style={styles.header}>
            <PlaylistCover playlist={playlist} size={200} />
            <Text style={styles.title} numberOfLines={2}>{playlist.title}</Text>
            <Text style={styles.sub}>
              {tracks.length} song{tracks.length === 1 ? '' : 's'}
              {total ? `  ·  ${formatTime(total)}` : ''}
            </Text>
            {tracks.length ? (
              <View style={styles.actions}>
                <GradientButton style={{ flex: 1 }} label="Play" icon={<Ionicons name="play" size={18} color="#fff" />} onPress={() => playList(tracks, 0, src)} />
                <GhostButton style={{ flex: 1 }} label="Shuffle" icon={<Ionicons name="shuffle" size={18} color={colors.text} />} onPress={() => shufflePlay(tracks, src)} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon={<Ionicons name="albums-outline" size={40} color={colors.textMuted} />}
            title="No songs yet"
            message="In your Library, tap ••• next to a song and choose “Add to playlist”."
          />
        }
      />

      <BottomSheet visible={menu} onClose={() => setMenu(false)} onHidden={onMenuHidden}>
        <SheetOption icon="create-outline" label="Rename playlist" onPress={() => closeMenuThen(() => setRenaming(true))} />
        <SheetOption
          icon="trash-outline"
          label="Delete playlist"
          danger
          onPress={() =>
            closeMenuThen(() =>
              Alert.alert('Delete playlist?', `“${playlist.title}” will be deleted. Your songs stay in the library.`, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => {
                    navigation.goBack();
                    deletePlaylist(playlist.id);
                  },
                },
              ])
            )
          }
        />
      </BottomSheet>
      <PromptModal
        visible={renaming}
        title="Rename playlist"
        initialValue={playlist.title}
        onClose={() => setRenaming(false)}
        onSubmit={(name) => {
          renamePlaylist(playlist.id, name);
          setRenaming(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 4 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  header: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 16, gap: 6 },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', textAlign: 'center', marginTop: 14 },
  sub: { color: colors.textDim, fontSize: 14 },
  actions: { flexDirection: 'row', gap: 12, alignSelf: 'stretch', marginTop: 14 },
});
