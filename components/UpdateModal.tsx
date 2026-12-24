import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useColors } from "@/hooks/useColors";
import type { ReleaseInfo } from "@/lib/updateCheck";

interface Props {
  visible: boolean;
  currentVersion: string;
  release: ReleaseInfo | null;
  onDismiss: () => void;
}

export function UpdateModal({ visible, currentVersion, release, onDismiss }: Props) {
  const c = useColors();
  if (!release) return null;

  const handleOpenRelease = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await Linking.openURL(release.releaseUrl);
    } catch {
      // ignore if no browser handler is available
    }
    onDismiss();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.overlay} onPress={onDismiss}>
        <Pressable
          style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.iconWrap, { backgroundColor: c.primary + "20" }]}>
            <Feather name="download-cloud" size={28} color={c.primary} />
          </View>

          <Text style={[styles.title, { color: c.text, fontFamily: "Inter_700Bold" }]}>
            Update Available
          </Text>

          <View style={[styles.versionPill, { backgroundColor: c.card2, borderColor: c.border }]}>
            <Text style={[styles.versionText, { color: c.text2, fontFamily: "Inter_500Medium" }]}>
              v{currentVersion} → v{release.version}
            </Text>
          </View>

          <ScrollView style={styles.descScroll} showsVerticalScrollIndicator={false}>
            <Text style={[styles.desc, { color: c.text2, fontFamily: "Inter_400Regular" }]}>
              {release.notes
                ? release.notes
                : "A new version of LendLog is available on GitHub Releases."}
            </Text>
          </ScrollView>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: c.primary }]}
            onPress={handleOpenRelease}
            activeOpacity={0.85}
            accessibilityLabel="Open release page to update"
          >
            <Feather name="external-link" size={18} color={c.primaryForeground} />
            <Text style={[styles.primaryBtnText, { color: c.primaryForeground, fontFamily: "Inter_700Bold" }]}>
              Update Now
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.laterBtn, { borderColor: c.border }]}
            onPress={onDismiss}
            activeOpacity={0.75}
            accessibilityLabel="Dismiss update prompt"
          >
            <Text style={[styles.laterBtnText, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>
              Later
            </Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 20 },
  versionPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  versionText: { fontSize: 13 },
  descScroll: {
    maxHeight: 110,
    width: "100%",
  },
  desc: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  primaryBtn: {
    width: "100%",
    minHeight: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 15 },
  laterBtn: {
    width: "100%",
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  laterBtnText: { fontSize: 14 },
});
