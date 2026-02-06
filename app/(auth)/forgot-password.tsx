import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
    ThemedButton,
    ThemedCard,
    ThemedInput,
    ThemedText,
} from "@/components/ui/ThemedComponents";
import { useTheme } from "@/contexts";
import {
    forgotPasswordSchema,
    type ForgotPasswordFormData,
} from "@/lib/validations";
import { resetPassword } from "@/services/authService";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
        View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  // React Hook Form with Zod validation
  const {
    control,
    handleSubmit,
    formState: { errors },
    watch,
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const emailValue = watch("email");

  const onSubmit = async (data: ForgotPasswordFormData) => {
    setIsLoading(true);
    try {
      const { error } = await resetPassword(data.email.trim());

      if (error) {
        showAlert({
          title: "Reset Failed",
          message:
            error.message || "Could not send reset email. Please try again.",
          buttons: [{ text: "OK" }],
        });
      } else {
        setEmailSent(true);
        // Show success message
        showAlert({
          title: "Check Your Email 📧",
          message: `We've sent a password reset link to ${data.email}. Please check your inbox and follow the instructions.`,
          buttons: [
            {
              text: "OK",
              onPress: () => router.back(),
            },
          ],
        });
      }
    } catch (error) {
      showAlert({
        title: "Error",
        message: "An unexpected error occurred. Please try again.",
        buttons: [{ text: "OK" }],
      });
      logger.error("[ForgotPassword] Reset password error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const navigateBack = () => {
    router.back();
  };

  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {AlertComponent}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          entering={FadeInDown.duration(600).springify()}
          style={styles.content}
        >
          {/* Icon/Header Section */}
          <Animated.View
            entering={FadeIn.delay(200).duration(500)}
            style={styles.header}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: colors.primary },
                theme.shadows.lg,
              ]}
            >
              <Ionicons
                name="lock-open-outline"
                size={48}
                color={colors.textInverse}
              />
            </View>
            <ThemedText variant="h2" style={styles.title}>
              Forgot Password?
            </ThemedText>
            <ThemedText
              variant="body"
              color="secondary"
              style={styles.subtitle}
            >
              No worries! Enter your email address and we&apos;ll send you
              instructions to reset your password.
            </ThemedText>
          </Animated.View>

          {/* Form Section */}
          <Animated.View
            entering={FadeInDown.delay(400).duration(600).springify()}
            style={styles.formContainer}
          >
            {/* Email Input */}
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <ThemedInput
                  label="Email Address"
                  placeholder="Enter your email"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  editable={!isLoading && !emailSent}
                  autoFocus
                  error={errors.email?.message}
                  leftIcon={
                    <Ionicons
                      name="mail-outline"
                      size={20}
                      color={colors.textSecondary}
                    />
                  }
                />
              )}
            />

            {/* Reset Button */}
            <ThemedButton
              variant="primary"
              size="large"
              onPress={handleSubmit(onSubmit)}
              disabled={isLoading || emailSent}
              loading={isLoading}
              fullWidth
              icon="paper-plane-outline"
              style={styles.resetButton}
            >
              Send Reset Link
            </ThemedButton>

            {/* Success Message */}
            {emailSent && (
              <Animated.View
                entering={FadeIn}
                style={[
                  styles.successContainer,
                  { backgroundColor: colors.successBackground },
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={colors.success}
                />
                <ThemedText
                  variant="body"
                  weight="semiBold"
                  style={{ color: colors.success, flex: 1, marginLeft: 12 }}
                >
                  Reset link sent! Please check your email.
                </ThemedText>
              </Animated.View>
            )}

            {/* Info Box */}
            <ThemedCard style={styles.infoBox}>
              <View style={styles.infoContent}>
                <Ionicons
                  name="information-circle-outline"
                  size={20}
                  color={colors.primary}
                />
                <ThemedText
                  variant="caption"
                  color="secondary"
                  style={styles.infoText}
                >
                  The reset link will expire. Make sure to check your spam
                  folder if you don&apos;t see it.
                </ThemedText>
              </View>
            </ThemedCard>

            {/* Back to Login */}
            <View style={styles.backToLoginContainer}>
              <SimplePressable
                onPress={navigateBack}
                disabled={isLoading}
                style={styles.backToLoginButton}
              >
                <Ionicons
                  name="arrow-back-outline"
                  size={18}
                  color={colors.primary}
                />
                <ThemedText
                  variant="body"
                  color="primary"
                  weight="semiBold"
                  style={{ marginLeft: 8 }}
                >
                  Back to Login
                </ThemedText>
              </SimplePressable>
            </View>
          </Animated.View>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 48,
    paddingTop: Platform.OS === "ios" ? 100 : 80,
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  title: {
    marginBottom: 12,
  },
  subtitle: {
    textAlign: "center",
    paddingHorizontal: 10,
  },
  formContainer: {
    width: "100%",
  },
  resetButton: {
    marginBottom: 20,
  },
  successContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  infoBox: {
    marginBottom: 24,
  },
  infoContent: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  infoText: {
    flex: 1,
    marginLeft: 12,
  },
  backToLoginContainer: {
    alignItems: "center",
  },
  backToLoginButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
});

