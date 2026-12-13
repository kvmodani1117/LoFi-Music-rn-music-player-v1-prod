import React from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { DarkTheme, getFocusedRouteNameFromRoute, NavigationContainer } from '@react-navigation/native';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LibraryProvider } from './src/library/LibraryProvider';
import { PlayerProvider } from './src/player/PlayerProvider';
import { TrackActionsProvider } from './src/components/Sheets';
import TabBar from './src/components/TabBar';
import LibraryScreen from './src/screens/LibraryScreen';
import PlaylistsScreen from './src/screens/PlaylistsScreen';
import PlaylistDetailScreen from './src/screens/PlaylistDetailScreen';
import NowPlayingScreen from './src/screens/NowPlayingScreen';
import QueueScreen from './src/screens/QueueScreen';
import { colors } from './src/theme';

// Keep the splash up until the library has loaded, then fade into the app (no empty flash).
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 350 });

const Root = createNativeStackNavigator();
const Tabs = createMaterialTopTabNavigator(); // swipeable pages, our own bar at the bottom
const PlaylistStack = createNativeStackNavigator();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text },
};

const noHeader = { headerShown: false, contentStyle: { backgroundColor: colors.bg } };

function PlaylistsTab() {
  return (
    <PlaylistStack.Navigator screenOptions={noHeader}>
      <PlaylistStack.Screen name="PlaylistsHome" component={PlaylistsScreen} />
      <PlaylistStack.Screen name="PlaylistDetail" component={PlaylistDetailScreen} />
    </PlaylistStack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tabs.Navigator
      tabBar={(props) => <TabBar {...props} />}
      tabBarPosition="bottom"
      screenOptions={{ swipeEnabled: true, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="Library" component={LibraryScreen} />
      <Tabs.Screen
        name="Playlists"
        component={PlaylistsTab}
        // Inside a playlist, a sideways swipe should not jump back to the Library tab.
        options={({ route }) => ({
          swipeEnabled: (getFocusedRouteNameFromRoute(route) ?? 'PlaylistsHome') === 'PlaylistsHome',
        })}
      />
    </Tabs.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider style={{ backgroundColor: colors.bg }}>
      <LibraryProvider>
        <PlayerProvider>
          <TrackActionsProvider>
            <NavigationContainer theme={theme}>
              <StatusBar style="light" />
              <Root.Navigator screenOptions={noHeader}>
                <Root.Screen name="Main" component={MainTabs} />
                <Root.Screen
                  name="NowPlaying"
                  component={NowPlayingScreen}
                  options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: true }}
                />
                <Root.Screen
                  name="Queue"
                  component={QueueScreen}
                  options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: true }}
                />
              </Root.Navigator>
            </NavigationContainer>
          </TrackActionsProvider>
        </PlayerProvider>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}
