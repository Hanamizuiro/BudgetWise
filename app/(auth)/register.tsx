import { ThemedButton, ThemedDivider, ThemedInput, ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts';
import { signInWithGoogle, signUp } from '@/services/authService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

export default function RegisterScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const validateForm = () => {
    if (!fullName.trim()) {
      Alert.alert('Missing Information', 'Please enter your full name');
      return false;
    }

    if (!email.trim()) {
      Alert.alert('Missing Information', 'Please enter your email');
      return false;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address');
      return false;
    }

    if (!password) {
      Alert.alert('Missing Information', 'Please enter a password');
      return false;
    }

    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters long');
      return false;
    }

    if (password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'Passwords do not match. Please try again.');
      return false;
    }

    return true;
  };

  const handleRegister = async () => {
    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    try {
      const { user, error } = await signUp(email, password, fullName);

      if (error) {
        Alert.alert('Registration Failed', error.message || 'Could not create account. Please try again.');
      } else if (user) {
        Alert.alert(
          'Welcome to Budget Wise! 🎉',
          'Your account has been created successfully. Check your email to verify your account',
          [
            {
              text: 'Get Started',
              onPress: () => {
                router.replace('/(auth)/login');
              },
            },
          ]
        );
      }
    } catch (error) {
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    console.log('[Register] Starting Google Sign-In...');
    setIsLoading(true);
    try {
      const res = await signInWithGoogle();
      console.log('[Register] Google Sign-In response:', { 
        hasError: !!res.error, 
        hasSession: !!res.session, 
        hasUser: !!res.user 
      });
      
      if (res.error) {
        console.error('[Register] Google Sign-In error:', res.error);
        Alert.alert(
          'Google Sign In Failed', 
          res.error.message || 'Could not connect with Google. Please try again.'
        );
      } else if (res.session || res.user) {
        console.log('[Register] Google Sign-In successful, navigating to app...');
        Alert.alert(
          'Welcome! 🎉',
          'Successfully signed in with Google.',
          [
            {
              text: 'Continue',
              onPress: () => router.replace('/(tabs)' as any),
            },
          ]
        );
      } else {
        console.warn('[Register] Google Sign-In incomplete - no session or user');
        Alert.alert('Error', 'Google sign-in did not complete. Please try again.');
      }
    } catch (error) {
      console.error('[Register] Unexpected Google Sign-In error:', error);
      Alert.alert('Error', 'An unexpected error occurred with Google Sign In');
    } finally {
      setIsLoading(false);
    }
  };

  const navigateToLogin = () => {
    router.push('/(auth)/login' as any);
  };

  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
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
                source={require('@/assets/images/logo.png')}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <ThemedText variant="h2" style={styles.title}>Create Account</ThemedText>
            <ThemedText variant="body" color="secondary" style={styles.subtitle}>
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
              leftIcon={<Ionicons name="person-outline" size={20} color={colors.textSecondary} />}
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
              leftIcon={<Ionicons name="mail-outline" size={20} color={colors.textSecondary} />}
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
                leftIcon={<Ionicons name="lock-closed-outline" size={20} color={colors.textSecondary} />}
                rightIcon={
                  <TouchableOpacity 
                    onPress={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                      size={20}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                }
              />
              <ThemedText variant="small" color="secondary" style={styles.hint}>
                Must be at least 6 characters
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
              leftIcon={<Ionicons name="lock-closed-outline" size={20} color={colors.textSecondary} />}
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                  disabled={isLoading}
                >
                  <Ionicons
                    name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'}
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
                  source={require('@/assets/images/google_logo.png')}
                  style={styles.googleLogo}
                />
              }
            >
              Continue with Google
            </ThemedButton>

            {/* Login Link */}
            <View style={styles.loginContainer}>
              <ThemedText variant="body" color="secondary">
                Already have an account?{' '}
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
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoContainer: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  title: {
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  formContainer: {
    width: '100%',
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
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
  },
});
