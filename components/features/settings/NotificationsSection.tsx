import { ThemedCard, ThemedSwitch, ThemedText } from "@/components/ui/ThemedComponents";
import { NotificationPreferences } from "@/services/notificationService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface NotificationsSectionProps {
  preferences: NotificationPreferences;
  onPreferenceChange: (key: keyof NotificationPreferences, value: boolean) => void;
  pushSupported: boolean;
  loading: boolean;
}

export default function NotificationsSection({
  preferences,
  onPreferenceChange,
  pushSupported,
  loading,
}: NotificationsSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <Animated.View entering={FadeInDown.delay(150).springify()} style={styles.section}>
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        NOTIFICATIONS
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        {/* Price Change Alerts */}
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.successBackground },
              ]}
            >
              <Ionicons name="pricetag" size={20} color={colors.success} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Price Change Alerts
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Get notified when prices change
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.priceChangeAlerts}
            onValueChange={(v) => onPreferenceChange("priceChangeAlerts", v)}
            disabled={!pushSupported || loading}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Favorite Spot Alerts */}
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.errorBackground },
              ]}
            >
              <Ionicons name="heart" size={20} color={colors.error} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Favorite Spot Updates
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                General updates from your favorite spots
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.favoriteSpotAlerts}
            onValueChange={(v) => onPreferenceChange("favoriteSpotAlerts", v)}
            disabled={!pushSupported || loading}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* New Menu Alerts */}
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.warningBackground },
              ]}
            >
              <Ionicons name="restaurant" size={20} color={colors.warning} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                New Menu Items
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                When your favorite spots add new food
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.newMenuAlerts}
            onValueChange={(v) => onPreferenceChange("newMenuAlerts", v)}
            disabled={!pushSupported || loading}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* New Restaurant Alerts */}
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.infoBackground },
              ]}
            >
              <Ionicons name="storefront" size={20} color={colors.info} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                New Eatery Openings
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Discover new spots matching your taste
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.newRestaurantAlerts}
            onValueChange={(v) => onPreferenceChange("newRestaurantAlerts", v)}
            disabled={!pushSupported || loading}
          />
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
  divider: {
    height: 1,
    marginLeft: 68,
  },
});
