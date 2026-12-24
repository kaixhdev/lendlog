import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";

import { LENDLOG_BRAND_GREEN, LENDLOG_PATHS, LendLogBrandLockup } from "@/components/BrandLogo";
import { useLaunchSplash } from "@/context/LaunchSplashContext";
import { useColors } from "@/hooks/useColors";

const CARD_SIZE = 216;
const EMBLEM_SIZE = 128;
const SVG_SCALE = EMBLEM_SIZE / 100;
// Match Android 12+ native splash tile (~155.5dp / 216dp) so entry has zero size jump
const NATIVE_ENTRY_SCALE = 0.72;
const HARD_TIMEOUT_MS = 3400;

interface AnimatedLaunchSplashProps {
  fontsReady?: boolean;
  onReady: () => void;
  onFinish: () => void;
}

interface ClipWipeLayerProps {
  progress: Animated.Value;
  axis: "x" | "y";
  from: number;
  to: number;
  children: React.ReactNode;
}

function ClipWipeLayer({ progress, axis, from, to, children }: ClipWipeLayerProps) {
  const maskOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const innerOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [-from, -to] });
  const wipeOpacity = progress.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 1] });
  const maskTransform = axis === "y" ? [{ translateY: maskOffset }] : [{ translateX: maskOffset }];
  const innerTransform = axis === "y" ? [{ translateY: innerOffset }] : [{ translateX: innerOffset }];

  return (
    <View style={styles.wipeLayer} pointerEvents="none">
      <Animated.View style={[styles.wipeLayer, { opacity: wipeOpacity, transform: maskTransform }]}>
        <Animated.View style={[styles.wipeLayer, { transform: innerTransform }]}>
          {children}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * Pure 60fps native-driver vector launch animation: matches the native splash tile
 * at 0.72x scale, reveals the LendLog emblem via clip-wipes, and settles cleanly
 * into the Home/Onboarding header before the backdrop fades out.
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
  const overlaySizeRef = useRef({ width: 0, height: 0 });
  const overlayOriginRef = useRef({ x: 0, y: 0 });
  const [overlayLaidOut, setOverlayLaidOut] = useState(false);
  const [lockupSize, setLockupSize] = useState({ width: 132, height: 30 });
  const [flightDelta, setFlightDelta] = useState<{ dx: number; dy: number } | null>(null);

  const cardEntryScale = useRef(new Animated.Value(NATIVE_ENTRY_SCALE)).current;
  const whiteWipe = useRef(new Animated.Value(0)).current;
  const greenWipe = useRef(new Animated.Value(0)).current;
  const emblemScale = useRef(new Animated.Value(0.94)).current;
  const auraOp = useRef(new Animated.Value(0)).current;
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
  const timelineStartedRef = useRef(false);
  const timelineDoneRef = useRef(false);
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

  const markReady = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    onReady();
  }, [onReady]);

  const computeFlightDelta = useCallback(() => {
    const w = overlaySizeRef.current.width > 0 ? overlaySizeRef.current.width : winSizeRef.current.w;
    const h = overlaySizeRef.current.height > 0 ? overlaySizeRef.current.height : winSizeRef.current.h;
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

  const tryStartHandoff = useCallback(
    (fast: boolean) => {
      if (!timelineDoneRef.current || !headerTargetRef.current || handoffStartedRef.current) return;
      runHandoff(fast);
    },
    [runHandoff],
  );

  const snapRevealImmediate = useCallback(() => {
    cardEntryScale.setValue(1);
    whiteWipe.setValue(1);
    greenWipe.setValue(1);
    emblemScale.setValue(1);
    auraOp.setValue(0.9);
    barAnims.forEach((b) => b.setValue(1));
    cardWordOpacity.setValue(1);
    cardWordSlide.setValue(0);
    sheenProgress.setValue(1);
  }, [
    auraOp,
    barAnims,
    cardEntryScale,
    cardWordOpacity,
    cardWordSlide,
    emblemScale,
    greenWipe,
    sheenProgress,
    whiteWipe,
  ]);

  const handleOverlayLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      overlaySizeRef.current = { width, height };
      setOverlayLaidOut(true);
    }
    overlayRef.current?.measureInWindow((ox, oy) => {
      if (Number.isFinite(ox) && Number.isFinite(oy)) {
        overlayOriginRef.current = { x: ox, y: oy };
      }
    });
  }, []);

  // Mount lifecycle: ReduceMotion detection + hard safety timeout
  useEffect(() => {
    mountedRef.current = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!mountedRef.current) return;
        reduceMotionRef.current = enabled;
        if (enabled && timelineStartedRef.current && !handoffStartedRef.current) {
          snapRevealImmediate();
          scheduleTimer(() => {
            timelineDoneRef.current = true;
            tryStartHandoff(true);
          }, 120);
        }
      })
      .catch(() => {});

    scheduleTimer(() => {
      markReady();
      runHandoff(true);
    }, HARD_TIMEOUT_MS);

    return () => {
      mountedRef.current = false;
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
    };
  }, [markReady, runHandoff, scheduleTimer, snapRevealImmediate, tryStartHandoff]);

  // Start reveal timeline + hide native splash only once fonts & overlay layout are ready
  useEffect(() => {
    if (!fontsReady || !overlayLaidOut || timelineStartedRef.current) return;
    timelineStartedRef.current = true;
    markReady();

    if (reduceMotionRef.current) {
      snapRevealImmediate();
      scheduleTimer(() => {
        timelineDoneRef.current = true;
        tryStartHandoff(true);
      }, 120);
      return;
    }

    const useNative = Platform.OS !== "web";
    Animated.parallel([
      // Seamless scale-up from native Android splash tile (~155.5dp) to 216dp card
      Animated.timing(cardEntryScale, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.sequence([
        Animated.delay(20),
        Animated.timing(whiteWipe, {
          toValue: 1,
          duration: 440,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: useNative,
        }),
      ]),
      Animated.sequence([
        Animated.delay(170),
        Animated.parallel([
          Animated.timing(greenWipe, {
            toValue: 1,
            duration: 400,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
          Animated.timing(auraOp, {
            toValue: 0.9,
            duration: 420,
            easing: Easing.out(Easing.quad),
            useNativeDriver: useNative,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(80),
        Animated.timing(emblemScale, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: useNative,
        }),
      ]),
      ...barAnims.map((bar, idx) =>
        Animated.sequence([
          Animated.delay(420 + idx * 75),
          Animated.timing(bar, {
            toValue: 1,
            duration: 200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
        ]),
      ),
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

    scheduleTimer(() => {
      timelineDoneRef.current = true;
      tryStartHandoff(false);
    }, 1560);
  }, [
    auraOp,
    barAnims,
    cardEntryScale,
    cardWordOpacity,
    cardWordSlide,
    emblemScale,
    fontsReady,
    greenWipe,
    markReady,
    overlayLaidOut,
    scheduleTimer,
    sheenProgress,
    snapRevealImmediate,
    tryStartHandoff,
    whiteWipe,
  ]);

  // Trigger handoff as soon as headerTarget registers once timeline hold completes
  useEffect(() => {
    if (headerTarget) {
      tryStartHandoff(reduceMotionRef.current);
    }
  }, [headerTarget, tryStartHandoff]);

  const delta = flightDelta ?? computeFlightDelta();

  const backdropOpacity = handoff.interpolate({
    inputRange: [0, 0.58, 0.98, 1],
    outputRange: [1, 1, 0, 0],
  });

  const translateX = handoff.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [0, delta.dx, delta.dx],
  });

  const translateY = handoff.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [0, delta.dy, delta.dy],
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
    inputRange: [0, 0.72, 1],
    outputRange: [1.3, 1, 1],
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
    ? handoff.interpolate({ inputRange: [0, 0.58, 0.92, 1], outputRange: [0, 0, 1, 1] })
    : 0;

  return (
    <View
      ref={overlayRef}
      collapsable={false}
      onLayout={handleOverlayLayout}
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
        <Animated.View style={[styles.cardEntryWrap, { transform: [{ scale: cardEntryScale }] }]}>
          <Animated.View style={[styles.emeraldAura, { opacity: auraOp }]} />

          <LinearGradient
            colors={["#191D1A", "#101211", "#0C0E0D"]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={styles.cardSurface}
          >
            <Animated.View style={[styles.emblemBox, { transform: [{ scale: emblemScale }] }]}>
              <ClipWipeLayer progress={whiteWipe} axis="y" from={-112} to={0}>
                <Svg width={EMBLEM_SIZE} height={EMBLEM_SIZE} viewBox="0 0 100 100">
                  <Path d={LENDLOG_PATHS.whiteLFill} fill="#FFFFFF" />
                </Svg>
              </ClipWipeLayer>

              <ClipWipeLayer progress={greenWipe} axis="y" from={-112} to={0}>
                <Svg width={EMBLEM_SIZE} height={EMBLEM_SIZE} viewBox="0 0 100 100">
                  <Path d={LENDLOG_PATHS.greenLFill} fill={LENDLOG_BRAND_GREEN} />
                </Svg>
              </ClipWipeLayer>

              {LENDLOG_PATHS.bars.map((bar, idx) => {
                const startTx = Math.floor(bar.x * SVG_SCALE - 2) - EMBLEM_SIZE;
                return (
                  <ClipWipeLayer key={idx} progress={barAnims[idx]} axis="x" from={startTx} to={0}>
                    <Svg width={EMBLEM_SIZE} height={EMBLEM_SIZE} viewBox="0 0 100 100">
                      <Rect
                        x={bar.x}
                        y={bar.y}
                        width={bar.width}
                        height={bar.height}
                        rx={bar.rx}
                        fill={LENDLOG_BRAND_GREEN}
                      />
                    </Svg>
                  </ClipWipeLayer>
                );
              })}
            </Animated.View>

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
  cardEntryWrap: {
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
    width: EMBLEM_SIZE,
    height: EMBLEM_SIZE,
    marginBottom: 4,
    overflow: "hidden",
  },
  wipeLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    width: EMBLEM_SIZE,
    height: EMBLEM_SIZE,
    overflow: "hidden",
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
