import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useColors } from "@/hooks/useColors";

interface Props {
  title: string;
  value: string;
  color?: string;
  subtitle?: string;
  onPress?: () => void;
}

export const StatCard = memo(function StatCard({ title, value, color, subtitle, onPress }: Props) {
  const c = useColors();
  const valueColor = color ?? c.text;
  const content = (
    <>
      <Text style={[styles.title, { color: c.text3, fontFamily: "Inter_500Medium" }]}>{title}</Text>
      <Text style={[styles.value, { color: valueColor, fontFamily: "Inter_700Bold" }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: c.text3, fontFamily: "Inter_400Regular" }]}>{subtitle}</Text> : null}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPress}
        style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      {content}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { flex: 1, padding: 14, borderRadius: 12, borderWidth: 1, gap: 4, minWidth: 0 },
  title: { fontSize: 11, letterSpacing: 0.5 },
  value: { fontSize: 20 },
  subtitle: { fontSize: 11 },
});
