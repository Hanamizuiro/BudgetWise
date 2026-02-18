import {
  ThemedCard,
  ThemedRadioGroup,
  ThemedSwitch,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { NotificationPreferences } from "@/services/notificationService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface NotificationsSectionProps {
  preferences: NotificationPreferences;
  onPreferenceChange: (
    key: keyof NotificationPreferences,
    value: boolean,
  ) => void;
  onDigestModeChange: (mode: NotificationPreferences["digestMode"]) => void;
  pushSupported: boolean;
  loading: boolean;
}

export default function NotificationsSection({
  preferences,
  onPreferenceChange,
  onDigestModeChange,
  pushSupported: _pushSupported,
  loading,
}: NotificationsSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <Animated.View
      entering={FadeInDown.delay(150).springify()}
      style={styles.section}
    >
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
                Price Increase Alerts
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Notify when prices go up
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.priceChangeAlerts}
            onValueChange={(v) => onPreferenceChange("priceChangeAlerts", v)}
            disabled={loading}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Price Drop Alerts */}
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.successBackground },
              ]}
            >
              <Ionicons name="trending-down" size={20} color={colors.success} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Price Drop Alerts
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Notify when prices go down
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.priceDropAlerts}
            onValueChange={(v) => onPreferenceChange("priceDropAlerts", v)}
            disabled={loading}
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
                When spots add new food
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.newMenuAlerts}
            onValueChange={(v) => onPreferenceChange("newMenuAlerts", v)}
            disabled={loading}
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
                New Stall Openings
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Discover new spots matching your taste
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.newRestaurantAlerts}
            onValueChange={(v) => onPreferenceChange("newRestaurantAlerts", v)}
            disabled={loading}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Review replies */}
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.infoBackground },
              ]}
            >
              <Ionicons
                name="chatbubble-ellipses"
                size={20}
                color={colors.info}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Review Replies
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Notify when owners reply to your reviews
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={preferences.reviewReplies}
            onValueChange={(v) => onPreferenceChange("reviewReplies", v)}
            disabled={loading}
          />
        </View>
      </ThemedCard>

      <ThemedCard variant="default" style={styles.card}>
        <View style={styles.digestHeader}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: colors.primary + "1A" },
            ]}
          >
            <Ionicons name="notifications" size={20} color={colors.primary} />
          </View>
          <View style={styles.settingContent}>
            <ThemedText variant="body" weight="medium">
              Digest Mode
            </ThemedText>
            <ThemedText variant="small" color="secondary">
              Reduce notification churn with scheduled delivery
            </ThemedText>
          </View>
        </View>
        <ThemedRadioGroup
          value={preferences.digestMode}
          onValueChange={(value) =>
            onDigestModeChange(value as NotificationPreferences["digestMode"])
          }
          disabled={loading}
          options={[
            {
              value: "instant",
              label: "Instant",
              description: "Send notifications immediately",
            },
            {
              value: "daily",
              label: "Daily Digest",
              description: "Batch notifications roughly once per day",
            },
            {
              value: "weekly",
              label: "Weekly Digest",
              description: "Batch notifications roughly once per week",
            },
          ]}
        />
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
    marginBottom: 12,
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
  digestHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
});
