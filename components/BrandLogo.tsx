import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

/**
 * Exact normalized 100x100 vector geometry matching the LendLog app logo
 * (outer white L, inner emerald L, and three stepped ledger bars).
 */
export const LENDLOG_PATHS = {
  // Solid filled shapes matching screenshots/screen-logo.png 1:1
  whiteLFill:
    "M 23 18.5 C 23 15.2 25.5 13 28.8 13 C 32.1 13 34.5 15.2 34.5 18.5 L 34.5 70.5 C 34.5 72.8 36.2 74.2 38.5 74.2 L 72.5 74.2 C 75.8 74.2 78 76.6 78 80 C 78 83.4 75.8 86 72.5 86 L 34 86 C 27.5 86 23 81.5 23 75 Z",
  greenLFill:
    "M 42.5 18 C 42.5 15 44.8 13 47.5 13 C 50.2 13 52.5 15 52.5 18 L 52.5 54.5 C 52.5 56.5 54 57.8 56 57.8 L 72.5 57.8 C 75.5 57.8 77.5 60 77.5 63 C 77.5 66 75.5 68 72.5 68 L 52 68 C 46.4 68 42.5 64 42.5 58.5 Z",
  bars: [
    { x: 58.5, y: 40.5, width: 19, height: 3.8, rx: 1.9 },
    { x: 58.5, y: 47.5, width: 14, height: 3.8, rx: 1.9 },
    { x: 58.5, y: 54.5, width: 7.5, height: 3.8, rx: 1.9 },
  ],
} as const;

export const LENDLOG_BRAND_GREEN = "#00C853";
export const LENDLOG_LOCKUP_GAP = 9;
export const LENDLOG_WORDMARK_STYLE = {
  letterSpacing: -0.4,
  includeFontPadding: false,
} as const;

interface EmblemProps {
  size?: number;
  withTile?: boolean;
  greenColor?: string;
}

/** Crisp resolution-independent vector LendLog emblem. */
export function LendLogEmblem({
  size = 30,
  withTile = true,
  greenColor = LENDLOG_BRAND_GREEN,
}: EmblemProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {withTile && (
        <Rect
          x={1}
          y={1}
          width={98}
          height={98}
          rx={24}
          fill="#141715"
          stroke="#2A302C"
          strokeWidth={2}
        />
      )}
      <Path d={LENDLOG_PATHS.whiteLFill} fill="#FFFFFF" />
      <Path d={LENDLOG_PATHS.greenLFill} fill={greenColor} />
      {LENDLOG_PATHS.bars.map((bar, idx) => (
        <Rect
          key={idx}
          x={bar.x}
          y={bar.y}
          width={bar.width}
          height={bar.height}
          rx={bar.rx}
          fill={greenColor}
        />
      ))}
    </Svg>
  );
}

interface WordmarkProps {
  textColor?: string;
  accentColor?: string;
  fontSize?: number;
  fontsReady?: boolean;
}

/** Shared LendLog dual-tone wordmark text used by both splash and headers. */
export function LendLogWordmark({
  textColor = "#F4F4F4",
  accentColor = LENDLOG_BRAND_GREEN,
  fontSize = 23,
  fontsReady = true,
}: WordmarkProps) {
  return (
    <Text
      style={[
        styles.wordmark,
        { color: textColor, fontSize },
        fontsReady ? { fontFamily: "Inter_700Bold" } : { fontWeight: "700" },
      ]}
    >
      Lend<Text style={{ color: accentColor }}>Log</Text>
    </Text>
  );
}

interface LockupProps {
  textColor?: string;
  accentColor?: string;
  fontSize?: number;
  iconSize?: number;
  fontsReady?: boolean;
}

/** Unified horizontal LendLog header lockup (emblem badge + white/green wordmark). */
export function LendLogBrandLockup({
  textColor = "#F4F4F4",
  accentColor = LENDLOG_BRAND_GREEN,
  fontSize = 23,
  iconSize = 30,
  fontsReady = true,
}: LockupProps) {
  return (
    <View style={styles.lockupRow}>
      <LendLogEmblem size={iconSize} withTile greenColor={accentColor} />
      <LendLogWordmark
        textColor={textColor}
        accentColor={accentColor}
        fontSize={fontSize}
        fontsReady={fontsReady}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  lockupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: LENDLOG_LOCKUP_GAP,
  },
  wordmark: LENDLOG_WORDMARK_STYLE,
});
