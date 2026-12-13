import { Alert } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import Share from 'react-native-share';
import { artworkFileUri } from '../artwork';

/**
 * Sharing a song with its lofi artwork.
 *
 *  - MP3 files get a fresh ID3v2.3 tag (title, artist, album "Lofi Music", cover = the song's lofi
 *    artwork). Apps that read tags (Telegram, many music players) then show our cover.
 *  - WhatsApp / Discord ignore covers in audio bubbles, so the artwork image is sent too, with a
 *    caption, followed by the audio.
 * Only copies in the cache folder are changed; the original song file is never touched.
 */

const MAX_TAG_BYTES = 60 * 1024 * 1024; // don't load huge files (long mixes) into memory

function shareDir() {
  const dir = new Directory(Paths.cache, 'share');
  if (dir.exists) dir.delete(); // keep only the latest share
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function safeName(title) {
  return (title || 'song').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'song';
}

// ---- tiny ID3v2 reader/writer ---------------------------------------------------------------

const syncsafe = (b, o) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);

function existingTagSize(bytes) {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return 0; // "ID3"
  const footer = bytes[5] & 0x10 ? 10 : 0;
  return 10 + syncsafe(bytes, 6) + footer;
}

function decodeText(frame) {
  const enc = frame[0];
  const body = frame.subarray(1);
  try {
    if (enc === 0) return String.fromCharCode(...body).replace(/\0+$/, '');
    if (enc === 3) return new TextDecoder('utf-8').decode(body).replace(/\0+$/, '');
    // UTF-16 with or without BOM
    let le = enc === 1;
    let start = 0;
    if (body[0] === 0xff && body[1] === 0xfe) { le = true; start = 2; }
    else if (body[0] === 0xfe && body[1] === 0xff) { le = false; start = 2; }
    let s = '';
    for (let i = start; i + 1 < body.length; i += 2) {
      const c = le ? body[i] | (body[i + 1] << 8) : (body[i] << 8) | body[i + 1];
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  } catch {
    return '';
  }
}

/** Reads the original artist (TPE1) so we don't overwrite who sang the song. */
function readArtist(bytes, tagSize) {
  if (!tagSize) return '';
  const version = bytes[3];
  let o = 10;
  while (o + 10 < tagSize) {
    const id = String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const size = version === 4 ? syncsafe(bytes, o + 4) : (bytes[o + 4] << 24) | (bytes[o + 5] << 16) | (bytes[o + 6] << 8) | bytes[o + 7];
    if (size <= 0 || o + 10 + size > tagSize) break;
    if (id === 'TPE1') return decodeText(bytes.subarray(o + 10, o + 10 + size)).trim();
    o += 10 + size;
  }
  return '';
}

function utf16Text(str) {
  // encoding 1 = UTF-16 with BOM (handles Hindi and emoji)
  const out = [1, 0xff, 0xfe];
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    out.push(c & 0xff, c >> 8);
  }
  out.push(0, 0);
  return Uint8Array.from(out);
}

function frame(id, body) {
  const f = new Uint8Array(10 + body.length);
  for (let i = 0; i < 4; i++) f[i] = id.charCodeAt(i);
  const n = body.length;
  f[4] = (n >>> 24) & 0xff; f[5] = (n >>> 16) & 0xff; f[6] = (n >>> 8) & 0xff; f[7] = n & 0xff;
  f.set(body, 10);
  return f;
}

function apicBody(jpeg) {
  const head = [0]; // latin1 text encoding for the mime/description
  for (const ch of 'image/jpeg') head.push(ch.charCodeAt(0));
  head.push(0, 3, 0); // mime terminator, picture type 3 = front cover, empty description
  const b = new Uint8Array(head.length + jpeg.length);
  b.set(head, 0);
  b.set(jpeg, head.length);
  return b;
}

function buildTag({ title, artist, album, cover }) {
  const frames = [
    frame('TIT2', utf16Text(title)),
    frame('TPE1', utf16Text(artist)),
    frame('TALB', utf16Text(album)),
    frame('APIC', apicBody(cover)),
  ];
  const size = frames.reduce((s, f) => s + f.length, 0);
  const tag = new Uint8Array(10 + size);
  tag.set([0x49, 0x44, 0x33, 3, 0, 0], 0); // "ID3" v2.3, no flags
  tag[6] = (size >> 21) & 0x7f; tag[7] = (size >> 14) & 0x7f; tag[8] = (size >> 7) & 0x7f; tag[9] = size & 0x7f;
  let o = 10;
  for (const f of frames) { tag.set(f, o); o += f.length; }
  return tag;
}

// ---- public ---------------------------------------------------------------------------------

async function artworkFile(track, dir) {
  const uri = await artworkFileUri(track.id);
  if (!uri) throw new Error('Artwork not available');
  const src = new File(uri);
  const out = new File(dir, `${safeName(track.title)} - Lofi Music.jpg`);
  await src.copy(out);
  return out;
}

async function taggedAudioFile(track, dir, cover) {
  const src = new File(track.uri);
  const isMp3 = /\.mp3$/i.test(src.name);
  const out = new File(dir, isMp3 ? `${safeName(track.title)}.mp3` : src.name);
  if (!isMp3 || !cover || (src.size ?? 0) > MAX_TAG_BYTES) {
    await src.copy(out); // other formats, or no cover: share as they are
    return out;
  }
  const bytes = await src.bytes();
  const old = Math.min(existingTagSize(bytes), bytes.length);
  const artist = readArtist(bytes, old) || 'Unknown artist';
  const tag = buildTag({ title: track.title, artist, album: 'Lofi Music', cover });
  const audio = bytes.subarray(old);
  const result = new Uint8Array(tag.length + audio.length);
  result.set(tag, 0);
  result.set(audio, tag.length);
  out.create();
  await out.write(result);
  return out;
}

const isCancel = (e) => String(e?.message || e).toLowerCase().includes('cancel');
const why = (e) => e?.message ?? String(e);

/**
 * Each step falls back instead of failing the whole share: no artwork → audio only,
 * tagging fails → plain copy, share library fails → the system share sheet with the original file.
 * Failures are logged so they show up in `adb logcat` (ReactNativeJS).
 *
 * @param {'card' | 'audio'} mode card = artwork image + caption + audio, audio = tagged audio only
 */
export async function shareTrack(track, mode = 'card') {
  let dir = null;
  let art = null;
  let cover = null;
  let audio = null;
  try {
    dir = shareDir();
  } catch (e) {
    console.warn('share: cache folder', why(e));
  }
  if (dir) {
    try {
      art = await artworkFile(track, dir);
      cover = await art.bytes();
    } catch (e) {
      art = null;
      console.warn('share: artwork', why(e));
    }
    try {
      audio = await taggedAudioFile(track, dir, cover);
    } catch (e) {
      console.warn('share: tagging', why(e));
      try {
        audio = await taggedAudioFile(track, dir, null);
      } catch (e2) {
        console.warn('share: copy', why(e2));
      }
    }
  }

  if (audio) {
    const caption = `🎧 ${track.title}\nShared from Lofi Music`;
    try {
      await Share.open(
        mode === 'card' && art
          ? { urls: [art.uri, audio.uri], message: caption, title: track.title, failOnCancel: false }
          : { url: audio.uri, type: 'audio/*', title: track.title, failOnCancel: false }
      );
      return;
    } catch (e) {
      if (isCancel(e)) return;
      console.warn('share: open', why(e));
    }
  }

  // Last resort: share the original song file through the system share sheet.
  try {
    const Sharing = require('expo-sharing');
    await Sharing.shareAsync(track.uri, { dialogTitle: track.title });
  } catch (e) {
    if (isCancel(e)) return;
    console.warn('share: fallback', why(e));
    Alert.alert('Could not share', why(e));
  }
}
