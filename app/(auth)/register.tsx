import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
  ThemedButton,
  ThemedDivider,
  ThemedInput,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useTheme } from "@/contexts";
import { registerSchema, type RegisterFormData } from "@/lib/validations";
import { signInWithGoogle, signUp } from "@/services/authService";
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
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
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

export default function RegisterScreen() {
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const params = useLocalSearchParams<{ agreed?: string }>();
  const [isEulaAgreed, setIsEulaAgreed] = useState(false);
  const [showEulaError, setShowEulaError] = useState(false);

  React.useEffect(() => {
    if (params.agreed === "true") {
      setIsEulaAgreed(true);
      setShowEulaError(false);
    }
  }, [params.agreed]);

  // React Hook Form with Zod validation
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (data: RegisterFormData) => {
    const trimmedEmail = data.email.trim();

    if (!isEulaAgreed) {
      await haptics.error();
      setShowEulaError(true);
      showAlert({
        title: "Agreement Required",
        message:
          "Please read and agree to the Privacy Policy & Terms of Service to create an account.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    // Check rate limit
    const rateLimitKey = `register:${trimmedEmail.toLowerCase()}`;
    const rateLimit = checkRateLimit(rateLimitKey, 3); // Max 3 registration attempts

    if (!rateLimit.isAllowed) {
      await haptics.error();
      showAlert({
        title: "Too Many Attempts",
        message: `Please wait ${formatCooldown(rateLimit.cooldownMs)} before trying again.`,
        buttons: [{ text: "OK" }],
      });
      return;
    }

    await haptics.medium(); // Tactile feedback
    setIsLoading(true);
    try {
      const { user, error } = await signUp(
        trimmedEmail,
        data.password,
        data.fullName.trim(),
      );

      if (error) {
        await haptics.error();
        showAlert({
          title: "Registration Failed",
          message:
            error.message || "Could not create account. Please try again.",
          buttons: [{ text: "OK" }],
        });
      } else if (user) {
        await haptics.success();
        resetRateLimit(rateLimitKey); // Reset on success
        showAlert({
          title: "Welcome to Budget Wise!",
          message:
            "Your account has been created successfully. Check your email to verify your account",
          buttons: [
            {
              text: "Get Started",
              onPress: () => {
                router.replace("/(auth)/login");
              },
            },
          ],
        });
      }
    } catch (error) {
      await haptics.error();
      showAlert({
        title: "Error",
        message: "An unexpected error occurred. Please try again.",
        buttons: [{ text: "OK" }],
      });
      logger.error("[Register] Registration error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    logger.log("[Register] Starting Google Sign-In...");
    await haptics.medium(); // Tactile feedback
    setIsLoading(true);
    try {
      const res = await signInWithGoogle();
      logger.log("[Register] Google Sign-In response:", {
        hasError: !!res.error,
        hasSession: !!res.session,
        hasUser: !!res.user,
      });

      if (res.error) {
        await haptics.error();
        logger.error("[Register] Google Sign-In error:", res.error);
        showAlert({
          title: "Google Sign In Failed",
          message:
            res.error.message ||
            "Could not connect with Google. Please try again.",
          buttons: [{ text: "OK" }],
        });
      } else if (res.session || res.user) {
        await haptics.success();
        logger.log(
          "[Register] Google Sign-In successful, navigating to app...",
        );
        showAlert({
          title: "Welcome!",
          message:
            "Successfully signed in with Google. Set up your preferences to get personalized recommendations!",
          buttons: [
            {
              text: "Continue",
              // Navigation will be handled automatically by _layout.tsx
            },
          ],
        });
      } else {
        await haptics.warning();
        logger.warn(
          "[Register] Google Sign-In incomplete - no session or user",
        );
        showAlert({
          title: "Error",
          message: "Google sign-in did not complete. Please try again.",
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      await haptics.error();
      logger.error("[Register] Unexpected Google Sign-In error:", error);
      showAlert({
        title: "Error",
        message: "An unexpected error occurred with Google Sign In",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
    }
  };

  const navigateToLogin = () => {
    haptics.light(); // Light feedback for navigation
    safePush("/(auth)/login");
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
              Create Account
            </ThemedText>
            <ThemedText
              variant="body"
              color="secondary"
              style={styles.subtitle}
            >
              Join Budget Wise and start exploring
            </ThemedText>
          </Animated.View>

          {/* Form Section */}
          <Animated.View
            entering={FadeInDown.delay(400).duration(600).springify()}
            style={styles.formContainer}
          >
            {/* Full Name Input */}
            <Controller
              control={control}
              name="fullName"
              render={({ field: { onChange, onBlur, value } }) => (
                <ThemedInput
                  label="Full Name"
                  placeholder="Enter your full name"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="words"
                  editable={!isLoading}
                  error={errors.fullName?.message}
                  leftIcon={
                    <Ionicons
                      name="person-outline"
                      size={20}
                      color={colors.textSecondary}
                    />
                  }
                />
              )}
            />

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
            <View>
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
                          name={
                            showPassword ? "eye-outline" : "eye-off-outline"
                          }
                          size={20}
                          color={colors.textSecondary}
                        />
                      </SimplePressable>
                    }
                  />
                )}
              />
              {!errors.password && (
                <ThemedText
                  variant="small"
                  color="secondary"
                  style={styles.hint}
                >
                  Must be at least 8 characters with letters and numbers
                </ThemedText>
              )}
            </View>

            {/* Confirm Password Input */}
            <Controller
              control={control}
              name="confirmPassword"
              render={({ field: { onChange, onBlur, value } }) => (
                <ThemedInput
                  label="Confirm Password"
                  placeholder="Confirm your password"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  secureTextEntry={!showConfirmPassword}
                  autoCapitalize="none"
                  editable={!isLoading}
                  error={errors.confirmPassword?.message}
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
                        setShowConfirmPassword(!showConfirmPassword);
                      }}
                      disabled={isLoading}
                    >
                      <Ionicons
                        name={
                          showConfirmPassword
                            ? "eye-outline"
                            : "eye-off-outline"
                        }
                        size={20}
                        color={colors.textSecondary}
                      />
                    </SimplePressable>
                  }
                />
              )}
            />

            {/* EULA Checkbox */}
            <View style={styles.eulaContainer}>
              <View style={styles.checkboxRow}>
                <SimplePressable
                  minTouchTarget={false}
                  style={styles.checkboxTouchArea}
                  onPress={() => {
                    haptics.light();
                    const newValue = !isEulaAgreed;
                    setIsEulaAgreed(newValue);
                    if (newValue) setShowEulaError(false);
                  }}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: showEulaError
                          ? colors.error
                          : isEulaAgreed
                            ? colors.primary
                            : colors.border,
                      },
                      isEulaAgreed && { backgroundColor: colors.primary },
                    ]}
                  >
                    {isEulaAgreed && (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={colors.textInverse}
                      />
                    )}
                  </View>
                </SimplePressable>
                <View style={styles.eulaInlineText}>
                  <ThemedText
                    variant="small"
                    color={showEulaError ? "error" : "secondary"}
                    style={styles.eulaText}
                  >
                    I agree to the
                  </ThemedText>
                  <SimplePressable
                    minTouchTarget={false}
                    onPress={() =>
                      router.push("/privacy-terms?source=registration")
                    }
                  >
                    <ThemedText
                      variant="small"
                      color="primary"
                      style={styles.eulaLink}
                    >
                      Privacy Policy & Terms
                    </ThemedText>
                  </SimplePressable>
                </View>
              </View>
              {showEulaError && (
                <ThemedText
                  variant="small"
                  color="error"
                  style={styles.errorText}
                >
                  You must agree to continue
                </ThemedText>
              )}
            </View>

            {/* Register Button */}
            <ThemedButton
              variant="primary"
              size="large"
              onPress={handleSubmit(onSubmit)}
              disabled={isLoading}
              loading={isLoading}
              fullWidth
              style={styles.registerButton}
            >
              Create Account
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

            {/* Login Link */}
            <View style={styles.loginContainer}>
              <ThemedText variant="body" color="secondary">
                Already have an account?{" "}
              </ThemedText>
              <SimplePressable onPress={navigateToLogin} disabled={isLoading}>
                <ThemedText variant="body" color="primary" weight="bold">
                  Sign In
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
    paddingVertical: 40,
  },
  header: {
    alignItems: "center",
    marginBottom: 32,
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
    paddingHorizontal: 20,
  },
  formContainer: {
    width: "100%",
  },
  hint: {
    marginTop: 2,
    marginLeft: 4,
    marginBottom: 12,
  },
  passwordToggleButton: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  registerButton: {
    marginTop: 8,
  },
  googleLogo: {
    width: 24,
    height: 24,
    marginRight: 12,
  },
  loginContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 24,
  },
  eulaContainer: {
    marginTop: 8,
    marginBottom: 20,
  },
  errorText: {
    marginTop: 4,
    marginLeft: 4,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  checkboxTouchArea: {
    paddingTop: 1,
    marginRight: 8,
  },
  eulaInlineText: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 4,
    rowGap: 2,
  },
  eulaLink: {
    textDecorationLine: "underline",
    lineHeight: 20,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  eulaText: {
    lineHeight: 20,
  },
});
