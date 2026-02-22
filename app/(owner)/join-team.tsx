/**
 * Join Team Screen
 * Allows users to join a store team using an invite code
 * Simplified collaborator system - no role hierarchy
 */

import { useCustomAlert } from "@/components/ui/CustomAlert";
import { useAuth } from "@/contexts/AuthContext";
import { acceptInvite } from "@/services/collaboratorService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function JoinTeamScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { user } = useAuth();
  const { code: initialCode } = useLocalSearchParams<{ code?: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();

  const normalizedInitialCode = useMemo(
    () =>
      initialCode
        ? initialCode
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 8)
        : "",
    [initialCode],
  );
  const [inviteCode, setInviteCode] = useState(normalizedInitialCode);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string>("");

  const handleCodeChange = (text: string) => {
    // Only allow alphanumeric, uppercase
    const cleanText = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
    setInviteCode(cleanText);
    setError("");
  };

  const handleJoin = async () => {
    if (!user) {
      showAlert({
        title: "Sign In Required",
        message: "Please sign in to join a store team.",
        buttons: [
          { text: "Cancel", style: "cancel" },
          {
            text: "Sign In",
            onPress: () => router.push("/(auth)/login"),
          },
        ],
      });
      return;
    }

    if (inviteCode.length !== 8) {
      setError("Please enter a valid 8-character invite code");
      return;
    }

    setIsJoining(true);
    haptics.light();

    const normalizedCode = inviteCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const result = await acceptInvite(normalizedCode);

    setIsJoining(false);

    if (result.success) {
      haptics.success();
      showAlert({
        title: "Welcome to the Team!",
        message: "You've successfully joined the store.",
        buttons: [
          {
            text: "Go to Dashboard",
            onPress: () => router.replace("/(owner)/dashboard"),
          },
        ],
      });
    } else {
      haptics.error();
      setError(result.error || "Failed to join team");
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {AlertComponent}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardView}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.content}>
            {/* Header */}
            <View style={styles.header}>
              <Pressable
                style={styles.backButton}
                onPress={() => router.back()}
                accessibilityLabel="Go back"
              >
                <Ionicons
                  name="arrow-back"
                  size={24}
                  color={theme.colors.text}
                />
              </Pressable>
              <Text style={[styles.title, { color: theme.colors.text }]}>
                Join Management
              </Text>
              <View style={styles.placeholder} />
            </View>

            {/* Illustration */}
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: theme.colors.primary + "15" },
              ]}
            >
              <Ionicons name="people" size={64} color={theme.colors.primary} />
            </View>

            <Text
              style={[styles.subtitle, { color: theme.colors.textSecondary }]}
            >
              Enter the 8-character invite code shared by your store owner
            </Text>

            {/* Code Input */}
            <View style={styles.inputContainer}>
              <TextInput
                style={[
                  styles.codeInput,
                  {
                    backgroundColor: theme.colors.surface,
                    color: theme.colors.text,
                    borderColor: error
                      ? theme.colors.error
                      : inviteCode.length === 8
                        ? theme.colors.success
                        : theme.colors.border,
                  },
                ]}
                value={inviteCode}
                onChangeText={handleCodeChange}
                placeholder="ABCD1234"
                placeholderTextColor={theme.colors.textSecondary}
                autoCapitalize="characters"
                maxLength={8}
                autoCorrect={false}
                keyboardType="default"
                accessibilityLabel="Invite code input"
              />
              {inviteCode.length === 8 && !error && (
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={theme.colors.success}
                  style={styles.inputIcon}
                />
              )}
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {/* Join Button */}
            <Pressable
              style={[
                styles.joinButton,
                {
                  backgroundColor:
                    inviteCode.length === 8
                      ? theme.colors.primary
                      : theme.colors.border,
                },
              ]}
              onPress={handleJoin}
              disabled={inviteCode.length !== 8 || isJoining}
              accessibilityRole="button"
              accessibilityLabel="Join team"
              accessibilityState={{
                disabled: inviteCode.length !== 8 || isJoining,
              }}
            >
              {isJoining ? (
                <ActivityIndicator
                  size="small"
                  color={theme.colors.textInverse}
                />
              ) : (
                <>
                  <Ionicons
                    name="enter-outline"
                    size={20}
                    color={theme.colors.textInverse}
                  />
                  <Text style={styles.joinButtonText}>Join Team</Text>
                </>
              )}
            </Pressable>

            {/* Help Text */}
            <Text
              style={[styles.helpText, { color: theme.colors.textSecondary }]}
            >
              {
                "Don't have a code? Ask your store owner to invite you from their dashboard."
              }
            </Text>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: { colors: Record<string, string> }) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    keyboardView: {
      flex: 1,
    },
    content: {
      flex: 1,
      paddingHorizontal: 24,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 16,
    },
    backButton: {
      padding: 8,
      marginLeft: -8,
    },
    title: {
      fontSize: 18,
      fontWeight: "600",
    },
    placeholder: {
      width: 40,
    },
    iconContainer: {
      width: 120,
      height: 120,
      borderRadius: 60,
      alignItems: "center",
      justifyContent: "center",
      alignSelf: "center",
      marginTop: 20,
      marginBottom: 24,
    },
    subtitle: {
      fontSize: 15,
      textAlign: "center",
      marginBottom: 32,
      lineHeight: 22,
    },
    inputContainer: {
      position: "relative",
      marginBottom: 8,
    },
    codeInput: {
      fontSize: 24,
      fontWeight: "600",
      textAlign: "center",
      letterSpacing: 4,
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderRadius: 12,
      borderWidth: 2,
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    },
    inputLoader: {
      position: "absolute",
      right: 16,
      top: "50%",
      marginTop: -10,
    },
    inputIcon: {
      position: "absolute",
      right: 16,
      top: "50%",
      marginTop: -12,
    },
    errorText: {
      color: theme.colors.error,
      fontSize: 14,
      textAlign: "center",
      marginBottom: 16,
    },
    previewCard: {
      borderRadius: 16,
      padding: 20,
      marginTop: 16,
      marginBottom: 24,
    },
    previewHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginBottom: 16,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderLight,
    },
    restaurantName: {
      fontSize: 18,
      fontWeight: "600",
      flex: 1,
    },
    previewDetails: {},
    detailRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    detailLabel: {
      fontSize: 14,
    },
    detailValue: {
      fontSize: 14,
      fontWeight: "600",
    },
    permissionsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    permissionItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      width: "48%",
      paddingVertical: 4,
    },
    permissionText: {
      fontSize: 13,
    },
    joinButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 16,
      borderRadius: 12,
      marginBottom: 16,
    },
    joinButtonText: {
      color: theme.colors.textInverse,
      fontSize: 16,
      fontWeight: "600",
    },
    helpText: {
      fontSize: 13,
      textAlign: "center",
      lineHeight: 20,
    },
  });
