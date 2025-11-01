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

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean | null>(null);
  const [isCheckingOnboarding, setIsCheckingOnboarding] = useState(true);
  const [hasCompletedPreferences, setHasCompletedPreferences] = useState<boolean | null>(null);
  const [isCheckingPreferences, setIsCheckingPreferences] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

    useEffect(() => {
      const handleDeepLink = async (event: { url: string }) => {
        console.log('[Deep Link] Received:', event.url);

        const url = Linking.parse(event.url);
        console.log('[Deep Link] Parsed:', url);

        if (url.path === 'auth/callback' || url.hostname === 'auth' || event.url.includes('#access_token')) {
          try {
            const hashParams = event.url.split('#')[1];
            const queryParams = new URLSearchParams(hashParams || (url.queryParams as any));

            const accessToken = queryParams.get('access_token');
            const refreshToken = queryParams.get('refresh_token');
            const type = queryParams.get('type');

            // CSRF validation for OAuth callback
            const stateParam = queryParams.get('state');
            const storedState = await AsyncStorage.getItem('oauth_state');
            
            if (stateParam && storedState && stateParam !== storedState) {
              console.error('[Deep Link] CSRF validation failed');
              Alert.alert('Security Error', 'Invalid authentication state. Please try again.');
              await AsyncStorage.removeItem('oauth_state');
              return;
            }
            
            // Clean up state after validation
            if (storedState) {
              await AsyncStorage.removeItem('oauth_state');
            }

            if (__DEV__) {
              console.log('[Deep Link] Token info:', {
                hasAccessToken: !!accessToken,
                hasRefreshToken: !!refreshToken,
                type,
              });
            }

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
                  type,
                });

                await new Promise((resolve) => setTimeout(resolve, 300));

                if (type === 'recovery') {
                  router.replace('/(auth)/reset-password' as any);
                } else {
                  const completed = await AsyncStorage.getItem('hasCompletedOnboarding');
                  if (completed === 'true') {
                    router.replace('/(tabs)' as any);
                  } else {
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

      Linking.getInitialURL().then((url) => {
        if (url) {
          console.log('[Deep Link] Initial URL:', url);
          handleDeepLink({ url });
        }
      });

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
          setIsInitialLoad(false);
        }
      };

      checkOnboarding();
    }, []);

    // Removed wasteful polling interval - onboarding state is now updated
    // immediately after completion via AsyncStorage.setItem in the onboarding flow

    useEffect(() => {
      let isMounted = true;

      const checkPreferences = async () => {
        if (!session) {
          if (isMounted) {
            setHasCompletedPreferences(null);
            setIsCheckingPreferences(false);
          }
          return;
        }

        if (isMounted) {
          setIsCheckingPreferences(true);
        }

        const userId = session.user.id;
        const storageKey = `preferencesCompleted:${userId}`;
        const metadataFlag = session.user.user_metadata?.needs_preferences;

        try {
          const cachedCompletion = await AsyncStorage.getItem(storageKey);
          if (cachedCompletion === 'true') {
            if (isMounted) {
              setHasCompletedPreferences(true);
            }
            return;
          }

          if (metadataFlag === false) {
            await AsyncStorage.setItem(storageKey, 'true');
            if (isMounted) {
              setHasCompletedPreferences(true);
            }
            return;
          }

          if (metadataFlag === true) {
            if (isMounted) {
              setHasCompletedPreferences(false);
            }
            return;
          }

          const { data, error } = await supabase
            .from('user_preferences')
            .select('user_id')
            .eq('user_id', userId)
            .maybeSingle();

          if (error) {
            console.error('Error checking preferences status:', error);
          }

          const hasPreferenceRecord = !!data;

          if (hasPreferenceRecord) {
            await AsyncStorage.setItem(storageKey, 'true');
          } else if (metadataFlag === undefined) {
            await AsyncStorage.setItem(storageKey, 'true');
          }

          if (isMounted) {
            setHasCompletedPreferences(hasPreferenceRecord || metadataFlag !== true);
          }
        } catch (error) {
          console.error('Error verifying user preferences:', error);
          if (isMounted) {
            setHasCompletedPreferences(metadataFlag !== true);
          }
        } finally {
          if (isMounted) {
            setIsCheckingPreferences(false);
          }
        }
      };

      checkPreferences();

      return () => {
        isMounted = false;
      };
  }, [session, segments]);

    useEffect(() => {
      const rootSegment = segments[0];
      const secondSegment = segments[1];
      const inPreferences = rootSegment === '(onboarding)' && secondSegment === 'preferences';

      if (
        session &&
        hasCompletedOnboarding &&
        hasCompletedPreferences &&
        inPreferences &&
        !isCheckingPreferences
      ) {
        router.replace('/(tabs)/ForYou' as any);
      }
    }, [
      session,
      hasCompletedOnboarding,
      hasCompletedPreferences,
      isCheckingPreferences,
      segments,
      router,
    ]);

    useEffect(() => {
      if (
        isLoading ||
        isCheckingOnboarding ||
        hasCompletedOnboarding === null ||
        isCheckingPreferences ||
        (session && hasCompletedPreferences === null)
      ) {
        return;
      }

      const rootSegment = segments[0];
      const secondSegment = segments[1];

      const inAuthGroup = rootSegment === '(auth)';
      const inOnboardingGroup = rootSegment === '(onboarding)';
      const inTabsGroup = rootSegment === '(tabs)';
      const inResetPassword = rootSegment === 'reset-password';
      const inSettings = rootSegment === 'settings';
      const inAdmin = rootSegment === 'admin';
      const inPreferences = rootSegment === '(onboarding)' && secondSegment === 'preferences';

      if (hasCompletedOnboarding === false && !inOnboardingGroup) {
        router.replace('/(onboarding)' as any);
        return;
      }

      if (
        session &&
        hasCompletedOnboarding &&
        hasCompletedPreferences === false &&
        !inPreferences
      ) {
        router.replace('/(onboarding)/preferences' as any);
        return;
      }

      if (
        session &&
        hasCompletedOnboarding &&
        hasCompletedPreferences !== false &&
        !inTabsGroup &&
        !inResetPassword &&
        !inSettings &&
        !inAdmin &&
        !inAuthGroup &&
        !inPreferences
      ) {
        router.replace('/(tabs)' as any);
        return;
      }

      if (hasCompletedOnboarding && !session && !inAuthGroup) {
        router.replace('/(auth)/login' as any);
      }
    }, [
      session,
      segments,
      isLoading,
      router,
      hasCompletedOnboarding,
      isCheckingOnboarding,
      hasCompletedPreferences,
      isCheckingPreferences,
    ]);

    if (
      isLoading ||
      isCheckingOnboarding ||
      isInitialLoad ||
      hasCompletedOnboarding === null ||
      isCheckingPreferences ||
      (session && hasCompletedPreferences === null)
    ) {
      return <LoadingScreen />;
    }

    const getInitialRouteName = () => {
      if (!hasCompletedOnboarding) return '(onboarding)';
      if (session && hasCompletedOnboarding && hasCompletedPreferences === false) {
        return '(onboarding)';
      }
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
