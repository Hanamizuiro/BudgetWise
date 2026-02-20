import OfflineMapSettings from "@/components/features/map/OfflineMapSettings";
import AppearanceSection from "@/components/features/settings/AppearanceSection";
import CollaborationSection from "@/components/features/settings/CollaborationSection";
import DangerZoneSection from "@/components/features/settings/DangerZoneSection";
import DeleteAccountModal from "@/components/features/settings/DeleteAccountModal";
import HelpSupportModal from "@/components/features/settings/HelpSupportModal";
import JoinStoreModal from "@/components/features/settings/JoinStoreModal";
import LegalSection from "@/components/features/settings/LegalSection";
import MapSettingsSection from "@/components/features/settings/MapSettingsSection";
import NotificationsSection from "@/components/features/settings/NotificationsSection";
import SchoolEmailVerificationModal from "@/components/features/settings/SchoolEmailVerificationModal";
import SecuritySection from "@/components/features/settings/SecuritySection";
import SupportSection from "@/components/features/settings/SupportSection";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { APP_INFO } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationContext";
import {
  DeleteAccountFormData,
  InviteCodeFormData,
  SupportTicketFormData,
} from "@/lib/validations";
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
import {
  confirmSchoolEmailVerification,
  getSchoolEmailStatus,
  type SchoolEmailStatus,
  startSchoolEmailVerification,
} from "@/services/schoolEmailService";
import {
  subscribeToSchoolEmailVerificationsChanges,
  subscribeToUserProfileChanges,
  unsubscribeChannel,
} from "@/services/realtimeSync";
import { getOwnerStatus } from "@/services/spotSubmissionService";
import { submitSupportMessage } from "@/services/supportService";
import { useAppSettingsStore } from "@/stores";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { RealtimeChannel } from "@supabase/supabase-js";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { pushSupported } = useNotifications();
  const router = useRouter();
  const colors = theme.colors;
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();

  // State management
  const [isOwner, setIsOwner] = useState(false);
  const [collaborations, setCollaborations] = useState<
    { id: string; name: string; owner_name: string }[]
  >([]);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [helpModalVisible, setHelpModalVisible] = useState(false);
  const [showOfflineMapsModal, setShowOfflineMapsModal] = useState(false);
  const [schoolEmailModalVisible, setSchoolEmailModalVisible] = useState(false);
  const [schoolEmailBusy, setSchoolEmailBusy] = useState(false);
  const [showVerificationCodeStep, setShowVerificationCodeStep] =
    useState(false);
  const { mapStyle: currentMapStyle, setMapStyle } = useAppSettingsStore();
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    priceChangeAlerts: true,
    priceDropAlerts: true,
    priceDropOnly: false,
    minPriceChangePercent: 5.0,
    favoriteSpotAlerts: true,
    newMenuAlerts: true,
    newRestaurantAlerts: true,
    promotionAlerts: true,
    reviewReplies: true,
    digestMode: "instant",
    quietHoursStart: null,
    quietHoursEnd: null,
  });
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [schoolEmailStatus, setSchoolEmailStatus] = useState<SchoolEmailStatus>(
    {
      authEmail: null,
      authEmailConfirmed: false,
      authEmailIsBulsu: false,
      linkedSchoolEmail: null,
      linkedSchoolEmailVerifiedAt: null,
      schoolEmailPending: false,
      canPlacePickupOrder: false,
    },
  );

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

  const refreshSchoolStatus = useCallback(async () => {
    if (!user) return;
    const status = await getSchoolEmailStatus();
    setSchoolEmailStatus(status);
  }, [user]);

  useEffect(() => {
    refreshSchoolStatus();
  }, [refreshSchoolStatus]);

  useEffect(() => {
    if (!user?.id) return;

    const channels: RealtimeChannel[] = [
      subscribeToUserProfileChanges(user.id, () => {
        void refreshSchoolStatus();
      }),
      subscribeToSchoolEmailVerificationsChanges(
        () => {
          void refreshSchoolStatus();
        },
        user.id,
      ),
    ];

    return () => {
      channels.forEach((channel) => {
        void unsubscribeChannel(channel);
      });
    };
  }, [user?.id, refreshSchoolStatus]);

  // Check owner status and collaborations
  const checkOwnerStatus = useCallback(async () => {
    if (!user) return;
    try {
      const status = await getOwnerStatus(user.id);
      setIsOwner(status !== null);
      const collabs = await getMyCollaborations();
      setCollaborations(collabs);
    } catch (_error) {
      logger.error("[Settings] Error checking owner status:", _error);
    }
  }, [user]);

  useEffect(() => {
    checkOwnerStatus();
  }, [checkOwnerStatus]);

  // Handlers
  const handleNotifPrefChange = useCallback(
    async (key: keyof NotificationPreferences, value: boolean) => {
      if (!user) return;
      const prevValue = notifPrefs[key];
      setNotifPrefs((prev) => ({ ...prev, [key]: value }));
      try {
        const success = await updateNotificationPreferences(user.id, {
          [key]: value,
        });
        if (!success) {
          setNotifPrefs((prev) => ({ ...prev, [key]: prevValue }));
          showToast({ message: "Failed to update preference", type: "error" });
        }
      } catch (_error) {
        setNotifPrefs((prev) => ({ ...prev, [key]: prevValue }));
        showToast({ message: "Failed to update preference", type: "error" });
      }
    },
    [notifPrefs, user, showToast],
  );

  const handleDigestModeChange = useCallback(
    async (mode: NotificationPreferences["digestMode"]) => {
      if (!user) return;
      const prevMode = notifPrefs.digestMode;
      setNotifPrefs((prev) => ({ ...prev, digestMode: mode }));
      try {
        const success = await updateNotificationPreferences(user.id, {
          digestMode: mode,
        });
        if (!success) {
          setNotifPrefs((prev) => ({ ...prev, digestMode: prevMode }));
          showToast({ message: "Failed to update digest mode", type: "error" });
        }
      } catch (_error) {
        setNotifPrefs((prev) => ({ ...prev, digestMode: prevMode }));
        showToast({ message: "Failed to update digest mode", type: "error" });
      }
    },
    [notifPrefs.digestMode, user, showToast],
  );

  const handleMapStyleChange = useCallback(
    async (
      style: "streets" | "satellite" | "satellite-streets" | "light" | "dark",
    ) => {
      try {
        setMapStyle(style);
        showToast({ message: "Map style updated", type: "success" });
      } catch (_error) {
        logger.error("[Settings] Failed to save map style:", _error);
        showToast({ message: "Failed to update map style", type: "error" });
      }
    },
    [setMapStyle, showToast],
  );

  const handleChangePassword = () => {
    safePush("/change-password");
  };

  const handleHelpSupport = () => {
    setHelpModalVisible(true);
  };

  const handleOpenSchoolEmailModal = () => {
    if (
      schoolEmailStatus.authEmailIsBulsu &&
      schoolEmailStatus.authEmailConfirmed
    ) {
      showAlert({
        title: "Already Verified",
        message:
          "Your account is using a verified @ms.bulsu.edu.ph email, so pickup ordering is already unlocked.",
        buttons: [{ text: "OK" }],
      });
      return;
    }
    setShowVerificationCodeStep(schoolEmailStatus.schoolEmailPending);
    setSchoolEmailModalVisible(true);
  };

  const handleSendSchoolCode = async (email: string) => {
    if (!user) return;
    if (schoolEmailStatus.authEmailIsBulsu && schoolEmailStatus.authEmailConfirmed) {
      showToast({
        message: "Your account email is already verified for pickup access.",
        type: "success",
      });
      return;
    }

    setSchoolEmailBusy(true);
    const result = await startSchoolEmailVerification(email);
    setSchoolEmailBusy(false);

    if (!result.success) {
      showToast({
        message: result.message || "Failed to send verification code",
        type: "error",
      });
      return;
    }

    setShowVerificationCodeStep(true);
    await refreshSchoolStatus();

    // Dev fallback only; production email flow should not expose code in-app.
    const devCode = result.devCode ? ` (dev code: ${result.devCode})` : "";
    showToast({
      message: `${result.message}${devCode}`,
      type: "success",
    });
  };

  const handleVerifySchoolCode = async (code: string) => {
    if (!user) return;
    setSchoolEmailBusy(true);
    const result = await confirmSchoolEmailVerification(code);
    setSchoolEmailBusy(false);

    if (!result.success) {
      showToast({
        message: result.message || "Verification failed",
        type: "error",
      });
      return;
    }

    await refreshSchoolStatus();
    setShowVerificationCodeStep(false);
    setSchoolEmailModalVisible(false);
    showToast({
      message: "School email verified. Pickup ordering is now unlocked.",
      type: "success",
    });
  };

  const handleAbout = () => {
    showAlert({
      title: "About BudgetWise",
      message: `Version ${APP_INFO.VERSION}\n\nBudget Wise helps you discover and explore the best eateries within your budget.\n\n© 2025 All rights reserved.`,
      buttons: [{ text: "Got it" }],
    });
  };

  const handlePrivacyTerms = () => {
    router.push("/privacy-terms");
  };

  const handleJoinStore = async (data: InviteCodeFormData) => {
    setIsJoining(true);
    const result = await acceptInvite(data.code);
    setIsJoining(false);

    if (result.success) {
      setJoinModalVisible(false);
      showToast({
        message: `Welcome! You can now help manage ${result.restaurant_name} 🎉`,
        type: "success",
      });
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
      const user = await getCurrentUser();
      if (!user || !user.email) {
        showToast({
          message: "Unable to verify user. Please try again.",
          type: "error",
        });
        setIsDeleting(false);
        return;
      }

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
        return;
      }

      const { error: deleteError } = await deleteUserAccount(user.id);

      if (deleteError) {
        showToast({
          message: "Failed to delete account. Please try again.",
          type: "error",
        });
        setIsDeleting(false);
        return;
      }

      setDeleteModalVisible(false);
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

  const schoolVerificationStatus: "verified" | "pending" | "not_linked" =
    schoolEmailStatus.canPlacePickupOrder
      ? "verified"
      : schoolEmailStatus.schoolEmailPending
        ? "pending"
        : "not_linked";

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {AlertComponent}

      <PageHeader title="Settings" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <AppearanceSection />

        <MapSettingsSection
          currentMapStyle={currentMapStyle}
          onMapStyleChange={handleMapStyleChange}
          onOpenOfflineMaps={() => setShowOfflineMapsModal(true)}
        />

        <NotificationsSection
          preferences={notifPrefs}
          onPreferenceChange={handleNotifPrefChange}
          onDigestModeChange={handleDigestModeChange}
          pushSupported={pushSupported}
          loading={loadingPrefs}
        />

        <SecuritySection
          onChangePassword={handleChangePassword}
          schoolVerificationStatus={schoolVerificationStatus}
          onSchoolEmailPress={handleOpenSchoolEmailModal}
        />

        {!isOwner && (
          <CollaborationSection
            collaborations={collaborations}
            onJoinStore={() => setJoinModalVisible(true)}
            onLeaveCollaboration={handleLeaveCollaboration}
          />
        )}

        <SupportSection
          onHelpSupport={handleHelpSupport}
          onAbout={handleAbout}
        />

        <LegalSection onPrivacyTerms={handlePrivacyTerms} />

        <DangerZoneSection onDeleteAccount={handleDeleteAccount} />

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

      <JoinStoreModal
        visible={joinModalVisible}
        isJoining={isJoining}
        onClose={() => setJoinModalVisible(false)}
        onSubmit={handleJoinStore}
      />

      <DeleteAccountModal
        visible={deleteModalVisible}
        isDeleting={isDeleting}
        onClose={() => setDeleteModalVisible(false)}
        onSubmit={handleConfirmDelete}
      />

      <HelpSupportModal
        visible={helpModalVisible}
        onClose={() => setHelpModalVisible(false)}
        onSubmit={onSubmitSupport}
      />

      <SchoolEmailVerificationModal
        visible={schoolEmailModalVisible}
        isBusy={schoolEmailBusy}
        onClose={() => setSchoolEmailModalVisible(false)}
        onSendCode={handleSendSchoolCode}
        onVerifyCode={handleVerifySchoolCode}
        showCodeStep={showVerificationCodeStep}
        canEditEmail={!schoolEmailStatus.authEmailIsBulsu}
        currentEmail={
          schoolEmailStatus.linkedSchoolEmail ||
          (schoolEmailStatus.authEmailIsBulsu ? schoolEmailStatus.authEmail : null)
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  footer: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 4,
  },
  footerText: {
    textAlign: "center",
  },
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
});
