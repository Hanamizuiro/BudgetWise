import OfflineMapSettings from "@/components/features/map/OfflineMapSettings";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
  ThemedCard,
  ThemedInput,
  ThemedSwitch,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { useToast } from "@/components/ui/Toast";
import { APP_INFO } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationContext";
import {
  DeleteAccountFormData,
  deleteAccountSchema,
  InviteCodeFormData,
  inviteCodeSchema,
  SupportTicketFormData,
  supportTicketSchema,
} from "@/lib/validations";
import { getMapStyle, setMapStyle } from "@/services/appSettings";
import {
  deleteUserAccount,
  getCurrentUser,
  reauthenticateWithPassword,
} from "@/services/authService";
import {
  acceptInvite,
  getMyCollaborations,
  leaveCollaboration,
} from "@/services/collaboratorService";
import {
  getNotificationPreferences,
  NotificationPreferences,
  updateNotificationPreferences,
} from "@/services/notificationService";
import { getOwnerStatus } from "@/services/spotSubmissionService";
import { submitSupportMessage } from "@/services/supportService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const { theme, toggleTheme, isDark } = useTheme();
  const { user } = useAuth();
  const { notificationsEnabled: _notificationsEnabled, pushSupported } =
    useNotifications();
  const router = useRouter();
  const colors = theme.colors;
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();

  // Owner status
  const [isOwner, setIsOwner] = useState(false);

  // Collaboration status
  const [collaborations, setCollaborations] = useState<
    { id: string; name: string; owner_name: string }[]
  >([]);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  // Password confirmation modal state
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Help & Support modal state
  const [helpModalVisible, setHelpModalVisible] = useState(false);

  // Invite code form
  const {
    control: inviteControl,
    handleSubmit: handleInviteSubmit,
    reset: resetInviteForm,
    formState: { errors: inviteErrors },
  } = useForm<InviteCodeFormData>({
    resolver: zodResolver(inviteCodeSchema),
    defaultValues: { code: "" },
  });

  // Delete account form
  const {
    control: deleteControl,
    handleSubmit: handleDeleteSubmit,
    reset: resetDeleteForm,
    formState: { errors: deleteErrors },
  } = useForm<DeleteAccountFormData>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: "" },
  });

  // Support ticket form
  const {
    control: supportControl,
    handleSubmit: handleSupportSubmit,
    reset: resetSupportForm,
    watch: watchSupport,
    setValue: setSupportValue,
    formState: { errors: supportErrors },
  } = useForm<SupportTicketFormData>({
    resolver: zodResolver(supportTicketSchema),
    defaultValues: { type: "question", subject: "", message: "" },
  });

  const supportType = watchSupport("type");

  // Offline maps modal state
  const [showOfflineMapsModal, setShowOfflineMapsModal] = useState(false);

  // Map style state
  const [currentMapStyle, setCurrentMapStyle] = useState<
    "streets" | "satellite" | "satellite-streets" | "light" | "dark"
  >("streets");

  // Notification preferences state
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    priceChangeAlerts: true,
    priceDropOnly: false,
    minPriceChangePercent: 5.0,
    favoriteSpotAlerts: true,
    promotionAlerts: true,
    reviewReplies: true,
    quietHoursStart: null,
    quietHoursEnd: null,
  });
  const [loadingPrefs, setLoadingPrefs] = useState(true);

  // Load notification preferences
  useEffect(() => {
    const loadPrefs = async () => {
      if (!user) return;
      try {
        const prefs = await getNotificationPreferences(user.id);
        setNotifPrefs(prefs);
      } catch (error) {
        logger.error("[Settings] Error loading notification prefs:", error);
      } finally {
        setLoadingPrefs(false);
      }
    };
    loadPrefs();
  }, [user]);

  // Load map style preference
  useEffect(() => {
    const loadMapStylePref = async () => {
      try {
        const style = await getMapStyle();
        setCurrentMapStyle(style);
      } catch (error) {
        logger.error("[Settings] Error loading map style:", error);
      }
    };
    loadMapStylePref();
  }, []);

  // Update notification preference
  const handleNotifPrefChange = useCallback(
    async (key: keyof NotificationPreferences, value: boolean) => {
      if (!user) return;

      // Optimistic update
      setNotifPrefs((prev) => ({ ...prev, [key]: value }));

      try {
        const success = await updateNotificationPreferences(user.id, {
          [key]: value,
        });
        if (!success) {
          // Revert on failure
          setNotifPrefs((prev) => ({ ...prev, [key]: !value }));
          showToast({ message: "Failed to update preference", type: "error" });
        }
      } catch (_error) {
        setNotifPrefs((prev) => ({ ...prev, [key]: !value }));
        showToast({ message: "Failed to update preference", type: "error" });
      }
    },
    [user, showToast],
  );

  // Handle map style change
  const handleMapStyleChange = useCallback(
    async (
      style: "streets" | "satellite" | "satellite-streets" | "light" | "dark",
    ) => {
      // Optimistic update
      setCurrentMapStyle(style);

      try {
        await setMapStyle(style);
        showToast({ message: "Map style updated", type: "success" });
      } catch (_error) {
        logger.error("[Settings] Failed to save map style:", _error);
        showToast({ message: "Failed to update map style", type: "error" });
      }
    },
    [showToast],
  );

  // Check owner status on mount
  const checkOwnerStatus = useCallback(async () => {
    if (!user) return;
    try {
      const status = await getOwnerStatus(user.id);
      setIsOwner(status !== null);

      // Also check collaborations
      const collabs = await getMyCollaborations();
      setCollaborations(collabs);
    } catch (_error) {
      logger.error("[Settings] Error checking owner status:", _error);
    }
  }, [user]);

  useEffect(() => {
    checkOwnerStatus();
  }, [checkOwnerStatus]);

  const handleChangePassword = () => {
    // Navigate to change password screen
    safePush("/change-password");
  };

  const handleHelpSupport = () => {
    setHelpModalVisible(true);
  };

  const onSubmitSupport = async (data: SupportTicketFormData) => {
    if (!user?.email) {
      showToast({
        message: "Please log in to send a support message",
        type: "error",
      });
      return;
    }

    try {
      const result = await submitSupportMessage({
        messageType: data.type,
        subject: data.subject?.trim() || undefined,
        message: data.message.trim(),
        userEmail: user.email,
        userId: user.id,
      });

      if (result.success) {
        // Reset form
        resetSupportForm();
        setHelpModalVisible(false);
        showToast({
          message: "Message sent! Our team will review it shortly.",
          type: "success",
        });
      } else {
        showToast({
          message: result.error || "Failed to send message. Please try again.",
          type: "error",
        });
      }
    } catch (error) {
      logger.error("[Settings] Error sending support message:", error);
      showToast({
        message: "Failed to send message. Please try again.",
        type: "error",
      });
    }
  };

  const handleAbout = () => {
    showAlert({
      title: "About BudgetWise",
      message: `Version ${APP_INFO.VERSION}\n\nBudget Wise helps you discover and explore the best eateries within your budget.\n\n© 2025 All rights reserved.`,
      buttons: [{ text: "Got it" }],
    });
  };

  const handlePrivacyPolicy = () => {
    showAlert({
      title: "Privacy Policy",
      message:
        "Your privacy is important to us. We collect and use your data to provide a better experience.\n\nData we collect:\n• Email address\n• Profile information\n• Reviews and ratings",
      buttons: [{ text: "Got it" }],
    });
  };

  const handleTermsOfService = () => {
    showAlert({
      title: "Terms of Service",
      message:
        "By using BudgetWise, you agree to:\n\n• Use the app responsibly\n• Provide accurate information\n• Respect other users\n• Don't post offensive content",
      buttons: [{ text: "Got it" }],
    });
  };

  const handleJoinStore = async (data: InviteCodeFormData) => {
    setIsJoining(true);
    const result = await acceptInvite(data.code);
    setIsJoining(false);

    if (result.success) {
      setJoinModalVisible(false);
      resetInviteForm();
      showToast({
        message: `Welcome! You can now help manage ${result.restaurant_name} 🎉`,
        type: "success",
      });
      // Refresh collaborations
      const collabs = await getMyCollaborations();
      setCollaborations(collabs);
    } else {
      showToast({
        message:
          result.error ||
          "Invalid or expired code. Please check with the store owner.",
        type: "error",
      });
    }
  };

  const handleLeaveCollaboration = (collab: { id: string; name: string }) => {
    showAlert({
      title: "Leave This Store?",
      message: `You'll no longer be able to manage "${collab.name}". The store owner can re-invite you if needed.`,
      buttons: [
        { text: "Stay", style: "cancel" },
        {
          text: "Leave",
          style: "destructive",
          onPress: async () => {
            const result = await leaveCollaboration(collab.id);
            if (result.success) {
              setCollaborations((prev) =>
                prev.filter((c) => c.id !== collab.id),
              );
              showToast({
                message: `You've left "${collab.name}"`,
                type: "success",
              });
            } else {
              showToast({
                message:
                  result.error || "Couldn't leave store. Please try again.",
                type: "error",
              });
            }
          },
        },
      ],
    });
  };

  const handleDeleteAccount = () => {
    showAlert({
      title: "Delete Account?",
      message:
        "This will permanently delete your account and all your data including reviews, favorites, and profile information.",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            setDeleteModalVisible(true);
          },
        },
      ],
    });
  };

  const handleConfirmDelete = async (data: DeleteAccountFormData) => {
    setIsDeleting(true);

    try {
      // Get current user
      const user = await getCurrentUser();
      if (!user || !user.email) {
        showToast({
          message: "Unable to verify user. Please try again.",
          type: "error",
        });
        setIsDeleting(false);
        return;
      }

      // Reauthenticate with password
      const { success } = await reauthenticateWithPassword(
        user.email,
        data.password,
      );

      if (!success) {
        showToast({
          message: "Incorrect password. Please try again.",
          type: "error",
        });
        setIsDeleting(false);
        resetDeleteForm();
        return;
      }

      // Delete account
      const { error: deleteError } = await deleteUserAccount(user.id);

      if (deleteError) {
        showToast({
          message: "Failed to delete account. Please try again.",
          type: "error",
        });
        setIsDeleting(false);
        return;
      }

      // Success - close modal and redirect to login
      setDeleteModalVisible(false);
      resetDeleteForm();
      setIsDeleting(false);

      showAlert({
        title: "Account Deleted",
        message: "Your account has been permanently deleted.",
        buttons: [
          {
            text: "OK",
            onPress: () => {
              router.replace("/(auth)/login");
            },
          },
        ],
      });
    } catch (err) {
      logger.error("[Settings] Error deleting account:", err);
      showToast({
        message: "An unexpected error occurred",
        type: "error",
      });
      setIsDeleting(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {AlertComponent}
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </SimplePressable>
        <ThemedText variant="h3" weight="bold">
          Settings
        </ThemedText>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Appearance Section */}
        <Animated.View
          entering={FadeInDown.delay(100).springify()}
          style={styles.section}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            color="secondary"
            style={styles.sectionTitle}
          >
            APPEARANCE
          </ThemedText>
          <ThemedCard variant="default" style={styles.card}>
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.infoBackground },
                  ]}
                >
                  <Ionicons
                    name={isDark ? "moon" : "sunny"}
                    size={20}
                    color={colors.info}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Dark Mode
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    {isDark ? "Enabled" : "Disabled"}
                  </ThemedText>
                </View>
              </View>
              <ThemedSwitch value={isDark} onValueChange={toggleTheme} />
            </View>
          </ThemedCard>
        </Animated.View>

        {/* Map Settings Section */}
        <Animated.View
          entering={FadeInDown.delay(125).springify()}
          style={styles.section}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            color="secondary"
            style={styles.sectionTitle}
          >
            MAP SETTINGS
          </ThemedText>
          <ThemedCard variant="default" style={styles.card}>
            {/* Offline Maps */}
            <SimplePressable
              style={styles.settingRow}
              onPress={() => setShowOfflineMapsModal(true)}
            >
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.primary + "15" },
                  ]}
                >
                  <Ionicons
                    name="cloud-download-outline"
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Offline Maps
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Download maps for offline use
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>

            {/* Map Style Selector */}
            <View
              style={[
                styles.settingRow,
                { flexDirection: "column", alignItems: "flex-start" },
              ]}
            >
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.primary + "15" },
                  ]}
                >
                  <Ionicons
                    name="map-outline"
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Map Style
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Choose your preferred map appearance
                  </ThemedText>
                </View>
              </View>

              {/* Style Options */}
              <View style={styles.mapStyleOptions}>
                {[
                  {
                    key: "streets" as const,
                    label: "Streets",
                    icon: "map-outline",
                  },
                  {
                    key: "satellite" as const,
                    label: "Satellite",
                    icon: "globe-outline",
                  },
                  {
                    key: "satellite-streets" as const,
                    label: "Hybrid",
                    icon: "layers-outline",
                  },
                  {
                    key: "light" as const,
                    label: "Light",
                    icon: "sunny-outline",
                  },
                  { key: "dark" as const, label: "Dark", icon: "moon-outline" },
                ].map((style) => (
                  <SimplePressable
                    key={style.key}
                    style={[
                      styles.mapStyleOption,
                      currentMapStyle === style.key && {
                        backgroundColor: colors.primary + "20",
                        borderColor: colors.primary,
                      },
                    ]}
                    onPress={() => handleMapStyleChange(style.key)}
                  >
                    <Ionicons
                      name={style.icon as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={
                        currentMapStyle === style.key
                          ? colors.primary
                          : colors.textSecondary
                      }
                    />
                    <ThemedText
                      variant="small"
                      weight={
                        currentMapStyle === style.key ? "semiBold" : "regular"
                      }
                      color={
                        currentMapStyle === style.key ? "primary" : "secondary"
                      }
                    >
                      {style.label}
                    </ThemedText>
                  </SimplePressable>
                ))}
              </View>
            </View>
          </ThemedCard>
        </Animated.View>

        {/* Notifications Section */}
        <Animated.View
          entering={FadeInDown.delay(150).springify()}
          style={styles.section}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            color="secondary"
            style={styles.sectionTitle}
          >
            NOTIFICATIONS
          </ThemedText>
          <ThemedCard variant="default" style={styles.card}>
            {/* Price Change Alerts */}
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.successBackground },
                  ]}
                >
                  <Ionicons name="pricetag" size={20} color={colors.success} />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Price Change Alerts
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Get notified when prices change
                  </ThemedText>
                </View>
              </View>
              <ThemedSwitch
                value={notifPrefs.priceChangeAlerts}
                onValueChange={(v) =>
                  handleNotifPrefChange("priceChangeAlerts", v)
                }
                disabled={!pushSupported || loadingPrefs}
              />
            </View>

            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />

            {/* Favorite Spot Alerts */}
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.errorBackground },
                  ]}
                >
                  <Ionicons name="heart" size={20} color={colors.error} />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Favorite Spot Updates
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Updates from your favorite restaurants
                  </ThemedText>
                </View>
              </View>
              <ThemedSwitch
                value={notifPrefs.favoriteSpotAlerts}
                onValueChange={(v) =>
                  handleNotifPrefChange("favoriteSpotAlerts", v)
                }
                disabled={!pushSupported || loadingPrefs}
              />
            </View>
          </ThemedCard>
        </Animated.View>

        {/* Security Section */}
        <Animated.View
          entering={FadeInDown.delay(200).springify()}
          style={styles.section}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            color="secondary"
            style={styles.sectionTitle}
          >
            SECURITY
          </ThemedText>
          <ThemedCard variant="default" style={styles.card}>
            <SimplePressable
              style={styles.settingRow}
              onPress={handleChangePassword}
            >
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.warningBackground },
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={20}
                    color={colors.warning}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Change Password
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Update your account password
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>
          </ThemedCard>
        </Animated.View>

        {/* Collaboration Section - Join or view stores you're helping (only for non-owners) */}
        {!isOwner && (
          <Animated.View
            entering={FadeInDown.delay(275).springify()}
            style={styles.section}
          >
            <ThemedText
              variant="small"
              weight="semiBold"
              color="secondary"
              style={styles.sectionTitle}
            >
              COLLABORATION
            </ThemedText>
            <ThemedCard variant="default" style={styles.card}>
              <SimplePressable
                style={styles.settingRow}
                onPress={() => setJoinModalVisible(true)}
              >
                <View style={styles.settingLeft}>
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Ionicons
                      name="person-add-outline"
                      size={20}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={styles.settingContent}>
                    <ThemedText variant="body" weight="medium">
                      Join a Store
                    </ThemedText>
                    <ThemedText variant="small" color="secondary">
                      Enter invite code to collaborate
                    </ThemedText>
                  </View>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.textSecondary}
                />
              </SimplePressable>

              {collaborations.length > 0 && (
                <>
                  <View
                    style={[styles.divider, { backgroundColor: colors.border }]}
                  />
                  <View style={styles.collaborationsHeader}>
                    <ThemedText variant="small" color="secondary">
                      Stores you&apos;re helping:
                    </ThemedText>
                  </View>
                  {collaborations.map((collab, index) => (
                    <React.Fragment key={collab.id}>
                      {index > 0 && (
                        <View
                          style={[
                            styles.divider,
                            { backgroundColor: colors.border },
                          ]}
                        />
                      )}
                      <View style={styles.settingRow}>
                        <View style={styles.settingLeft}>
                          <View
                            style={[
                              styles.iconCircle,
                              { backgroundColor: colors.successBackground },
                            ]}
                          >
                            <Ionicons
                              name="storefront-outline"
                              size={20}
                              color={colors.success}
                            />
                          </View>
                          <View style={styles.settingContent}>
                            <ThemedText variant="body" weight="medium">
                              {collab.name}
                            </ThemedText>
                            <ThemedText variant="small" color="secondary">
                              Owner: {collab.owner_name}
                            </ThemedText>
                          </View>
                        </View>
                        <SimplePressable
                          onPress={() => handleLeaveCollaboration(collab)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                          <Ionicons
                            name="exit-outline"
                            size={20}
                            color={colors.error}
                          />
                        </SimplePressable>
                      </View>
                    </React.Fragment>
                  ))}
                </>
              )}
            </ThemedCard>
          </Animated.View>
        )}

        {/* Support Section */}
        <Animated.View
          entering={FadeInDown.delay(300).springify()}
          style={styles.section}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            color="secondary"
            style={styles.sectionTitle}
          >
            SUPPORT
          </ThemedText>
          <ThemedCard variant="default" style={styles.card}>
            <SimplePressable
              style={styles.settingRow}
              onPress={handleHelpSupport}
            >
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.purpleBackground },
                  ]}
                >
                  <Ionicons
                    name="help-circle-outline"
                    size={20}
                    color={colors.purple}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Help & Support
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Get help and contact us
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>

            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />

            <SimplePressable style={styles.settingRow} onPress={handleAbout}>
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.successBackground },
                  ]}
                >
                  <Ionicons
                    name="information-circle-outline"
                    size={20}
                    color={colors.success}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    About
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Version and app information
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>
          </ThemedCard>
        </Animated.View>

        {/* Legal Section */}
        <Animated.View
          entering={FadeInDown.delay(400).springify()}
          style={styles.section}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            color="secondary"
            style={styles.sectionTitle}
          >
            LEGAL
          </ThemedText>
          <ThemedCard variant="default" style={styles.card}>
            <SimplePressable
              style={styles.settingRow}
              onPress={handlePrivacyPolicy}
            >
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.tealBackground },
                  ]}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={20}
                    color={colors.teal}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Privacy Policy
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    How we handle your data
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>

            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />

            <SimplePressable
              style={styles.settingRow}
              onPress={handleTermsOfService}
            >
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.accentBackground },
                  ]}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={20}
                    color={colors.accentDark}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Terms of Service
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    App usage guidelines
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>
          </ThemedCard>
        </Animated.View>

        {/* Danger Zone Section */}
        <Animated.View
          entering={FadeInDown.delay(500).springify()}
          style={styles.section}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            color="secondary"
            style={styles.sectionTitle}
          >
            DANGER ZONE
          </ThemedText>
          <ThemedCard variant="default" style={styles.card}>
            <SimplePressable
              style={styles.settingRow}
              onPress={handleDeleteAccount}
            >
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.errorBackground },
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={20}
                    color={colors.error}
                  />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText
                    variant="body"
                    weight="medium"
                    style={{ color: colors.error }}
                  >
                    Delete Account
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Permanently delete your account
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>
          </ThemedCard>
        </Animated.View>

        {/* App Info Footer */}
        <View style={styles.footer}>
          <ThemedText
            variant="small"
            color="secondary"
            style={styles.footerText}
          >
            {APP_INFO.versionDisplay}
          </ThemedText>
          <ThemedText
            variant="small"
            color="secondary"
            style={styles.footerText}
          >
            {APP_INFO.VERSION_LABEL} Version
          </ThemedText>
          <ThemedText
            variant="small"
            color="secondary"
            style={styles.footerText}
          >
            {APP_INFO.copyright}
          </ThemedText>
        </View>
      </ScrollView>

      {/* Offline Maps Modal */}
      <Modal
        visible={showOfflineMapsModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowOfflineMapsModal(false)}
      >
        <SafeAreaView
          style={[
            styles.modalContainer,
            { backgroundColor: colors.background },
          ]}
        >
          <View
            style={[styles.modalHeader, { borderBottomColor: colors.border }]}
          >
            <ThemedText variant="h3" weight="bold">
              Offline Maps
            </ThemedText>
            <SimplePressable
              onPress={() => setShowOfflineMapsModal(false)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={24} color={colors.text} />
            </SimplePressable>
          </View>
          <View style={{ flex: 1, padding: 16 }}>
            <OfflineMapSettings />
          </View>
        </SafeAreaView>
      </Modal>

      {/* Join Store Modal */}
      <Modal
        visible={joinModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setJoinModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <SafeAreaView
            style={[
              styles.modalContainer,
              { backgroundColor: colors.background },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: colors.border }]}
            >
              <ThemedText variant="h3" weight="bold">
                Join a Store
              </ThemedText>
              <SimplePressable
                onPress={() => {
                  setJoinModalVisible(false);
                  resetInviteForm();
                }}
                disabled={isJoining}
              >
                <Ionicons name="close" size={28} color={colors.text} />
              </SimplePressable>
            </View>

            <View style={styles.modalContent}>
              <View
                style={[styles.infoBox, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="information-circle" size={32} color="#FFFFFF" />
                <Text style={[styles.infoTitle, { color: "#FFFFFF" }]}>
                  Collaborate on a Store
                </Text>
                <ThemedText
                  variant="small"
                  color="inverse"
                  style={styles.warningText}
                >
                  Enter the 8-character invite code shared by the store owner to
                  start collaborating.
                </ThemedText>
              </View>

              <View style={styles.inputGroup}>
                <ThemedText
                  variant="body"
                  weight="medium"
                  style={styles.inputLabel}
                >
                  Invite Code
                </ThemedText>
                <Controller
                  control={inviteControl}
                  name="code"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      value={value}
                      onChangeText={(text) => onChange(text.toUpperCase())}
                      placeholder="Enter 8-character code"
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={8}
                      editable={!isJoining}
                      style={{
                        letterSpacing: 4,
                        textAlign: "center",
                        fontSize: 18,
                      }}
                      error={inviteErrors.code?.message}
                    />
                  )}
                />
              </View>

              <SimplePressable
                style={[
                  styles.joinButton,
                  { backgroundColor: isJoining ? "#BDBDBD" : colors.primary },
                ]}
                onPress={handleInviteSubmit(handleJoinStore)}
                disabled={isJoining}
              >
                <Text style={styles.deleteButtonText}>
                  {isJoining ? "Joining..." : "Join Store"}
                </Text>
              </SimplePressable>

              <SimplePressable
                style={[styles.cancelButton, { borderColor: colors.border }]}
                onPress={() => {
                  setJoinModalVisible(false);
                  resetInviteForm();
                }}
                disabled={isJoining}
              >
                <ThemedText variant="body" weight="medium" color="secondary">
                  Cancel
                </ThemedText>
              </SimplePressable>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Password Confirmation Modal */}
      <Modal
        visible={deleteModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setDeleteModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <SafeAreaView
            style={[
              styles.modalContainer,
              { backgroundColor: colors.background },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: colors.border }]}
            >
              <ThemedText variant="h3" weight="bold">
                Confirm Deletion
              </ThemedText>
              <SimplePressable
                onPress={() => {
                  setDeleteModalVisible(false);
                  resetDeleteForm();
                }}
                disabled={isDeleting}
              >
                <Ionicons name="close" size={28} color={colors.text} />
              </SimplePressable>
            </View>

            <View style={styles.modalContent}>
              <View style={[styles.warningBox, { backgroundColor: "#FFEBEE" }]}>
                <Ionicons name="warning" size={32} color="#D32F2F" />
                <Text style={[styles.warningTitle, { color: "#D32F2F" }]}>
                  This action is permanent!
                </Text>
                <ThemedText
                  variant="small"
                  color="secondary"
                  style={styles.warningText}
                >
                  To confirm account deletion, please enter your password below.
                </ThemedText>
              </View>

              <View style={styles.inputGroup}>
                <ThemedText
                  variant="body"
                  weight="medium"
                  style={styles.inputLabel}
                >
                  Enter your password
                </ThemedText>
                <Controller
                  control={deleteControl}
                  name="password"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="Password"
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!isDeleting}
                      error={deleteErrors.password?.message}
                    />
                  )}
                />
              </View>

              <SimplePressable
                style={[
                  styles.deleteButton,
                  { backgroundColor: isDeleting ? "#BDBDBD" : "#D32F2F" },
                ]}
                onPress={handleDeleteSubmit(handleConfirmDelete)}
                disabled={isDeleting}
              >
                <Text style={styles.deleteButtonText}>
                  {isDeleting ? "Deleting Account..." : "Delete My Account"}
                </Text>
              </SimplePressable>

              <SimplePressable
                style={[styles.cancelButton, { borderColor: colors.border }]}
                onPress={() => {
                  setDeleteModalVisible(false);
                  resetDeleteForm();
                }}
                disabled={isDeleting}
              >
                <ThemedText variant="body" weight="medium" color="secondary">
                  Cancel
                </ThemedText>
              </SimplePressable>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Help & Support Modal */}
      <Modal
        visible={helpModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setHelpModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <SafeAreaView
            style={[
              styles.modalContainer,
              { backgroundColor: colors.background },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: colors.border }]}
            >
              <ThemedText variant="h3" weight="bold">
                Help & Support
              </ThemedText>
              <SimplePressable
                onPress={() => {
                  setHelpModalVisible(false);
                  resetSupportForm();
                }}
              >
                <Ionicons name="close" size={28} color={colors.text} />
              </SimplePressable>
            </View>

            <ScrollView
              style={styles.modalContent}
              showsVerticalScrollIndicator={false}
            >
              <View
                style={[styles.infoBox, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="mail" size={32} color="#FFFFFF" />
                <Text style={[styles.infoTitle, { color: "#FFFFFF" }]}>
                  Contact Us
                </Text>
                <ThemedText
                  variant="small"
                  color="inverse"
                  style={styles.warningText}
                >
                  Report a bug, send feedback, or ask a question.
                </ThemedText>
              </View>

              {/* Support Type Selection */}
              <View style={styles.inputGroup}>
                <ThemedText
                  variant="body"
                  weight="medium"
                  style={styles.inputLabel}
                >
                  What can we help you with?
                </ThemedText>
                <View style={styles.supportTypeContainer}>
                  <SimplePressable
                    style={[
                      styles.supportTypeButton,
                      {
                        backgroundColor:
                          supportType === "bug" ? colors.error : colors.surface,
                        borderColor:
                          supportType === "bug" ? colors.error : colors.border,
                      },
                    ]}
                    onPress={() => setSupportValue("type", "bug")}
                  >
                    <Ionicons
                      name="bug"
                      size={20}
                      color={
                        supportType === "bug" ? colors.textInverse : colors.text
                      }
                    />
                    <Text
                      style={[
                        styles.supportTypeText,
                        {
                          color:
                            supportType === "bug"
                              ? colors.textInverse
                              : colors.text,
                        },
                      ]}
                    >
                      Bug
                    </Text>
                  </SimplePressable>

                  <SimplePressable
                    style={[
                      styles.supportTypeButton,
                      {
                        backgroundColor:
                          supportType === "feedback"
                            ? colors.primary
                            : colors.surface,
                        borderColor:
                          supportType === "feedback"
                            ? colors.primary
                            : colors.border,
                      },
                    ]}
                    onPress={() => setSupportValue("type", "feedback")}
                  >
                    <Ionicons
                      name="chatbubble"
                      size={20}
                      color={
                        supportType === "feedback"
                          ? colors.textInverse
                          : colors.text
                      }
                    />
                    <Text
                      style={[
                        styles.supportTypeText,
                        {
                          color:
                            supportType === "feedback"
                              ? colors.textInverse
                              : colors.text,
                        },
                      ]}
                    >
                      Feedback
                    </Text>
                  </SimplePressable>

                  <SimplePressable
                    style={[
                      styles.supportTypeButton,
                      {
                        backgroundColor:
                          supportType === "question"
                            ? colors.success
                            : colors.surface,
                        borderColor:
                          supportType === "question"
                            ? colors.success
                            : colors.border,
                      },
                    ]}
                    onPress={() => setSupportValue("type", "question")}
                  >
                    <Ionicons
                      name="help-circle"
                      size={20}
                      color={
                        supportType === "question"
                          ? colors.textInverse
                          : colors.text
                      }
                    />
                    <Text
                      style={[
                        styles.supportTypeText,
                        {
                          color:
                            supportType === "question"
                              ? colors.textInverse
                              : colors.text,
                        },
                      ]}
                    >
                      Question
                    </Text>
                  </SimplePressable>
                </View>
              </View>

              {/* Subject */}
              <View style={styles.inputGroup}>
                <ThemedText
                  variant="body"
                  weight="medium"
                  style={styles.inputLabel}
                >
                  Subject (optional)
                </ThemedText>
                <Controller
                  control={supportControl}
                  name="subject"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="Brief description of your issue"
                      autoCapitalize="sentences"
                      autoCorrect={true}
                      error={supportErrors.subject?.message}
                    />
                  )}
                />
              </View>

              {/* Message */}
              <View style={styles.inputGroup}>
                <ThemedText
                  variant="body"
                  weight="medium"
                  style={styles.inputLabel}
                >
                  Message *
                </ThemedText>
                <Controller
                  control={supportControl}
                  name="message"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      value={value}
                      onChangeText={onChange}
                      placeholder={
                        supportType === "bug"
                          ? "Please describe the bug and steps to reproduce it..."
                          : supportType === "feedback"
                            ? "Share your thoughts or suggestions..."
                            : "What would you like to know?"
                      }
                      multiline
                      numberOfLines={5}
                      style={{ minHeight: 120, textAlignVertical: "top" }}
                      error={supportErrors.message?.message}
                    />
                  )}
                />
              </View>

              <SimplePressable
                style={[styles.joinButton, { backgroundColor: colors.primary }]}
                onPress={handleSupportSubmit(onSubmitSupport)}
              >
                <Ionicons
                  name="send"
                  size={18}
                  color={colors.textInverse}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.deleteButtonText}>Send</Text>
              </SimplePressable>

              <SimplePressable
                style={[
                  styles.cancelButton,
                  { borderColor: colors.border, marginBottom: 40 },
                ]}
                onPress={() => {
                  setHelpModalVisible(false);
                  resetSupportForm();
                }}
              >
                <ThemedText variant="body" weight="medium" color="secondary">
                  Cancel
                </ThemedText>
              </SimplePressable>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 16,
    overflow: "hidden",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  settingContent: {
    marginLeft: 12,
    flex: 1,
  },
  divider: {
    height: 1,
    marginLeft: 68,
  },
  notificationWarning: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    paddingTop: 0,
    marginTop: -4,
    marginLeft: 68,
  },
  footer: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 4,
  },
  footerText: {
    textAlign: "center",
  },
  // Modal styles
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  warningBox: {
    padding: 20,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 32,
  },
  warningTitle: {
    marginTop: 12,
    marginBottom: 8,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
  },
  warningText: {
    textAlign: "center",
  },
  inputGroup: {
    marginBottom: 24,
  },
  inputLabel: {
    marginBottom: 8,
  },
  passwordInput: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    borderWidth: 1,
  },
  deleteButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  deleteButtonText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "600",
  },
  cancelButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  // Collaboration styles
  collaborationsHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  infoBox: {
    padding: 20,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 32,
  },
  infoTitle: {
    marginTop: 12,
    marginBottom: 8,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
  },
  joinButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    flexDirection: "row",
  },
  supportTypeContainer: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  supportTypeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  supportTypeText: {
    fontSize: 13,
    fontWeight: "500",
  },
  // Map style options
  mapStyleOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    width: "100%",
    paddingLeft: 68,
  },
  mapStyleOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
});

