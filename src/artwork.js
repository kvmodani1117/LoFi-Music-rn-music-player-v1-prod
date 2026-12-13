// Bundled lofi artwork. Each track gets a stable image picked from its id,
// so the same song always shows the same cover.
const ART = [
  require('../assets/art/art1.jpg'), require('../assets/art/art2.jpg'), require('../assets/art/art3.jpg'),
  require('../assets/art/art4.jpg'), require('../assets/art/art5.jpg'), require('../assets/art/art6.jpg'),
  require('../assets/art/art7.jpg'), require('../assets/art/art8.jpg'), require('../assets/art/art9.jpg'),
  require('../assets/art/art10.jpg'), require('../assets/art/art11.jpg'), require('../assets/art/art12.jpg'),
  require('../assets/art/art13.jpg'), require('../assets/art/art14.jpg'), require('../assets/art/art15.jpg'),
  require('../assets/art/art16.jpg'), require('../assets/art/art17.jpg'), require('../assets/art/art18.jpg'),
  require('../assets/art/art19.jpg'), require('../assets/art/art20.jpg'), require('../assets/art/art21.jpg'),
  require('../assets/art/art22.jpg'), require('../assets/art/art23.jpg'), require('../assets/art/art24.jpg'),
  require('../assets/art/art25.jpg'), require('../assets/art/art26.jpg'), require('../assets/art/art27.jpg'),
  require('../assets/art/art28.jpg'), require('../assets/art/art29.jpg'), require('../assets/art/art30.jpg'),
  require('../assets/art/art31.jpg'), require('../assets/art/art32.jpg'), require('../assets/art/art33.jpg'),
  require('../assets/art/art34.jpg'), require('../assets/art/art35.jpg'), require('../assets/art/art36.jpg'),
  require('../assets/art/art37.jpg'), require('../assets/art/art38.jpg'), require('../assets/art/art39.jpg'),
  require('../assets/art/art40.jpg'), require('../assets/art/art41.jpg'), require('../assets/art/art42.jpg'),
  require('../assets/art/art43.jpg'),
];

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function artFor(id) {
  if (!id) return ART[0];
  return ART[hash(String(id)) % ART.length];
}

export function artForIndex(i) {
  return ART[Math.abs(i) % ART.length];
}

const fileUriCache = new Map();

/**
 * A real `file://` copy of the track's artwork, for native code that needs a URL
 * (lock screen / notification artwork, sharing).
 *
 * In Android release builds bundled images are drawable resources named like
 * `assets_art_art2`, and expo-asset marks them as already "downloaded" with that bare name.
 * Native code cannot open a bare name, so we ask expo-asset to copy it into the cache.
 */
export async function artworkFileUri(id) {
  const mod = artFor(id);
  if (fileUriCache.has(mod)) return fileUriCache.get(mod);
  const { Asset } = require('expo-asset');
  const asset = Asset.fromModule(mod);
  if (!asset.localUri || !asset.localUri.includes('://')) {
    asset.downloaded = false;
    asset.localUri = null;
  }
  await asset.downloadAsync();
  const uri = asset.localUri && asset.localUri.includes('://') ? asset.localUri : null;
  if (uri) fileUriCache.set(mod, uri);
  return uri;
}
