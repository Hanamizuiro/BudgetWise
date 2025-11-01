import { ThemedButton, ThemedDivider, ThemedInput, ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts';
import { signIn, signInWithGoogle } from '@/services/authService';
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

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Missing Information', 'Please enter both email and password');
      return;
    }

    setIsLoading(true);
    try {
      const { user, error } = await signIn(email, password);

      if (error) {
        Alert.alert('Login Failed', error.message || 'Invalid email or password. Please try again.');
      } else if (user) {
        console.log('Login successful');
        // Navigate to main app
        router.replace('/(tabs)' as any);
      }
    } catch (error) {
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    console.log('[Login] Starting Google Sign-In...');
    setIsLoading(true);
    try {
      const res = await signInWithGoogle();
      console.log('[Login] Google Sign-In response:', { 
        hasError: !!res.error, 
        hasSession: !!res.session, 
        hasUser: !!res.user 
      });
      
      if (res.error) {
        console.error('[Login] Google Sign-In error:', res.error);
        Alert.alert(
          'Google Sign In Failed', 
          res.error.message || 'Could not connect with Google. Please try again.'
        );
      } else if (res.session || res.user) {
        console.log('[Login] Google Sign-In successful, navigating to app...');
        router.replace('/(tabs)' as any);
      } else {
        console.warn('[Login] Google Sign-In incomplete - no session or user');
        Alert.alert('Error', 'Google sign-in did not complete. Please try again.');
      }
    } catch (error) {
      console.error('[Login] Unexpected Google Sign-In error:', error);
      Alert.alert('Error', 'An unexpected error occurred with Google Sign In');
    } finally {
      setIsLoading(false);
    }
  };

  const navigateToRegister = () => {
    router.push('/(auth)/register' as any);
  };

  const navigateToForgotPassword = () => {
    router.push('/(auth)/forgot-password' as any);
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
            <ThemedText variant="h2" style={styles.title}>Welcome to Budget Wise</ThemedText>
            <ThemedText variant="body" color="secondary" style={styles.subtitle}>
              Sign in to continue to Budget Wise
            </ThemedText>
          </Animated.View>

          {/* Form Section */}
          <Animated.View 
            entering={FadeInDown.delay(400).duration(600).springify()}
            style={styles.formContainer}
          >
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
            <ThemedInput
              label="Password"
              placeholder="Enter your password"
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

            {/* Forgot Password */}
            <TouchableOpacity 
              style={styles.forgotPassword} 
              onPress={navigateToForgotPassword}
              disabled={isLoading}
            >
              <ThemedText variant="body" color="primary" weight="semiBold">
                Forgot Password?
              </ThemedText>
            </TouchableOpacity>

            {/* Login Button */}
            <ThemedButton
              variant="primary"
              size="large"
              onPress={handleLogin}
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
                  source={require('@/assets/images/google_logo.png')}
                  style={styles.googleLogo}
                />
              }
            >
              Continue with Google
            </ThemedButton>

            {/* Sign Up Link */}
            <View style={styles.signUpContainer}>
              <ThemedText variant="body" color="secondary">
                Don&apos;t have an account?{' '}
              </ThemedText>
              <TouchableOpacity onPress={navigateToRegister} disabled={isLoading}>
                <ThemedText variant="body" color="primary" weight="bold">
                  Sign Up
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
    paddingVertical: 48,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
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
  },
  formContainer: {
    width: '100%',
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 24,
  },
  googleLogo: {
    width: 24,
    height: 24,
    marginRight: 12,
  },
  signUpContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
  },
});
