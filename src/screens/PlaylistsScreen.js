import React, { useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLibrary } from '../library/LibraryProvider';
import { BottomSheet, PromptModal, SheetOption, useAfterClose } from '../components/Sheets';
import { useBottomInset } from '../components/TabBar';
import { Artwork, PressableScale, Screen } from '../components/ui';
import { artFor, artForIndex } from '../artwork';
import { colors, gradients, radius } from '../theme';

/** 2x2 collage made from the first songs of the playlist. */
export function PlaylistCover({ playlist, size }) {
  const ids = playlist.trackIds.slice(0, 4);
  if (playlist.id === 'fav') {
    return (
      <LinearGradient colors={gradients.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cover, { width: size, height: size }]}>
        <Ionicons name="heart" size={size * 0.38} color="#fff" />
      </LinearGradient>
    );
  }
  if (ids.length < 4) {
    return <Artwork source={ids[0] ? artFor(ids[0]) : artForIndex(playlist.title.length)} size={size} rounded={radius.lg} />;
  }
  const half = size / 2;
  return (
    <View style={[styles.cover, { width: size, height: size, flexDirection: 'row', flexWrap: 'wrap' }]}>
      {ids.map((id) => (
        <Artwork key={id} source={artFor(id)} size={half} rounded={0} />
      ))}
    </View>
  );
}

export default function PlaylistsScreen({ navigation }) {
  const { playlists, createPlaylist, importPlaylistsBackup, exportPlaylistsBackup } = useLibrary();
  const [menu, setMenu] = useState(false);
  const [afterClose, onMenuHidden] = useAfterClose();
  // The file picker / share sheet can only open once the menu sheet is fully gone (iOS).
  const closeMenuThen = (fn) => {
    afterClose(fn);
    setMenu(false);
  };

  const restoreBackup = async () => {
    const r = await importPlaylistsBackup();
    if (r) {
      Alert.alert(
        'Playlists restored',
        `${r.playlists} playlists, ${r.matched} songs added.` +
          (r.missing ? `\n${r.missing} songs were not found on this phone.` : '')
      );
    }
  };
  const bottomInset = useBottomInset();
  const { width } = useWindowDimensions();
  const [creating, setCreating] = useState(false);
  const cardSize = (width - 20 * 2 - 16) / 2;

  const data = [...playlists, { id: '__new' }];

  return (
    <Screen>
      <FlatList
        data={data}
        numColumns={2}
        keyExtractor={(p) => p.id}
        columnWrapperStyle={{ gap: 16, paddingHorizontal: 20 }}
        contentContainerStyle={{ gap: 20, paddingBottom: bottomInset }}
        ListHeaderComponent={
          <View style={[styles.header, styles.headerRow]}>
            <View>
              <Text style={styles.kicker}>{playlists.length} playlists</Text>
              <Text style={styles.title}>Playlists</Text>
            </View>
            <PressableScale onPress={() => setMenu(true)} haptic style={styles.menuBtn} accessibilityLabel="Backup options">
              <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
            </PressableScale>
          </View>
        }
        renderItem={({ item }) =>
          item.id === '__new' ? (
            <PressableScale onPress={() => setCreating(true)} haptic style={{ width: cardSize }}>
              <View style={[styles.newCard, { width: cardSize, height: cardSize }]}>
                <Ionicons name="add" size={40} color={colors.accent} />
              </View>
              <Text style={styles.cardTitle}>New playlist</Text>
            </PressableScale>
          ) : (
            <PressableScale onPress={() => navigation.navigate('PlaylistDetail', { id: item.id })} style={{ width: cardSize }}>
              <PlaylistCover playlist={item} size={cardSize} />
              <Text numberOfLines={1} style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardSub}>
                {item.trackIds.length} song{item.trackIds.length === 1 ? '' : 's'}
              </Text>
            </PressableScale>
          )
        }
      />
      <BottomSheet visible={menu} onClose={() => setMenu(false)} onHidden={onMenuHidden}>
        <SheetOption icon="download-outline" label="Restore playlists from backup" onPress={() => closeMenuThen(restoreBackup)} />
        <SheetOption icon="share-outline" label="Back up playlists" onPress={() => closeMenuThen(exportPlaylistsBackup)} />
      </BottomSheet>
      <PromptModal
        visible={creating}
        title="New playlist"
        confirmLabel="Create"
        onClose={() => setCreating(false)}
        onSubmit={(name) => {
          createPlaylist(name);
          setCreating(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  menuBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  kicker: { color: colors.accent, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  title: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  cover: { borderRadius: radius.lg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  newCard: {
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,79,216,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 10 },
  cardSub: { color: colors.textMuted, fontSize: 12.5, marginTop: 2 },
});
