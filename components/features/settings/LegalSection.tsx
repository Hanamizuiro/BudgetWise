import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedCard, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface LegalSectionProps {
  onPrivacyPolicy: () => void;
  onTermsOfService: () => void;
}

export default function LegalSection({
  onPrivacyPolicy,
  onTermsOfService,
}: LegalSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <Animated.View entering={FadeInDown.delay(400).springify()} style={styles.section}>
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        LEGAL
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        <SimplePressable style={styles.settingRow} onPress={onPrivacyPolicy}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.tealBackground },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={colors.teal}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Privacy Policy
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                How we handle your data
              </ThemedText>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <SimplePressable style={styles.settingRow} onPress={onTermsOfService}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.accentBackground },
              ]}
            >
              <Ionicons
                name="document-text-outline"
                size={20}
                color={colors.accentDark}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Terms of Service
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                App usage guidelines
              </ThemedText>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>
      </ThemedCard>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 16,
    overflow: "hidden",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  settingContent: {
    marginLeft: 12,
    flex: 1,
  },
  divider: {
    height: 1,
    marginLeft: 68,
  },
});
