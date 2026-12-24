import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  LayoutChangeEvent,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  SharedValue,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import {
  LENDLOG_BRAND_GREEN,
  LENDLOG_LOCKUP_GAP,
  LENDLOG_PATHS,
  LendLogWordmark,
} from "@/components/BrandLogo";
import { useLaunchSplash } from "@/context/LaunchSplashContext";
import { useColors } from "@/hooks/useColors";

const CARD_SIZE = 216;
const CARD_RADIUS = 51.84; // 24% of CARD_SIZE -> scales to exact 7.2px (rx=24) at 30px header tile
const EMBLEM_SIZE = 128;
const SVG_SCALE = EMBLEM_SIZE / 100;
// Match Android 12+ native splash tile (~155.5dp / 216dp) so entry has zero size jump
const NATIVE_ENTRY_SCALE = 0.72;
const HEADER_ICON_SIZE = 30;
const HEADER_FONT_SIZE = 23;
const TARGET_SCALE = HEADER_ICON_SIZE / CARD_SIZE;
const EMBLEM_MORPH_SCALE = CARD_SIZE / EMBLEM_SIZE; // 1.6875
const REVEAL_HOLD_MS = 1100;
const HARD_TIMEOUT_MS = 3400;

interface AnimatedLaunchSplashProps {
  fontsReady?: boolean;
  onReady: () => void;
  onFinish: () => void;
}

interface ClipWipeLayerProps {
  progress: SharedValue<number>;
  axis: "x" | "y";
  from: number;
  to: number;
  opaqueFromZero?: boolean;
  children: React.ReactNode;
}

function ClipWipeLayer({
  progress,
  axis,
  from,
  to,
  opaqueFromZero = false,
  children,
}: ClipWipeLayerProps) {
  const maskStyle = useAnimatedStyle(() => {
    const offset = interpolate(progress.value, [0, 1], [from, to], Extrapolation.CLAMP);
    const opacity = opaqueFromZero
      ? 1
      : interpolate(progress.value, [0, 0.04, 1], [0, 1, 1], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [
        { translateX: axis === "x" ? offset : 0 },
        { translateY: axis === "y" ? offset : 0 },
      ],
    };
  });

  const innerStyle = useAnimatedStyle(() => {
    const offset = interpolate(progress.value, [0, 1], [-from, -to], Extrapolation.CLAMP);
    return {
      transform: [
        { translateX: axis === "x" ? offset : 0 },
        { translateY: axis === "y" ? offset : 0 },
      ],
    };
  });

  return (
    <View style={styles.wipeLayer} pointerEvents="none">
      <Animated.View style={[styles.wipeLayer, maskStyle]}>
        <Animated.View style={[styles.wipeLayer, innerStyle]}>{children}</Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * 120fps UI-thread Reanimated 4 launch sequence: immediately dismisses native splash
 * on layout, reveals the LendLog emblem via clip-wipes, morphs the single card tile
 * smoothly into the top-left header emblem, and reveals the header wordmark after
 * the tile clears without overlapping logos or JS-thread state hitches.
 */
export function AnimatedLaunchSplash({
  fontsReady = true,
  onReady,
  onFinish,
}: AnimatedLaunchSplashProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const { headerTarget, setSplashActive } = useLaunchSplash();
  const osReduceMotion = useReducedMotion();

  const overlayRef = useRef<View>(null);
  const overlaySizeRef = useRef({ width: 0, height: 0 });
  const overlayOriginRef = useRef({ x: 0, y: 0 });
  const [overlayLaidOut, setOverlayLaidOut] = useState(false);

  // Reveal SharedValues
  const entryScale = useSharedValue(NATIVE_ENTRY_SCALE);
  const whiteWipe = useSharedValue(0);
  const greenWipe = useSharedValue(0);
  const emblemScale = useSharedValue(0.94);
  const auraOp = useSharedValue(0);
  const bar0 = useSharedValue(0);
  const bar1 = useSharedValue(0);
  const bar2 = useSharedValue(0);
  const cardWordOp = useSharedValue(0);
  const cardWordY = useSharedValue(8);
  const sheenProgress = useSharedValue(0);

  // Handoff & Target SharedValues (zero flightDelta React state)
  const morph = useSharedValue(0);
  const backdropOp = useSharedValue(1);
  const reduceFade = useSharedValue(1);

  const fallbackInitY = insets.top + (Platform.OS === "web" ? 67 : 10);
  const targetDx = useSharedValue(16 + HEADER_ICON_SIZE / 2 - winW / 2);
  const targetDy = useSharedValue(fallbackInitY + HEADER_ICON_SIZE / 2 - winH / 2);
  const targetTextX = useSharedValue(16 + HEADER_ICON_SIZE + LENDLOG_LOCKUP_GAP);
  const targetTextY = useSharedValue(fallbackInitY);
  const targetH = useSharedValue(HEADER_ICON_SIZE);
  const hasTarget = useSharedValue(0);

  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const timelineStartedRef = useRef(false);
  const timelineStartMsRef = useRef<number | null>(null);
  const cardWordStartedRef = useRef(false);
  const timelineDoneRef = useRef(false);
  const handoffStartedRef = useRef(false);
  const timedOutRef = useRef(false);
  const finishedRef = useRef(false);
  const reduceMotionRef = useRef(Boolean(osReduceMotion));
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const fontsReadyRef = useRef(fontsReady);
  fontsReadyRef.current = fontsReady;
  const headerTargetRef = useRef(headerTarget);
  headerTargetRef.current = headerTarget;
  const winSizeRef = useRef({ w: winW, h: winH });
  winSizeRef.current = { w: winW, h: winH };
  const insetsTopRef = useRef(insets.top);
  insetsTopRef.current = insets.top;

  useEffect(() => {
    if (osReduceMotion) {
      reduceMotionRef.current = true;
    }
  }, [osReduceMotion]);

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

  const handleHandoffSettled = useCallback(() => {
    if (finishedRef.current || !mountedRef.current) return;
    finishedRef.current = true;
    setSplashActive(false);
    requestAnimationFrame(() => {
      if (mountedRef.current) {
        onFinish();
      }
    });
  }, [onFinish, setSplashActive]);

  const syncTargets = useCallback(() => {
    const overlayW =
      overlaySizeRef.current.width > 0 ? overlaySizeRef.current.width : winSizeRef.current.w;
    const overlayH =
      overlaySizeRef.current.height > 0 ? overlaySizeRef.current.height : winSizeRef.current.h;
    const ox = overlayOriginRef.current.x;
    const oy = overlayOriginRef.current.y;
    const target = headerTargetRef.current;

    if (target) {
      const tileCenterX = target.x - ox + HEADER_ICON_SIZE / 2;
      const tileCenterY = target.y - oy + target.height / 2;
      targetDx.value = tileCenterX - overlayW / 2;
      targetDy.value = tileCenterY - overlayH / 2;
      targetTextX.value = target.x - ox + HEADER_ICON_SIZE + LENDLOG_LOCKUP_GAP;
      targetTextY.value = target.y - oy;
      targetH.value = target.height;
      hasTarget.value = 1;
      return;
    }

    const fallbackX = 16;
    const fallbackY = insetsTopRef.current + (Platform.OS === "web" ? 67 : 10);
    targetDx.value = fallbackX + HEADER_ICON_SIZE / 2 - overlayW / 2;
    targetDy.value = fallbackY + HEADER_ICON_SIZE / 2 - overlayH / 2;
    targetTextX.value = fallbackX + HEADER_ICON_SIZE + LENDLOG_LOCKUP_GAP;
    targetTextY.value = fallbackY;
    targetH.value = HEADER_ICON_SIZE;
    hasTarget.value = 0;
  }, [hasTarget, targetDx, targetDy, targetH, targetTextX, targetTextY]);

  useEffect(() => {
    syncTargets();
  }, [headerTarget, winW, winH, insets.top, syncTargets]);

  const snapRevealImmediate = useCallback(
    (includeWordmark: boolean) => {
      cancelAnimation(entryScale);
      cancelAnimation(whiteWipe);
      cancelAnimation(greenWipe);
      cancelAnimation(emblemScale);
      cancelAnimation(auraOp);
      cancelAnimation(bar0);
      cancelAnimation(bar1);
      cancelAnimation(bar2);
      cancelAnimation(cardWordOp);
      cancelAnimation(cardWordY);
      cancelAnimation(sheenProgress);

      entryScale.value = 1;
      whiteWipe.value = 1;
      greenWipe.value = 1;
      emblemScale.value = 1;
      auraOp.value = 0.9;
      bar0.value = 1;
      bar1.value = 1;
      bar2.value = 1;
      sheenProgress.value = 1;
      if (includeWordmark) {
        cardWordOp.value = 1;
        cardWordY.value = 0;
        cardWordStartedRef.current = true;
      }
    },
    [
      auraOp,
      bar0,
      bar1,
      bar2,
      cardWordOp,
      cardWordY,
      emblemScale,
      entryScale,
      greenWipe,
      sheenProgress,
      whiteWipe,
    ],
  );

  const runHandoff = useCallback(
    (fast = false) => {
      if (handoffStartedRef.current || !mountedRef.current) return;
      handoffStartedRef.current = true;
      syncTargets();

      if (reduceMotionRef.current) {
        const fadeDuration = 160;
        reduceFade.value = withTiming(0, {
          duration: fadeDuration,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.Never,
        });
        backdropOp.value = withTiming(
          0,
          {
            duration: fadeDuration,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.Never,
          },
          (finished) => {
            "worklet";
            if (finished) {
              scheduleOnRN(handleHandoffSettled);
            }
          },
        );
        scheduleTimer(handleHandoffSettled, fadeDuration + 180);
        return;
      }

      const morphDuration = fast ? 180 : 500;
      const fadeDelay = fast ? 40 : 180;
      const fadeDuration = fast ? 140 : 360;

      morph.value = withTiming(1, {
        duration: morphDuration,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      });

      backdropOp.value = withDelay(
        fadeDelay,
        withTiming(
          0,
          {
            duration: fadeDuration,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.Never,
          },
          (finished) => {
            "worklet";
            if (finished) {
              scheduleOnRN(handleHandoffSettled);
            }
          },
        ),
      );

      scheduleTimer(handleHandoffSettled, fadeDelay + fadeDuration + 180);
    },
    [backdropOp, handleHandoffSettled, morph, reduceFade, scheduleTimer, syncTargets],
  );

  const tryStartHandoff = useCallback(
    (fast: boolean) => {
      if (handoffStartedRef.current || !timelineDoneRef.current || !fontsReadyRef.current) {
        return;
      }
      if (!headerTargetRef.current && !timedOutRef.current) {
        return;
      }
      runHandoff(fast);
    },
    [runHandoff],
  );

  const handleOverlayLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      if (width > 0 && height > 0) {
        overlaySizeRef.current = { width, height };
        syncTargets();
        setOverlayLaidOut(true);
        markReady();
      }
      overlayRef.current?.measureInWindow((ox, oy) => {
        if (Number.isFinite(ox) && Number.isFinite(oy)) {
          overlayOriginRef.current = { x: ox, y: oy };
          syncTargets();
        }
      });
    },
    [markReady, syncTargets],
  );

  // Mount lifecycle: ReduceMotion detection + hard 3400ms safety timeout + cleanup
  useEffect(() => {
    mountedRef.current = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!mountedRef.current) return;
        if (enabled) {
          reduceMotionRef.current = true;
          if (timelineStartedRef.current && !handoffStartedRef.current) {
            snapRevealImmediate(fontsReadyRef.current);
            scheduleTimer(() => {
              timelineDoneRef.current = true;
              tryStartHandoff(true);
            }, 120);
          }
        }
      })
      .catch(() => {});

    scheduleTimer(() => {
      timedOutRef.current = true;
      markReady();
      snapRevealImmediate(true);
      timelineDoneRef.current = true;
      runHandoff(true);
    }, HARD_TIMEOUT_MS);

    return () => {
      mountedRef.current = false;
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
      cancelAnimation(entryScale);
      cancelAnimation(whiteWipe);
      cancelAnimation(greenWipe);
      cancelAnimation(emblemScale);
      cancelAnimation(auraOp);
      cancelAnimation(bar0);
      cancelAnimation(bar1);
      cancelAnimation(bar2);
      cancelAnimation(cardWordOp);
      cancelAnimation(cardWordY);
      cancelAnimation(sheenProgress);
      cancelAnimation(morph);
      cancelAnimation(backdropOp);
      cancelAnimation(reduceFade);
    };
  }, [
    auraOp,
    bar0,
    bar1,
    bar2,
    backdropOp,
    cardWordOp,
    cardWordY,
    emblemScale,
    entryScale,
    greenWipe,
    markReady,
    morph,
    reduceFade,
    runHandoff,
    scheduleTimer,
    sheenProgress,
    snapRevealImmediate,
    tryStartHandoff,
    whiteWipe,
  ]);

  // Start vector reveal timeline immediately on overlayLaidOut (decoupled from fontsReady)
  useEffect(() => {
    if (!overlayLaidOut || timelineStartedRef.current) return;
    timelineStartedRef.current = true;
    timelineStartMsRef.current = Date.now();
    markReady();

    if (reduceMotionRef.current) {
      snapRevealImmediate(fontsReadyRef.current);
      scheduleTimer(() => {
        timelineDoneRef.current = true;
        tryStartHandoff(true);
      }, 120);
      return;
    }

    entryScale.value = withTiming(1, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
    whiteWipe.value = withTiming(1, {
      duration: 400,
      easing: Easing.out(Easing.cubic),
    });
    greenWipe.value = withDelay(
      120,
      withTiming(1, {
        duration: 360,
        easing: Easing.out(Easing.cubic),
      }),
    );
    auraOp.value = withDelay(
      120,
      withTiming(0.9, {
        duration: 380,
        easing: Easing.out(Easing.quad),
      }),
    );
    emblemScale.value = withDelay(
      60,
      withTiming(1, {
        duration: 420,
        easing: Easing.out(Easing.cubic),
      }),
    );
    bar0.value = withDelay(320, withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }));
    bar1.value = withDelay(385, withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }));
    bar2.value = withDelay(450, withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }));
    sheenProgress.value = withDelay(
      560,
      withTiming(1, {
        duration: 460,
        easing: Easing.inOut(Easing.cubic),
      }),
    );

    scheduleTimer(() => {
      timelineDoneRef.current = true;
      tryStartHandoff(reduceMotionRef.current);
    }, REVEAL_HOLD_MS);
  }, [
    auraOp,
    bar0,
    bar1,
    bar2,
    emblemScale,
    entryScale,
    greenWipe,
    markReady,
    overlayLaidOut,
    scheduleTimer,
    sheenProgress,
    snapRevealImmediate,
    tryStartHandoff,
    whiteWipe,
  ]);

  // Gate card wordmark reveal and handoff trigger on fontsReady
  useEffect(() => {
    if (!overlayLaidOut || !fontsReady) return;

    if (!cardWordStartedRef.current && !handoffStartedRef.current) {
      cardWordStartedRef.current = true;
      if (reduceMotionRef.current || timedOutRef.current) {
        cardWordOp.value = 1;
        cardWordY.value = 0;
      } else {
        const elapsed = timelineStartMsRef.current ? Date.now() - timelineStartMsRef.current : 0;
        const wordDelay = Math.max(0, 480 - elapsed);
        cardWordOp.value = withDelay(
          wordDelay,
          withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }),
        );
        cardWordY.value = withDelay(
          wordDelay,
          withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) }),
        );
      }
    }

    tryStartHandoff(reduceMotionRef.current);
  }, [cardWordOp, cardWordY, fontsReady, overlayLaidOut, tryStartHandoff]);

  // Trigger handoff as soon as headerTarget registers once timeline + fonts are ready
  useEffect(() => {
    if (headerTarget) {
      tryStartHandoff(reduceMotionRef.current);
    }
  }, [headerTarget, tryStartHandoff]);

  const isLightMode = c.background !== "#0A0A0A";

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOp.value,
  }));

  const cardSlotStyle = useAnimatedStyle(() => {
    const tx = interpolate(morph.value, [0, 1], [0, targetDx.value], Extrapolation.CLAMP);
    const ty = interpolate(morph.value, [0, 1], [0, targetDy.value], Extrapolation.CLAMP);
    const s = interpolate(morph.value, [0, 1], [1, TARGET_SCALE], Extrapolation.CLAMP);
    return {
      opacity: reduceFade.value,
      transform: [{ translateX: tx }, { translateY: ty }, { scale: s }],
    };
  });

  const cardEntryStyle = useAnimatedStyle(() => ({
    transform: [{ scale: entryScale.value }],
  }));

  const auraStyle = useAnimatedStyle(() => {
    const morphFade = interpolate(morph.value, [0, 0.3], [1, 0], Extrapolation.CLAMP);
    return {
      opacity: auraOp.value * morphFade,
    };
  });

  const emblemBoxStyle = useAnimatedStyle(() => {
    const morphTy = interpolate(morph.value, [0, 0.5], [0, 16], Extrapolation.CLAMP);
    const morphScale = interpolate(
      morph.value,
      [0, 0.65],
      [1, EMBLEM_MORPH_SCALE],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ translateY: morphTy }, { scale: emblemScale.value * morphScale }],
    };
  });

  const cardWordStyle = useAnimatedStyle(() => {
    const morphFade = interpolate(morph.value, [0, 0.22], [1, 0], Extrapolation.CLAMP);
    const tuckY = interpolate(morph.value, [0, 0.22], [0, -6], Extrapolation.CLAMP);
    return {
      opacity: cardWordOp.value * morphFade,
      transform: [{ translateY: cardWordY.value + tuckY }],
    };
  });

  const sheenStyle = useAnimatedStyle(() => {
    const tx = interpolate(
      sheenProgress.value,
      [0, 1],
      [-CARD_SIZE * 1.3, CARD_SIZE * 1.3],
      Extrapolation.CLAMP,
    );
    const morphFade = interpolate(morph.value, [0, 0.15], [1, 0], Extrapolation.CLAMP);
    return {
      opacity: morphFade,
      transform: [{ translateX: tx }, { rotate: "-28deg" }],
    };
  });

  const lightCrossFadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(backdropOp.value, [0.1, 0.75], [1, 0], Extrapolation.CLAMP),
  }));

  const headerWordStyle = useAnimatedStyle(() => {
    const op = interpolate(morph.value, [0.46, 0.88], [0, 1], Extrapolation.CLAMP);
    const glideX = interpolate(morph.value, [0.46, 0.88], [-8, 0], Extrapolation.CLAMP);
    return {
      opacity: op * reduceFade.value,
      left: targetTextX.value,
      top: targetTextY.value,
      height: targetH.value,
      transform: [{ translateX: glideX }],
    };
  });

  const barWipes = [bar0, bar1, bar2] as const;

  return (
    <View
      ref={overlayRef}
      collapsable={false}
      onLayout={handleOverlayLayout}
      pointerEvents="auto"
      style={styles.overlay}
      accessibilityLabel="LendLog launching"
    >
      <Animated.View style={[styles.backdrop, backdropStyle]} />

      {/* Single continuously morphing Emblem Card -> 30x30 header badge */}
      <Animated.View style={[styles.centeredSlot, cardSlotStyle]}>
        <Animated.View style={[styles.cardEntryWrap, cardEntryStyle]}>
          <Animated.View style={[styles.emeraldAura, auraStyle]} />

          <LinearGradient
            colors={["#191D1A", "#101211", "#0C0E0D"]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={styles.cardSurface}
          >
            <Animated.View style={[styles.emblemBox, emblemBoxStyle]}>
              <ClipWipeLayer progress={whiteWipe} axis="y" from={-96} to={0} opaqueFromZero>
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
                  <ClipWipeLayer key={idx} progress={barWipes[idx]} axis="x" from={startTx} to={0}>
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

              {isLightMode && (
                <Animated.View style={[styles.wipeLayer, lightCrossFadeStyle]} pointerEvents="none">
                  <Svg width={EMBLEM_SIZE} height={EMBLEM_SIZE} viewBox="0 0 100 100">
                    <Path d={LENDLOG_PATHS.greenLFill} fill={c.primary} />
                    {LENDLOG_PATHS.bars.map((bar, idx) => (
                      <Rect
                        key={idx}
                        x={bar.x}
                        y={bar.y}
                        width={bar.width}
                        height={bar.height}
                        rx={bar.rx}
                        fill={c.primary}
                      />
                    ))}
                  </Svg>
                </Animated.View>
              )}
            </Animated.View>

            <Animated.View style={cardWordStyle}>
              <LendLogWordmark
                textColor="#F4F4F4"
                accentColor={LENDLOG_BRAND_GREEN}
                fontSize={HEADER_FONT_SIZE}
                fontsReady={fontsReady}
              />
            </Animated.View>

            {/* Glossy diagonal sheen sweep */}
            <Animated.View pointerEvents="none" style={[styles.sheenWrap, sheenStyle]}>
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

      {/* Text-only header wordmark anchored cleanly beside the morphed 30x30 tile */}
      <Animated.View pointerEvents="none" style={[styles.headerWordSlot, headerWordStyle]}>
        <LendLogWordmark
          textColor="#F4F4F4"
          accentColor={LENDLOG_BRAND_GREEN}
          fontSize={HEADER_FONT_SIZE}
          fontsReady={fontsReady}
        />
        {isLightMode && (
          <Animated.View style={[styles.headerWordLightOverlay, lightCrossFadeStyle]}>
            <LendLogWordmark
              textColor={c.text}
              accentColor={c.primary}
              fontSize={HEADER_FONT_SIZE}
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
    borderRadius: CARD_RADIUS,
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
  sheenWrap: {
    position: "absolute",
    top: -CARD_SIZE * 0.4,
    bottom: -CARD_SIZE * 0.4,
    width: 90,
  },
  sheenGrad: {
    flex: 1,
  },
  headerWordSlot: {
    position: "absolute",
    justifyContent: "center",
  },
  headerWordLightOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
  },
});
