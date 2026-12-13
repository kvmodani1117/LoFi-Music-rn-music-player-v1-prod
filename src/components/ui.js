import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, gradients, radius } from '../theme';

/** Gradient app background with top safe-area padding. */
export function Screen({ children, style, edges = ['top'] }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <LinearGradient colors={gradients.app} style={StyleSheet.absoluteFill} />
      <View style={[styles.flex, edges.includes('top') && { paddingTop: insets.top }, style]}>
        {children}
      </View>
    </View>
  );
}

/** Pressable that springs down a little when touched. */
export function PressableScale({ children, onPress, onLongPress, style, scaleTo = 0.94, haptic, disabled, hitSlop, accessibilityLabel }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.(e);
      }}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[style, { transform: [{ scale }] }, disabled && { opacity: 0.4 }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

export function Artwork({ source, size, rounded = radius.md, style }) {
  return (
    <Image
      source={source}
      style={[{ width: size, height: size, borderRadius: rounded, backgroundColor: colors.bgAlt }, style]}
      resizeMode="cover"
      fadeDuration={150}
    />
  );
}

/** Three bouncing bars shown on the song that is currently playing. */
export function Equalizer({ playing, color = colors.accent, size = 16 }) {
  const bars = [useRef(new Animated.Value(0.4)).current, useRef(new Animated.Value(0.8)).current, useRef(new Animated.Value(0.6)).current];
  useEffect(() => {
    if (!playing) {
      bars.forEach((b) => Animated.timing(b, { toValue: 0.3, duration: 200, useNativeDriver: true }).start());
      return;
    }
    const loops = bars.map((b, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(b, { toValue: 1, duration: 300 + i * 90, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(b, { toValue: 0.25, duration: 300 + i * 70, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = Math.max(2, Math.round(size / 5));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: size, gap: w * 0.6 }}>
      {bars.map((b, i) => (
        <Animated.View
          key={i}
          style={{ width: w, height: size, borderRadius: w, backgroundColor: color, transform: [{ scaleY: b }], transformOrigin: 'bottom' }}
        />
      ))}
    </View>
  );
}

export function GradientButton({ icon, label, onPress, style }) {
  return (
    <PressableScale onPress={onPress} haptic style={style}>
      <LinearGradient colors={gradients.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradBtn}>
        {icon}
        {label ? <Text style={styles.gradBtnText}>{label}</Text> : null}
      </LinearGradient>
    </PressableScale>
  );
}

export function GhostButton({ icon, label, onPress, style }) {
  return (
    <PressableScale onPress={onPress} haptic style={[styles.ghostBtn, style]}>
      {icon}
      {label ? <Text style={styles.ghostBtnText}>{label}</Text> : null}
    </PressableScale>
  );
}

export function EmptyState({ icon, title, message, children }) {
  return (
    <View style={styles.empty}>
      {icon}
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMsg}>{message}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gradBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 20,
    borderRadius: 23,
  },
  gradBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 20,
    borderRadius: 23,
    backgroundColor: colors.surfaceStrong,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  ghostBtnText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 60, gap: 10 },
  emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center', marginTop: 8 },
  emptyMsg: { color: colors.textDim, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
