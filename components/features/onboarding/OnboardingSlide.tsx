import { ThemedText } from '@/components/ui/ThemedComponents';
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';

const { width } = Dimensions.get('window');

interface OnboardingSlideProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}

export default function OnboardingSlide({ icon, title, description }: OnboardingSlideProps) {
  const { theme } = useTheme();

  return (
    <View style={[styles.slide, { width }]}>
      <View style={styles.content}>
        {/* Icon */}
        <View style={[styles.iconContainer, { backgroundColor: `${theme.colors.primary}15` }]}>
          <Ionicons name={icon} size={80} color={theme.colors.primary} />
        </View>

        {/* Title */}
        <ThemedText variant="h1" style={styles.title}>
          {title}
        </ThemedText>

        {/* Description */}
        <View style={styles.descriptionContainer}>
          <ThemedText 
            variant="body" 
            style={{ color: theme.colors.textSecondary, textAlign: 'center', lineHeight: 24, fontSize: 16 }}
          >
            {description}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 400,
  },
  iconContainer: {
    width: 160,
    height: 160,
    borderRadius: 80,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
  },
  title: {
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 20,
  },
  descriptionContainer: {
    paddingHorizontal: 10,
  },
  description: {
    textAlign: 'center',
    lineHeight: 24,
    fontSize: 16,
    paddingHorizontal: 10,
  },
});
