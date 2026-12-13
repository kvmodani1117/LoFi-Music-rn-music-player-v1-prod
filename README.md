# Lofi Music

A small offline music player (Expo SDK 58, React Native 0.88, new architecture).

- Plays songs stored on the phone, keeps playing in the background.
- Lock screen / Control Center / Android media notification controls: play, pause, next, previous, seek.
- Playlists, Favourites, search, shuffle, repeat (all / one / off). Remembers the last song and position.

## Where songs come from

| Platform | Source |
|---|---|
| Android | All audio on the phone (asks for "Music and audio" permission) + songs imported with the **+** button |
| iOS | Apple does not let apps read the Music app library as plain files. Add songs with the **+** button (Files app, iCloud Drive, Downloads), or drag them into **Files → On My iPhone → Lofi Music** (or Finder on a Mac). Pull down on the Library to rescan. |

## Run in development

Background audio and lock screen controls need a development build (Expo Go is not enough).

```bash
npm install
npx eas-cli build --profile development --platform ios     # or android
npm start                                                   # then open the dev build on the phone
```

## Install on your own iPhone (no App Store)

Apple only installs apps signed with a developer certificate. From Windows, EAS Build signs and builds in the cloud.

1. Join the Apple Developer Program (USD 99 / year). A free Apple ID cannot make installable builds through EAS.
2. `npm i -g eas-cli && eas login && eas init`
3. Register the iPhone: `eas device:create` → open the link on the iPhone → install the profile.
4. Build: `eas build --profile preview --platform ios`
5. Open the build link from the EAS page on the iPhone → Install.
6. iOS 16+: Settings → Privacy & Security → Developer Mode → On (one-time).

## Share with friends

| Who | Easiest way |
|---|---|
| Android | `eas build --profile preview --platform android` → send the `.apk` link. They allow "Install unknown apps" once. |
| iPhone (a few people) | Ask each friend to open the link from `eas device:create`, then run `eas build --profile preview --platform ios` again and send the install link. Up to 100 iPhones per year. |
| iPhone (many people) | `eas build --profile production --platform ios` then `eas submit -p ios` → TestFlight → turn on a public link. Friends install TestFlight and tap the link. No device registration; each build lasts 90 days. This does not publish to the App Store. |
