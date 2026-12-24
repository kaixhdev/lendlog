import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet } from "react-native";

const LAUNCH_ANIMATION = require("../assets/images/launch-animation.webp");
const ANIMATION_HOLD_MS = 2450;
const FADE_DURATION_MS = 320;
const ASSET_FALLBACK_MS = 400;
const HARD_TIMEOUT_MS = 3800;

interface AnimatedLaunchSplashProps {
  onReady: () => void;
  onFinish: () => void;
}

/**
 * Full-screen obsidian launch animation overlay playing the cropped animated
 * LendLog emblem once before smoothly fading into the app.
 */
export function AnimatedLaunchSplash({ onReady, onFinish }: AnimatedLaunchSplashProps) {
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;

  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const startedRef = useRef(false);
  const exitingRef = useRef(false);
  const reduceMotionRef = useRef(false);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const triggerExit = useCallback(() => {
    if (exitingRef.current || !mountedRef.current) return;
    exitingRef.current = true;
    const useNative = Platform.OS !== "web";
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: FADE_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.timing(scale, {
        toValue: 1.04,
        duration: FADE_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
    ]).start(() => {
      if (mountedRef.current) onFinish();
    });
  }, [onFinish, opacity, scale]);

  const startPlaybackWindow = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const waitMs = reduceMotionRef.current ? 150 : ANIMATION_HOLD_MS;
    scheduleTimer(triggerExit, waitMs);
  }, [scheduleTimer, triggerExit]);

  const markReady = useCallback(() => {
    if (!readyRef.current) {
      readyRef.current = true;
      onReady();
    }
    startPlaybackWindow();
  }, [onReady, startPlaybackWindow]);

  useEffect(() => {
    mountedRef.current = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!mountedRef.current) return;
        reduceMotionRef.current = enabled;
        if (enabled && startedRef.current && !exitingRef.current) {
          scheduleTimer(triggerExit, 150);
        }
      })
      .catch(() => {});

    scheduleTimer(markReady, ASSET_FALLBACK_MS);
    scheduleTimer(triggerExit, HARD_TIMEOUT_MS);

    return () => {
      mountedRef.current = false;
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
    };
  }, [markReady, scheduleTimer, triggerExit]);

  return (
    <Animated.View
      style={[styles.overlay, { opacity }]}
      accessibilityLabel="LendLog launching"
    >
      <StatusBar style="light" />
      <Animated.View style={[styles.cardWrap, { transform: [{ scale }] }]}>
        <Image
          source={LAUNCH_ANIMATION}
          style={styles.animation}
          contentFit="contain"
          autoplay
          cachePolicy="memory"
          onLoad={markReady}
          onError={markReady}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
    backgroundColor: "#0A0A0A",
    alignItems: "center",
    justifyContent: "center",
  },
  cardWrap: {
    width: 240,
    height: 240,
    alignItems: "center",
    justifyContent: "center",
  },
  animation: {
    width: 240,
    height: 240,
  },
});
