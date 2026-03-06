import NotificationsSection from "@/components/features/settings/NotificationsSection";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  getNotificationPreferences,
  NotificationPreferences,
  updateNotificationPreferences,
} from "@/services/notificationService";
import { type RealtimePayload } from "@/services/realtimeSync";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function NotificationSettingsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { pushSupported } = useNotifications();
  const { showToast } = useToast();

  const [preferences, setPreferences] = useState<NotificationPreferences>({
    priceChangeAlerts: true,
    priceDropAlerts: true,
    priceDropOnly: false,
    minPriceChangePercent: 5.0,
    favoriteSpotAlerts: true,
    newMenuAlerts: true,
    newRestaurantAlerts: true,
    promotionAlerts: true,
    reviewReplies: true,
    orderStatusAlerts: true,
    allowLowPriority: true,
    allowMediumPriority: true,
    allowHighPriority: true,
    digestMode: "instant",
    quietHoursStart: null,
    quietHoursEnd: null,
  });
  const [loadingPrefs, setLoadingPrefs] = useState(true);

  const loadPrefs = useCallback(async () => {
    if (!user) {
      setLoadingPrefs(false);
      return;
    }
    try {
      const nextPrefs = await getNotificationPreferences(user.id);
      setPreferences(nextPrefs);
    } catch (error) {
      logger.error(
        "[NotificationSettings] Error loading notification prefs:",
        error,
      );
    } finally {
      setLoadingPrefs(false);
    }
  }, [user]);

  useEffect(() => {
    void loadPrefs();
  }, [loadPrefs]);

  const shouldRefreshFromRealtime = useCallback(
    (payload: RealtimePayload) => {
      if (!user?.id) return false;
      const row = (payload.new || payload.old) as {
        user_id?: string | null;
      } | null;
      return row?.user_id === user.id;
    },
    [user?.id],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!user?.id,
    debounceMs: 240,
    subscriptions: user?.id
      ? [
          {
            table: "user_notification_preferences",
            filter: `user_id=eq.${user.id}`,
          },
        ]
      : [],
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      void loadPrefs();
    },
  });

  const handlePreferenceChange = useCallback(
    async (key: keyof NotificationPreferences, value: boolean) => {
      if (!user) return;
      const previousValue = preferences[key];
      setPreferences((prev) => ({ ...prev, [key]: value }));
      try {
        const success = await updateNotificationPreferences(user.id, {
          [key]: value,
        });
        if (!success) {
          setPreferences((prev) => ({ ...prev, [key]: previousValue }));
          showToast({ message: "Failed to update preference", type: "error" });
        }
      } catch (_error) {
        setPreferences((prev) => ({ ...prev, [key]: previousValue }));
        showToast({ message: "Failed to update preference", type: "error" });
      }
    },
    [preferences, showToast, user],
  );

  const handleDigestModeChange = useCallback(
    async (mode: NotificationPreferences["digestMode"]) => {
      if (!user) return;
      const previousMode = preferences.digestMode;
      setPreferences((prev) => ({ ...prev, digestMode: mode }));
      try {
        const success = await updateNotificationPreferences(user.id, {
          digestMode: mode,
        });
        if (!success) {
          setPreferences((prev) => ({ ...prev, digestMode: previousMode }));
          showToast({ message: "Failed to update digest mode", type: "error" });
        }
      } catch (_error) {
        setPreferences((prev) => ({ ...prev, digestMode: previousMode }));
        showToast({ message: "Failed to update digest mode", type: "error" });
      }
    },
    [preferences.digestMode, showToast, user],
  );

  const handleQuietHoursPresetChange = useCallback(
    async (preset: "off" | "22_07" | "00_06" | "23_08") => {
      if (!user) return;

      const nextWindow =
        preset === "off"
          ? { quietHoursStart: null, quietHoursEnd: null }
          : preset === "22_07"
            ? { quietHoursStart: "22:00:00", quietHoursEnd: "07:00:00" }
            : preset === "00_06"
              ? { quietHoursStart: "00:00:00", quietHoursEnd: "06:00:00" }
              : { quietHoursStart: "23:00:00", quietHoursEnd: "08:00:00" };

      const previousStart = preferences.quietHoursStart;
      const previousEnd = preferences.quietHoursEnd;
      setPreferences((prev) => ({
        ...prev,
        quietHoursStart: nextWindow.quietHoursStart,
        quietHoursEnd: nextWindow.quietHoursEnd,
      }));

      try {
        const success = await updateNotificationPreferences(
          user.id,
          nextWindow,
        );
        if (!success) {
          setPreferences((prev) => ({
            ...prev,
            quietHoursStart: previousStart,
            quietHoursEnd: previousEnd,
          }));
          showToast({ message: "Failed to update quiet hours", type: "error" });
        }
      } catch (_error) {
        setPreferences((prev) => ({
          ...prev,
          quietHoursStart: previousStart,
          quietHoursEnd: previousEnd,
        }));
        showToast({ message: "Failed to update quiet hours", type: "error" });
      }
    },
    [preferences.quietHoursEnd, preferences.quietHoursStart, showToast, user],
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <PageHeader
        title="Notification Settings"
        subtitle="Manage all notification controls in one place"
        align="center"
      />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <NotificationsSection
          preferences={preferences}
          onPreferenceChange={handlePreferenceChange}
          onDigestModeChange={handleDigestModeChange}
          onQuietHoursPresetChange={handleQuietHoursPresetChange}
          pushSupported={pushSupported}
          loading={loadingPrefs}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 28,
  },
});
