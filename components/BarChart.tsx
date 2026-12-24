import React, { memo, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useColors } from "@/hooks/useColors";
import { formatAmount } from "@/lib/format";
import type { MonthlyData } from "@/types";

interface Props {
  data: MonthlyData[];
  currency?: string;
}

const BAR_HEIGHT = 96;

const AnimatedBar = memo(function AnimatedBar({ targetHeight, color }: { targetHeight: number; color: string }) {
  const height = useSharedValue(0);

  useEffect(() => {
    height.value = withTiming(targetHeight, {
      duration: 360,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [targetHeight, height]);

  const animStyle = useAnimatedStyle(() => ({
    height: height.value,
  }));

  return <Animated.View style={[styles.bar, { backgroundColor: color }, animStyle]} />;
});

export const BarChart = memo(function BarChart({ data, currency = "" }: Props) {
  const c = useColors();
  const hasAnyData = data.some((d) => d.lent > 0 || d.borrowed > 0);
  const maxVal = Math.max(...data.map((d) => Math.max(d.lent, d.borrowed)), 1);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIdx((prev) => {
      if (prev !== null && prev < data.length) return prev;
      for (let i = data.length - 1; i >= 0; i--) {
        if (data[i].lent > 0 || data[i].borrowed > 0) return i;
      }
      return null;
    });
  }, [data]);

  const selected = selectedIdx !== null ? data[selectedIdx] : null;

  return (
    <View style={[styles.container, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: c.text, fontFamily: "Inter_600SemiBold" }]}>Monthly Overview</Text>
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: c.primary }]} />
            <Text style={[styles.legendText, { color: c.text2, fontFamily: "Inter_400Regular" }]}>Lent</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: c.danger }]} />
            <Text style={[styles.legendText, { color: c.text2, fontFamily: "Inter_400Regular" }]}>Borrowed</Text>
          </View>
        </View>
      </View>

      <View style={styles.chart}>
        {data.map((d, i) => {
          const lentH = d.lent > 0 ? Math.max(3, (d.lent / maxVal) * BAR_HEIGHT) : 0;
          const borrowedH = d.borrowed > 0 ? Math.max(3, (d.borrowed / maxVal) * BAR_HEIGHT) : 0;
          const isSelected = selectedIdx === i;
          return (
            <TouchableOpacity
              key={d.month}
              accessibilityRole="button"
              accessibilityLabel={`${d.month}: lent ${formatAmount(d.lent, currency, true)}, borrowed ${formatAmount(d.borrowed, currency, true)}`}
              style={[
                styles.group,
                isSelected && { backgroundColor: c.card2, borderRadius: 8 },
              ]}
              activeOpacity={0.75}
              onPress={() => setSelectedIdx(i)}
            >
              <View style={styles.bars}>
                <View style={styles.barWrapper}>
                  <AnimatedBar targetHeight={lentH} color={c.primary} />
                </View>
                <View style={styles.barWrapper}>
                  <AnimatedBar targetHeight={borrowedH} color={c.danger} />
                </View>
              </View>
              <Text
                style={[
                  styles.label,
                  {
                    color: isSelected ? c.text : c.text3,
                    fontFamily: isSelected ? "Inter_600SemiBold" : "Inter_400Regular",
                  },
                ]}
              >
                {d.month}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {!hasAnyData ? (
        <Text style={[styles.emptyHint, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
          No activity in the last 6 months
        </Text>
      ) : selected ? (
        <View style={[styles.detailStrip, { backgroundColor: c.card2, borderColor: c.border }]}>
          <Text style={[styles.detailMonth, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>
            {selected.month}
          </Text>
          <Text style={[styles.detailVal, { color: c.primary, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>
            Lent {formatAmount(selected.lent, currency, true)}
          </Text>
          <Text style={[styles.detailVal, { color: c.danger, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>
            Borrowed {formatAmount(selected.borrowed, currency, true)}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 15 },
  legend: { flexDirection: "row", gap: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12 },
  chart: { flexDirection: "row", alignItems: "flex-end", gap: 4 },
  group: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 4 },
  bars: { flexDirection: "row", gap: 3, alignItems: "flex-end", height: BAR_HEIGHT },
  barWrapper: { width: 10, height: BAR_HEIGHT, justifyContent: "flex-end" },
  bar: { borderRadius: 3 },
  label: { fontSize: 10, textAlign: "center" },
  emptyHint: { fontSize: 12, textAlign: "center" },
  detailStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  detailMonth: { fontSize: 12 },
  detailVal: { fontSize: 12, flexShrink: 1 },
});
