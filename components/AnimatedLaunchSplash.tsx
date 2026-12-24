import { LinearGradient } from "expo-linear-gradient";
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
import Svg, { Path } from "react-native-svg";

import { LENDLOG_BRAND_GREEN, LENDLOG_PATHS, LendLogBrandLockup } from "@/components/BrandLogo";
import { useLaunchSplash } from "@/context/LaunchSplashContext";
import { useColors } from "@/hooks/useColors";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const CARD_SIZE = 216;
const WHITE_L_LEN = 108;
const GREEN_L_LEN = 76;
const HARD_TIMEOUT_MS = 3400;

interface AnimatedLaunchSplashProps {
  fontsReady?: boolean;
  onReady: () => void;
  onFinish: () => void;
}

/**
 * Resolution-independent 60fps vector launch animation recreating the LendLog
 * light-trail stroke draw, staggered ledger bars, diagonal glossy sheen, brief
 * final splash hold, and seamless continuous glide into the Home/Onboarding header.
 */
export function AnimatedLaunchSplash({
  fontsReady = true,
  onReady,
  onFinish,
}: AnimatedLaunchSplashProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const { headerTarget } = useLaunchSplash();

  const overlayRef = useRef<View>(null);
  const overlayOriginRef = useRef({ x: 0, y: 0 });
  const [lockupSize, setLockupSize] = useState({ width: 132, height: 30 });
  const [flightDelta, setFlightDelta] = useState<{ dx: number; dy: number } | null>(null);

  // Stroke draw values (JS-driven only on native during 0..680ms)
  const whiteDash = useRef(new Animated.Value(Platform.OS === "web" ? 0 : WHITE_L_LEN)).current;
  const greenDash = useRef(new Animated.Value(Platform.OS === "web" ? 0 : GREEN_L_LEN)).current;

  // GPU native-driver values for fills, glow, bars, sheen, wordmark, and handoff
  const whiteFillOp = useRef(new Animated.Value(Platform.OS === "web" ? 1 : 0)).current;
  const whiteGlowOp = useRef(new Animated.Value(0)).current;
  const greenFillOp = useRef(new Animated.Value(Platform.OS === "web" ? 1 : 0)).current;
  const auraOp = useRef(new Animated.Value(0.15)).current;
  const barAnims = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;
  const cardWordOpacity = useRef(new Animated.Value(0)).current;
  const cardWordSlide = useRef(new Animated.Value(8)).current;
  const sheenProgress = useRef(new Animated.Value(0)).current;
  const handoff = useRef(new Animated.Value(0)).current;

  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const handoffStartedRef = useRef(false);
  const finishedRef = useRef(false);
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

  const safeFinish = useCallback(() => {
    if (finishedRef.current || !mountedRef.current) return;
    finishedRef.current = true;
    onFinish();
  }, [onFinish]);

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
    const fallbackLeft = 16;
    const fallbackTop = insetsTopRef.current + (Platform.OS === "web" ? 67 : 10);
    const lw = lockupSizeRef.current.width;
    const lh = lockupSizeRef.current.height;
    return {
      dx: fallbackLeft + lw / 2 - w / 2,
      dy: fallbackTop + lh / 2 - h / 2,
    };
  }, []);

  const runHandoff = useCallback(
    (fast = false) => {
      if (handoffStartedRef.current || !mountedRef.current) return;
      handoffStartedRef.current = true;
      setFlightDelta(computeFlightDelta());

      const useNative = Platform.OS !== "web";
      Animated.timing(handoff, {
        toValue: 1,
        duration: fast ? 200 : 540,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: useNative,
      }).start(safeFinish);
    },
    [computeFlightDelta, handoff, safeFinish],
  );

  const measureOverlay = useCallback(() => {
    if (!readyRef.current) {
      readyRef.current = true;
      onReady();
    }
    overlayRef.current?.measureInWindow((ox, oy) => {
      if (Number.isFinite(ox) && Number.isFinite(oy)) {
        overlayOriginRef.current = { x: ox, y: oy };
      }
    });
  }, [onReady]);

  useEffect(() => {
    mountedRef.current = true;
    if (!readyRef.current) {
      readyRef.current = true;
      onReady();
    }

    const useNative = Platform.OS !== "web";

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!mountedRef.current) return;
        reduceMotionRef.current = enabled;
        if (enabled) {
          whiteDash.setValue(0);
          greenDash.setValue(0);
          whiteFillOp.setValue(1);
          greenFillOp.setValue(1);
          barAnims.forEach((b) => b.setValue(1));
          cardWordOpacity.setValue(1);
          cardWordSlide.setValue(0);
          scheduleTimer(() => runHandoff(true), 120);
        }
      })
      .catch(() => {});

    // Beat 1: Crisp vector stroke light-trail draw (0ms -> 760ms)
    if (Platform.OS !== "web") {
      Animated.parallel([
        Animated.timing(whiteDash, {
          toValue: 0,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.sequence([
          Animated.delay(140),
          Animated.timing(greenDash, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
      ]).start();
    }

    Animated.parallel([
      // White glow flare fades cleanly into solid white L
      Animated.sequence([
        Animated.timing(whiteGlowOp, { toValue: 0.9, duration: 180, useNativeDriver: useNative }),
        Animated.delay(140),
        Animated.timing(whiteGlowOp, { toValue: 0, duration: 240, useNativeDriver: useNative }),
      ]),
      Animated.sequence([
        Animated.delay(240),
        Animated.timing(whiteFillOp, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.quad),
          useNativeDriver: useNative,
        }),
      ]),
      // Green L fill + soft emerald card aura bloom
      Animated.sequence([
        Animated.delay(340),
        Animated.parallel([
          Animated.timing(greenFillOp, {
            toValue: 1,
            duration: 240,
            easing: Easing.out(Easing.quad),
            useNativeDriver: useNative,
          }),
          Animated.timing(auraOp, {
            toValue: 0.9,
            duration: 380,
            easing: Easing.out(Easing.quad),
            useNativeDriver: useNative,
          }),
        ]),
      ]),
      // 3 ledger bars stagger cleanly inside green L
      ...barAnims.map((bar, idx) =>
        Animated.sequence([
          Animated.delay(410 + idx * 75),
          Animated.timing(bar, {
            toValue: 1,
            duration: 210,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: useNative,
          }),
        ]),
      ),
      // Beat 2: Wordmark reveal + diagonal glossy sheen (620ms -> 1240ms)
      Animated.sequence([
        Animated.delay(600),
        Animated.parallel([
          Animated.timing(cardWordOpacity, {
            toValue: 1,
            duration: 300,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
          Animated.timing(cardWordSlide, {
            toValue: 0,
            duration: 320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(720),
        Animated.timing(sheenProgress, {
          toValue: 1,
          duration: 540,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: useNative,
        }),
      ]),
    ]).start();

    // Beat 3 -> 4: Brief final splash hold (~320ms), then continuous glide to header
    scheduleTimer(() => runHandoff(false), 1560);
    scheduleTimer(() => runHandoff(true), HARD_TIMEOUT_MS);

    return () => {
      mountedRef.current = false;
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
    };
  }, [
    auraOp,
    barAnims,
    cardWordOpacity,
    cardWordSlide,
    greenDash,
    greenFillOp,
    onReady,
    runHandoff,
    scheduleTimer,
    sheenProgress,
    whiteDash,
    whiteFillOp,
    whiteGlowOp,
  ]);

  const delta = flightDelta ?? computeFlightDelta();

  const backdropOpacity = handoff.interpolate({
    inputRange: [0, 0.24, 0.88, 1],
    outputRange: [1, 1, 0, 0],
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
    outputRange: [1, 0.36, 0.14],
  });

  const cardOpacity = handoff.interpolate({
    inputRange: [0, 0.1, 0.38, 1],
    outputRange: [1, 1, 0, 0],
  });

  const lockupScale = handoff.interpolate({
    inputRange: [0, 1],
    outputRange: [1.3, 1],
  });

  const lockupOpacity = handoff.interpolate({
    inputRange: [0, 0.12, 0.42, 1],
    outputRange: [0, 0.25, 1, 1],
  });

  const sheenTranslate = sheenProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-CARD_SIZE * 1.3, CARD_SIZE * 1.3],
  });

  // In light theme, cross-fade final lockup color cleanly as dark backdrop clears
  const isLightMode = c.background !== "#0A0A0A";
  const lightTextOp = isLightMode
    ? handoff.interpolate({ inputRange: [0, 0.35, 0.78, 1], outputRange: [0, 0, 1, 1] })
    : 0;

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

      {/* Center Emblem Card Stage */}
      <Animated.View
        style={[
          styles.centeredSlot,
          {
            opacity: cardOpacity,
            transform: [{ translateX }, { translateY }, { scale: cardScale }],
          },
        ]}
      >
        <Animated.View style={[styles.emeraldAura, { opacity: auraOp }]} />

        <LinearGradient
          colors={["#191D1A", "#101211", "#0C0E0D"]}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={styles.cardSurface}
        >
          <View style={styles.emblemBox}>
            <Svg width={128} height={128} viewBox="0 0 100 100">
              {/* Outer white L light-trail glow + solid vector fill */}
              {Platform.OS !== "web" && (
                <AnimatedPath
                  d={LENDLOG_PATHS.whiteLStroke}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={11}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={`${WHITE_L_LEN} ${WHITE_L_LEN}`}
                  strokeDashoffset={whiteDash}
                  opacity={whiteGlowOp}
                />
              )}
              <AnimatedPath
                d={LENDLOG_PATHS.whiteLFill}
                fill="#FFFFFF"
                opacity={whiteFillOp}
              />

              {/* Inner emerald L light-trail + solid vector fill */}
              {Platform.OS !== "web" && (
                <AnimatedPath
                  d={LENDLOG_PATHS.greenLStroke}
                  fill="none"
                  stroke={LENDLOG_BRAND_GREEN}
                  strokeWidth={9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={`${GREEN_L_LEN} ${GREEN_L_LEN}`}
                  strokeDashoffset={greenDash}
                  opacity={auraOp}
                />
              )}
              <AnimatedPath
                d={LENDLOG_PATHS.greenLFill}
                fill={LENDLOG_BRAND_GREEN}
                opacity={greenFillOp}
              />

              {/* Stepped ledger bars */}
              {LENDLOG_PATHS.bars.map((bar, idx) => (
                <AnimatedPath
                  key={idx}
                  d={`M ${bar.x + bar.rx} ${bar.y} h ${bar.width - 2 * bar.rx} a ${bar.rx} ${bar.rx} 0 0 1 0 ${bar.height} h -${bar.width - 2 * bar.rx} a ${bar.rx} ${bar.rx} 0 0 1 0 -${bar.height} Z`}
                  fill={LENDLOG_BRAND_GREEN}
                  opacity={barAnims[idx]}
                />
              ))}
            </Svg>
          </View>

          <Animated.View
            style={{
              opacity: cardWordOpacity,
              transform: [{ translateY: cardWordSlide }],
            }}
          >
            <Text
              style={[
                styles.cardWordmark,
                fontsReady ? { fontFamily: "Inter_700Bold" } : { fontWeight: "700" },
              ]}
            >
              Lend<Text style={{ color: LENDLOG_BRAND_GREEN }}>Log</Text>
            </Text>
          </Animated.View>

          {/* Glossy diagonal sheen sweep */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sheenWrap,
              {
                transform: [{ translateX: sheenTranslate }, { rotate: "-28deg" }],
              },
            ]}
          >
            <LinearGradient
              colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.14)", "rgba(255,255,255,0)"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.sheenGrad}
            />
          </Animated.View>
        </LinearGradient>
      </Animated.View>

      {/* Landing Header Lockup (pixel-identical to Home/Onboarding top-left header) */}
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
          {
            opacity: lockupOpacity,
            transform: [{ translateX }, { translateY }, { scale: lockupScale }],
          },
        ]}
      >
        <LendLogBrandLockup
          textColor="#F4F4F4"
          accentColor={LENDLOG_BRAND_GREEN}
          fontSize={23}
          iconSize={30}
          fontsReady={fontsReady}
        />
        {isLightMode && (
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: lightTextOp }]}>
            <LendLogBrandLockup
              textColor={c.text}
              accentColor={c.primary}
              fontSize={23}
              iconSize={30}
              fontsReady={fontsReady}
            />
          </Animated.View>
        )}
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
  emeraldAura: {
    position: "absolute",
    width: CARD_SIZE + 28,
    height: CARD_SIZE + 28,
    borderRadius: 62,
    backgroundColor: "rgba(0, 200, 83, 0.08)",
    shadowColor: "#00C853",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 28,
  },
  cardSurface: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    borderRadius: 48,
    borderWidth: 1,
    borderColor: "#262C28",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 18,
    overflow: "hidden",
  },
  emblemBox: {
    marginBottom: 4,
  },
  cardWordmark: {
    fontSize: 23,
    color: "#F4F4F4",
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  sheenWrap: {
    position: "absolute",
    top: -CARD_SIZE * 0.4,
    bottom: -CARD_SIZE * 0.4,
    width: 90,
  },
  sheenGrad: {
    flex: 1,
  },
});
