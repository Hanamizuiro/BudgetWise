import { useAuth } from "@/contexts/AuthContext";
import { checkIsAdmin } from "@/services/adminService";
import { useRealtimeStore } from "@/stores/realtimeStore";
import { Stack, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";

/**
 * Admin Area Layout
 * Protected screens for administrative functions
 * Access control handled by individual screens
 */
export default function AdminLayout() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const setupAdminSubscriptions = useRealtimeStore(
    (s) => s.setupAdminSubscriptions,
  );
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const validateAdmin = async () => {
      if (isLoading) return;
      if (!user?.id) {
        if (isMounted) {
          setIsAuthorized(false);
          router.replace("/(auth)/login");
        }
        return;
      }

      const adminStatus = await checkIsAdmin(user.id);
      if (!isMounted) return;

      setIsAuthorized(adminStatus);
      if (!adminStatus) {
        router.replace("/(tabs)/profile");
        return;
      }

      setupAdminSubscriptions();
    };

    void validateAdmin();

    return () => {
      isMounted = false;
    };
  }, [isLoading, router, setupAdminSubscriptions, user?.id]);

  if (isLoading || !isAuthorized) {
    return null;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        gestureEnabled: true, // Allow back gesture in admin area
      }}
    />
  );
}
