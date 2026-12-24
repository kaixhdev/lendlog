import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AnimatedLaunchSplash } from "@/components/AnimatedLaunchSplash";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LaunchSplashProvider, useLaunchSplash } from "@/context/LaunchSplashContext";
import { StorageProvider } from "@/context/StorageContext";
import { ThemeProvider, useThemeContext } from "@/context/ThemeContext";
import { useColors } from "@/hooks/useColors";

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 0, fade: false });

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

function RootLayoutShell({ fontsReady }: { fontsReady: boolean }) {
  const { theme } = useThemeContext();
  const c = useColors();
  const { setSplashActive } = useLaunchSplash();
  const [splashReady, setSplashReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  const rootBg = splashDone ? c.background : "#0A0A0A";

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
    const fallback = setTimeout(() => setSplashReady(true), 3400);
    return () => clearTimeout(fallback);
  }, [splashReady]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(rootBg).catch(() => {});
  }, [rootBg]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: rootBg }}>
      <StatusBar style={splashDone ? (theme === "dark" ? "light" : "dark") : "light"} />
      {fontsReady && (
        <KeyboardProvider>
          <RootLayoutNav />
        </KeyboardProvider>
      )}
      {!splashDone && (
        <AnimatedLaunchSplash
          fontsReady={fontsReady}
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
  const [fontTimeout, setFontTimeout] = useState(false);

  useEffect(() => {
    if (fontsLoaded || fontError) return;
    const timer = setTimeout(() => setFontTimeout(true), 2500);
    return () => clearTimeout(timer);
  }, [fontsLoaded, fontError]);

  const fontsReady = Boolean(fontsLoaded || fontError || fontTimeout);

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <ThemeProvider>
          <StorageProvider>
            <LaunchSplashProvider>
              <RootLayoutShell fontsReady={fontsReady} />
            </LaunchSplashProvider>
          </StorageProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
