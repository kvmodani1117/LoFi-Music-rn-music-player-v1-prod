import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { artFor } from '../artwork';
import { colors, radius } from '../theme';
import { formatTime } from '../utils';
import { Artwork, Equalizer } from './ui';

export const TRACK_ROW_HEIGHT = 68;

function TrackRow({ track, active, playing, onPress, onMore }) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onMore}
      style={({ pressed }) => [styles.row, active && styles.rowActive, pressed && styles.rowPressed]}
    >
      <View>
        <Artwork source={artFor(track.id)} size={48} rounded={radius.sm} />
        {active ? (
          <View style={styles.eqOverlay}>
            <Equalizer playing={playing} size={16} color="#fff" />
          </View>
        ) : null}
      </View>
      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.title, active && { color: colors.accent }]}>
          {track.title}
        </Text>
        <Text numberOfLines={1} style={styles.sub}>
          {track.duration ? formatTime(track.duration) : '—'}
          {track.source === 'app' ? '  ·  Imported' : ''}
        </Text>
      </View>
      <Pressable onPress={onMore} hitSlop={12} style={styles.more}>
        <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
      </Pressable>
    </Pressable>
  );
}

export default memo(TrackRow);

const styles = StyleSheet.create({
  row: {
    height: TRACK_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginHorizontal: 8,
    borderRadius: radius.md,
  },
  rowActive: { backgroundColor: colors.surface },
  rowPressed: { backgroundColor: colors.surfaceStrong },
  eqOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(11,6,20,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, marginLeft: 12 },
  title: { color: colors.text, fontSize: 15.5, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: 12.5, marginTop: 3 },
  more: { padding: 8 },
});
