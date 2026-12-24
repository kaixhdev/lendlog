import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, TouchableOpacity, View, Text,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddRecordModal } from "@/components/AddRecordModal";
import { LendLogBrandLockup } from "@/components/BrandLogo";
import { RecordCard } from "@/components/RecordCard";
import { StatCard } from "@/components/StatCard";
import { UpdateModal } from "@/components/UpdateModal";
import { useLaunchSplash } from "@/context/LaunchSplashContext";
import { useStorage } from "@/context/StorageContext";
import { useColors } from "@/hooks/useColors";
import { resolveProfilePhotoSource } from "@/lib/branding";
import { showNotice } from "@/lib/confirm";
import { formatAmount } from "@/lib/format";
import {
  GITHUB_LATEST_RELEASE_API,
  parseLatestRelease,
  shouldCheckForUpdates,
  UPDATE_CHECK_LAST_TS_KEY,
  type ReleaseInfo,
} from "@/lib/updateCheck";
import type { Record } from "@/types";
import pkg from "../../package.json";

const fmt = (n: number, currency: string) => formatAmount(n, currency, true);

export default function HomeScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    records,
    settings,
    loading,
    hasCompletedOnboarding,
    markSettled,
    deleteRecord,
    getFilteredRecords,
    getSummary,
    refresh,
  } = useStorage();

  React.useEffect(() => {
    if (!loading && !hasCompletedOnboarding) {
      router.replace("/onboarding");
    }
  }, [loading, hasCompletedOnboarding, router]);

  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<"lent" | "borrowed">("lent");
  const [editRecord, setEditRecord] = useState<Record | null>(null);
  const [openPayment, setOpenPayment] = useState(false);
  const [showFabMenu, setShowFabMenu] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updateRelease, setUpdateRelease] = useState<ReleaseInfo | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const currentVersion = Constants.expoConfig?.version ?? pkg.version;

  React.useEffect(() => {
    if (loading || !hasCompletedOnboarding) return;
    let cancelled = false;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;

    AsyncStorage.getItem(UPDATE_CHECK_LAST_TS_KEY)
      .then((raw) => {
        const lastTs = raw ? Number(raw) : null;
        if (cancelled || !shouldCheckForUpdates(lastTs)) return null;
        timer = setTimeout(() => controller.abort(), 5000);
        return fetch(GITHUB_LATEST_RELEASE_API, {
          headers: { Accept: "application/vnd.github+json" },
          signal: controller.signal,
        });
      })
      .then((res) => {
        if (!res) return null;
        AsyncStorage.setItem(UPDATE_CHECK_LAST_TS_KEY, String(Date.now())).catch(() => {});
        return res.ok ? res.json() : null;
      })
      .then((json) => {
        if (cancelled || !json) return;
        const rel = parseLatestRelease(json, currentVersion);
        if (rel) {
          setUpdateRelease(rel);
          setShowUpdateModal(true);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (timer) clearTimeout(timer);
      });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      controller.abort();
    };
  }, [loading, hasCompletedOnboarding, currentVersion]);

  const summary = getSummary();
  const currency = settings.currency;
  const profileImgSource = resolveProfilePhotoSource(settings.profilePhoto);
  const recentRecords = useMemo(
    () => getFilteredRecords("all", "", "newest").slice(0, 5),
    [getFilteredRecords],
  );
  const { splashActive, registerHeaderTarget, screenReveal } = useLaunchSplash();
  const brandRef = useRef<View>(null);

  const revealBodyStyle = useAnimatedStyle(() => ({
    opacity: screenReveal.value,
    transform: [
      { translateY: interpolate(screenReveal.value, [0, 1], [12, 0], Extrapolation.CLAMP) },
      { scale: interpolate(screenReveal.value, [0, 1], [0.985, 1], Extrapolation.CLAMP) },
    ],
  }));

  const revealFadeStyle = useAnimatedStyle(() => ({
    opacity: screenReveal.value,
  }));

  const fabProgress = useSharedValue(0);

  useEffect(() => {
    fabProgress.value = withTiming(showFabMenu ? 1 : 0, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [showFabMenu, fabProgress]);

  useEffect(() => {
    if (!showFabMenu) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setShowFabMenu(false);
      return true;
    });
    return () => sub.remove();
  }, [showFabMenu]);

  const fabBackdropStyle = useAnimatedStyle(() => ({
    opacity: fabProgress.value,
  }));

  const fabMenuStyle = useAnimatedStyle(() => ({
    opacity: fabProgress.value,
    transform: [
      { translateY: (1 - fabProgress.value) * 18 },
      { scale: 0.94 + 0.06 * fabProgress.value },
    ],
  }));

  const fabIconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${fabProgress.value * 45}deg` }],
  }));

  const reportBrandTarget = useCallback(() => {
    if (loading || !hasCompletedOnboarding) return;
    requestAnimationFrame(() => {
      brandRef.current?.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          registerHeaderTarget({ x, y, width, height, hasLogo: true });
        }
      });
    });
  }, [loading, hasCompletedOnboarding, insets.top, registerHeaderTarget]);

  useEffect(() => {
    reportBrandTarget();
  }, [reportBrandTarget]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  const openAdd = useCallback((type: "lent" | "borrowed") => {
    setShowFabMenu(false);
    setEditRecord(null);
    setOpenPayment(false);
    setModalType(type);
    setShowModal(true);
  }, []);

  const openEdit = useCallback((record: Record) => {
    setEditRecord(record);
    setOpenPayment(false);
    setModalType(record.type);
    setShowModal(true);
  }, []);

  const openPay = useCallback((record: Record) => {
    setEditRecord(record);
    setOpenPayment(true);
    setModalType(record.type);
    setShowModal(true);
  }, []);

  const handleSettle = useCallback(async (id: string) => {
    try {
      await markSettled(id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      showNotice("Error", "Could not update record status.");
    }
  }, [markSettled]);

  const netColor = summary.netBalance > 0 ? c.primary : summary.netBalance < 0 ? c.danger : c.text2;
  const netLabel = summary.netBalance > 0 ? "People owe you money" : summary.netBalance < 0 ? "You owe money" : "All settled";
  const profileInitial = (settings.profileName.trim() || "L").charAt(0).toUpperCase();

  if (loading || !hasCompletedOnboarding) {
    return null;
  }

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topPad + 10 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <View
            ref={brandRef}
            collapsable={false}
            onLayout={reportBrandTarget}
            style={{ opacity: splashActive ? 0 : 1 }}
            accessibilityRole="header"
            accessibilityLabel="LendLog"
          >
            <LendLogBrandLockup
              textColor={c.text}
              accentColor={c.primary}
              fontSize={23}
              iconSize={30}
            />
          </View>
          <Animated.View style={revealFadeStyle}>
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.push("/profile"); }}
              style={[styles.profileBtn, { backgroundColor: c.card, borderColor: c.border }]}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Open Profile"
            >
              {profileImgSource ? (
                <Image source={profileImgSource} style={styles.profileImg} contentFit="cover" />
              ) : (
                <Text style={[styles.profileInitial, { color: c.primary, fontFamily: "Inter_700Bold" }]}>
                  {profileInitial}
                </Text>
              )}
            </TouchableOpacity>
          </Animated.View>
        </View>

        <Animated.View style={[styles.revealBody, revealBodyStyle]}>
          {/* Hero Balance Card */}
        <View style={[styles.heroCard, { backgroundColor: c.greenCard, borderColor: c.border }]}>
          <Text style={[styles.heroLabel, { color: c.primary, fontFamily: "Inter_600SemiBold" }]}>NET BALANCE</Text>
          <Text
            style={[styles.heroAmount, { color: netColor, fontFamily: "Inter_700Bold" }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {summary.netBalance === 0 ? fmt(0, currency) : (summary.netBalance > 0 ? "+" : "-") + fmt(summary.netBalance, currency)}
          </Text>
          <Text style={[styles.heroSub, { color: c.text2, fontFamily: "Inter_400Regular" }]}>{netLabel}</Text>
          <View style={[styles.heroDivider, { backgroundColor: c.border }]} />
          <View style={styles.heroFooter}>
            <Text style={[styles.heroFooterText, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
              {summary.settlementRate}% settled
            </Text>
            <Text style={[styles.heroFooterText, { color: c.text3, fontFamily: "Inter_400Regular" }]}>
              {summary.totalRecords} record{summary.totalRecords !== 1 ? "s" : ""}
            </Text>
          </View>
        </View>

        {summary.overdueCount > 0 && (
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.overdueBanner, { backgroundColor: c.danger + "15", borderColor: c.danger + "45" }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push({ pathname: "/records", params: { filter: "overdue" } });
            }}
          >
            <Feather name="alert-circle" size={18} color={c.danger} />
            <Text style={[styles.overdueText, { color: c.danger, fontFamily: "Inter_600SemiBold" }]}>
              {summary.overdueCount} overdue ({fmt(summary.overdueAmount, currency)})
            </Text>
            <Feather name="chevron-right" size={16} color={c.danger} />
          </TouchableOpacity>
        )}

        {/* Quick Actions */}
        <Text style={[styles.sectionTitle, { color: c.text, fontFamily: "Inter_700Bold" }]}>Quick Actions</Text>
        <View style={styles.quickActions}>
          {[
            { icon: "arrow-up-right", label: "Lent", color: c.primary, bg: c.primary + "20", action: () => openAdd("lent") },
            { icon: "arrow-down-left", label: "Borrowed", color: c.danger, bg: c.danger + "20", action: () => openAdd("borrowed") },
            { icon: "list", label: "History", color: c.blue, bg: c.blue + "20", action: () => router.push("/records") },
            { icon: "users", label: "People", color: c.orange, bg: c.orange + "20", action: () => router.push("/people") },
          ].map((item, i) => (
            <TouchableOpacity key={i} style={[styles.quickTile, { backgroundColor: c.card, borderColor: c.border }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); item.action(); }}>
              <View style={[styles.quickIcon, { backgroundColor: item.bg }]}>
                <Feather name={item.icon as any} size={20} color={item.color} />
              </View>
              <Text style={[styles.quickLabel, { color: c.text, fontFamily: "Inter_500Medium" }]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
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
              subtitle="pending"
              onPress={() => router.push({ pathname: "/records", params: { filter: "pending" } })}
            />
            <StatCard
              title="PAYABLE"
              value={fmt(summary.pendingPayable, currency)}
              color={c.orange}
              subtitle="pending"
              onPress={() => router.push({ pathname: "/records", params: { filter: "pending" } })}
            />
          </View>
        </View>

        {/* Recent Activity */}
        <Text style={[styles.sectionTitle, { color: c.text, fontFamily: "Inter_700Bold" }]}>Recent Activity</Text>
        {recentRecords.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: c.card, borderColor: c.border }]}>
            <Feather name="inbox" size={32} color={c.text3} />
            <Text style={[styles.emptyTitle, { color: c.text2, fontFamily: "Inter_600SemiBold" }]}>No records yet</Text>
            <Text style={[styles.emptyText, { color: c.text3, fontFamily: "Inter_400Regular" }]}>Tap + to add your first lending record</Text>
          </View>
        ) : (
          recentRecords.map(r => (
            <RecordCard
              key={r.id}
              record={r}
              currency={currency}
              onSettle={handleSettle}
              onEdit={openEdit}
              onPay={openPay}
            />
          ))
        )}

        {records.length > 5 && (
          <TouchableOpacity
            style={[styles.seeAllBtn, { borderColor: c.border }]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.push("/records"); }}
          >
            <Text style={[styles.seeAllText, { color: c.primary, fontFamily: "Inter_600SemiBold" }]}>See All Records ({records.length})</Text>
            <Feather name="arrow-right" size={16} color={c.primary} />
          </TouchableOpacity>
        )}

          <View style={{ height: 90 }} />
        </Animated.View>
      </ScrollView>

      {/* In-Tree Speed-Dial Overlay */}
      <Animated.View
        pointerEvents={showFabMenu ? "auto" : "none"}
        accessibilityElementsHidden={!showFabMenu}
        importantForAccessibility={showFabMenu ? "auto" : "no-hide-descendants"}
        style={[styles.fabOverlay, fabBackdropStyle]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowFabMenu(false)} />
        <Animated.View
          style={[
            styles.fabMenu,
            {
              backgroundColor: c.card,
              borderColor: c.border,
              bottom: Platform.OS === "web" ? 100 : 88,
            },
            fabMenuStyle,
          ]}
        >
          <TouchableOpacity style={[styles.fabMenuBtn, { backgroundColor: c.primary }]} onPress={() => openAdd("lent")}>
            <Feather name="arrow-up-right" size={18} color={c.primaryForeground} />
            <Text style={[styles.fabMenuText, { color: c.primaryForeground, fontFamily: "Inter_700Bold" }]}>I Lent Money</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.fabMenuBtn, { backgroundColor: c.danger }]} onPress={() => openAdd("borrowed")}>
            <Feather name="arrow-down-left" size={18} color="#fff" />
            <Text style={[styles.fabMenuText, { color: "#fff", fontFamily: "Inter_700Bold" }]}>I Borrowed Money</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>

      {/* FAB */}
      <Animated.View
        style={[
          styles.fab,
          { backgroundColor: c.primary, bottom: Platform.OS === "web" ? 32 : 20 },
          revealFadeStyle,
        ]}
      >
        <TouchableOpacity
          style={styles.fabTouch}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setShowFabMenu((v) => !v); }}
          accessibilityRole="button"
          accessibilityLabel={showFabMenu ? "Close add record menu" : "Add lending or borrowing record"}
        >
          <Animated.View style={fabIconStyle}>
            <Feather name="plus" size={26} color={c.primaryForeground} />
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>

      <AddRecordModal
        visible={showModal}
        onClose={() => { setShowModal(false); setEditRecord(null); setOpenPayment(false); }}
        initialType={modalType}
        editRecord={editRecord}
        openPayment={openPayment}
      />

      <UpdateModal
        visible={showUpdateModal}
        currentVersion={currentVersion}
        release={updateRelease}
        onDismiss={() => setShowUpdateModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 14 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  profileBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 1.5 },
  profileImg: { width: 38, height: 38, borderRadius: 19 },
  profileInitial: { fontSize: 17 },
  heroCard: { borderRadius: 20, borderWidth: 1, padding: 24, gap: 6, alignItems: "center" },
  revealBody: { gap: 14 },
  heroLabel: { fontSize: 12, letterSpacing: 1 },
  heroAmount: { fontSize: 48, maxWidth: "100%" },
  heroSub: { fontSize: 14 },
  heroDivider: { width: "100%", height: 1, marginVertical: 8 },
  heroFooter: { flexDirection: "row", justifyContent: "space-between", width: "100%" },
  heroFooterText: { fontSize: 13 },
  sectionTitle: { fontSize: 18, marginTop: 4 },
  quickActions: { flexDirection: "row", gap: 10 },
  quickTile: { flex: 1, alignItems: "center", padding: 14, borderRadius: 16, borderWidth: 1, gap: 8 },
  quickIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  quickLabel: { fontSize: 12 },
  statsGrid: { gap: 10 },
  statsRow: { flexDirection: "row", gap: 10 },
  emptyState: { padding: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 16 },
  emptyText: { fontSize: 13, textAlign: "center" },
  seeAllBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  seeAllText: { fontSize: 15 },
  fab: { position: "absolute", right: 20, width: 58, height: 58, borderRadius: 29, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 12, zIndex: 21 },
  fabTouch: { width: "100%", height: "100%", borderRadius: 29, alignItems: "center", justifyContent: "center" },
  fabOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)", zIndex: 20, elevation: 10 },
  overdueBanner: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1 },
  overdueText: { flex: 1, fontSize: 13 },
  fabMenu: { position: "absolute", right: 20, left: 20, borderRadius: 20, borderWidth: 1, padding: 16, gap: 10, zIndex: 20, elevation: 10 },
  fabMenuBtn: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, borderRadius: 14 },
  fabMenuText: { fontSize: 16 },
});
