import React, { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { artFor } from '../artwork';
import { useLibrary } from '../library/LibraryProvider';
import { usePlayer } from '../player/PlayerProvider';
import { useTrackActions } from '../components/Sheets';
import SeekBar from '../components/SeekBar';
import { PressableScale } from '../components/ui';
import { colors, gradients, radius } from '../theme';

export default function NowPlayingScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { currentTrack, playing, togglePlay, next, previous, shuffle, repeat, toggleShuffle, cycleRepeat, source, queue, currentIndex } = usePlayer();
  const { favouriteIds, toggleFavourite } = useLibrary();
  const { openTrackActions } = useTrackActions();

  // Artwork breathes: full size while playing, shrinks a bit when paused.
  const scale = useRef(new Animated.Value(playing ? 1 : 0.86)).current;
  useEffect(() => {
    Animated.spring(scale, { toValue: playing ? 1 : 0.86, useNativeDriver: true, bounciness: 10, speed: 10 }).start();
  }, [playing, scale]);

  // Cross-fade the cover when the song changes.
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    fade.setValue(0.3);
    Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: true }).start();
  }, [currentTrack?.id, fade]);

  if (!currentTrack) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.subtitle}>Nothing playing</Text>
      </View>
    );
  }

  const art = artFor(currentTrack.id);
  const artSize = Math.min(width - 56, 380);
  const isFav = favouriteIds.has(currentTrack.id);

  return (
    <View style={styles.root}>
      <Image source={art} style={StyleSheet.absoluteFill} blurRadius={40} resizeMode="cover" />
      <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(11,6,20,0.25)', 'rgba(11,6,20,0.85)', colors.bg]} style={StyleSheet.absoluteFill} />

      <View style={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.topBar}>
          <PressableScale onPress={() => navigation.goBack()} style={styles.iconBtn} hitSlop={8} accessibilityLabel="Close">
            <Ionicons name="chevron-down" size={26} color={colors.text} />
          </PressableScale>
          <View style={styles.topCenter}>
            <Text style={styles.playingFrom}>PLAYING FROM</Text>
            <Text numberOfLines={1} style={styles.sourceTitle}>{source?.title ?? 'Library'}</Text>
          </View>
          <PressableScale onPress={() => openTrackActions(currentTrack)} style={styles.iconBtn} hitSlop={8} accessibilityLabel="More">
            <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
          </PressableScale>
        </View>

        <View style={styles.artWrap}>
          <Animated.View style={[styles.artShadow, { transform: [{ scale }], opacity: fade }]}>
            <Image source={art} style={{ width: artSize, height: artSize, borderRadius: radius.xl }} resizeMode="cover" />
          </Animated.View>
        </View>

        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={2} style={styles.title}>{currentTrack.title}</Text>
            <Text style={styles.subtitle}>
              {queue.length > 1 ? `${currentIndex + 1} of ${queue.length}` : 'Lofi Music'}
            </Text>
          </View>
          <PressableScale onPress={() => toggleFavourite(currentTrack.id)} haptic hitSlop={10} style={styles.heart}>
            <Ionicons name={isFav ? 'heart' : 'heart-outline'} size={28} color={isFav ? colors.accent : colors.text} />
          </PressableScale>
        </View>

        <SeekBar />

        <View style={styles.controls}>
          <PressableScale onPress={toggleShuffle} haptic hitSlop={10} style={styles.sideBtn}>
            <Ionicons name="shuffle" size={24} color={shuffle ? colors.accent : colors.textDim} />
            {shuffle ? <View style={styles.dot} /> : null}
          </PressableScale>
          <PressableScale onPress={previous} haptic hitSlop={10} style={styles.skipBtn}>
            <Ionicons name="play-back" size={34} color={colors.text} />
          </PressableScale>
          <PressableScale onPress={togglePlay} haptic scaleTo={0.9} accessibilityLabel={playing ? 'Pause' : 'Play'}>
            <LinearGradient colors={gradients.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.playBtn}>
              <Ionicons name={playing ? 'pause' : 'play'} size={36} color="#fff" style={!playing && { marginLeft: 4 }} />
            </LinearGradient>
          </PressableScale>
          <PressableScale onPress={next} haptic hitSlop={10} style={styles.skipBtn}>
            <Ionicons name="play-forward" size={34} color={colors.text} />
          </PressableScale>
          <PressableScale onPress={cycleRepeat} haptic hitSlop={10} style={styles.sideBtn}>
            <Ionicons name="repeat" size={24} color={repeat === 'off' ? colors.textDim : colors.accent} />
            {repeat === 'one' ? <Text style={styles.repeatOne}>1</Text> : null}
            {repeat !== 'off' ? <View style={styles.dot} /> : null}
          </PressableScale>
        </View>

        <Pressable onPress={() => navigation.navigate('Queue')} style={({ pressed }) => [styles.upNext, pressed && { opacity: 0.7 }]}>
          <Ionicons name="list" size={18} color={colors.textDim} />
          <Text numberOfLines={1} style={styles.upNextText}>
            {queue[currentIndex + 1] ? (
              <>
                <Text style={styles.upNextLabel}>Up next  </Text>
                {queue[currentIndex + 1].title}
              </>
            ) : (
              <Text style={styles.upNextLabel}>Queue</Text>
            )}
          </Text>
          <Ionicons name="chevron-up" size={18} color={colors.textDim} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, paddingHorizontal: 24 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  playingFrom: { color: colors.textDim, fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  sourceTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 2 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  artWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  artShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 18 },
    elevation: 24,
    borderRadius: radius.xl,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { color: colors.textDim, fontSize: 14, marginTop: 4 },
  heart: { padding: 6, marginLeft: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  sideBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  skipBtn: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  playBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent,
    shadowOpacity: 0.55,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  upNext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  upNextText: { flex: 1, color: colors.text, fontSize: 13.5, fontWeight: '600' },
  upNextLabel: { color: colors.textDim, fontWeight: '700' },
  dot: { position: 'absolute', bottom: 2, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  repeatOne: { position: 'absolute', top: 8, right: 6, color: colors.accent, fontSize: 9, fontWeight: '900' },
});
