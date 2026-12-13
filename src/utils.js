import AsyncStorage from '@react-native-async-storage/async-storage';

export function formatTime(seconds) {
  if (!seconds || !isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function titleFromFilename(name = '') {
  let base = decodeURIComponent(name.split('/').pop() || '');
  base = base.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  return base || 'Unknown';
}

export function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function loadJSON(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  return AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

export const KEYS = {
  playlists: 'lofi.playlists.v2',
  session: 'lofi.session.v2',
  settings: 'lofi.settings.v2',
  durations: 'lofi.durations.v2',
};
