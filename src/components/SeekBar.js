import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { usePlayer, useProgress } from '../player/PlayerProvider';
import { colors, gradients } from '../theme';
import { formatTime } from '../utils';

/**
 * Smooth progress.
 *
 * The player reports its position only every 500 ms. Instead of jumping to each report, we run
 * a linear native-driver animation from the reported position to the end of the song, so the bar
 * glides on the UI thread at 60/120 fps. Each new report only re-syncs when it drifts (seek,
 * buffering, pause), so the animation is not restarted every tick.
 */
export function useSmoothRatio() {
  const { playing } = usePlayer();
  const { position, duration } = useProgress();
  const ratio = useRef(new Animated.Value(0)).current;
  const anim = useRef(null);
  const started = useRef({ pos: 0, at: 0, running: false });
  const frozen = useRef(false);
  const holdUntil = useRef(0);

  const run = useCallback(
    (pos, dur, isPlaying) => {
      anim.current?.stop();
      ratio.setValue(dur > 0 ? Math.min(1, pos / dur) : 0);
      started.current = { pos, at: Date.now(), running: false };
      if (isPlaying && dur > 0 && pos < dur) {
        started.current.running = true;
        anim.current = Animated.timing(ratio, {
          toValue: 1,
          duration: (dur - pos) * 1000,
          easing: Easing.linear,
          useNativeDriver: true,
        });
        anim.current.start();
      }
    },
    [ratio]
  );

  useEffect(() => {
    if (frozen.current || Date.now() < holdUntil.current) return;
    const s = started.current;
    const expected = s.running ? s.pos + (Date.now() - s.at) / 1000 : s.pos;
    const inSync = s.running === playing && Math.abs(expected - position) < 0.6;
    if (!inSync) run(position, duration, playing);
  }, [position, duration, playing, run]);

  useEffect(() => () => anim.current?.stop(), []);

  /** Stop following the player (while the user drags). */
  const freeze = useCallback((r) => {
    frozen.current = true;
    anim.current?.stop();
    started.current.running = false;
    ratio.setValue(r);
  }, [ratio]);

  /** Follow the player again, starting from the seeked position. */
  const release = useCallback(
    (pos) => {
      frozen.current = false;
      holdUntil.current = Date.now() + 700; // ignore reports from before the seek landed
      run(pos, duration, playing);
    },
    [run, duration, playing]
  );

  return { ratio, position, duration, freeze, release };
}

const TRACK_H = 6;

/** Full-size seek bar for the Now Playing screen. */
export default function SeekBar() {
  const { seekTo } = usePlayer();
  const { ratio, position, duration, freeze, release } = useSmoothRatio();
  const [width, setWidth] = useState(0);
  const [scrub, setScrub] = useState(null); // seconds while dragging
  const active = useRef(new Animated.Value(0)).current;
  const trackX = useRef(0);
  const trackRef = useRef(null);
  const live = useRef({ width: 0, duration: 0 });
  live.current = { width, duration, position };

  const measure = () => trackRef.current?.measureInWindow((x) => (trackX.current = x));

  const toRatio = (pageX) => {
    const w = live.current.width || 1;
    return Math.max(0, Math.min(1, (pageX - trackX.current) / w));
  };

  const setActive = (v) =>
    Animated.spring(active, { toValue: v, useNativeDriver: true, speed: 30, bounciness: 4 }).start();

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        measure();
        const r = toRatio(e.nativeEvent.pageX);
        freezeRef.current(r);
        setScrub(r * live.current.duration);
        setActive(1);
        Haptics.selectionAsync().catch(() => {});
      },
      onPanResponderMove: (e) => {
        const r = toRatio(e.nativeEvent.pageX);
        ratio.setValue(r);
        setScrub(r * live.current.duration);
      },
      onPanResponderRelease: (e) => {
        const r = toRatio(e.nativeEvent.pageX);
        const seconds = r * live.current.duration;
        seekRef.current(seconds);
        releaseRef.current(seconds);
        setScrub(null);
        setActive(0);
      },
      onPanResponderTerminate: () => {
        releaseRef.current(live.current.position);
        setScrub(null);
        setActive(0);
      },
    })
  ).current;

  // PanResponder is created once, so it reads the latest callbacks through refs.
  const freezeRef = useRef(freeze);
  const releaseRef = useRef(release);
  const seekRef = useRef(seekTo);
  freezeRef.current = freeze;
  releaseRef.current = release;
  seekRef.current = seekTo;

  const fillX = width ? ratio.interpolate({ inputRange: [0, 1], outputRange: [-width, 0], extrapolate: 'clamp' }) : 0;
  const thumbX = width ? ratio.interpolate({ inputRange: [0, 1], outputRange: [0, width], extrapolate: 'clamp' }) : 0;
  const trackScale = active.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] });
  const thumbScale = active.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] });
  const shown = scrub ?? position;

  return (
    <View>
      <View style={styles.hit} {...pan.panHandlers}>
        <Animated.View
          ref={trackRef}
          onLayout={(e) => {
            setWidth(e.nativeEvent.layout.width);
            measure();
          }}
          style={[styles.track, { transform: [{ scaleY: trackScale }] }]}
        >
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: fillX }] }]}>
            <LinearGradient colors={gradients.accent} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.thumbWrap, { transform: [{ translateX: thumbX }] }]}>
          <Animated.View style={[styles.thumb, { transform: [{ scale: thumbScale }] }]} />
        </Animated.View>
      </View>
      <View style={styles.times}>
        <Text style={[styles.time, scrub != null && { color: colors.text }]}>{formatTime(shown)}</Text>
        <Text style={styles.time}>-{formatTime(Math.max(0, duration - shown))}</Text>
      </View>
    </View>
  );
}

/** Thin, non-interactive progress line (mini player). */
export function ProgressLine({ style }) {
  const { ratio } = useSmoothRatio();
  const [width, setWidth] = useState(0);
  const fillX = width ? ratio.interpolate({ inputRange: [0, 1], outputRange: [-width, 0], extrapolate: 'clamp' }) : 0;
  return (
    <View style={[styles.line, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.lineFill, { transform: [{ translateX: fillX }] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: 36, justifyContent: 'center' },
  track: {
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  thumbWrap: { position: 'absolute', left: -8, top: 10, width: 16, height: 16 },
  thumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#fff',
    shadowColor: colors.accent,
    shadowOpacity: 0.8,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  time: { color: colors.textDim, fontSize: 12, fontVariant: ['tabular-nums'], fontWeight: '600' },
  line: { height: 2, borderRadius: 1, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)' },
  lineFill: { backgroundColor: colors.accent },
});
