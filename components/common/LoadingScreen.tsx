import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { isOnline } from '@/services/networkDetector';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

interface LoadingScreenProps {
  /** Custom message to show below the loader */
  message?: string;
}

export default function LoadingScreen({ message }: LoadingScreenProps) {
  const { theme } = useTheme();
  const [showOfflineHint, setShowOfflineHint] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  
  // Show offline hint after 3 seconds if still loading
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    
    return () => clearInterval(timer);
  }, []);
  
  // Check network status after a delay
  useEffect(() => {
    if (elapsedSeconds >= 3 && !isOnline()) {
      setShowOfflineHint(true);
    }
  }, [elapsedSeconds]);
  
  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.logoContainer}>
        <Image 
          source={require('@/assets/images/logo.png')}
          style={styles.logo}
          contentFit="contain"
        />
      </View>
      <Text style={[styles.title, { color: theme.colors.text }]}>Budget Wise</Text>
      <ActivityIndicator size="large" color={theme.colors.primary} style={styles.loader} />
      <Text style={[styles.loadingText, { color: theme.colors.textSecondary }]}>
        {message || 'Loading...'}
      </Text>
      
      {/* Offline hint after 3 seconds */}
      {showOfflineHint && (
        <View style={styles.offlineHint}>
          <Ionicons name="cloud-offline-outline" size={20} color={theme.colors.warning || '#FF9800'} />
          <Text style={[styles.offlineText, { color: theme.colors.textSecondary }]}>
            You appear to be offline. Some features may be limited.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoContainer: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  loader: {
    marginVertical: 8,
  },
  loadingText: {
    fontSize: 16,
    marginTop: 16,
  },
  offlineHint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    paddingHorizontal: 24,
    gap: 8,
  },
  offlineText: {
    fontSize: 14,
    flex: 1,
    textAlign: 'center',
  },
});