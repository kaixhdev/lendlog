import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

const TABS = [
  { name: "index", label: "Home", icon: "home" },
  { name: "records", label: "Records", icon: "list" },
  { name: "people", label: "People", icon: "users" },
  { name: "analytics", label: "Analytics", icon: "bar-chart-2" },
  { name: "profile", label: "Profile", icon: "user" },
] as const;

type TabConfig = (typeof TABS)[number];

interface Props {
  state: { routes: { name: string }[]; index: number };
  navigation: { navigate: (name: string) => void };
}

const TabItem = React.memo(function TabItem({
  tab,
  isActive,
  onSelect,
}: {
  tab: TabConfig;
  isActive: boolean;
  onSelect: (name: string) => void;
}) {
  const c = useColors();
  const pressScale = useSharedValue(1);
  const activeProgress = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    activeProgress.value = withTiming(isActive ? 1 : 0, { duration: 180 });
  }, [isActive, activeProgress]);

  const innerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const pillStyle = useAnimatedStyle(() => ({
    opacity: activeProgress.value,
    transform: [
      { scaleX: interpolate(activeProgress.value, [0, 1], [0.78, 1]) },
      { scaleY: interpolate(activeProgress.value, [0, 1], [0.85, 1]) },
    ],
  }));

  return (
    <Pressable
      style={styles.tab}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={tab.label}
      onPressIn={() => {
        pressScale.value = withSpring(0.92, { damping: 18, stiffness: 320 });
      }}
      onPressOut={() => {
        pressScale.value = withSpring(1, { damping: 15, stiffness: 260 });
      }}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onSelect(tab.name);
      }}
    >
      <Animated.View style={[styles.tabInner, innerStyle]}>
        <Animated.View
          pointerEvents="none"
          style={[styles.activePill, { backgroundColor: c.primary + "18" }, pillStyle]}
        />
        <Feather name={tab.icon} size={22} color={isActive ? c.primary : c.text3} />
        <Text
          style={[
            styles.label,
            {
              color: isActive ? c.primary : c.text3,
              fontFamily: isActive ? "Inter_600SemiBold" : "Inter_400Regular",
            },
          ]}
        >
          {tab.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

export const CustomTabBar = React.memo(function CustomTabBar({ state, navigation }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const currentName = state.routes[state.index]?.name;
  const bottomPad = isWeb ? 8 : Math.max(insets.bottom, 8);

  const handleSelect = useCallback(
    (name: string) => {
      navigation.navigate(name);
    },
    [navigation],
  );

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: c.nav,
          borderTopColor: c.border,
          paddingBottom: bottomPad,
        },
      ]}
    >
      {TABS.map((tab) => (
        <TabItem
          key={tab.name}
          tab={tab}
          isActive={currentName === tab.name}
          onSelect={handleSelect}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingTop: 4,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  tabInner: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    gap: 3,
  },
  activePill: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
  },
  label: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
});
