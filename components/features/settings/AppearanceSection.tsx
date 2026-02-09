import { ThemedCard, ThemedSwitch, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat, useThemeStore, type ThemeStore } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

export default function AppearanceSection() {
  const isDark = useThemeStore((state: ThemeStore) => state.isDark);
  const colors = useThemeStore((state: ThemeStore) => state.theme.colors);
  const { toggleTheme } = useThemeCompat();

  return (
    <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.section}>
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        APPEARANCE
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.infoBackground },
              ]}
            >
              <Ionicons
                name={isDark ? "moon" : "sunny"}
                size={20}
                color={colors.info}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Dark Mode
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                {isDark ? "Enabled" : "Disabled"}
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch value={isDark} onValueChange={toggleTheme} />
        </View>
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
});
