import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLaunchSplash } from "@/context/LaunchSplashContext";
import { EXISTING_LENDLOG_LOGO } from "@/lib/branding";

const LAUNCH_ANIMATION = require("../assets/images/launch-animation.webp");
const ANIMATION_PLAY_MS = 2250;
const HANDOFF_DURATION_MS = 560;
const REDUCE_MOTION_DURATION_MS = 200;
const ASSET_FALLBACK_MS = 400;
const HARD_TIMEOUT_MS = 4200;
const CARD_SIZE = 240;

interface AnimatedLaunchSplashProps {
  onReady: () => void;
  onFinish: () => void;
}

/**
 * Full-screen obsidian launch overlay that plays the cropped animated LendLog
 * emblem once, then smoothly moves and scales the brand into the top-left
 * onboarding/home header in one continuous transition.
 */
export function AnimatedLaunchSplash({ onReady, onFinish }: AnimatedLaunchSplashProps) {
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const { headerTarget } = useLaunchSplash();

  const handoff = useRef(new Animated.Value(0)).current;
  const overlayRef = useRef<View>(null);
  const overlayOriginRef = useRef({ x: 0, y: 0 });

  const [lockupSize, setLockupSize] = useState({ width: 120, height: 32 });
  const [flightDelta, setFlightDelta] = useState<{ dx: number; dy: number } | null>(null);

  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const startedRef = useRef(false);
  const exitingRef = useRef(false);
  const reduceMotionRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const headerTargetRef = useRef(headerTarget);
  headerTargetRef.current = headerTarget;
  const lockupSizeRef = useRef(lockupSize);
  lockupSizeRef.current = lockupSize;
  const winSizeRef = useRef({ w: winW, h: winH });
  winSizeRef.current = { w: winW, h: winH };
  const insetsTopRef = useRef(insets.top);
  insetsTopRef.current = insets.top;

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const computeFlightDelta = useCallback(() => {
    const { w, h } = winSizeRef.current;
    const ox = overlayOriginRef.current.x;
    const oy = overlayOriginRef.current.y;
    const target = headerTargetRef.current;
    if (target) {
      const targetCenterX = target.x - ox + target.width / 2;
      const targetCenterY = target.y - oy + target.height / 2;
      return { dx: targetCenterX - w / 2, dy: targetCenterY - h / 2 };
    }
    const fallbackLeft = 20;
    const fallbackTop = insetsTopRef.current + (Platform.OS === "web" ? 20 : 12);
    const lw = lockupSizeRef.current.width;
    const lh = lockupSizeRef.current.height;
    return {
      dx: fallbackLeft + lw / 2 - w / 2,
      dy: fallbackTop + lh / 2 - h / 2,
    };
  }, []);

  const triggerHandoff = useCallback(() => {
    if (exitingRef.current || !mountedRef.current) return;
    exitingRef.current = true;
    const delta = computeFlightDelta();
    setFlightDelta(delta);

    const useNative = Platform.OS !== "web";
    const duration = reduceMotionRef.current ? REDUCE_MOTION_DURATION_MS : HANDOFF_DURATION_MS;
    Animated.timing(handoff, {
      toValue: 1,
      duration,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: useNative,
    }).start(() => {
      if (mountedRef.current) onFinish();
    });
  }, [computeFlightDelta, handoff, onFinish]);

  const startPlaybackWindow = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const waitMs = reduceMotionRef.current ? 120 : ANIMATION_PLAY_MS;
    scheduleTimer(triggerHandoff, waitMs);
  }, [scheduleTimer, triggerHandoff]);

  const markReady = useCallback(() => {
    if (!readyRef.current) {
      readyRef.current = true;
      onReady();
    }
    startPlaybackWindow();
  }, [onReady, startPlaybackWindow]);

  const measureOverlay = useCallback(() => {
    overlayRef.current?.measureInWindow((ox, oy) => {
      if (Number.isFinite(ox) && Number.isFinite(oy)) {
        overlayOriginRef.current = { x: ox, y: oy };
      }
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!mountedRef.current) return;
        reduceMotionRef.current = enabled;
        if (enabled && startedRef.current && !exitingRef.current) {
          scheduleTimer(triggerHandoff, 120);
        }
      })
      .catch(() => {});

    scheduleTimer(markReady, ASSET_FALLBACK_MS);
    scheduleTimer(triggerHandoff, HARD_TIMEOUT_MS);

    return () => {
      mountedRef.current = false;
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
    };
  }, [markReady, scheduleTimer, triggerHandoff]);

  const delta = flightDelta ?? computeFlightDelta();

  const backdropOpacity = handoff.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [1, 0, 0],
  });

  const translateX = handoff.interpolate({
    inputRange: [0, 1],
    outputRange: [0, delta.dx],
  });

  const translateY = handoff.interpolate({
    inputRange: [0, 1],
    outputRange: [0, delta.dy],
  });

  const cardScale = handoff.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [1, 0.4, 0.16],
  });

  const cardOpacity = handoff.interpolate({
    inputRange: [0, 0.08, 0.36, 1],
    outputRange: [1, 1, 0, 0],
  });

  const lockupScale = handoff.interpolate({
    inputRange: [0, 1],
    outputRange: [1.45, 1],
  });

  const lockupOpacity = handoff.interpolate({
    inputRange: [0, 0.08, 0.34, 1],
    outputRange: [0, 0.25, 1, 1],
  });

  const showTargetLogo = headerTarget ? headerTarget.hasLogo !== false : true;
  const brandIconOpacity = showTargetLogo
    ? 1
    : handoff.interpolate({
        inputRange: [0, 0.55, 0.92, 1],
        outputRange: [1, 1, 0, 0],
      });

  return (
    <View
      ref={overlayRef}
      collapsable={false}
      onLayout={measureOverlay}
      pointerEvents="auto"
      style={styles.overlay}
      accessibilityLabel="LendLog launching"
    >
      <StatusBar style="light" />
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />

      <Animated.View
        style={[
          styles.centeredSlot,
          {
            opacity: cardOpacity,
            transform: [{ translateX }, { translateY }, { scale: cardScale }],
          },
        ]}
      >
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

      <Animated.View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setLockupSize((prev) =>
              Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
                ? prev
                : { width, height },
            );
          }
        }}
        style={[
          styles.centeredSlot,
          styles.brandLockup,
          {
            opacity: lockupOpacity,
            transform: [{ translateX }, { translateY }, { scale: lockupScale }],
          },
        ]}
      >
        <Animated.View style={{ opacity: brandIconOpacity }}>
          <Image source={EXISTING_LENDLOG_LOGO} style={styles.brandIcon} contentFit="cover" />
        </Animated.View>
        <Text style={[styles.brandText, { fontFamily: "Inter_700Bold" }]}>
          Lend<Text style={styles.brandAccent}>Log</Text>
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#0A0A0A",
  },
  centeredSlot: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  animation: {
    width: CARD_SIZE,
    height: CARD_SIZE,
  },
  brandLockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
  },
  brandText: {
    fontSize: 21,
    color: "#F4F4F4",
    letterSpacing: -0.3,
  },
  brandAccent: {
    color: "#00C853",
  },
});
