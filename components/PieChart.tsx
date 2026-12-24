import React, { memo, useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { useColors } from "@/hooks/useColors";
import { formatAmount } from "@/lib/format";

interface Props {
  lent: number;
  borrowed: number;
  currency: string;
}

const SIZE = 108;
const STROKE = 18;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const AnimatedCircle = (() => {
  try {
    return typeof Circle === "function" || (typeof Circle === "object" && Circle !== null)
      ? Animated.createAnimatedComponent(Circle)
      : null;
  } catch {
    return null;
  }
})();

const AnimatedArc = memo(function AnimatedArc({ lentArc, color }: { lentArc: number; color: string }) {
  const arcLength = useSharedValue(0);

  useEffect(() => {
    arcLength.value = withTiming(lentArc, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [lentArc, arcLength]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE - arcLength.value,
  }));

  if (!AnimatedCircle) {
    return (
      <Circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={RADIUS}
        stroke={color}
        strokeWidth={STROKE}
        strokeDasharray={`${lentArc} ${CIRCUMFERENCE}`}
        fill="none"
      />
    );
  }

  return (
    <AnimatedCircle
      cx={SIZE / 2}
      cy={SIZE / 2}
      r={RADIUS}
      stroke={color}
      strokeWidth={STROKE}
      strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
      animatedProps={animatedProps}
      fill="none"
    />
  );
});

export const PieChart = memo(function PieChart({ lent, borrowed, currency }: Props) {
  const c = useColors();
  const total = lent + borrowed;
  const lentPct = total > 0 ? Math.round((lent / total) * 100) : 50;
  const borrowedPct = 100 - lentPct;
  const lentArc = total > 0 ? (lent / total) * CIRCUMFERENCE : 0;

  return (
    <View style={[styles.container, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.title, { color: c.text, fontFamily: "Inter_600SemiBold" }]}>Lent vs Borrowed</Text>
      <View style={styles.row}>
        <View style={styles.visual}>
          {total === 0 ? (
            <View style={[styles.ring, { borderColor: c.border }]}>
              <Text style={[styles.centerText, { color: c.text2, fontFamily: "Inter_400Regular" }]}>No data</Text>
            </View>
          ) : (
            <View style={styles.svgWrap}>
              <Svg width={SIZE} height={SIZE} style={{ transform: [{ rotate: "-90deg" }] }}>
                <Circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={RADIUS}
                  stroke={c.danger}
                  strokeWidth={STROKE}
                  fill="none"
                />
                {lentArc > 0 && <AnimatedArc key={c.primary} lentArc={lentArc} color={c.primary} />}
              </Svg>
              <View style={styles.svgCenter} pointerEvents="none">
                <Text style={[styles.centerPct, { color: c.text, fontFamily: "Inter_700Bold" }]}>{lentPct}%</Text>
                <Text style={[styles.centerSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>lent</Text>
              </View>
            </View>
          )}
        </View>
        <View style={styles.legendCol}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: c.primary }]} />
            <View>
              <Text style={[styles.legendLabel, { color: c.text2, fontFamily: "Inter_400Regular" }]}>Lent</Text>
              <Text style={[styles.legendValue, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{formatAmount(lent, currency, true)}</Text>
              <Text style={[styles.legendPct, { color: c.text3, fontFamily: "Inter_400Regular" }]}>{lentPct}%</Text>
            </View>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: c.danger }]} />
            <View>
              <Text style={[styles.legendLabel, { color: c.text2, fontFamily: "Inter_400Regular" }]}>Borrowed</Text>
              <Text style={[styles.legendValue, { color: c.danger, fontFamily: "Inter_700Bold" }]}>{formatAmount(borrowed, currency, true)}</Text>
              <Text style={[styles.legendPct, { color: c.text3, fontFamily: "Inter_400Regular" }]}>{borrowedPct}%</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 16 },
  title: { fontSize: 15 },
  row: { flexDirection: "row", alignItems: "center", gap: 20 },
  visual: { alignItems: "center", justifyContent: "center" },
  ring: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: STROKE, alignItems: "center", justifyContent: "center" },
  centerText: { fontSize: 11 },
  svgWrap: { width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" },
  svgCenter: { position: "absolute", alignItems: "center", justifyContent: "center" },
  centerPct: { fontSize: 16 },
  centerSub: { fontSize: 10 },
  legendCol: { flex: 1, gap: 16 },
  legendItem: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  legendLabel: { fontSize: 12 },
  legendValue: { fontSize: 16 },
  legendPct: { fontSize: 11 },
});
