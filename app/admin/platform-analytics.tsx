import { AdminDashboardSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import PlatformAnalytics from "@/components/features/admin/PlatformAnalytics";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { checkIsAdmin } from "@/services/adminService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function PlatformAnalyticsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const checkAdminAccess = useCallback(async () => {
    if (!user) {
      router.back();
      return;
    }

    const adminStatus = await checkIsAdmin(user.id);
    setIsAdmin(adminStatus);

    if (!adminStatus) {
      router.back();
      return;
    }

    setIsLoading(false);
  }, [user, router]);

  useEffect(() => {
    checkAdminAccess();
  }, [checkAdminAccess]);

  useFocusEffect(
    useCallback(() => {
      checkAdminAccess();
    }, [checkAdminAccess]),
  );

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <AdminDashboardSkeleton />
      </View>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <PageHeader
        title="Platform Analytics"
        subtitle="All Stores Sales Overview"
        align="center"
        containerStyle={{
          backgroundColor: theme.colors.background,
          paddingTop: insets.top + 8,
          paddingBottom: 12,
          paddingHorizontal: 16,
        }}
      />

      {/* Analytics Content */}
      <PlatformAnalytics />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

