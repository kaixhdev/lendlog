import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Platform, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddRecordModal } from "@/components/AddRecordModal";
import { BarChart } from "@/components/BarChart";
import { PersonModal } from "@/components/PersonModal";
import { PieChart } from "@/components/PieChart";
import { StatCard } from "@/components/StatCard";
import { useStorage } from "@/context/StorageContext";
import { useColors } from "@/hooks/useColors";
import { formatAmount } from "@/lib/format";
import type { PersonStats, Record } from "@/types";

const fmt = (n: number, currency: string) => formatAmount(n, currency, true);

export default function AnalyticsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { getSummary, getMonthlyData, getPeople, settings, refresh } = useStorage();

  const [selectedPerson, setSelectedPerson] = useState<PersonStats | null>(null);
  const [showPersonModal, setShowPersonModal] = useState(false);
  const [editRecord, setEditRecord] = useState<Record | null>(null);
  const [addPersonName, setAddPersonName] = useState<string | undefined>(undefined);
  const [showEditModal, setShowEditModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const summary = getSummary();
  const monthlyData = getMonthlyData();
  const people = getPeople();
  const currency = settings.currency;
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const topDebtors = useMemo(() => people.filter((p) => p.netBalance > 0).slice(0, 5), [people]);
  const topCreditors = useMemo(() => people.filter((p) => p.netBalance < 0).slice(0, 5), [people]);

  const settlementPct = useSharedValue(0);

  useEffect(() => {
    settlementPct.value = withTiming(summary.settlementRate, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [summary.settlementRate, settlementPct]);

  const settlementBarStyle = useAnimatedStyle(() => ({
    width: `${settlementPct.value}%`,
  }));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + 8, paddingBottom: Platform.OS === "web" ? 100 : insets.bottom + 90 },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: c.text, fontFamily: "Inter_700Bold" }]}>Analytics</Text>

        {/* Overview stats */}
        <View style={styles.statsRow}>
          <StatCard
            title="TOTAL LENT"
            value={fmt(summary.totalLent, currency)}
            color={c.primary}
            onPress={() => router.push({ pathname: "/records", params: { filter: "lent" } })}
          />
          <StatCard
            title="TOTAL BORROWED"
            value={fmt(summary.totalBorrowed, currency)}
            color={c.danger}
            onPress={() => router.push({ pathname: "/records", params: { filter: "borrowed" } })}
          />
        </View>
        <View style={styles.statsRow}>
          <StatCard
            title="RECEIVABLE"
            value={fmt(summary.pendingReceivable, currency)}
            color={c.blue}
            onPress={() => router.push({ pathname: "/records", params: { filter: "pending" } })}
          />
          <StatCard
            title="PAYABLE"
            value={fmt(summary.pendingPayable, currency)}
            color={c.orange}
            onPress={() => router.push({ pathname: "/records", params: { filter: "pending" } })}
          />
        </View>

        {summary.overdueCount > 0 && (
          <TouchableOpacity
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`${summary.overdueCount} overdue records, tap to review`}
            style={[styles.overdueCard, { backgroundColor: c.danger + "15", borderColor: c.danger + "45" }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push({ pathname: "/records", params: { filter: "overdue" } });
            }}
          >
            <View style={[styles.overdueIcon, { backgroundColor: c.danger + "25" }]}>
              <Feather name="alert-triangle" size={18} color={c.danger} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.overdueTitle, { color: c.danger, fontFamily: "Inter_700Bold" }]}>
                {summary.overdueCount} Overdue Record{summary.overdueCount !== 1 ? "s" : ""}
              </Text>
              <Text style={[styles.overdueSub, { color: c.text2, fontFamily: "Inter_400Regular" }]}>
                {fmt(summary.overdueAmount, currency)} past due date — tap to review
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={c.danger} />
          </TouchableOpacity>
        )}

        {/* Settlement rate */}
        <View style={[styles.settlementCard, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.settlementHeader}>
            <Text style={[styles.settlementTitle, { color: c.text, fontFamily: "Inter_600SemiBold" }]}>Settlement Rate</Text>
            <Text style={[styles.settlementPct, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{summary.settlementRate}%</Text>
          </View>
          <View style={[styles.progressBar, { backgroundColor: c.border }]}>
            <Animated.View style={[styles.progressFill, { backgroundColor: c.primary }, settlementBarStyle]} />
          </View>
          <Text style={[styles.settlementSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
            {summary.settledRecords} of {summary.totalRecords} records settled
          </Text>
        </View>

        {/* Pie chart */}
        <PieChart lent={summary.totalLent} borrowed={summary.totalBorrowed} currency={currency} />

        {/* Bar chart */}
        <BarChart data={monthlyData} currency={currency} />

        {/* Top debtors */}
        {topDebtors.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: c.text, fontFamily: "Inter_700Bold" }]}>Top Debtors</Text>
            <Text style={[styles.sectionSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>People who owe you</Text>
            {topDebtors.map((p, i) => (
              <TouchableOpacity
                key={p.name}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`${p.name} owes you ${fmt(p.netBalance, currency)}`}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedPerson(p);
                  setShowPersonModal(true);
                }}
                style={[styles.rankRow, { backgroundColor: c.card, borderColor: c.border }]}
              >
                <View style={[styles.rankNum, { backgroundColor: c.primary + "20" }]}>
                  <Text style={[styles.rankNumText, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rankName, { color: c.text, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>{p.name}</Text>
                  <Text style={[styles.rankSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>{p.recordCount} records</Text>
                </View>
                <Text style={[styles.rankAmt, { color: c.primary, fontFamily: "Inter_700Bold" }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(p.netBalance, currency)}</Text>
                <Feather name="chevron-right" size={16} color={c.text3} />
              </TouchableOpacity>
            ))}
          </>
        )}

        {/* Top creditors */}
        {topCreditors.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: c.text, fontFamily: "Inter_700Bold" }]}>Top Creditors</Text>
            <Text style={[styles.sectionSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>People you owe</Text>
            {topCreditors.map((p, i) => (
              <TouchableOpacity
                key={p.name}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`You owe ${p.name} ${fmt(Math.abs(p.netBalance), currency)}`}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedPerson(p);
                  setShowPersonModal(true);
                }}
                style={[styles.rankRow, { backgroundColor: c.card, borderColor: c.border }]}
              >
                <View style={[styles.rankNum, { backgroundColor: c.danger + "20" }]}>
                  <Text style={[styles.rankNumText, { color: c.danger, fontFamily: "Inter_700Bold" }]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rankName, { color: c.text, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>{p.name}</Text>
                  <Text style={[styles.rankSub, { color: c.text3, fontFamily: "Inter_400Regular" }]}>{p.recordCount} records</Text>
                </View>
                <Text style={[styles.rankAmt, { color: c.danger, fontFamily: "Inter_700Bold" }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(Math.abs(p.netBalance), currency)}</Text>
                <Feather name="chevron-right" size={16} color={c.text3} />
              </TouchableOpacity>
            ))}
          </>
        )}

        {summary.totalRecords === 0 && (
          <View style={styles.empty}>
            <Feather name="bar-chart-2" size={40} color={c.text3} />
            <Text style={[styles.emptyTitle, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>No data yet</Text>
            <Text style={[styles.emptyText, { color: c.text3, fontFamily: "Inter_400Regular" }]}>Add lending records to see analytics</Text>
          </View>
        )}
      </ScrollView>

      <PersonModal
        person={selectedPerson}
        visible={showPersonModal}
        onClose={() => setShowPersonModal(false)}
        onEditRecord={(record) => { setAddPersonName(undefined); setEditRecord(record); setShowEditModal(true); }}
        onAddRecord={(personName) => { setEditRecord(null); setAddPersonName(personName); setShowEditModal(true); }}
      />

      <AddRecordModal
        visible={showEditModal}
        onClose={() => { setShowEditModal(false); setEditRecord(null); setAddPersonName(undefined); }}
        initialType={editRecord?.type ?? "lent"}
        initialName={addPersonName}
        editRecord={editRecord}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 14 },
  title: { fontSize: 28 },
  statsRow: { flexDirection: "row", gap: 10 },
  overdueCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  overdueIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  overdueTitle: { fontSize: 15 },
  overdueSub: { fontSize: 12, marginTop: 2 },
  settlementCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  settlementHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  settlementTitle: { fontSize: 15 },
  settlementPct: { fontSize: 22 },
  progressBar: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: 8, borderRadius: 4 },
  settlementSub: { fontSize: 12 },
  sectionTitle: { fontSize: 18, marginTop: 4 },
  sectionSub: { fontSize: 13, marginTop: -8 },
  rankRow: { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 12, borderWidth: 1, gap: 12, marginBottom: 6 },
  rankNum: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  rankNumText: { fontSize: 14 },
  rankName: { fontSize: 15 },
  rankSub: { fontSize: 12 },
  rankAmt: { fontSize: 18, maxWidth: "42%" },
  empty: { alignItems: "center", paddingTop: 40, gap: 8 },
  emptyTitle: { fontSize: 18 },
  emptyText: { fontSize: 14, textAlign: "center" },
});
