import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
  ThemedAvatar,
  ThemedButton,
  ThemedCard,
  ThemedInput,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { APP_INFO } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { checkIsAdmin } from "@/services/adminService";
import { getPriceChangeNotifications } from "@/services/notificationService";
import { pickAndUploadAvatar, updateProfile } from "@/services/profileService";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";

export default function ProfileScreen() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const { theme } = useTheme();
  const colors = theme.colors;
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [isEditingName, setIsEditingName] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [isUpdating, setIsUpdating] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasApprovedSpot, setHasApprovedSpot] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const checkAdminStatus = useCallback(async () => {
    if (!user) return;
    const adminStatus = await checkIsAdmin(user.id);
    setIsAdmin(adminStatus);
  }, [user]);

  const checkNotificationCount = useCallback(async () => {
    if (!user) return;
    try {
      const notifications = await getPriceChangeNotifications(user.id, 100);
      const unread = notifications.filter((n) => !n.isRead).length;
      setUnreadNotifications(unread);
    } catch (error) {
      logger.error("[Profile] Error checking notifications:", error);
    }
  }, [user]);

  const checkOwnerStatus = useCallback(async () => {
    if (!user) return;
    try {
      // Check if user owns any restaurants directly via dining_spots.owner_id
      const ownedRestaurants = await getOwnedRestaurants(true);
      const hasSpot = ownedRestaurants && ownedRestaurants.length > 0;
      setHasApprovedSpot(hasSpot);
    } catch (error) {
      logger.error("[Profile] Error checking owner status:", error);
      setHasApprovedSpot(false);
    }
  }, [user]);

  // Use standardized pull-to-refresh with haptic feedback
  const { isRefreshing, handleRefresh } = usePullToRefresh(async () => {
    await Promise.all([
      refreshProfile(),
      checkAdminStatus(),
      checkOwnerStatus(),
      checkNotificationCount(),
    ]);
  });

  useEffect(() => {
    if (user) {
      checkAdminStatus();
      checkOwnerStatus();
      checkNotificationCount();
    }
  }, [user, checkAdminStatus, checkOwnerStatus, checkNotificationCount]);

  // Auto-refresh when screen gains focus
  useFocusEffect(
    useCallback(() => {
      if (user) {
        checkOwnerStatus();
        checkNotificationCount();
      }
    }, [user, checkOwnerStatus, checkNotificationCount]),
  );

  const handleUpdateName = async () => {
    if (!user || !fullName.trim()) {
      return;
    }

    setIsUpdating(true);
    try {
      const { error } = await updateProfile(user.id, {
        full_name: fullName.trim(),
      });

      if (error) {
        logger.error("[Profile] Update failed:", error.message);
      } else {
        await refreshProfile();
        setIsEditingName(false);
        // Silent success - no alert
      }
    } catch (err) {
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
        // Update the user profile with the new avatar URL
        const { error: updateError } = await updateProfile(user.id, {
          avatar_url: url,
        });

        if (updateError) {
          showAlert({
            title: "Update Failed",
            message: updateError.message,
            buttons: [{ text: "OK" }],
          });
          return;
        }

        // Refresh the profile to show the new avatar
        await refreshProfile();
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
        />
      }
    >
      {AlertComponent}
      <Animated.View entering={FadeInDown.duration(500)} style={styles.content}>
        {/* Notifications Bell */}
        <TouchableOpacity
          style={[
            styles.notificationButton,
            { backgroundColor: colors.surface },
            theme.shadows.sm,
          ]}
          onPress={() => {
            haptics.light();
            router.push("/notifications" as "/settings");
          }}
          accessibilityLabel={`Notifications${unreadNotifications > 0 ? `, ${unreadNotifications} unread` : ""}`}
          accessibilityRole="button"
        >
          <Ionicons
            name="notifications-outline"
            size={24}
            color={colors.text}
          />
          {unreadNotifications > 0 && (
            <View
              style={[
                styles.notificationBadge,
                { backgroundColor: colors.error },
              ]}
            >
              <Text style={styles.notificationBadgeText}>
                {unreadNotifications > 99 ? "99+" : unreadNotifications}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Profile Header */}
        <Animated.View
          entering={FadeInUp.delay(100).springify()}
          style={styles.profileHeader}
        >
          <View style={styles.avatarContainer}>
            <ThemedAvatar
              source={profile?.avatar_url ? { uri: profile.avatar_url } : null}
              name={profile?.full_name || user?.email}
              size="xl"
            />
            <TouchableOpacity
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
            </TouchableOpacity>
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
                <TouchableOpacity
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
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Ionicons name="checkmark" size={20} color="white" />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setIsEditingName(false);
                    setFullName(profile?.full_name || "");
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
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setIsEditingName(true)}
                style={styles.nameButton}
                accessibilityLabel={`Edit name. Current name: ${profile?.full_name || "User"}`}
                accessibilityRole="button"
              >
                <ThemedText variant="h3" weight="bold">
                  {profile?.full_name || "User"}
                </ThemedText>
                <Ionicons
                  name="pencil"
                  size={20}
                  color={colors.primary}
                  style={styles.pencilIcon}
                />
              </TouchableOpacity>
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

            {/* Settings - Most commonly used */}
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => router.push("/settings")}
            >
              <View style={[styles.iconCircle, { backgroundColor: "#E3F2FD" }]}>
                <Ionicons name="settings-outline" size={20} color="#2196F3" />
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
            </TouchableOpacity>

            {/* Admin Dashboard Button - Only for admins */}
            {isAdmin && (
              <TouchableOpacity
                style={styles.actionRow}
                onPress={() => safePush("/admin")}
              >
                <View
                  style={[styles.iconCircle, { backgroundColor: "#FFE0B2" }]}
                >
                  <Ionicons name="shield-checkmark" size={20} color="#FF6F00" />
                </View>
                <View style={styles.infoContent}>
                  <ThemedText variant="body" weight="medium">
                    Admin Dashboard
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Manage eateries & users
                  </ThemedText>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            )}

            {/* Submit Eatery - Only if user doesn't have an approved spot */}
            {!hasApprovedSpot && (
              <TouchableOpacity
                style={styles.actionRow}
                onPress={() => router.push("/submit-spot")}
              >
                <View
                  style={[styles.iconCircle, { backgroundColor: "#FFF3E0" }]}
                >
                  <Ionicons
                    name="storefront-outline"
                    size={20}
                    color="#FF9800"
                  />
                </View>
                <View style={styles.infoContent}>
                  <ThemedText variant="body" weight="medium">
                    Submit Eatery
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Share your favorite spots
                  </ThemedText>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            )}

            {/* Join a Store - Only if user doesn't have an approved spot */}
            {!hasApprovedSpot && (
              <TouchableOpacity
                style={styles.actionRow}
                onPress={() => router.push("/(owner)/join-team")}
              >
                <View
                  style={[styles.iconCircle, { backgroundColor: "#E0F7FA" }]}
                >
                  <Ionicons name="people-outline" size={20} color="#00ACC1" />
                </View>
                <View style={styles.infoContent}>
                  <ThemedText variant="body" weight="medium">
                    Join a Store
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
              </TouchableOpacity>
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
              <Ionicons name="log-out-outline" size={22} color="white" />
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
    paddingBottom: 16,
    marginBottom: 16,
    borderBottomWidth: 1,
  },
  infoContent: {
    marginLeft: 12,
    flex: 1,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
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
  notificationButton: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  notificationBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
});
