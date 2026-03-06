import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
  ThemedAvatar,
  ThemedButton,
  ThemedCard,
  ThemedInput,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { APP_INFO } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { checkIsAdmin } from "@/services/adminService";
import { getMyActivePickupOrdersCount } from "@/services/pickupOrderService";
import { pickAndUploadAvatar, updateProfile } from "@/services/profileService";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ProfileScreen() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const { unreadCount, refreshUnreadCount } = useNotifications();
  const { theme } = useTheme();
  const colors = theme.colors;
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const insets = useSafeAreaInsets();

  const [isEditingName, setIsEditingName] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [isUpdating, setIsUpdating] = useState(false);
  const [isEditingAcademic, setIsEditingAcademic] = useState(false);
  const [program, setProgram] = useState(profile?.program || "");
  const [section, setSection] = useState(profile?.section || "");
  const [isUpdatingAcademic, setIsUpdatingAcademic] = useState(false);
  const [optimisticProfilePatch, setOptimisticProfilePatch] = useState<{
    full_name?: string | null;
    avatar_url?: string | null;
    program?: string | null;
    section?: string | null;
  }>({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasApprovedSpot, setHasApprovedSpot] = useState(false);
  const [activePickupCount, setActivePickupCount] = useState(0);
  const isOwnerStatusRefreshInProgressRef = useRef(false);
  const hasPendingOwnerStatusRefreshRef = useRef(false);
  const isPickupCountRefreshInProgressRef = useRef(false);
  const hasPendingPickupCountRefreshRef = useRef(false);

  const displayedFullName =
    optimisticProfilePatch.full_name ?? profile?.full_name ?? "";
  const displayedAvatarUrl =
    optimisticProfilePatch.avatar_url ?? profile?.avatar_url ?? null;
  const displayedProgram =
    optimisticProfilePatch.program ?? profile?.program ?? "";
  const displayedSection =
    optimisticProfilePatch.section ?? profile?.section ?? "";

  useEffect(() => {
    setFullName(profile?.full_name || "");
    setProgram(profile?.program || "");
    setSection(profile?.section || "");
    setOptimisticProfilePatch({});
  }, [
    profile?.avatar_url,
    profile?.full_name,
    profile?.program,
    profile?.section,
  ]);

  const checkAdminStatus = useCallback(async () => {
    if (!user) return;
    const adminStatus = await checkIsAdmin(user.id);
    setIsAdmin(adminStatus);
  }, [user]);

  const checkOwnerStatus = useCallback(
    async (forceRefresh = false) => {
      if (!user) return;
      try {
        // Include both directly owned stores and accepted collaborator stores.
        const ownedRestaurants = await getOwnedRestaurants(true, true, {
          forceRefresh,
        });
        const hasSpot = ownedRestaurants && ownedRestaurants.length > 0;
        setHasApprovedSpot(hasSpot);
      } catch (error) {
        logger.error("[Profile] Error checking owner status:", error);
        setHasApprovedSpot(false);
      }
    },
    [user],
  );

  const loadActivePickupCount = useCallback(async () => {
    if (!user) {
      setActivePickupCount(0);
      return;
    }
    const count = await getMyActivePickupOrdersCount();
    setActivePickupCount(count);
  }, [user]);

  const refreshOwnerStatus = useCallback(async () => {
    if (isOwnerStatusRefreshInProgressRef.current) {
      hasPendingOwnerStatusRefreshRef.current = true;
      return;
    }

    do {
      hasPendingOwnerStatusRefreshRef.current = false;
      isOwnerStatusRefreshInProgressRef.current = true;
      try {
        await checkOwnerStatus(true);
      } finally {
        isOwnerStatusRefreshInProgressRef.current = false;
      }
    } while (hasPendingOwnerStatusRefreshRef.current);
  }, [checkOwnerStatus]);

  const refreshActivePickupCountFromRealtime = useCallback(async () => {
    if (isPickupCountRefreshInProgressRef.current) {
      hasPendingPickupCountRefreshRef.current = true;
      return;
    }

    do {
      hasPendingPickupCountRefreshRef.current = false;
      isPickupCountRefreshInProgressRef.current = true;
      try {
        await loadActivePickupCount();
      } finally {
        isPickupCountRefreshInProgressRef.current = false;
      }
    } while (hasPendingPickupCountRefreshRef.current);
  }, [loadActivePickupCount]);

  // Use standardized pull-to-refresh with haptic feedback
  const { isRefreshing, handleRefresh } = usePullToRefresh(async () => {
    await Promise.all([
      refreshProfile(),
      refreshUnreadCount(),
      checkAdminStatus(),
      checkOwnerStatus(),
      loadActivePickupCount(),
    ]);
  });

  useEffect(() => {
    if (user) {
      checkAdminStatus();
      checkOwnerStatus();
      loadActivePickupCount();
    }
  }, [user, checkAdminStatus, checkOwnerStatus, loadActivePickupCount]);

  useRealtimeRefresh({
    tables: ["dining_spots", "restaurant_collaborators"],
    enabled: !!user,
    onRefresh: () => {
      void refreshOwnerStatus();
    },
  });

  // Auto-refresh when screen gains focus
  useFocusEffect(
    useCallback(() => {
      if (user) {
        void refreshOwnerStatus();
        refreshUnreadCount();
        void refreshActivePickupCountFromRealtime();
      }
    }, [
      user,
      refreshOwnerStatus,
      refreshUnreadCount,
      refreshActivePickupCountFromRealtime,
    ]),
  );

  useDomainRealtime({
    domain: "orders",
    subscriptions: user?.id
      ? [{ table: "pickup_orders", filter: `user_id=eq.${user.id}` }]
      : [],
    onRefresh: refreshActivePickupCountFromRealtime,
    enabled: !!user?.id,
    bufferMs: 300,
  });

  useRealtimeRefresh({
    tables: [],
    subscriptions: user?.id
      ? [
          {
            table: "users_profiles",
            channelName: `users_profile_${user.id}`,
            filter: `id=eq.${user.id}`,
          },
        ]
      : [],
    onRefresh: refreshProfile,
    enabled: !!user?.id,
    debounceMs: 250,
  });

  const handleUpdateName = async () => {
    if (!user || !fullName.trim()) {
      return;
    }

    const trimmedFullName = fullName.trim();
    const previousName = displayedFullName;

    setIsUpdating(true);
    setIsEditingName(false);
    setOptimisticProfilePatch((prev) => ({
      ...prev,
      full_name: trimmedFullName,
    }));
    try {
      const { error } = await updateProfile(user.id, {
        full_name: trimmedFullName,
      });

      if (error) {
        setOptimisticProfilePatch((prev) => ({
          ...prev,
          full_name: previousName,
        }));
        setIsEditingName(true);
        logger.error("[Profile] Update failed:", error.message);
      } else {
        void refreshProfile();
        // Silent success - no alert
      }
    } catch (err) {
      setOptimisticProfilePatch((prev) => ({
        ...prev,
        full_name: previousName,
      }));
      setIsEditingName(true);
      logger.error("[Profile] Error updating name:", err);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAvatarUpload = async () => {
    if (!user) return;

    try {
      setIsUpdating(true);

      // Use the pickAndUploadAvatar function from profileService
      const { url, error, cancelled } = await pickAndUploadAvatar(user.id);

      // User cancelled - just return silently
      if (cancelled) {
        return;
      }

      if (error) {
        showAlert({
          title: "Upload Failed",
          message: error.message,
          buttons: [{ text: "OK" }],
        });
        return;
      }

      if (url) {
        const previousAvatarUrl = displayedAvatarUrl;
        setOptimisticProfilePatch((prev) => ({ ...prev, avatar_url: url }));

        // Update the user profile with the new avatar URL
        const { error: updateError } = await updateProfile(user.id, {
          avatar_url: url,
        });

        if (updateError) {
          setOptimisticProfilePatch((prev) => ({
            ...prev,
            avatar_url: previousAvatarUrl,
          }));
          showAlert({
            title: "Update Failed",
            message: updateError.message,
            buttons: [{ text: "OK" }],
          });
          return;
        }

        // Refresh the profile to show the new avatar
        void refreshProfile();
        showAlert({
          title: "Success",
          message: "Profile picture updated successfully!",
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      logger.error("[Profile] Error uploading avatar:", error);
      showAlert({
        title: "Error",
        message: "Failed to upload profile picture. Please try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleUpdateAcademic = async () => {
    if (!user) return;
    const trimmedProgram = program.trim();
    const trimmedSection = section.trim();

    if (!trimmedProgram || !trimmedSection) {
      showAlert({
        title: "Program and Section Required",
        message:
          "Please fill in both program and section. These are required before pickup ordering is enabled.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setIsUpdatingAcademic(true);
    const previousProgram = displayedProgram;
    const previousSection = displayedSection;
    setIsEditingAcademic(false);
    setOptimisticProfilePatch((prev) => ({
      ...prev,
      program: trimmedProgram,
      section: trimmedSection,
    }));
    try {
      const { error } = await updateProfile(user.id, {
        program: trimmedProgram,
        section: trimmedSection,
      });

      if (error) {
        setOptimisticProfilePatch((prev) => ({
          ...prev,
          program: previousProgram,
          section: previousSection,
        }));
        setIsEditingAcademic(true);
        showAlert({
          title: "Update Failed",
          message: error.message,
          buttons: [{ text: "OK" }],
        });
        return;
      }

      void refreshProfile();
    } catch (error) {
      setOptimisticProfilePatch((prev) => ({
        ...prev,
        program: previousProgram,
        section: previousSection,
      }));
      setIsEditingAcademic(true);
      logger.error("[Profile] Error updating academic fields:", error);
    } finally {
      setIsUpdatingAcademic(false);
    }
  };

  const handleSignOut = async () => {
    showAlert({
      title: "Sign Out",
      message: "Are you sure you want to sign out?",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign Out",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut();
            } catch (error) {
              logger.error("[Profile] Error signing out:", error);
            }
          },
        },
      ],
    });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          colors={[colors.primary]}
          tintColor={colors.primary}
          progressBackgroundColor={colors.surface}
        />
      }
    >
      {AlertComponent}
      <Animated.View
        entering={FadeInDown.duration(500)}
        style={[styles.content, { paddingTop: insets.top + 16 }]}
      >
        <View style={styles.syncStatusRow}>
          <DomainSyncStatus domain="orders" />
        </View>
        {/* Profile Header */}
        <Animated.View
          entering={FadeInUp.delay(100).springify()}
          style={styles.profileHeader}
        >
          <View style={styles.avatarContainer}>
            <ThemedAvatar
              source={displayedAvatarUrl ? { uri: displayedAvatarUrl } : null}
              name={displayedFullName || user?.email}
              size="xl"
            />
            <SimplePressable
              style={[
                styles.cameraButton,
                theme.shadows.sm,
                { backgroundColor: colors.surface },
              ]}
              onPress={handleAvatarUpload}
              accessibilityLabel="Change profile photo"
              accessibilityRole="button"
              accessibilityHint="Opens image picker to select a new profile photo"
            >
              <Ionicons name="camera" size={20} color={colors.primary} />
            </SimplePressable>
          </View>

          {/* Name Section */}
          <View style={styles.nameSection}>
            {isEditingName ? (
              <View style={styles.editRow}>
                <View style={styles.nameInputContainer}>
                  <ThemedInput
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Enter your name"
                    editable={!isUpdating}
                  />
                </View>
                <SimplePressable
                  onPress={handleUpdateName}
                  disabled={isUpdating}
                  style={[
                    styles.iconButton,
                    { backgroundColor: colors.primary },
                  ]}
                  accessibilityLabel="Save name changes"
                  accessibilityRole="button"
                >
                  {isUpdating ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.textInverse}
                    />
                  ) : (
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={colors.textInverse}
                    />
                  )}
                </SimplePressable>
                <SimplePressable
                  onPress={() => {
                    setIsEditingName(false);
                    setFullName(displayedFullName);
                  }}
                  disabled={isUpdating}
                  style={[
                    styles.iconButton,
                    { backgroundColor: colors.backgroundSecondary },
                  ]}
                  accessibilityLabel="Cancel name editing"
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="close"
                    size={20}
                    color={colors.textSecondary}
                  />
                </SimplePressable>
              </View>
            ) : (
              <SimplePressable
                onPress={() => setIsEditingName(true)}
                style={styles.nameButton}
                accessibilityLabel={`Edit name. Current name: ${displayedFullName || "User"}`}
                accessibilityRole="button"
              >
                <ThemedText variant="h3" weight="bold">
                  {displayedFullName || "User"}
                </ThemedText>
                <Ionicons
                  name="pencil"
                  size={20}
                  color={colors.primary}
                  style={styles.pencilIcon}
                />
              </SimplePressable>
            )}
            <ThemedText variant="body" color="secondary" style={styles.email}>
              {user?.email}
            </ThemedText>
          </View>
        </Animated.View>

        {/* Account Information Card */}
        <Animated.View entering={FadeInDown.delay(200).springify()}>
          <ThemedCard style={styles.card}>
            <ThemedText variant="h4" weight="bold" style={styles.sectionTitle}>
              Account Information
            </ThemedText>

            <View
              style={[styles.infoRow, { borderBottomColor: colors.border }]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.successBackground },
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.infoContent}>
                <ThemedText variant="small" color="secondary">
                  Email Address
                </ThemedText>
                <ThemedText variant="body" weight="medium">
                  {user?.email}
                </ThemedText>
              </View>
            </View>

            <View
              style={[styles.infoRow, { borderBottomColor: colors.border }]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.infoBackground },
                ]}
              >
                <Ionicons name="school-outline" size={20} color={colors.info} />
              </View>
              <View style={styles.infoContent}>
                <ThemedText variant="small" color="secondary">
                  Program & Section
                </ThemedText>
                {isEditingAcademic ? (
                  <View style={styles.academicEditWrap}>
                    <ThemedInput
                      value={program}
                      onChangeText={setProgram}
                      placeholder="Program (e.g. BSM CS)"
                      editable={!isUpdatingAcademic}
                    />
                    <ThemedInput
                      value={section}
                      onChangeText={setSection}
                      placeholder="Section (e.g. 3A)"
                      editable={!isUpdatingAcademic}
                    />
                    <View style={styles.academicEditActions}>
                      <SimplePressable
                        onPress={handleUpdateAcademic}
                        disabled={isUpdatingAcademic}
                        style={[
                          styles.academicActionButton,
                          { backgroundColor: colors.primary },
                        ]}
                      >
                        {isUpdatingAcademic ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.textInverse}
                          />
                        ) : (
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color={colors.textInverse}
                          />
                        )}
                      </SimplePressable>
                      <SimplePressable
                        onPress={() => {
                          setIsEditingAcademic(false);
                          setProgram(displayedProgram || "");
                          setSection(displayedSection || "");
                        }}
                        disabled={isUpdatingAcademic}
                        style={[
                          styles.academicActionButton,
                          { backgroundColor: colors.backgroundSecondary },
                        ]}
                      >
                        <Ionicons
                          name="close"
                          size={18}
                          color={colors.textSecondary}
                        />
                      </SimplePressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.academicDisplayRow}>
                    <ThemedText variant="body" weight="medium">
                      {displayedProgram?.trim() || "Not set"} /{" "}
                      {displayedSection?.trim() || "Not set"}
                    </ThemedText>
                    <SimplePressable
                      onPress={() => setIsEditingAcademic(true)}
                      style={styles.academicEditButton}
                    >
                      <Ionicons
                        name="pencil"
                        size={18}
                        color={colors.primary}
                      />
                    </SimplePressable>
                  </View>
                )}
              </View>
            </View>

            <View style={styles.infoRow}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.successBackground },
                ]}
              >
                <Ionicons
                  name="calendar-outline"
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.infoContent}>
                <ThemedText variant="small" color="secondary">
                  Member Since
                </ThemedText>
                <ThemedText variant="body" weight="medium">
                  {profile?.created_at
                    ? new Date(profile.created_at).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })
                    : "N/A"}
                </ThemedText>
              </View>
            </View>
          </ThemedCard>
        </Animated.View>

        {/* Quick Actions */}
        <Animated.View entering={FadeInDown.delay(300).springify()}>
          <ThemedCard style={styles.card}>
            <ThemedText variant="h4" weight="bold" style={styles.sectionTitle}>
              Quick Actions
            </ThemedText>

            {/* Notifications */}
            <SimplePressable
              style={styles.actionRow}
              onPress={() => router.push("/notifications")}
              accessibilityLabel={`Notifications. ${unreadCount} unread`}
              accessibilityRole="button"
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.warningBackground },
                ]}
              >
                <Ionicons
                  name="notifications-outline"
                  size={20}
                  color={colors.warning}
                />
                {unreadCount > 0 && (
                  <View
                    style={[
                      styles.notificationBadge,
                      {
                        backgroundColor: colors.error,
                        borderColor: colors.surface,
                      },
                    ]}
                  >
                    <ThemedText
                      style={[
                        styles.notificationBadgeText,
                        { color: colors.textInverse },
                      ]}
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </ThemedText>
                  </View>
                )}
              </View>
              <View style={styles.infoContent}>
                <ThemedText variant="body" weight="medium">
                  Notifications
                </ThemedText>
                <ThemedText variant="small" color="secondary">
                  Price alerts & updates
                </ThemedText>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>

            {/* Settings - Most commonly used */}
            <SimplePressable
              style={styles.actionRow}
              onPress={() => router.push("/settings")}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.infoBackground },
                ]}
              >
                <Ionicons
                  name="settings-outline"
                  size={20}
                  color={colors.info}
                />
              </View>
              <View style={styles.infoContent}>
                <ThemedText variant="body" weight="medium">
                  Settings
                </ThemedText>
                <ThemedText variant="small" color="secondary">
                  Manage your preferences
                </ThemedText>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>

            {/* My Pickup Orders */}
            <SimplePressable
              style={styles.actionRow}
              onPress={() => router.push("/pickup-orders")}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.successBackground },
                ]}
              >
                <Ionicons
                  name="bag-handle-outline"
                  size={20}
                  color={colors.success}
                />
                {activePickupCount > 0 && (
                  <View
                    style={[
                      styles.notificationBadge,
                      {
                        backgroundColor: colors.success,
                        borderColor: colors.surface,
                      },
                    ]}
                  >
                    <ThemedText
                      style={[
                        styles.notificationBadgeText,
                        { color: colors.textInverse },
                      ]}
                    >
                      {activePickupCount > 99 ? "99+" : activePickupCount}
                    </ThemedText>
                  </View>
                )}
              </View>
              <View style={styles.infoContent}>
                <ThemedText variant="body" weight="medium">
                  My Pickup Orders
                </ThemedText>
                <ThemedText variant="small" color="secondary">
                  Track accepted, ready, denied
                </ThemedText>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>

            {/* Admin Dashboard Button - Only for admins */}
            {isAdmin ? (
              <SimplePressable
                style={styles.actionRow}
                onPress={() => safePush("/admin")}
              >
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.warningBackground },
                  ]}
                >
                  <Ionicons
                    name="shield-checkmark"
                    size={20}
                    color={colors.warning}
                  />
                </View>
                <View style={styles.infoContent}>
                  <ThemedText variant="body" weight="medium">
                    Admin Dashboard
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Manage stalls & users
                  </ThemedText>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.textSecondary}
                />
              </SimplePressable>
            ) : null}

            {/* Pop-up Stall Application - Only if user doesn't have an approved spot */}
            {!hasApprovedSpot && (
              <SimplePressable
                style={styles.actionRow}
                onPress={() => router.push("/submit-spot")}
              >
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.warningBackground },
                  ]}
                >
                  <Ionicons
                    name="storefront-outline"
                    size={20}
                    color={colors.warning}
                  />
                </View>
                <View style={styles.infoContent}>
                  <ThemedText variant="body" weight="medium">
                    Pop-up Stall Application
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Submit your pop-up stall
                  </ThemedText>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.textSecondary}
                />
              </SimplePressable>
            )}

            {/* Join a Store - Only if user doesn't have an approved spot */}
            {!hasApprovedSpot && (
              <SimplePressable
                style={styles.actionRow}
                onPress={() => router.push("/(owner)/join-team")}
              >
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.tealBackground },
                  ]}
                >
                  <Ionicons
                    name="people-outline"
                    size={20}
                    color={colors.teal}
                  />
                </View>
                <View style={styles.infoContent}>
                  <ThemedText variant="body" weight="medium">
                    Join Managing a Stall
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Collaborate with others
                  </ThemedText>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.textSecondary}
                />
              </SimplePressable>
            )}
          </ThemedCard>
        </Animated.View>

        {/* Sign Out Button */}
        <Animated.View entering={FadeInDown.delay(400).springify()}>
          <ThemedButton
            variant="primary"
            size="large"
            onPress={handleSignOut}
            leftIcon={
              <Ionicons
                name="log-out-outline"
                size={22}
                color={colors.textInverse}
              />
            }
            fullWidth
            style={[styles.signOutButton, { backgroundColor: colors.error }]}
          >
            Sign Out
          </ThemedButton>
        </Animated.View>

        <ThemedText variant="small" color="secondary" style={styles.version}>
          {APP_INFO.versionDisplay}
        </ThemedText>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  syncStatusRow: {
    marginBottom: 12,
  },
  profileHeader: {
    alignItems: "center",
    marginBottom: 32,
  },
  avatarContainer: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  cameraButton: {
    position: "absolute",
    bottom: 0,
    right: -8,
    borderRadius: 20,
    padding: 8,
  },
  nameSection: {
    alignItems: "center",
    width: "100%",
  },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    width: "100%",
    paddingHorizontal: 4,
  },
  nameInputContainer: {
    flex: 1,
  },
  nameInput: {
    flex: 1,
    minHeight: 44,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  nameButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pencilIcon: {
    marginLeft: 8,
  },
  email: {
    marginTop: 4,
  },
  card: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    marginBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoContent: {
    marginLeft: 12,
    flex: 1,
  },
  academicEditWrap: {
    gap: 8,
    marginTop: 8,
  },
  academicEditActions: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "flex-end",
  },
  academicActionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  academicDisplayRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  academicEditButton: {
    padding: 4,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    marginBottom: 8,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  signOutButton: {
    marginBottom: 16,
    marginTop: 24,
  },
  version: {
    textAlign: "center",
    marginBottom: 16,
  },
  notificationBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: "transparent",
  },
  notificationBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    lineHeight: 10,
    textAlign: "center",
    includeFontPadding: false,
  },
});
