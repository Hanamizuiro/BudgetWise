import { AdminDashboardSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import PlatformAnalytics from "@/components/features/admin/PlatformAnalytics";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { useAuth } from "@/contexts/AuthContext";
import { checkIsAdmin } from "@/services/adminService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet } from "react-native";

export default function PlatformAnalyticsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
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
      <ScreenLayout
        noPadding
        style={{ backgroundColor: theme.colors.background }}
      >
        <AdminDashboardSkeleton />
      </ScreenLayout>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      <PageHeader
        title="Platform Analytics"
        subtitle="All Stores Sales Overview"
        align="center"
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />

      {/* Analytics Content */}
      <PlatformAnalytics />
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
