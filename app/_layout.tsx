import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AnimatedLaunchSplash } from "@/components/AnimatedLaunchSplash";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LaunchSplashProvider, useLaunchSplash } from "@/context/LaunchSplashContext";
import { StorageProvider } from "@/context/StorageContext";
import { ThemeProvider } from "@/context/ThemeContext";

SplashScreen.preventAutoHideAsync();

// Suppress fontfaceobserver timeout errors on web — fonts fall back to system fonts gracefully
if (Platform.OS === "web" && typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (event) => {
    if (
      event.reason?.message?.includes("timeout") ||
      event.reason?.message?.includes("FontFace")
    ) {
      event.preventDefault();
    }
  });
}

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, animation: "fade" }} />
    </Stack>
  );
}

function RootLayoutShell() {
  const { setSplashActive } = useLaunchSplash();
  const [splashReady, setSplashReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  const handleSplashReady = useCallback(() => setSplashReady(true), []);
  const handleSplashFinish = useCallback(() => {
    setSplashActive(false);
    setSplashDone(true);
  }, [setSplashActive]);

  useEffect(() => {
    if (splashReady) {
      SplashScreen.hideAsync().catch(() => {});
      return;
    }
    const fallback = setTimeout(() => setSplashReady(true), 400);
    return () => clearTimeout(fallback);
  }, [splashReady]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <RootLayoutNav />
      </KeyboardProvider>
      {!splashDone && (
        <AnimatedLaunchSplash
          onReady={handleSplashReady}
          onFinish={handleSplashFinish}
        />
      )}
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <ThemeProvider>
          <StorageProvider>
            <LaunchSplashProvider>
              <RootLayoutShell />
            </LaunchSplashProvider>
          </StorageProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
