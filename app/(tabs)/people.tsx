import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { FlatList, Platform, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddRecordModal } from "@/components/AddRecordModal";
import { PersonCard } from "@/components/PersonCard";
import { PersonModal } from "@/components/PersonModal";
import { useStorage } from "@/context/StorageContext";
import { useColors } from "@/hooks/useColors";
import { isPersonSettled } from "@/lib/ledger";
import type { PersonStats, Record } from "@/types";

type PeopleFilter = "all" | "owes_you" | "you_owe" | "settled";

const PEOPLE_FILTERS: { label: string; value: PeopleFilter }[] = [
  { label: "All", value: "all" },
  { label: "Owes You", value: "owes_you" },
  { label: "You Owe", value: "you_owe" },
  { label: "Settled", value: "settled" },
];

export default function PeopleScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { getPeople, settings, refresh } = useStorage();

  const [selectedPerson, setSelectedPerson] = useState<PersonStats | null>(null);
  const [showPersonModal, setShowPersonModal] = useState(false);
  const [editRecord, setEditRecord] = useState<Record | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PeopleFilter>("all");
  const [refreshing, setRefreshing] = useState(false);

  const allPeople = getPeople();
  const currency = settings.currency;
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const people = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPeople.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (filter === "owes_you") return p.netBalance > 0;
      if (filter === "you_owe") return p.netBalance < 0;
      if (filter === "settled") return isPersonSettled(p);
      return true;
    });
  }, [allPeople, search, filter]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const handleLongPress = (person: PersonStats) => {
    setSelectedPerson(person);
    setShowPersonModal(true);
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 8, borderBottomColor: c.border }]}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: c.text, fontFamily: "Inter_700Bold" }]}>People</Text>
          <View style={[styles.badge, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.badgeText, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>{people.length}</Text>
          </View>
        </View>

        <View style={[styles.searchBar, { backgroundColor: c.card, borderColor: c.border }]}>
          <Feather name="search" size={16} color={c.text3} />
          <TextInput
            placeholder="Search people..."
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

        <FlatList
          horizontal
          data={PEOPLE_FILTERS}
          keyExtractor={(i) => i.value}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          renderItem={({ item }) => (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: filter === item.value }}
              accessibilityLabel={`Filter by ${item.label}`}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setFilter(item.value);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: filter === item.value ? c.primary : c.card,
                  borderColor: filter === item.value ? c.primary : c.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: filter === item.value ? c.primaryForeground : c.text2, fontFamily: "Inter_600SemiBold" },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      <FlatList
        data={people}
        keyExtractor={(p) => p.name.toLowerCase()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        contentContainerStyle={[styles.list, { paddingBottom: Platform.OS === "web" ? 100 : insets.bottom + 90 }]}
        ListEmptyComponent={() => (
          <View style={styles.empty}>
            <Feather name="users" size={40} color={c.text3} />
            <Text style={[styles.emptyTitle, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>
              {allPeople.length === 0 ? "No people yet" : "No matches"}
            </Text>
            <Text style={[styles.emptyText, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
              {allPeople.length === 0 ? "Add a lending record to see people here" : "Try a different search or filter"}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <PersonCard
            person={item}
            currency={currency}
            onTap={(person) => { setSelectedPerson(person); setShowPersonModal(true); }}
            onLongPress={handleLongPress}
          />
        )}
      />

      <PersonModal
        person={selectedPerson}
        visible={showPersonModal}
        onClose={() => setShowPersonModal(false)}
        onEditRecord={(record) => { setEditRecord(record); setShowEditModal(true); }}
      />

      <AddRecordModal
        visible={showEditModal}
        onClose={() => { setShowEditModal(false); setEditRecord(null); }}
        initialType={editRecord?.type ?? "lent"}
        editRecord={editRecord}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1, gap: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 28 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, borderWidth: 1 },
  badgeText: { fontSize: 13 },
  searchBar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, height: 44, borderRadius: 12, borderWidth: 1 },
  searchInput: { flex: 1, fontSize: 14, height: 44 },
  chips: { gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, minHeight: 34, justifyContent: "center", borderRadius: 20, borderWidth: 1 },
  chipText: { fontSize: 13 },
  list: { padding: 16 },
  empty: { alignItems: "center", paddingTop: 80, gap: 8 },
  emptyTitle: { fontSize: 18 },
  emptyText: { fontSize: 14, textAlign: "center" },
});
