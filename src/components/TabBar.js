import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { artFor } from '../artwork';
import { usePlayer } from '../player/PlayerProvider';
import { ProgressLine } from './SeekBar';
import { colors, MINI_PLAYER_HEIGHT, radius, TAB_BAR_HEIGHT } from '../theme';
import { Artwork, PressableScale } from './ui';

const ICONS = {
  Library: ['musical-notes', 'musical-notes-outline'],
  Playlists: ['albums', 'albums-outline'],
};

function Glass({ style, children }) {
  return (
    <View style={[styles.glass, style]}>
      <BlurView
        intensity={Platform.OS === 'ios' ? 60 : 40}
        tint="dark"
        blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, styles.glassTint]} />
      {children}
    </View>
  );
}

function MiniPlayer() {
  const navigation = useNavigation();
  const { currentTrack, playing, togglePlay, next } = usePlayer();
  const appear = useRef(new Animated.Value(currentTrack ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(appear, { toValue: currentTrack ? 1 : 0, useNativeDriver: true, bounciness: 8 }).start();
  }, [!!currentTrack]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!currentTrack) return null;

  return (
    <Animated.View
      style={{
        opacity: appear,
        transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
      }}
    >
      <Pressable onPress={() => navigation.navigate('NowPlaying')}>
        <Glass style={styles.mini}>
          <View style={styles.miniRow}>
            <Artwork source={artFor(currentTrack.id)} size={44} rounded={12} />
            <View style={styles.miniMeta}>
              <Text numberOfLines={1} style={styles.miniTitle}>{currentTrack.title}</Text>
              <Text numberOfLines={1} style={styles.miniSub}>{playing ? 'Now playing' : 'Paused'}</Text>
            </View>
            <PressableScale onPress={togglePlay} haptic hitSlop={10} style={styles.miniBtn}>
              <Ionicons name={playing ? 'pause' : 'play'} size={26} color={colors.text} />
            </PressableScale>
            <PressableScale onPress={next} haptic hitSlop={10} style={styles.miniBtn}>
              <Ionicons name="play-forward" size={22} color={colors.text} />
            </PressableScale>
          </View>
          <ProgressLine style={styles.progressTrack} />
        </Glass>
      </Pressable>
    </Animated.View>
  );
}

export default function TabBar({ state, descriptors, navigation, position }) {
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const tabWidth = barWidth / state.routes.length;
  // `position` follows the finger while swiping between pages, so the pill slides with it.
  const translateX =
    position && tabWidth
      ? position.interpolate({
          inputRange: state.routes.map((_, i) => i),
          outputRange: state.routes.map((_, i) => i * tabWidth),
        })
      : 0;
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
      <MiniPlayer />
      <Glass style={styles.bar}>
        <View style={StyleSheet.absoluteFill} onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)} pointerEvents="none">
          {tabWidth ? (
            <Animated.View style={[styles.pill, { width: tabWidth - 16, transform: [{ translateX }] }]} />
          ) : null}
        </View>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const label = options.title ?? route.name;
          const [on, off] = ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
          return (
            <Pressable
              key={route.key}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
            >
              <Ionicons name={focused ? on : off} size={22} color={focused ? colors.accent : colors.textMuted} />
              <Text style={[styles.tabLabel, { color: focused ? colors.text : colors.textMuted }]}>{label}</Text>
            </Pressable>
          );
        })}
      </Glass>
    </View>
  );
}

/** Bottom padding lists need so their last rows are not hidden behind the floating bars. */
export function useBottomInset() {
  const insets = useSafeAreaInsets();
  const { currentTrack } = usePlayer();
  if (Platform.OS !== 'ios') return 16;
  return Math.max(insets.bottom, 12) + TAB_BAR_HEIGHT + (currentTrack ? MINI_PLAYER_HEIGHT + 8 : 0) + 16;
}

const styles = StyleSheet.create({
  // iOS: bars float over the content (glass). Android: they sit below the content, because an
  // overlay above react-native-screens does not reliably receive touches there.
  wrap:
    Platform.OS === 'ios'
      ? { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, gap: 8 }
      : { paddingHorizontal: 12, paddingTop: 8, gap: 8, backgroundColor: colors.bg },
  glass: {
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  // Android's blur is weaker, so the tint is more solid there to keep text behind it from showing.
  glassTint: { backgroundColor: Platform.OS === 'ios' ? 'rgba(20,10,36,0.55)' : 'rgba(22,12,38,0.94)' },
  bar: { height: TAB_BAR_HEIGHT, flexDirection: 'row' },
  pill: { position: 'absolute', top: 6, bottom: 6, left: 8, borderRadius: 18, backgroundColor: 'rgba(255,79,216,0.14)' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600' },
  mini: { height: MINI_PLAYER_HEIGHT, justifyContent: 'center' },
  miniRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 },
  miniMeta: { flex: 1, marginLeft: 10 },
  miniTitle: { color: colors.text, fontSize: 14.5, fontWeight: '700' },
  miniSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  miniBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { position: 'absolute', left: 16, right: 16, bottom: 4 },
});
