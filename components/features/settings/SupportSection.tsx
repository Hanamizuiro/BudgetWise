import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedCard, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface SupportSectionProps {
  onHelpSupport: () => void;
  onAbout: () => void;
}

export default function SupportSection({ onHelpSupport, onAbout }: SupportSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <Animated.View entering={FadeInDown.delay(300).springify()} style={styles.section}>
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        SUPPORT
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        <SimplePressable style={styles.settingRow} onPress={onHelpSupport}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.purpleBackground },
              ]}
            >
              <Ionicons
                name="help-circle-outline"
                size={20}
                color={colors.purple}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Help & Support
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Get help and contact us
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

        <SimplePressable style={styles.settingRow} onPress={onAbout}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.successBackground },
              ]}
            >
              <Ionicons
                name="information-circle-outline"
                size={20}
                color={colors.success}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                About
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Version and app information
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
