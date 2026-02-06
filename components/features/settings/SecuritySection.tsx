import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedCard, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface SecuritySectionProps {
  onChangePassword: () => void;
}

export default function SecuritySection({ onChangePassword }: SecuritySectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <Animated.View entering={FadeInDown.delay(200).springify()} style={styles.section}>
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        SECURITY
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        <SimplePressable style={styles.settingRow} onPress={onChangePassword}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.warningBackground },
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={colors.warning}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Change Password
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Update your account password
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
});
