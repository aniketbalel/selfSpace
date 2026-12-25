import 'react-native-url-polyfill/auto';
import '../global.css';
import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { LaunchSplash } from '../src/components/LaunchSplash';
import { LoginLockScreen } from '../src/components/LoginLockScreen';
import { ReminderBanner } from '../src/components/ReminderBanner';
import { ShareTargetModal } from '../src/components/ShareTargetModal';
import { TaskChatProvider, useTaskChat } from '../src/context/TaskChatContext';

SplashScreen.hideAsync().catch(() => {});

function AppShell() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    bootReady,
    splashDone,
    setSplashDone,
    unlocked,
    isLight,
    palette,
    toastMessage,
    pendingRouteProjectId,
    clearPendingRouteProjectId,
  } = useTaskChat();

  useEffect(() => {
    if (bootReady && unlocked && pendingRouteProjectId) {
      const target = pendingRouteProjectId;
      clearPendingRouteProjectId();
      router.push(`/chat/${target}` as any);
    }
  }, [bootReady, unlocked, pendingRouteProjectId, clearPendingRouteProjectId, router]);

  return (
    <View style={{ flex: 1, backgroundColor: palette.bgApp }}>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      {bootReady && unlocked ? (
        <>
          <Stack
            id={undefined}
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: palette.bgApp },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="chat/[id]" />
            <Stack.Screen name="smart/[view]" />
          </Stack>
          <ReminderBanner onOpenProject={(projectId) => router.push(`/chat/${projectId}` as any)} />
          <ShareTargetModal onOpenProject={(projectId) => router.push(`/chat/${projectId}` as any)} />
        </>
      ) : bootReady && !unlocked ? (
        <LoginLockScreen />
      ) : null}

      {toastMessage ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: Math.max(insets.bottom, 16) + 24,
            left: 24,
            right: 24,
            alignItems: 'center',
            zIndex: 80,
          }}
        >
          <View
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              borderColor: 'rgba(16,185,129,0.45)',
              borderWidth: 1,
            }}
            className="px-4 py-2.5 rounded-full"
          >
            <Text className="text-white text-xs font-semibold text-center">{toastMessage}</Text>
          </View>
        </View>
      ) : null}

      {!splashDone ? (
        <LaunchSplash ready={bootReady} onFinish={() => setSplashDone(true)} />
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <TaskChatProvider>
          <AppShell />
        </TaskChatProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
