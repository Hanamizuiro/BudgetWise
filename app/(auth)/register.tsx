import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
  ThemedButton,
  ThemedDivider,
  ThemedInput,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { useTheme } from "@/contexts";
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
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

export default function RegisterScreen() {
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const validateForm = () => {
    if (!fullName.trim()) {
      haptics.warning();
      showAlert({
        title: "Missing Information",
        message: "Please enter your full name",
        buttons: [{ text: "OK" }],
      });
      return false;
    }

    if (!email.trim()) {
      haptics.warning();
      showAlert({
        title: "Missing Information",
        message: "Please enter your email",
        buttons: [{ text: "OK" }],
      });
      return false;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      haptics.warning();
      showAlert({
        title: "Invalid Email",
        message: "Please enter a valid email address",
        buttons: [{ text: "OK" }],
      });
      return false;
    }

    if (!password) {
      haptics.warning();
      showAlert({
        title: "Missing Information",
        message: "Please enter a password",
        buttons: [{ text: "OK" }],
      });
      return false;
    }

    if (password.length < 8) {
      haptics.warning();
      showAlert({
        title: "Weak Password",
        message: "Password must be at least 8 characters long",
        buttons: [{ text: "OK" }],
      });
      return false;
    }

    // Check for at least one letter and one number
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasNumber = /\d/.test(password);
    if (!hasLetter || !hasNumber) {
      haptics.warning();
      showAlert({
        title: "Weak Password",
        message: "Password must contain at least one letter and one number",
        buttons: [{ text: "OK" }],
      });
      return false;
    }

    if (password !== confirmPassword) {
      haptics.warning();
      showAlert({
        title: "Password Mismatch",
        message: "Passwords do not match. Please try again.",
        buttons: [{ text: "OK" }],
      });
      return false;
    }

    return true;
  };

  const handleRegister = async () => {
    if (!validateForm()) {
      return;
    }

    // Check rate limit
    const rateLimitKey = `register:${email.toLowerCase()}`;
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
      const { user, error } = await signUp(email, password, fullName);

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
          "[Register] Google Sign-In successful, navigating to app..."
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
          "[Register] Google Sign-In incomplete - no session or user"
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
            <ThemedInput
              label="Full Name"
              placeholder="Enter your full name"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              editable={!isLoading}
              leftIcon={
                <Ionicons
                  name="person-outline"
                  size={20}
                  color={colors.textSecondary}
                />
              }
            />

            {/* Email Input */}
            <ThemedInput
              label="Email"
              placeholder="Enter your email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              editable={!isLoading}
              leftIcon={
                <Ionicons
                  name="mail-outline"
                  size={20}
                  color={colors.textSecondary}
                />
              }
            />

            {/* Password Input */}
            <View>
              <ThemedInput
                label="Password"
                placeholder="Create a password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                editable={!isLoading}
                leftIcon={
                  <Ionicons
                    name="lock-closed-outline"
                    size={20}
                    color={colors.textSecondary}
                  />
                }
                rightIcon={
                  <TouchableOpacity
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
                  </TouchableOpacity>
                }
              />
              <ThemedText variant="small" color="secondary" style={styles.hint}>
                Must be at least 8 characters with letters and numbers
              </ThemedText>
            </View>

            {/* Confirm Password Input */}
            <ThemedInput
              label="Confirm Password"
              placeholder="Confirm your password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              editable={!isLoading}
              leftIcon={
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color={colors.textSecondary}
                />
              }
              rightIcon={
                <TouchableOpacity
                  onPress={() => {
                    haptics.light();
                    setShowConfirmPassword(!showConfirmPassword);
                  }}
                  disabled={isLoading}
                >
                  <Ionicons
                    name={
                      showConfirmPassword ? "eye-outline" : "eye-off-outline"
                    }
                    size={20}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
              }
            />

            {/* Register Button */}
            <ThemedButton
              variant="primary"
              size="large"
              onPress={handleRegister}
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
              <TouchableOpacity onPress={navigateToLogin} disabled={isLoading}>
                <ThemedText variant="body" color="primary" weight="bold">
                  Sign In
                </ThemedText>
              </TouchableOpacity>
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
    marginTop: -12,
    marginLeft: 4,
    marginBottom: 8,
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
});
