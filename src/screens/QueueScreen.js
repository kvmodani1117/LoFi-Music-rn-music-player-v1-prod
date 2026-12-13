import React, { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { artFor } from '../artwork';
import { usePlayer } from '../player/PlayerProvider';
import { Artwork, EmptyState, Equalizer, PressableScale, Screen } from '../components/ui';
import { colors, radius } from '../theme';
import { formatTime } from '../utils';

/** "Up next": the songs that will play after the current one. */
export default function QueueScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { queue, currentIndex, currentTrack, playing, skipToIndex, removeFromQueue, source, manualCount } = usePlayer();
  const upcoming = queue.slice(currentIndex + 1).map((track, i) => ({ track, index: currentIndex + 1 + i }));
  const firstFromSource = currentIndex + 1 + manualCount; // first row after the hand-queued songs

  const renderItem = useCallback(
    ({ item }) => (
      <View>
      {manualCount > 0 && item.index === firstFromSource ? (
        <Text style={styles.section}>Next from {source?.title ?? 'Library'}</Text>
      ) : null}
      <Pressable
        onPress={() => skipToIndex(item.index)}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
      >
        <Artwork source={artFor(item.track.id)} size={44} rounded={radius.sm} />
        <View style={styles.meta}>
          <Text numberOfLines={1} style={styles.title}>{item.track.title}</Text>
          <Text style={styles.sub}>{item.track.duration ? formatTime(item.track.duration) : '—'}</Text>
        </View>
        <Pressable onPress={() => removeFromQueue(item.index)} hitSlop={10} style={styles.remove} accessibilityLabel="Remove from queue">
          <Ionicons name="close" size={20} color={colors.textMuted} />
        </Pressable>
      </Pressable>
      </View>
    ),
    [skipToIndex, removeFromQueue, manualCount, firstFromSource, source]
  );

  return (
    <Screen>
      <View style={styles.topBar}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.iconBtn} hitSlop={8} accessibilityLabel="Close">
          <Ionicons name="chevron-down" size={26} color={colors.text} />
        </PressableScale>
        <Text style={styles.topTitle}>Queue</Text>
        <View style={{ width: 42 }} />
      </View>

      <FlatList
        data={upcoming}
        keyExtractor={(it) => `${it.index}:${it.track.id}`}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          currentTrack ? (
            <View>
              <Text style={styles.section}>Now playing</Text>
              <View style={[styles.row, styles.nowRow]}>
                <View>
                  <Artwork source={artFor(currentTrack.id)} size={52} rounded={radius.sm} />
                  <View style={styles.eq}>
                    <Equalizer playing={playing} size={16} color="#fff" />
                  </View>
                </View>
                <View style={styles.meta}>
                  <Text numberOfLines={1} style={[styles.title, { color: colors.accent }]}>{currentTrack.title}</Text>
                  <Text style={styles.sub}>From {source?.title ?? 'Library'}</Text>
                </View>
              </View>
              <Text style={styles.section}>
                {manualCount > 0
                  ? `Next in queue  ·  ${manualCount}`
                  : `Up next${upcoming.length ? `  ·  ${upcoming.length}` : ''}`}
              </Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            icon={<Ionicons name="list" size={40} color={colors.textMuted} />}
            title="Nothing up next"
            message="In your Library, tap ••• next to a song and choose “Play next” or “Add to queue”."
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6 },
  topTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  section: { color: colors.textDim, fontSize: 13, fontWeight: '700', letterSpacing: 0.5, paddingHorizontal: 20, marginTop: 18, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, marginHorizontal: 8, borderRadius: radius.md },
  nowRow: { backgroundColor: colors.surface },
  eq: { ...StyleSheet.absoluteFillObject, borderRadius: radius.sm, backgroundColor: 'rgba(11,6,20,0.55)', alignItems: 'center', justifyContent: 'center' },
  meta: { flex: 1, marginLeft: 12 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: 12.5, marginTop: 3 },
  remove: { padding: 8 },
});
