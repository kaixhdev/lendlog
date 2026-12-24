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
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import {
  LENDLOG_BRAND_GREEN,
  LENDLOG_LOCKUP_GAP,
  LendLogEmblem,
  LendLogWordmark,
} from "@/components/BrandLogo";
import { useLaunchSplash } from "@/context/LaunchSplashContext";
import { useColors } from "@/hooks/useColors";

const CARD_SIZE = 216;
const CARD_RADIUS = 51.84; // 24% of CARD_SIZE -> scales to exact 7.2px (rx=24) at 30px header tile
const EMBLEM_SIZE = 128;
// Match Android 12+ native splash tile (~155.5dp / 216dp) so entry has zero size jump
const NATIVE_ENTRY_SCALE = 0.72;
const HEADER_ICON_SIZE = 30;
const HEADER_FONT_SIZE = 23;
const TARGET_SCALE = HEADER_ICON_SIZE / CARD_SIZE;
const EMBLEM_MORPH_SCALE = CARD_SIZE / EMBLEM_SIZE; // 1.6875
const REVEAL_HOLD_MS = 900;
const MORPH_DURATION_MS = 780;
const BLEND_DELAY_MS = 420;
const BLEND_DURATION_MS = 540;
const HARD_TIMEOUT_MS = 3400;

interface AnimatedLaunchSplashProps {
  fontsReady?: boolean;
  onReady: () => void;
  onFinish: () => void;
}

/**
 * 120fps UI-thread Reanimated 4 launch sequence: seamlessly continues from the
 * native splash logo tile, illuminates with aura + sheen, glides unhurriedly
 * with the live wordmark locked to the tile, and dissolves cleanly as the
 * destination screen rises into place.
 */
export function AnimatedLaunchSplash({
  fontsReady = true,
  onReady,
  onFinish,
}: AnimatedLaunchSplashProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const { headerTarget, setSplashActive, screenReveal } = useLaunchSplash();
  const osReduceMotion = useReducedMotion();

  const overlayRef = useRef<View>(null);
  const overlaySizeRef = useRef({ width: 0, height: 0 });
  const overlayOriginRef = useRef({ x: 0, y: 0 });
  const [overlayLaidOut, setOverlayLaidOut] = useState(false);

  // Entry & sheen SharedValues — emblem starts visible from frame 0 to match native splash
  const entryScale = useSharedValue(NATIVE_ENTRY_SCALE);
  const emblemScale = useSharedValue(0.95);
  const auraOp = useSharedValue(0);
  const sheenProgress = useSharedValue(0);

  // Handoff & Target SharedValues (zero React state re-render mid-flight)
  const morph = useSharedValue(0);
  const backdropOp = useSharedValue(1);
  const reduceFade = useSharedValue(1);

  const overlayW = useSharedValue(winW);
  const overlayH = useSharedValue(winH);
  const fallbackInitY = insets.top + (Platform.OS === "web" ? 67 : 10);
  const targetDx = useSharedValue(16 + HEADER_ICON_SIZE / 2 - winW / 2);
  const targetDy = useSharedValue(fallbackInitY + HEADER_ICON_SIZE / 2 - winH / 2);
  const targetH = useSharedValue(HEADER_ICON_SIZE);

  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const timelineStartedRef = useRef(false);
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
    screenReveal.value = 1;
    setSplashActive(false);
    requestAnimationFrame(() => {
      if (mountedRef.current) {
        onFinish();
      }
    });
  }, [onFinish, screenReveal, setSplashActive]);

  const syncTargets = useCallback(() => {
    const w = overlaySizeRef.current.width > 0 ? overlaySizeRef.current.width : winSizeRef.current.w;
    const h = overlaySizeRef.current.height > 0 ? overlaySizeRef.current.height : winSizeRef.current.h;
    overlayW.value = w;
    overlayH.value = h;

    const ox = overlayOriginRef.current.x;
    const oy = overlayOriginRef.current.y;
    const target = headerTargetRef.current;

    if (target) {
      const tileCenterX = target.x - ox + HEADER_ICON_SIZE / 2;
      const tileCenterY = target.y - oy + target.height / 2;
      targetDx.value = tileCenterX - w / 2;
      targetDy.value = tileCenterY - h / 2;
      targetH.value = target.height;
      return;
    }

    const fallbackX = 16;
    const fallbackY = insetsTopRef.current + (Platform.OS === "web" ? 67 : 10);
    targetDx.value = fallbackX + HEADER_ICON_SIZE / 2 - w / 2;
    targetDy.value = fallbackY + HEADER_ICON_SIZE / 2 - h / 2;
    targetH.value = HEADER_ICON_SIZE;
  }, [overlayH, overlayW, targetDx, targetDy, targetH]);

  useEffect(() => {
    syncTargets();
  }, [headerTarget, winW, winH, insets.top, syncTargets]);

  const snapEntryImmediate = useCallback(() => {
    cancelAnimation(entryScale);
    cancelAnimation(emblemScale);
    cancelAnimation(auraOp);
    cancelAnimation(sheenProgress);

    entryScale.value = 1;
    emblemScale.value = 1;
    auraOp.value = 0.85;
    sheenProgress.value = 1;
  }, [auraOp, emblemScale, entryScale, sheenProgress]);

  const runHandoff = useCallback(
    (fast = false) => {
      if (handoffStartedRef.current || !mountedRef.current) return;
      handoffStartedRef.current = true;
      syncTargets();

      if (reduceMotionRef.current) {
        const fadeDuration = 180;
        screenReveal.value = withTiming(1, {
          duration: fadeDuration,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.Never,
        });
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

      const morphDuration = fast ? 240 : MORPH_DURATION_MS;
      const blendDelay = fast ? 60 : BLEND_DELAY_MS;
      const blendDuration = fast ? 180 : BLEND_DURATION_MS;

      morph.value = withTiming(1, {
        duration: morphDuration,
        easing: Easing.bezier(0.37, 0, 0.2, 1),
      });

      screenReveal.value = withDelay(
        blendDelay,
        withTiming(1, {
          duration: blendDuration,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.Never,
        }),
      );

      backdropOp.value = withDelay(
        blendDelay,
        withTiming(
          0,
          {
            duration: blendDuration,
            easing: Easing.inOut(Easing.quad),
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

      scheduleTimer(handleHandoffSettled, blendDelay + blendDuration + 180);
    },
    [backdropOp, handleHandoffSettled, morph, reduceFade, scheduleTimer, screenReveal, syncTargets],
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

  useEffect(() => {
    mountedRef.current = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!mountedRef.current) return;
        if (enabled) {
          reduceMotionRef.current = true;
          if (timelineStartedRef.current && !handoffStartedRef.current) {
            snapEntryImmediate();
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
      snapEntryImmediate();
      timelineDoneRef.current = true;
      runHandoff(true);
    }, HARD_TIMEOUT_MS);

    return () => {
      mountedRef.current = false;
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
      cancelAnimation(entryScale);
      cancelAnimation(emblemScale);
      cancelAnimation(auraOp);
      cancelAnimation(sheenProgress);
      cancelAnimation(morph);
      cancelAnimation(backdropOp);
      cancelAnimation(reduceFade);
    };
  }, [
    auraOp,
    backdropOp,
    emblemScale,
    entryScale,
    markReady,
    morph,
    reduceFade,
    runHandoff,
    scheduleTimer,
    sheenProgress,
    snapEntryImmediate,
    tryStartHandoff,
  ]);

  // Smooth expansion & glossy sheen from native splash tile immediately on layout
  useEffect(() => {
    if (!overlayLaidOut || timelineStartedRef.current) return;
    timelineStartedRef.current = true;
    markReady();

    if (reduceMotionRef.current) {
      snapEntryImmediate();
      scheduleTimer(() => {
        timelineDoneRef.current = true;
        tryStartHandoff(true);
      }, 120);
      return;
    }

    entryScale.value = withTiming(1, {
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
    emblemScale.value = withTiming(1, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
    auraOp.value = withTiming(0.85, {
      duration: 480,
      easing: Easing.out(Easing.quad),
    });
    sheenProgress.value = withDelay(
      140,
      withTiming(1, {
        duration: 640,
        easing: Easing.inOut(Easing.cubic),
      }),
    );

    scheduleTimer(() => {
      timelineDoneRef.current = true;
      tryStartHandoff(reduceMotionRef.current);
    }, REVEAL_HOLD_MS);
  }, [
    auraOp,
    emblemScale,
    entryScale,
    markReady,
    overlayLaidOut,
    scheduleTimer,
    sheenProgress,
    snapEntryImmediate,
    tryStartHandoff,
  ]);

  useEffect(() => {
    if (fontsReady && timelineDoneRef.current) {
      tryStartHandoff(reduceMotionRef.current);
    }
  }, [fontsReady, tryStartHandoff]);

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
    const morphFade = interpolate(morph.value, [0, 0.28], [1, 0], Extrapolation.CLAMP);
    return {
      opacity: auraOp.value * morphFade,
    };
  });

  const emblemBoxStyle = useAnimatedStyle(() => {
    const morphTy = interpolate(morph.value, [0, 0.45], [0, 16], Extrapolation.CLAMP);
    const morphScale = interpolate(
      morph.value,
      [0, 0.55],
      [1, EMBLEM_MORPH_SCALE],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ translateY: morphTy }, { scale: emblemScale.value * morphScale }],
    };
  });

  const cardWordStyle = useAnimatedStyle(() => ({
    opacity: interpolate(morph.value, [0, 0.2], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(morph.value, [0, 0.2], [0, -6], Extrapolation.CLAMP) }],
  }));

  const sheenStyle = useAnimatedStyle(() => {
    const tx = interpolate(
      sheenProgress.value,
      [0, 1],
      [-CARD_SIZE * 1.3, CARD_SIZE * 1.3],
      Extrapolation.CLAMP,
    );
    const morphFade = interpolate(morph.value, [0, 0.14], [1, 0], Extrapolation.CLAMP);
    return {
      opacity: morphFade,
      transform: [{ translateX: tx }, { rotate: "-28deg" }],
    };
  });

  const lightCrossFadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(backdropOp.value, [0.1, 0.8], [1, 0], Extrapolation.CLAMP),
  }));

  // Lock wordmark position to the gliding tile so tile and text never drift vertically apart
  const headerWordStyle = useAnimatedStyle(() => {
    const tx = interpolate(morph.value, [0, 1], [0, targetDx.value], Extrapolation.CLAMP);
    const ty = interpolate(morph.value, [0, 1], [0, targetDy.value], Extrapolation.CLAMP);
    const op = interpolate(morph.value, [0.54, 0.92], [0, 1], Extrapolation.CLAMP);
    const glideX = interpolate(morph.value, [0.54, 0.96], [-10, 0], Extrapolation.CLAMP);
    return {
      opacity: op * reduceFade.value,
      left: overlayW.value / 2 + tx + HEADER_ICON_SIZE / 2 + LENDLOG_LOCKUP_GAP,
      top: overlayH.value / 2 + ty - targetH.value / 2,
      height: targetH.value,
      transform: [{ translateX: glideX }],
    };
  });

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
              <LendLogEmblem size={EMBLEM_SIZE} withTile={false} greenColor={LENDLOG_BRAND_GREEN} />

              {isLightMode && (
                <Animated.View style={[styles.lightEmblemOverlay, lightCrossFadeStyle]} pointerEvents="none">
                  <LendLogEmblem size={EMBLEM_SIZE} withTile={false} greenColor={c.primary} />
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

      {/* Text-only header wordmark synced live to the gliding tile */}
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
  lightEmblemOverlay: {
    ...StyleSheet.absoluteFillObject,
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
