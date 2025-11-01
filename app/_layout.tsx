import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import * as Linking from 'expo-linking';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Component, useEffect, useState } from 'react';
import { Alert, LogBox, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import LoadingScreen from '@/components/common/LoadingScreen';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { FavoritesProvider } from '@/contexts/FavoritesContext';
import { MapFocusProvider } from '@/contexts/MapFocusContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { supabase } from '@/services/supabase';

// Suppress known harmless warnings
LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
  'Possible unhandled promise rejection',
]);

// Error Boundary Component
class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('App Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={errorStyles.container}>
          <Text style={errorStyles.title}>Something went wrong</Text>
          <Text style={errorStyles.message}>
            {this.state.error?.message || 'An unexpected error occurred'}
          </Text>
          <Text style={errorStyles.detail}>Please restart the app</Text>
        </View>
      );
    }

    return this.props.children;
  }
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  message: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 10,
    color: '#666',
  },
  detail: {
    fontSize: 14,
    color: '#999',
  },
});

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean | null>(null);
  const [isCheckingOnboarding, setIsCheckingOnboarding] = useState(true);

  // Check if user has completed onboarding (only once on mount)
  // Handle deep links for email verification and password reset
  useEffect(() => {
    const handleDeepLink = async (event: { url: string }) => {
      console.log('[Deep Link] Received:', event.url);
      
      const url = Linking.parse(event.url);
      console.log('[Deep Link] Parsed:', url);

      // Handle Supabase auth callback (email verification, password reset)
      if (url.path === 'auth/callback' || url.hostname === 'auth' || event.url.includes('#access_token')) {
        try {
          // Extract tokens from URL fragment or query params
          const hashParams = event.url.split('#')[1];
          const queryParams = new URLSearchParams(hashParams || url.queryParams as any);
          
          const accessToken = queryParams.get('access_token');
          const refreshToken = queryParams.get('refresh_token');
          const type = queryParams.get('type'); // 'signup', 'recovery', 'magiclink'

          console.log('[Deep Link] Token info:', { 
            hasAccessToken: !!accessToken, 
            hasRefreshToken: !!refreshToken, 
            type 
          });

          if (accessToken && refreshToken) {
            console.log('[Deep Link] Setting session...');
            const { data, error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });

            if (error) {
              console.error('[Deep Link] Error setting session:', error);
              Alert.alert('Error', 'Failed to verify email. Please try again.');
            } else if (data?.session) {
              console.log('[Deep Link] Session set successfully:', { 
                userId: data.user?.id,
                email: data.user?.email,
                type 
              });
              
              // Wait for auth context to update
              await new Promise(resolve => setTimeout(resolve, 300));
              
              if (type === 'recovery') {
                console.log('[Deep Link] Password recovery - navigating to reset screen');
                router.replace('/(auth)/reset-password' as any);
              } else {
                // For signup/email verification or generic auth - go straight to app
                console.log('[Deep Link] Email verified - navigating directly to app');
                
                // Check if user completed onboarding
                const completed = await AsyncStorage.getItem('hasCompletedOnboarding');
                if (completed === 'true') {
                  router.replace('/(tabs)' as any);
                } else {
                  // User will be redirected to onboarding by the navigation guard
                  console.log('[Deep Link] User needs onboarding');
                }
              }
            }
          }
        } catch (error) {
          console.error('[Deep Link] Error handling auth callback:', error);
          Alert.alert('Error', 'Something went wrong. Please try logging in manually.');
        }
      }
    };

    // Handle initial URL when app is opened from a link
    Linking.getInitialURL().then((url) => {
      if (url) {
        console.log('[Deep Link] Initial URL:', url);
        handleDeepLink({ url });
      }
    });

    // Handle URLs when app is already running
    const subscription = Linking.addEventListener('url', handleDeepLink);

    return () => {
      subscription.remove();
    };
  }, [router]);

  useEffect(() => {
    const checkOnboarding = async () => {
      try {
        const completed = await AsyncStorage.getItem('hasCompletedOnboarding');
        setHasCompletedOnboarding(completed === 'true');
      } catch (error) {
        console.error('Error checking onboarding status:', error);
        setHasCompletedOnboarding(false);
      } finally {
        setIsCheckingOnboarding(false);
      }
    };

    checkOnboarding();
  }, []);

  // Listen for onboarding completion (when user taps "Get Started")
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const completed = await AsyncStorage.getItem('hasCompletedOnboarding');
        setHasCompletedOnboarding(completed === 'true');
      } catch (error) {
        console.error('Error checking onboarding status:', error);
      }
    }, 500); // Check every 500ms for rapid response

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (isLoading || isCheckingOnboarding || hasCompletedOnboarding === null) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboardingGroup = segments[0] as string === '(onboarding)';
    const inTabsGroup = segments[0] === '(tabs)';
    const inResetPassword = segments[0] === 'reset-password';
    const inSettings = segments[0] === 'settings';
    const inAdmin = segments[0] === 'admin';

    // Prevent navigation if already in the correct group to avoid flash
    // If user hasn't completed onboarding, show onboarding
    if (hasCompletedOnboarding === false && !inOnboardingGroup) {
      router.replace('/(onboarding)' as any);
      return;
    }

    // If user is authenticated and has completed onboarding, redirect to tabs
    // UNLESS they're on the reset-password, settings, or admin screen
    if (session && hasCompletedOnboarding && !inTabsGroup && !inResetPassword && !inSettings && !inAdmin && !inAuthGroup) {
      router.replace('/(tabs)' as any);
      return;
    }

    // If user has completed onboarding but not authenticated, show login
    if (hasCompletedOnboarding && !session && !inAuthGroup) {
      router.replace('/(auth)/login' as any);
    }
  }, [session, segments, isLoading, router, hasCompletedOnboarding, isCheckingOnboarding]);

  // Show loading screen while checking authentication and onboarding
  if (isLoading || isCheckingOnboarding || hasCompletedOnboarding === null) {
    return <LoadingScreen />;
  }

  // Determine initial route to prevent flash
  const getInitialRouteName = () => {
    if (!hasCompletedOnboarding) return '(onboarding)';
    if (session && hasCompletedOnboarding) return '(tabs)';
    return '(auth)';
  };

  return (
    <NavigationThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack
        screenOptions={{
          headerShown: false,
        }}
        initialRouteName={getInitialRouteName()}
      >
        <Stack.Screen 
          name="(onboarding)" 
          options={{ 
            headerShown: false,
            gestureEnabled: false,
          }} 
        />
        <Stack.Screen 
          name="(auth)" 
          options={{ 
            headerShown: false,
            headerBackVisible: false,
            gestureEnabled: false,
          }} 
        />
        <Stack.Screen 
          name="(tabs)" 
          options={{ 
            headerShown: false,
          }} 
        />
        <Stack.Screen 
          name="settings" 
          options={{ 
            headerShown: false,
            presentation: 'card',
          }} 
        />
      </Stack>
      <StatusBar style="auto" />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Handle global errors
  useEffect(() => {
    const errorHandler = (error: Error) => {
      console.error('Global Error:', error);
    };

    // Set up error handler for React Native
    const previousErrorHandler = (global as any).ErrorUtils?.getGlobalHandler?.();
    
    if ((global as any).ErrorUtils) {
      (global as any).ErrorUtils.setGlobalHandler?.(errorHandler);
    }

    return () => {
      if (previousErrorHandler && (global as any).ErrorUtils) {
        (global as any).ErrorUtils.setGlobalHandler?.(previousErrorHandler);
      }
    };
  }, []);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ThemeProvider>
          <AuthProvider>
            <FavoritesProvider>
              <MapFocusProvider>
                <RootLayoutNav />
              </MapFocusProvider>
            </FavoritesProvider>
          </AuthProvider>
        </ThemeProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
