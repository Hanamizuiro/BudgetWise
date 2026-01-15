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
import { useTheme } from "@/contexts/ThemeContext";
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
import { getOwnerStatus } from "@/services/spotSubmissionService";
import { submitSupportMessage } from "@/services/supportService";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const { theme, toggleTheme, isDark } = useTheme();
  const { user } = useAuth();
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
  const [inviteCode, setInviteCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);

  // Password confirmation modal state
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  // Help & Support modal state
  const [helpModalVisible, setHelpModalVisible] = useState(false);
  const [supportType, setSupportType] = useState<'bug' | 'feedback' | 'question'>('question');
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");

  // Check owner status on mount
  const checkOwnerStatus = useCallback(async () => {
    if (!user) return;
    try {
      const status = await getOwnerStatus(user.id);
      setIsOwner(status !== null);

      // Also check collaborations
      const collabs = await getMyCollaborations();
      setCollaborations(collabs);
    } catch (error) {
      logger.error("[Settings] Error checking owner status:", error);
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

  const handleSubmitSupport = async () => {
    if (!supportMessage.trim()) {
      showToast({
        message: "Please enter a message",
        type: "error",
      });
      return;
    }

    if (!user?.email) {
      showToast({
        message: "Please log in to send a support message",
        type: "error",
      });
      return;
    }

    try {
      const result = await submitSupportMessage({
        messageType: supportType,
        subject: supportSubject.trim() || undefined,
        message: supportMessage.trim(),
        userEmail: user.email,
        userId: user.id,
      });

      if (result.success) {
        // Reset form
        setSupportSubject("");
        setSupportMessage("");
        setSupportType('question');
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

  const handleJoinStore = async () => {
    const code = inviteCode.trim().toUpperCase();
    if (!code || code.length !== 8) {
      showToast({
        message: "Enter an 8-character code from the store owner",
        type: "error",
      });
      return;
    }

    setIsJoining(true);
    const result = await acceptInvite(code);
    setIsJoining(false);

    if (result.success) {
      setJoinModalVisible(false);
      setInviteCode("");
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
                prev.filter((c) => c.id !== collab.id)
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

  const handleConfirmDelete = async () => {
    if (!password.trim()) {
      showToast({
        message: "Please enter your password to confirm",
        type: "error",
      });
      return;
    }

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
        password
      );

      if (!success) {
        showToast({
          message: "Incorrect password. Please try again.",
          type: "error",
        });
        setIsDeleting(false);
        setPassword("");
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
      setPassword("");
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
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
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
            <TouchableOpacity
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
            </TouchableOpacity>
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
              <TouchableOpacity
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
              </TouchableOpacity>

              {collaborations.length > 0 && (
                <>
                  <View
                    style={[styles.divider, { backgroundColor: colors.border }]}
                  />
                  <View style={styles.collaborationsHeader}>
                    <ThemedText variant="small" color="secondary">
                      Stores you're helping:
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
                      <TouchableOpacity
                        onPress={() => handleLeaveCollaboration(collab)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons
                          name="exit-outline"
                          size={20}
                          color={colors.error}
                        />
                      </TouchableOpacity>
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
            <TouchableOpacity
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
            </TouchableOpacity>

            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />

            <TouchableOpacity style={styles.settingRow} onPress={handleAbout}>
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
            </TouchableOpacity>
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
            <TouchableOpacity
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
            </TouchableOpacity>

            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />

            <TouchableOpacity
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
            </TouchableOpacity>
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
            <TouchableOpacity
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
            </TouchableOpacity>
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
            <TouchableOpacity
              onPress={() => {
                setJoinModalVisible(false);
                setInviteCode("");
              }}
              disabled={isJoining}
            >
              <Ionicons name="close" size={28} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.modalContent}>
            <View
              style={[
                styles.infoBox,
                { backgroundColor: colors.primary },
              ]}
            >
              <Ionicons
                name="information-circle"
                size={32}
                color="#FFFFFF"
              />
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
              <ThemedInput
                value={inviteCode}
                onChangeText={(text) => setInviteCode(text.toUpperCase())}
                placeholder="Enter 8-character code"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                editable={!isJoining}
                style={{ letterSpacing: 4, textAlign: "center", fontSize: 18 }}
              />
            </View>

            <TouchableOpacity
              style={[
                styles.joinButton,
                { backgroundColor: isJoining ? "#BDBDBD" : colors.primary },
              ]}
              onPress={handleJoinStore}
              disabled={isJoining}
            >
              <Text style={styles.deleteButtonText}>
                {isJoining ? "Joining..." : "Join Store"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.cancelButton, { borderColor: colors.border }]}
              onPress={() => {
                setJoinModalVisible(false);
                setInviteCode("");
              }}
              disabled={isJoining}
            >
              <ThemedText variant="body" weight="medium" color="secondary">
                Cancel
              </ThemedText>
            </TouchableOpacity>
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
            <TouchableOpacity
              onPress={() => {
                setDeleteModalVisible(false);
                setPassword("");
              }}
              disabled={isDeleting}
            >
              <Ionicons name="close" size={28} color={colors.text} />
            </TouchableOpacity>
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
              <ThemedInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isDeleting}
              />
            </View>

            <TouchableOpacity
              style={[
                styles.deleteButton,
                { backgroundColor: isDeleting ? "#BDBDBD" : "#D32F2F" },
              ]}
              onPress={handleConfirmDelete}
              disabled={isDeleting}
            >
              <Text style={styles.deleteButtonText}>
                {isDeleting ? "Deleting Account..." : "Delete My Account"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.cancelButton, { borderColor: colors.border }]}
              onPress={() => {
                setDeleteModalVisible(false);
                setPassword("");
              }}
              disabled={isDeleting}
            >
              <ThemedText variant="body" weight="medium" color="secondary">
                Cancel
              </ThemedText>
            </TouchableOpacity>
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
            <TouchableOpacity
              onPress={() => {
                setHelpModalVisible(false);
                setSupportSubject("");
                setSupportMessage("");
                setSupportType('question');
              }}
            >
              <Ionicons name="close" size={28} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
            <View
              style={[
                styles.infoBox,
                { backgroundColor: colors.primary },
              ]}
            >
              <Ionicons
                name="mail"
                size={32}
                color="#FFFFFF"
              />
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
                <TouchableOpacity
                  style={[
                    styles.supportTypeButton,
                    { 
                      backgroundColor: supportType === 'bug' ? colors.error : colors.surface,
                      borderColor: supportType === 'bug' ? colors.error : colors.border,
                    },
                  ]}
                  onPress={() => setSupportType('bug')}
                >
                  <Ionicons 
                    name="bug" 
                    size={20} 
                    color={supportType === 'bug' ? '#FFF' : colors.text} 
                  />
                  <Text style={[
                    styles.supportTypeText,
                    { color: supportType === 'bug' ? '#FFF' : colors.text }
                  ]}>
                    Bug
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.supportTypeButton,
                    { 
                      backgroundColor: supportType === 'feedback' ? colors.primary : colors.surface,
                      borderColor: supportType === 'feedback' ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setSupportType('feedback')}
                >
                  <Ionicons 
                    name="chatbubble" 
                    size={20} 
                    color={supportType === 'feedback' ? '#FFF' : colors.text} 
                  />
                  <Text style={[
                    styles.supportTypeText,
                    { color: supportType === 'feedback' ? '#FFF' : colors.text }
                  ]}>
                    Feedback
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.supportTypeButton,
                    { 
                      backgroundColor: supportType === 'question' ? colors.success : colors.surface,
                      borderColor: supportType === 'question' ? colors.success : colors.border,
                    },
                  ]}
                  onPress={() => setSupportType('question')}
                >
                  <Ionicons 
                    name="help-circle" 
                    size={20} 
                    color={supportType === 'question' ? '#FFF' : colors.text} 
                  />
                  <Text style={[
                    styles.supportTypeText,
                    { color: supportType === 'question' ? '#FFF' : colors.text }
                  ]}>
                    Question
                  </Text>
                </TouchableOpacity>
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
              <ThemedInput
                value={supportSubject}
                onChangeText={setSupportSubject}
                placeholder="Brief description of your issue"
                autoCapitalize="sentences"
                autoCorrect={true}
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
              <ThemedInput
                value={supportMessage}
                onChangeText={setSupportMessage}
                placeholder={
                  supportType === 'bug' 
                    ? "Please describe the bug and steps to reproduce it..."
                    : supportType === 'feedback'
                    ? "Share your thoughts or suggestions..."
                    : "What would you like to know?"
                }
                multiline
                numberOfLines={5}
                style={{ minHeight: 120, textAlignVertical: 'top' }}
              />
            </View>

            <TouchableOpacity
              style={[
                styles.joinButton,
                { backgroundColor: colors.primary },
              ]}
              onPress={handleSubmitSupport}
            >
              <Ionicons name="send" size={18} color="#FFF" style={{ marginRight: 8 }} />
              <Text style={styles.deleteButtonText}>
                Send
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.cancelButton, { borderColor: colors.border, marginBottom: 40 }]}
              onPress={() => {
                setHelpModalVisible(false);
                setSupportSubject("");
                setSupportMessage("");
                setSupportType('question');
              }}
            >
              <ThemedText variant="body" weight="medium" color="secondary">
                Cancel
              </ThemedText>
            </TouchableOpacity>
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
});
