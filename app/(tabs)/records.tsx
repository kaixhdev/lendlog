import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import ReanimatedSwipeable, { SwipeDirection, type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddRecordModal } from "@/components/AddRecordModal";
import { RecordCard } from "@/components/RecordCard";
import { useStorage } from "@/context/StorageContext";
import { useColors } from "@/hooks/useColors";
import { confirmAction, showNotice } from "@/lib/confirm";
import { formatAmount } from "@/lib/format";
import type { FilterType, Record, SortType } from "@/types";

const FILTERS: { label: string; value: FilterType }[] = [
  { label: "All", value: "all" },
  { label: "Lent", value: "lent" },
  { label: "Borrowed", value: "borrowed" },
  { label: "Pending", value: "pending" },
  { label: "Overdue", value: "overdue" },
  { label: "Settled", value: "settled" },
];

const SORTS: { label: string; value: SortType }[] = [
  { label: "Newest", value: "newest" },
  { label: "Oldest", value: "oldest" },
  { label: "Highest", value: "highest" },
  { label: "Lowest", value: "lowest" },
];

function SwipeAction({
  progress,
  label,
  icon,
  bgColor,
  fgColor,
}: {
  progress: SharedValue<number>;
  label: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  bgColor: string;
  fgColor: string;
}) {
  const animStyle = useAnimatedStyle(() => {
    const p = Math.min(progress.value, 1);
    return {
      opacity: interpolate(p, [0, 0.25, 1], [0, 0.6, 1]),
      transform: [{ scale: interpolate(p, [0, 1], [0.85, 1]) }],
    };
  });

  return (
    <Animated.View style={[styles.swipeAction, { backgroundColor: bgColor }, animStyle]}>
      <Feather name={icon} size={18} color={fgColor} />
      <Text style={[styles.swipeActionText, { color: fgColor, fontFamily: "Inter_600SemiBold" }]}>{label}</Text>
    </Animated.View>
  );
}

const SwipeableRecordRow = memo(function SwipeableRecordRow({
  record,
  currency,
  onSettle,
  onEdit,
  onPay,
  onDelete,
  primaryColor,
  primaryFg,
  dangerColor,
}: {
  record: Record;
  currency: string;
  onSettle: (id: string) => void;
  onEdit: (r: Record) => void;
  onPay: (r: Record) => void;
  onDelete: (id: string) => void;
  primaryColor: string;
  primaryFg: string;
  dangerColor: string;
}) {
  const swipeRef = useRef<SwipeableMethods | null>(null);

  const renderLeftActions = useCallback(
    (progress: SharedValue<number>) => (
      <SwipeAction
        progress={progress}
        label={record.settled ? "Unsettle" : "Settle"}
        icon={record.settled ? "rotate-ccw" : "check"}
        bgColor={primaryColor}
        fgColor={primaryFg}
      />
    ),
    [record.settled, primaryColor, primaryFg],
  );

  const renderRightActions = useCallback(
    (progress: SharedValue<number>) => (
      <SwipeAction
        progress={progress}
        label="Delete"
        icon="trash-2"
        bgColor={dangerColor}
        fgColor="#fff"
      />
    ),
    [dangerColor],
  );

  const handleOpen = useCallback(
    (direction: SwipeDirection) => {
      swipeRef.current?.close();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (direction === SwipeDirection.RIGHT) {
        onSettle(record.id);
      } else {
        onDelete(record.id);
      }
    },
    [onSettle, onDelete, record.id],
  );

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={2}
      leftThreshold={72}
      rightThreshold={72}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={renderLeftActions}
      renderRightActions={renderRightActions}
      onSwipeableOpen={handleOpen}
    >
      <RecordCard
        record={record}
        currency={currency}
        onSettle={onSettle}
        onEdit={onEdit}
        onPay={onPay}
        onDelete={onDelete}
      />
    </ReanimatedSwipeable>
  );
});

export default function RecordsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { markSettled, deleteRecord, getFilteredRecords, getSummary, settings, refresh } = useStorage();

  const [filter, setFilter] = useState<FilterType>("all");
  const [sort, setSort] = useState<SortType>("newest");
  const [search, setSearch] = useState("");
  const [editRecord, setEditRecord] = useState<Record | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [openPayment, setOpenPayment] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const f = params.filter;
    if (f && FILTERS.some((item) => item.value === f)) {
      setFilter(f as FilterType);
      router.setParams({ filter: undefined });
    }
  }, [params.filter, router]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  const records = useMemo(
    () => getFilteredRecords(filter, search, sort),
    [getFilteredRecords, filter, search, sort],
  );
  const recordsRef = useRef(records);
  recordsRef.current = records;

  const summary = getSummary();
  const currency = settings.currency;
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const fmt = (n: number) => formatAmount(n, currency, true);

  const handleSettle = useCallback(async (id: string) => {
    try {
      await markSettled(id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      showNotice("Error", "Could not update record status.");
    }
  }, [markSettled]);

  const handleEdit = useCallback((r: Record) => {
    setOpenPayment(false);
    setEditRecord(r);
    setShowModal(true);
  }, []);

  const handlePay = useCallback((r: Record) => {
    setOpenPayment(true);
    setEditRecord(r);
    setShowModal(true);
  }, []);

  const handleDelete = useCallback((id: string) => {
    const target = recordsRef.current.find((r) => r.id === id);
    const label = target ? `"${target.name}" (${formatAmount(target.amount, currency, false)})` : "this record";
    confirmAction(
      "Delete record?",
      `Delete ${label}? This cannot be undone.`,
      "Delete",
      async () => {
        try {
          await deleteRecord(id);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        } catch {
          showNotice("Error", "Could not delete record.");
        }
      },
    );
  }, [deleteRecord, currency]);

  const emptyComponent = useMemo(
    () => (
      <View style={styles.empty}>
        <Feather name="inbox" size={40} color={c.text3} />
        <Text style={[styles.emptyTitle, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>No records found</Text>
        <Text style={[styles.emptyText, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
          {search ? "Try a different search term" : "Change filter or add a record"}
        </Text>
      </View>
    ),
    [c.text2, c.text3, search],
  );

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 8, backgroundColor: c.background, borderBottomColor: c.border }]}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: c.text, fontFamily: "Inter_700Bold" }]}>Transactions</Text>
          <View style={[styles.badge, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.badgeText, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>{records.length}</Text>
          </View>
        </View>

        {/* Search */}
        <View style={[styles.searchBar, { backgroundColor: c.card, borderColor: c.border }]}>
          <Feather name="search" size={16} color={c.text3} />
          <TextInput
            placeholder="Search by name or note..."
            placeholderTextColor={c.text3}
            value={search}
            onChangeText={setSearch}
            style={[styles.searchInput, { color: c.text, fontFamily: "Inter_400Regular" }]}
          />
          {search.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearch("")}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Feather name="x" size={16} color={c.text3} />
            </TouchableOpacity>
          )}
        </View>

        {/* Summary strip */}
        <View style={styles.summaryStrip}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryVal, { color: c.primary, fontFamily: "Inter_700Bold" }]}>{fmt(summary.totalLent)}</Text>
            <Text style={[styles.summaryLabel, { color: c.text3, fontFamily: "Inter_400Regular" }]}>lent</Text>
          </View>
          <View style={[styles.summaryDivider, { backgroundColor: c.border }]} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryVal, { color: c.danger, fontFamily: "Inter_700Bold" }]}>{fmt(summary.totalBorrowed)}</Text>
            <Text style={[styles.summaryLabel, { color: c.text3, fontFamily: "Inter_400Regular" }]}>borrowed</Text>
          </View>
          <View style={[styles.summaryDivider, { backgroundColor: c.border }]} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryVal, { color: c.blue, fontFamily: "Inter_700Bold" }]}>{fmt(summary.pendingReceivable)}</Text>
            <Text style={[styles.summaryLabel, { color: c.text3, fontFamily: "Inter_400Regular" }]}>pending</Text>
          </View>
        </View>

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
          {FILTERS.map((item) => (
            <TouchableOpacity
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected: filter === item.value }}
              accessibilityLabel={`Filter by ${item.label}`}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setFilter(item.value); }}
              style={[styles.chip, { backgroundColor: filter === item.value ? c.primary : c.card, borderColor: filter === item.value ? c.primary : c.border }]}
            >
              <Text style={[styles.chipText, { color: filter === item.value ? c.primaryForeground : c.text2, fontFamily: "Inter_600SemiBold" }]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Sort chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
          {SORTS.map((item) => (
            <TouchableOpacity
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected: sort === item.value }}
              accessibilityLabel={`Sort by ${item.label}`}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSort(item.value); }}
              style={[styles.chip, { backgroundColor: sort === item.value ? c.card2 : "transparent", borderColor: sort === item.value ? c.primary : c.border }]}
            >
              <Text style={[styles.chipText, { color: sort === item.value ? c.primary : c.text3, fontFamily: "Inter_500Medium" }]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* List */}
      <FlatList
        data={records}
        keyExtractor={r => r.id}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === "android"}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        contentContainerStyle={[styles.list, { paddingBottom: Platform.OS === "web" ? 100 : insets.bottom + 90 }]}
        ListEmptyComponent={emptyComponent}
        renderItem={({ item }) => (
          <SwipeableRecordRow
            record={item}
            currency={currency}
            onSettle={handleSettle}
            onEdit={handleEdit}
            onPay={handlePay}
            onDelete={handleDelete}
            primaryColor={c.primary}
            primaryFg={c.primaryForeground}
            dangerColor={c.danger}
          />
        )}
      />

      <AddRecordModal
        visible={showModal}
        onClose={() => { setShowModal(false); setEditRecord(null); setOpenPayment(false); }}
        initialType={editRecord?.type ?? "lent"}
        editRecord={editRecord}
        openPayment={openPayment}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 6, borderBottomWidth: 1, gap: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 28 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, borderWidth: 1 },
  badgeText: { fontSize: 13 },
  searchBar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, height: 44, borderRadius: 12, borderWidth: 1 },
  searchInput: { flex: 1, fontSize: 14, height: 44 },
  summaryStrip: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  summaryItem: { flex: 1, alignItems: "center", gap: 2 },
  summaryVal: { fontSize: 16 },
  summaryLabel: { fontSize: 11 },
  summaryDivider: { width: 1, height: 30, marginHorizontal: 8 },
  chips: { gap: 8, paddingBottom: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, minHeight: 38, justifyContent: "center", borderRadius: 20, borderWidth: 1 },
  chipText: { fontSize: 13 },
  list: { padding: 16, gap: 0 },
  swipeAction: {
    width: 92,
    marginBottom: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  swipeActionText: { fontSize: 12 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80, gap: 8 },
  emptyTitle: { fontSize: 18 },
  emptyText: { fontSize: 14, textAlign: "center" },
});
