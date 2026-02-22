import {
  ThemedCard,
  ThemedRadioGroup,
  ThemedSwitch,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { NotificationPreferences } from "@/services/notificationService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";

interface NotificationsSectionProps {
  preferences: NotificationPreferences;
  onPreferenceChange: (
    key: keyof NotificationPreferences,
    value: boolean,
  ) => void;
  onDigestModeChange: (mode: NotificationPreferences["digestMode"]) => void;
  onQuietHoursPresetChange: (preset: "off" | "22_07" | "00_06" | "23_08") => void;
  pushSupported: boolean;
  loading: boolean;
}

export default function NotificationsSection({
  preferences,
  onPreferenceChange,
  onDigestModeChange,
  onQuietHoursPresetChange,
  pushSupported,
  loading,
}: NotificationsSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const [showEssential, setShowEssential] = React.useState(true);
  const [showAdvanced, setShowAdvanced] = React.useState(true);
  const quietHoursPreset: "off" | "22_07" | "00_06" | "23_08" =
    !preferences.quietHoursStart || !preferences.quietHoursEnd
      ? "off"
      : preferences.quietHoursStart.startsWith("22:") &&
          preferences.quietHoursEnd.startsWith("07:")
        ? "22_07"
        : preferences.quietHoursStart.startsWith("00:") &&
            preferences.quietHoursEnd.startsWith("06:")
          ? "00_06"
          : preferences.quietHoursStart.startsWith("23:") &&
              preferences.quietHoursEnd.startsWith("08:")
            ? "23_08"
            : "off";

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
      {!pushSupported ? (
        <ThemedCard variant="default" style={styles.noticeCard}>
          <View style={styles.noticeRow}>
            <Ionicons
              name="warning-outline"
              size={18}
              color={colors.warning}
              style={styles.noticeIcon}
            />
            <ThemedText variant="small" color="secondary" style={styles.noticeText}>
              Push notifications are limited on this device. In-app alerts still work.
            </ThemedText>
          </View>
        </ThemedCard>
      ) : null}

      <ThemedCard variant="default" style={styles.card}>
        <SimplePressable
          style={styles.groupHeader}
          onPress={() => setShowEssential((prev) => !prev)}
          accessibilityRole="button"
          accessibilityLabel="Toggle essential alerts section"
        >
          <View style={styles.settingLeft}>
            <View
              style={[styles.iconCircle, { backgroundColor: colors.primary + "1A" }]}
            >
              <Ionicons name="flash-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Essential Alerts
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Core updates most users keep enabled
              </ThemedText>
            </View>
          </View>
          <Ionicons
            name={showEssential ? "chevron-up" : "chevron-down"}
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>

        {showEssential ? (
          <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutUp.duration(140)}>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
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
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.successBackground },
                  ]}
                >
                  <Ionicons
                    name="trending-down"
                    size={20}
                    color={colors.success}
                  />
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
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.primary + "1A" },
                  ]}
                >
                  <Ionicons name="bag-check" size={20} color={colors.primary} />
                </View>
                <View style={styles.settingContent}>
                  <ThemedText variant="body" weight="medium">
                    Pickup Order Status
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Accepted, ready, denied, completed updates
                  </ThemedText>
                </View>
              </View>
              <ThemedSwitch
                value={preferences.orderStatusAlerts}
                onValueChange={(v) => onPreferenceChange("orderStatusAlerts", v)}
                disabled={loading}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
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
          </Animated.View>
        ) : null}
      </ThemedCard>

      <ThemedCard variant="default" style={styles.card}>
        <SimplePressable
          style={styles.groupHeader}
          onPress={() => setShowAdvanced((prev) => !prev)}
          accessibilityRole="button"
          accessibilityLabel="Toggle advanced controls section"
        >
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.warningBackground },
              ]}
            >
              <Ionicons name="options-outline" size={20} color={colors.warning} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Advanced Controls
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Priority tiers, digest mode, and quiet hours
              </ThemedText>
            </View>
          </View>
          <Ionicons
            name={showAdvanced ? "chevron-up" : "chevron-down"}
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>

        {showAdvanced ? (
          <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutUp.duration(140)}>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.digestHeader}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.warningBackground },
                ]}
              >
                <Ionicons
                  name="layers-outline"
                  size={20}
                  color={colors.warning}
                />
              </View>
              <View style={styles.settingContent}>
                <ThemedText variant="body" weight="medium">
                  Priority Tiers
                </ThemedText>
                <ThemedText variant="small" color="secondary">
                  Choose which urgency levels can alert you
                </ThemedText>
              </View>
            </View>
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View style={styles.settingContentNoIcon}>
                  <ThemedText variant="body" weight="medium">
                    High Priority
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Urgent updates like ready/denied orders
                  </ThemedText>
                </View>
              </View>
              <ThemedSwitch
                value={preferences.allowHighPriority}
                onValueChange={(v) => onPreferenceChange("allowHighPriority", v)}
                disabled={loading}
              />
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View style={styles.settingContentNoIcon}>
                  <ThemedText variant="body" weight="medium">
                    Medium Priority
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Standard alerts for menu and replies
                  </ThemedText>
                </View>
              </View>
              <ThemedSwitch
                value={preferences.allowMediumPriority}
                onValueChange={(v) => onPreferenceChange("allowMediumPriority", v)}
                disabled={loading}
              />
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View style={styles.settingContentNoIcon}>
                  <ThemedText variant="body" weight="medium">
                    Low Priority
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    Promotional and non-urgent updates
                  </ThemedText>
                </View>
              </View>
              <ThemedSwitch
                value={preferences.allowLowPriority}
                onValueChange={(v) => onPreferenceChange("allowLowPriority", v)}
                disabled={loading}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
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

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.digestHeader}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.infoBackground },
                ]}
              >
                <Ionicons name="moon-outline" size={20} color={colors.info} />
              </View>
              <View style={styles.settingContent}>
                <ThemedText variant="body" weight="medium">
                  Quiet Hours
                </ThemedText>
                <ThemedText variant="small" color="secondary">
                  Pause non-critical notifications overnight
                </ThemedText>
              </View>
            </View>
            <ThemedRadioGroup
              value={quietHoursPreset}
              onValueChange={(value) =>
                onQuietHoursPresetChange(
                  value as "off" | "22_07" | "00_06" | "23_08",
                )
              }
              disabled={loading}
              options={[
                {
                  value: "off",
                  label: "Off",
                  description: "Deliver notifications any time",
                },
                {
                  value: "22_07",
                  label: "10 PM to 7 AM",
                  description: "Recommended overnight quiet window",
                },
                {
                  value: "00_06",
                  label: "12 AM to 6 AM",
                  description: "Short quiet window",
                },
                {
                  value: "23_08",
                  label: "11 PM to 8 AM",
                  description: "Extended overnight quiet window",
                },
              ]}
            />
          </Animated.View>
        ) : null}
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
  noticeCard: {
    borderRadius: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  noticeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  noticeIcon: {
    marginTop: 2,
  },
  noticeText: {
    marginLeft: 8,
    flex: 1,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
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
  settingContentNoIcon: {
    marginLeft: 0,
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
