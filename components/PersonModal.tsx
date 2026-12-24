import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { useStorage } from "@/context/StorageContext";
import { confirmAction, showNotice } from "@/lib/confirm";
import { formatAmount } from "@/lib/format";
import { isPersonSettled, isRecordOverdue } from "@/lib/ledger";
import type { PersonStats, Record } from "@/types";

interface Props {
  person: PersonStats | null;
  visible: boolean;
  onClose: () => void;
  onEditRecord: (record: Record) => void;
  onAddRecord?: (personName: string) => void;
}

const fmt = (n: number, currency: string) => formatAmount(n, currency, false);

export function PersonModal({ person, visible, onClose, onEditRecord, onAddRecord }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { getPeople, settleAllFor, deleteAllFor, renamePerson, settings } = useStorage();
  const [showRename, setShowRename] = useState(false);
  const [newName, setNewName] = useState("");
  const [showAllTx, setShowAllTx] = useState(false);
  const editTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currency = settings.currency;
  const livePerson = person
    ? getPeople().find((p) => p.name.toLowerCase() === person.name.toLowerCase()) ?? null
    : null;

  useEffect(() => {
    setShowRename(false);
    setShowAllTx(false);
  }, [visible, person?.name]);

  useEffect(() => {
    return () => {
      if (editTimerRef.current) {
        clearTimeout(editTimerRef.current);
        editTimerRef.current = null;
      }
    };
  }, []);

  const sortedRecords = useMemo(() => {
    if (!livePerson) return [];
    return [...livePerson.records].sort((a, b) => b.created.localeCompare(a.created));
  }, [livePerson]);

  if (!livePerson) return null;

  const modalTopPad = Math.max(insets.top, Platform.OS === "android" ? (StatusBar.currentHeight || 28) : 20);
  const isAllSettled = isPersonSettled(livePerson);
  const netPositive = livePerson.netBalance >= 0;
  const netColor = livePerson.netBalance === 0 ? c.text2 : netPositive ? c.primary : c.danger;
  const visibleRecords = showAllTx ? sortedRecords : sortedRecords.slice(0, 8);
  const hasUnsettled = livePerson.records.some((r) => !r.settled);

  const handleSettleAll = () => {
    if (!hasUnsettled) return;
    confirmAction(
      "Settle all records?",
      `Mark all unsettled records for ${livePerson.name} as settled?`,
      "Settle All",
      async () => {
        try {
          await settleAllFor(livePerson.name);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onClose();
        } catch {
          showNotice("Error", "Could not settle records. Please try again.");
        }
      },
    );
  };

  const handleDeleteAll = () => {
    confirmAction(
      "Delete all records?",
      `Permanently delete all ${livePerson.recordCount} record${livePerson.recordCount !== 1 ? "s" : ""} for ${livePerson.name}? This cannot be undone.`,
      "Delete All",
      async () => {
        try {
          await deleteAllFor(livePerson.name);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          onClose();
        } catch {
          showNotice("Error", "Could not delete records. Please try again.");
        }
      },
    );
  };

  const handleRename = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      showNotice("Name required", "Please enter a non-empty name.");
      return;
    }
    try {
      await renamePerson(livePerson.name, trimmed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowRename(false);
      setNewName("");
      onClose();
    } catch {
      showNotice("Error", "Could not rename contact. Please try again.");
    }
  };

  const scheduleModalAction = (fn: () => void) => {
    onClose();
    if (editTimerRef.current) clearTimeout(editTimerRef.current);
    editTimerRef.current = setTimeout(() => {
      editTimerRef.current = null;
      fn();
    }, 260);
  };

  const openTransaction = (r: Record) => {
    scheduleModalAction(() => onEditRecord(r));
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <View style={[styles.header, { paddingTop: modalTopPad + 12, paddingBottom: 14, borderBottomColor: c.border }]}>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7} style={styles.iconBtn} accessibilityLabel="Close" accessibilityRole="button">
            <Feather name="x" size={22} color={c.text2} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: c.text, fontFamily: "Inter_700Bold" }]} numberOfLines={1}>
            {livePerson.name}
          </Text>
          <TouchableOpacity
            onPress={() => { setShowRename(true); setNewName(livePerson.name); }}
            activeOpacity={0.7}
            style={styles.iconBtn}
            accessibilityLabel="Rename contact"
            accessibilityRole="button"
          >
            <Feather name="edit-2" size={20} color={c.text2} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.netCard, { backgroundColor: c.greenCard, borderColor: c.border }]}>
            <Text style={[styles.netLabel, { color: c.text3, fontFamily: "Inter_400Regular" }]}>NET BALANCE</Text>
            <Text
              style={[styles.netValue, { color: netColor, fontFamily: "Inter_700Bold" }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {isAllSettled
                ? "All Settled"
                : livePerson.netBalance === 0
                  ? "Balanced"
                  : (netPositive ? "+" : "-") + fmt(livePerson.netBalance, currency)}
            </Text>
            <Text style={[styles.netSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
              {livePerson.netBalance > 0
                ? `${livePerson.name} owes you`
                : livePerson.netBalance < 0
                  ? `You owe ${livePerson.name}`
                  : isAllSettled
                    ? "No pending amounts"
                    : "Offset pending"}
            </Text>
          </View>

          <View style={styles.statsRow}>
            <View style={[styles.stat, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[styles.statLabel, { color: c.text3, fontFamily: "Inter_400Regular" }]}>Pending Lent</Text>
              <Text style={[styles.statValue, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{fmt(livePerson.totalLent, currency)}</Text>
            </View>
            <View style={[styles.stat, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[styles.statLabel, { color: c.text3, fontFamily: "Inter_400Regular" }]}>Pending Borrowed</Text>
              <Text style={[styles.statValue, { color: c.danger, fontFamily: "Inter_700Bold" }]}>{fmt(livePerson.totalBorrowed, currency)}</Text>
            </View>
            <View style={[styles.stat, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[styles.statLabel, { color: c.text3, fontFamily: "Inter_400Regular" }]}>Records</Text>
              <Text style={[styles.statValue, { color: c.text, fontFamily: "Inter_700Bold" }]}>{livePerson.recordCount}</Text>
            </View>
          </View>

          {showRename && (
            <View style={[styles.renameBox, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[styles.renameLabel, { color: c.text2, fontFamily: "Inter_500Medium" }]}>NEW NAME</Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                style={[styles.renameInput, { color: c.text, borderColor: c.border, backgroundColor: c.card2, fontFamily: "Inter_400Regular" }]}
                placeholder="Enter new name"
                placeholderTextColor={c.text3}
                autoFocus
                onSubmitEditing={handleRename}
                returnKeyType="done"
              />
              <View style={styles.renameBtns}>
                <TouchableOpacity style={[styles.ghostBtn, { borderColor: c.border }]} onPress={() => setShowRename(false)}>
                  <Text style={[styles.ghostBtnText, { color: c.text2, fontFamily: "Inter_500Medium" }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: c.primary }]} onPress={handleRename}>
                  <Text style={[styles.primaryBtnText, { color: c.primaryForeground, fontFamily: "Inter_700Bold" }]}>Rename</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <Text style={[styles.sectionTitle, { color: c.text, fontFamily: "Inter_600SemiBold" }]}>
            {showAllTx ? `All Transactions (${sortedRecords.length})` : "Recent Transactions"}
          </Text>
          {visibleRecords.map((r) => {
            const acc = r.type === "lent" ? c.primary : c.danger;
            const overdue = isRecordOverdue(r);
            return (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`${r.type === "lent" ? "Lent" : "Borrowed"} ${fmt(r.amount, currency)} on ${r.date}`}
                onPress={() => openTransaction(r)}
              >
                <View style={[styles.txRow, { backgroundColor: c.card, borderColor: c.border }]}>
                  <View style={[styles.txAccent, { backgroundColor: acc }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.txType, { color: acc, fontFamily: "Inter_600SemiBold" }]}>
                      {r.type === "lent" ? "Lent" : "Borrowed"}
                    </Text>
                    <Text style={[styles.txDate, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
                      {r.date}{r.note ? ` • ${r.note}` : ""}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.txAmt, { color: acc, fontFamily: "Inter_700Bold" }]}>{fmt(r.amount, currency)}</Text>
                    {r.settled ? (
                      <Text style={[styles.txSettled, { color: c.primary, fontFamily: "Inter_500Medium" }]}>Settled</Text>
                    ) : overdue ? (
                      <Text style={[styles.txSettled, { color: c.danger, fontFamily: "Inter_600SemiBold" }]}>Overdue</Text>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}

          {sortedRecords.length > 8 && (
            <TouchableOpacity
              style={[styles.showAllBtn, { borderColor: c.border }]}
              onPress={() => setShowAllTx((v) => !v)}
              accessibilityRole="button"
            >
              <Text style={[styles.showAllText, { color: c.primary, fontFamily: "Inter_600SemiBold" }]}>
                {showAllTx ? "Show recent only" : `Show all ${sortedRecords.length} transactions`}
              </Text>
            </TouchableOpacity>
          )}

          {onAddRecord && (
            <TouchableOpacity
              style={[styles.quickAddBtn, { backgroundColor: c.primary + "15", borderColor: c.primary + "35" }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                scheduleModalAction(() => onAddRecord(livePerson.name));
              }}
              accessibilityRole="button"
              accessibilityLabel={`Add record for ${livePerson.name}`}
            >
              <Feather name="plus" size={16} color={c.primary} />
              <Text style={[styles.quickAddText, { color: c.primary, fontFamily: "Inter_600SemiBold" }]}>
                Add Record
              </Text>
            </TouchableOpacity>
          )}

          <View style={styles.actions}>
            {hasUnsettled && (
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: c.primary + "15", borderColor: c.primary + "30" }]}
                onPress={handleSettleAll}
                accessibilityRole="button"
                accessibilityLabel={`Settle all records for ${livePerson.name}`}
              >
                <Feather name="check-circle" size={16} color={c.primary} />
                <Text style={[styles.actionText, { color: c.primary, fontFamily: "Inter_600SemiBold" }]}>
                  Settle All
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: c.danger + "15", borderColor: c.danger + "30" }]}
              onPress={handleDeleteAll}
              accessibilityRole="button"
              accessibilityLabel={`Delete all records for ${livePerson.name}`}
            >
              <Feather name="trash-2" size={16} color={c.danger} />
              <Text style={[styles.actionText, { color: c.danger, fontFamily: "Inter_600SemiBold" }]}>
                Delete All
              </Text>
            </TouchableOpacity>
          </View>
          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, borderBottomWidth: 1 },
  iconBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, flex: 1, textAlign: "center" },
  body: { padding: 16, gap: 12 },
  netCard: { borderRadius: 16, borderWidth: 1, padding: 20, alignItems: "center", gap: 4 },
  netLabel: { fontSize: 11, letterSpacing: 0.8 },
  netValue: { fontSize: 36 },
  netSub: { fontSize: 13 },
  statsRow: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, padding: 12, borderRadius: 12, borderWidth: 1, alignItems: "center", gap: 4 },
  statLabel: { fontSize: 10, textAlign: "center" },
  statValue: { fontSize: 16 },
  renameBox: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 8 },
  renameLabel: { fontSize: 11, letterSpacing: 0.8 },
  renameInput: { height: 46, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  renameBtns: { flexDirection: "row", gap: 8 },
  ghostBtn: { flex: 1, borderWidth: 1, borderRadius: 10, minHeight: 48, alignItems: "center", justifyContent: "center" },
  ghostBtnText: { fontSize: 14 },
  primaryBtn: { flex: 1, borderRadius: 10, minHeight: 48, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { fontSize: 14 },
  sectionTitle: { fontSize: 16, marginTop: 4 },
  txRow: { flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1, overflow: "hidden", marginBottom: 6 },
  txAccent: { width: 4, height: "100%", minHeight: 50 },
  txType: { fontSize: 14, paddingLeft: 10, paddingTop: 10 },
  txDate: { fontSize: 12, paddingLeft: 10, paddingBottom: 10 },
  txAmt: { fontSize: 16, paddingRight: 12, paddingTop: 10 },
  txSettled: { fontSize: 11, paddingRight: 12, paddingBottom: 10 },
  showAllBtn: { alignItems: "center", justifyContent: "center", minHeight: 48, borderRadius: 12, borderWidth: 1 },
  showAllText: { fontSize: 13 },
  quickAddBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, padding: 14, borderRadius: 12, borderWidth: 1, marginTop: 4 },
  quickAddText: { fontSize: 14 },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 },
  actionBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 48, padding: 14, borderRadius: 12, borderWidth: 1 },
  actionText: { fontSize: 14 },
});
