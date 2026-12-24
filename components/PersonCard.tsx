import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useColors } from "@/hooks/useColors";
import { formatAmount } from "@/lib/format";
import { isPersonSettled } from "@/lib/ledger";
import type { PersonStats } from "@/types";

interface Props {
  person: PersonStats;
  currency: string;
  onTap: (person: PersonStats) => void;
  onLongPress: (person: PersonStats) => void;
}

const fmt = (n: number, currency: string) => formatAmount(n, currency, false);

export const PersonCard = memo(function PersonCard({ person, currency, onTap, onLongPress }: Props) {
  const c = useColors();
  const pressScale = useSharedValue(1);
  const initial = (person.name.trim() || "?").charAt(0).toUpperCase();
  const isAllSettled = isPersonSettled(person);
  const netPositive = person.netBalance >= 0;
  const netColor = person.netBalance === 0 ? c.text2 : netPositive ? c.primary : c.danger;
  const avatarColor = isAllSettled ? c.primary : person.netBalance === 0 ? c.orange : netPositive ? c.primary : c.danger;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onTap(person);
      }}
      onLongPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onLongPress(person);
      }}
      onPressIn={() => {
        pressScale.value = withTiming(0.975, { duration: 75, reduceMotion: ReduceMotion.System });
      }}
      onPressOut={() => {
        pressScale.value = withTiming(1, { duration: 120, reduceMotion: ReduceMotion.System });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${person.name}, ${person.recordCount} records`}
    >
      <Animated.View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, animStyle]}>
        <View style={[styles.avatar, { backgroundColor: avatarColor + "20", borderColor: avatarColor + "40", borderWidth: 1.5 }]}>
          <Text style={[styles.initial, { color: avatarColor, fontFamily: "Inter_700Bold" }]}>{initial}</Text>
        </View>
        <View style={styles.info}>
          <Text style={[styles.name, { color: c.text, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>{person.name}</Text>
          <Text style={[styles.sub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
            {person.recordCount} record{person.recordCount !== 1 ? "s" : ""}
          </Text>
        </View>
        <View style={styles.right}>
          <Text
            style={[styles.balance, { color: netColor, fontFamily: "Inter_700Bold" }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {isAllSettled
              ? "Settled"
              : person.netBalance === 0
                ? "Balanced"
                : (netPositive ? "+" : "-") + fmt(person.netBalance, currency)}
          </Text>
          <Text style={[styles.balanceSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
            {isAllSettled
              ? "all clear"
              : person.netBalance === 0
                ? "offset pending"
                : netPositive
                  ? "owes you"
                  : "you owe"}
          </Text>
        </View>
        <Feather name="chevron-right" size={16} color={c.text3} style={{ marginLeft: 4 }} />
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 14, borderWidth: 1, marginBottom: 10, gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 18 },
  info: { flex: 1 },
  name: { fontSize: 16 },
  sub: { fontSize: 12, marginTop: 2 },
  right: { alignItems: "flex-end" },
  balance: { fontSize: 16 },
  balanceSub: { fontSize: 11, marginTop: 2 },
});
