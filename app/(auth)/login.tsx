import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
    ThemedButton,
    ThemedDivider,
    ThemedInput,
    ThemedText,
} from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useTheme } from "@/contexts";
import { loginSchema, type LoginFormData } from "@/lib/validations";
import { signIn, signInWithGoogle } from "@/services/authService";
import {
    authenticateWithBiometrics,
    getBiometricCapabilities,
    getBiometricTypeName,
    isBiometricEnabled,
} from "@/services/biometricAuth";
import { secureGet, secureSet } from "@/services/secureStorage";
import { supabase } from "@/services/supabase";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import {
    checkRateLimit,
    formatCooldown,
    resetRateLimit,
} from "@/utils/rateLimit";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import React, { useCallback, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
    Image,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

export default function LoginScreen() {
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricName, setBiometricName] = useState<string>("Biometric");
  const [biometricIcon, setBiometricIcon] = useState<"finger-print" | "scan">(
    "finger-print",
  );

  // Check biometric availability on mount
  const checkBiometricAvailability = useCallback(async () => {
    try {
      const [capabilities, enabled] = await Promise.all([
        getBiometricCapabilities(),
        isBiometricEnabled(),
      ]);

      // Only show biometric login if: hardware available, enrolled, AND user has enabled it
      if (capabilities.isAvailable && enabled) {
        // SECURITY: Check for biometric flag (not stored password)
        const [hasStoredEmail, biometricFlag] = await Promise.all([
          secureGet("biometric_user_email"),
          secureGet("biometric_enabled"),
        ]);

        if (hasStoredEmail && biometricFlag === "true") {
          setBiometricAvailable(true);
          setBiometricName(getBiometricTypeName(capabilities.biometricTypes));
          // Set icon based on type
          if (capabilities.biometricTypes.includes("facial")) {
            setBiometricIcon("scan");
          } else {
            setBiometricIcon("finger-print");
          }
        }
      }
    } catch (error) {
      logger.error("[Login] Error checking biometric availability:", error);
    }
  }, []);

  useEffect(() => {
    checkBiometricAvailability();
  }, [checkBiometricAvailability]);

  // Handle biometric login
  const handleBiometricLogin = async () => {
    await haptics.medium();
    setIsLoading(true);

    try {
      const result = await authenticateWithBiometrics(
        `Sign in with ${biometricName}`,
      );

      if (result.success) {
        // SECURITY: Use Supabase session refresh instead of stored password
        // This is more secure as we're using the refresh token stored by Supabase
        const [storedEmail, biometricFlag] = await Promise.all([
          secureGet("biometric_user_email"),
          secureGet("biometric_enabled"),
        ]);

        if (storedEmail && biometricFlag === "true") {
          // Try to refresh the existing session
          const { data: sessionData, error: refreshError } = await supabase.auth.refreshSession();

          if (refreshError || !sessionData.session) {
            await haptics.error();
            showAlert({
              title: "Session Expired",
              message:
                "Your session has expired. Please sign in with your email and password.",
              buttons: [{ text: "OK" }],
            });
          } else {
            await haptics.success();
            logger.log("[Login] Biometric login successful (token-based)");
            // Session is now refreshed, navigation handled by _layout.tsx
          }
        } else {
          await haptics.warning();
          showAlert({
            title: "Setup Required",
            message:
              "Please sign in with your email and password first, then enable biometric login in Settings.",
            buttons: [{ text: "OK" }],
          });
        }
      } else if (result.errorCode !== "USER_CANCEL") {
        await haptics.warning();
        showAlert({
          title: "Authentication Failed",
          message:
            result.error || "Please try again or use your email and password.",
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      await haptics.error();
      logger.error("[Login] Biometric login error:", error);
      showAlert({
        title: "Error",
        message:
          "An error occurred. Please try signing in with your email and password.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
    }
  };

  // React Hook Form with Zod validation
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    const trimmedEmail = data.email.trim();
    const trimmedPassword = data.password.trim();

    // Check rate limit
    const rateLimitKey = `login:${trimmedEmail.toLowerCase()}`;
    const rateLimit = checkRateLimit(rateLimitKey, 5); // Max 5 attempts

    if (!rateLimit.isAllowed) {
      await haptics.error();
      showAlert({
        title: "Too Many Attempts",
        message: `Please wait ${formatCooldown(rateLimit.cooldownMs)} before trying again.`,
        buttons: [{ text: "OK" }],
      });
      return;
    }

    await haptics.medium(); // Tactile feedback on login attempt
    setIsLoading(true);
    try {
      const { user, error } = await signIn(trimmedEmail, trimmedPassword);

      if (error) {
        await haptics.error();
        showAlert({
          title: "Login Failed",
          message:
            error.message || "Invalid email or password. Please try again.",
          buttons: [{ text: "OK" }],
        });
      } else if (user) {
        await haptics.success(); // Success feedback
        resetRateLimit(rateLimitKey); // Reset on success
        logger.log("[Login] Login successful");

        // SECURITY: Store user email and enable biometric flag (NOT password)
        // The refresh token from Supabase session is used for re-authentication
        // This is more secure than storing raw passwords
        const capabilities = await getBiometricCapabilities();
        if (capabilities.isAvailable) {
          await secureSet("biometric_user_email", trimmedEmail);
          await secureSet("biometric_enabled", "true");
          logger.log("[Login] Biometric login enabled (token-based)");
        }

        // Navigation will be handled automatically by _layout.tsx
      }
    } catch (error) {
      await haptics.error();
      showAlert({
        title: "Error",
        message: "An unexpected error occurred. Please try again.",
        buttons: [{ text: "OK" }],
      });
      logger.error("[Login] Login error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    logger.log("[Login] Starting Google Sign-In...");
    await haptics.medium(); // Tactile feedback
    setIsLoading(true);
    try {
      const res = await signInWithGoogle();
      logger.log("[Login] Google Sign-In response:", {
        hasError: !!res.error,
        hasSession: !!res.session,
        hasUser: !!res.user,
      });

      if (res.isCancelled) {
        logger.log("[Login] Google Sign-In cancelled by user");
        return;
      } if (res.error) {
        await haptics.error();
        logger.error("[Login] Google Sign-In error:", res.error);
        showAlert({
          title: "Google Sign In Failed",
          message:
            res.error.message ||
            "Could not connect with Google. Please try again.",
          buttons: [{ text: "OK" }],
        });
      } else if (res.session || res.user) {
        await haptics.success();
        logger.log("[Login] Google Sign-In successful, navigating to app...");
        // Navigation will be handled automatically by _layout.tsx
      } else {
        await haptics.warning();
        logger.warn("[Login] Google Sign-In incomplete - no session or user");
        showAlert({
          title: "Error",
          message: "Google sign-in did not complete. Please try again.",
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      await haptics.error();
      logger.error("[Login] Unexpected Google Sign-In error:", error);
      showAlert({
        title: "Error",
        message: "An unexpected error occurred with Google Sign In",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
    }
  };

  const navigateToRegister = () => {
    haptics.light(); // Light feedback for navigation
    safePush("/(auth)/register");
  };

  const navigateToForgotPassword = () => {
    haptics.light(); // Light feedback for navigation
    safePush("/(auth)/forgot-password");
  };

  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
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
          {/* Logo/Header Section */}
          <Animated.View
            entering={FadeIn.delay(200).duration(500)}
            style={styles.header}
          >
            <View style={styles.logoContainer}>
              <Image
                source={require("@/assets/images/logo.png")}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <ThemedText variant="h2" style={styles.title}>
              Welcome
            </ThemedText>
            <ThemedText
              variant="body"
              color="secondary"
              style={styles.subtitle}
            >
              Sign in to continue to Budget Wise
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
                  label="Email"
                  placeholder="Enter your email"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  editable={!isLoading}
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

            {/* Password Input */}
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <ThemedInput
                  label="Password"
                  placeholder="Enter your password"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  editable={!isLoading}
                  error={errors.password?.message}
                  leftIcon={
                    <Ionicons
                      name="lock-closed-outline"
                      size={20}
                      color={colors.textSecondary}
                    />
                  }
                  rightIcon={
                    <SimplePressable
                      minTouchTarget={false}
                      style={styles.passwordToggleButton}
                      onPress={() => {
                        haptics.light();
                        setShowPassword(!showPassword);
                      }}
                      disabled={isLoading}
                    >
                      <Ionicons
                        name={showPassword ? "eye-outline" : "eye-off-outline"}
                        size={20}
                        color={colors.textSecondary}
                      />
                    </SimplePressable>
                  }
                />
              )}
            />

            {/* Forgot Password */}
            <SimplePressable
              style={styles.forgotPassword}
              onPress={navigateToForgotPassword}
              disabled={isLoading}
            >
              <ThemedText variant="body" color="primary" weight="semiBold">
                Forgot Password?
              </ThemedText>
            </SimplePressable>

            {/* Login Button */}
            <ThemedButton
              variant="primary"
              size="large"
              onPress={handleSubmit(onSubmit)}
              disabled={isLoading}
              loading={isLoading}
              fullWidth
            >
              Sign In
            </ThemedButton>

            {/* Divider */}
            <ThemedDivider text="OR" />

            {/* Google Sign In Button */}
            <ThemedButton
              variant="outline"
              size="large"
              onPress={handleGoogleSignIn}
              disabled={isLoading}
              fullWidth
              leftIcon={
                <Image
                  source={require("@/assets/images/google_logo.png")}
                  style={styles.googleLogo}
                />
              }
            >
              Continue with Google
            </ThemedButton>

            {/* Biometric Login Button */}
            {biometricAvailable && (
              <Animated.View entering={FadeIn.delay(100).duration(300)}>
                <ThemedButton
                  variant="outline"
                  size="large"
                  onPress={handleBiometricLogin}
                  disabled={isLoading}
                  fullWidth
                  style={styles.biometricButton}
                  leftIcon={
                    <Ionicons
                      name={biometricIcon}
                      size={24}
                      color={colors.primary}
                    />
                  }
                >
                  Sign in with {biometricName}
                </ThemedButton>
              </Animated.View>
            )}

            {/* Sign Up Link */}
            <View style={styles.signUpContainer}>
              <ThemedText variant="body" color="secondary">
                Don&apos;t have an account?{" "}
              </ThemedText>
              <SimplePressable
                onPress={navigateToRegister}
                disabled={isLoading}
              >
                <ThemedText variant="body" color="primary" weight="bold">
                  Sign Up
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
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  logoContainer: {
    width: 120,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  logo: {
    width: "100%",
    height: "100%",
  },
  title: {
    marginBottom: 8,
  },
  subtitle: {
    textAlign: "center",
  },
  formContainer: {
    width: "100%",
  },
  forgotPassword: {
    alignSelf: "flex-end",
    marginTop: 4,
    marginBottom: 24,
  },
  passwordToggleButton: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  googleLogo: {
    width: 24,
    height: 24,
    marginRight: 12,
  },
  biometricButton: {
    marginTop: 12,
  },
  signUpContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 24,
  },
});

