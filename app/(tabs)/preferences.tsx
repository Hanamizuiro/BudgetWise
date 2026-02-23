import CustomAlert, { AlertButton } from "@/components/ui/CustomAlert";
import { ThemedButton, ThemedText } from "@/components/ui/ThemedComponents";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { isOnline } from "@/services/networkDetector";
import {
    type RealtimePayload,
} from "@/services/realtimeSync";
import {
    loadPreferences,
    savePreferences,
} from "@/services/preferencesService";
import { getAvailableFoodCategories } from "@/services/restaurantService";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import NetInfo from "@react-native-community/netinfo";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
        View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

type FoodCategoryOption = {
  id: string;
  label: string;
};

const FALLBACK_CATEGORY_LABELS = [
  "Filipino",
  "Fast Food",
  "Cafe",
  "Street Food",
  "Asian",
  "Western",
  "Desserts",
  "Seafood",
  "Vegetarian",
  "Bakery",
];

const createCategoryOption = (label: string): FoodCategoryOption | null => {
  const trimmed = typeof label === "string" ? label.trim() : "";
  if (!trimmed) {
    return null;
  }

  const normalizedKey = trimmed.toLowerCase();

  return {
    id: normalizedKey,
    label: trimmed,
  };
};

const mapLabelsToOptions = (labels: string[]): FoodCategoryOption[] => {
  const seen = new Set<string>();
  const options: FoodCategoryOption[] = [];

  labels.forEach((label) => {
    const option = createCategoryOption(label);
    if (!option) return;
    if (seen.has(option.id)) return;
    seen.add(option.id);
    options.push(option);
  });

  return options.sort((a, b) => a.label.localeCompare(b.label));
};

export default function PreferencesScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navigation = useNavigation();
  const params = useLocalSearchParams();
  const { user, session } = useAuth();
  const isMountedRef = useRef(true);

  const isFirstTime = params.firstTime === "true";

  // Hide tab bar for all preferences screens (both first-time and edit mode)
  useLayoutEffect(() => {
    // Always hide tab bar when on preferences screen for consistent UX
    navigation.setOptions({
      tabBarStyle: { display: "none" },
    });

    // Cleanup: restore tab bar when leaving the screen
    return () => {
      navigation.setOptions({
        tabBarStyle: undefined,
      });
    };
  }, [navigation]);

  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState<FoodCategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  // Offline-first launch guard for first-time setup:
  // do not trap users on preferences when connectivity is unavailable.
  useEffect(() => {
    if (!isFirstTime) return;

    let isMounted = true;

    const redirectToForYou = () => {
      requestAnimationFrame(() => {
        if (!isMounted) return;
        router.replace("/(tabs)/for-you");
      });
    };

    const resolveInitialConnectivity = async () => {
      try {
        const netState = await NetInfo.fetch();
        const isOffline =
          netState.isConnected === false ||
          netState.isInternetReachable === false;

        if (isOffline || !isOnline()) {
          redirectToForYou();
        }
      } catch {
        if (!isOnline()) {
          redirectToForYou();
        }
      }
    };

    const unsubscribe = NetInfo.addEventListener((state) => {
      const isOffline =
        state.isConnected === false || state.isInternetReachable === false;
      if (isOffline) {
        redirectToForYou();
      }
    });

    void resolveInitialConnectivity();

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [isFirstTime, router]);

  // Alert states
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [alertButtons, setAlertButtons] = useState<AlertButton[]>([]);

  // Helper to show custom alert
  const showAlert = (
    title: string,
    message: string,
    buttons: AlertButton[] = [{ text: "OK" }],
  ) => {
    setAlertTitle(title);
    setAlertMessage(message);
    setAlertButtons(buttons);
    setAlertVisible(true);
  };

  // Check for valid session on mount - redirect to login if no session
  useEffect(() => {
    // Use session from context first, then verify with Supabase
    if (!session && isFirstTime) {
      logger.warn("[Preferences] No session in context, checking Supabase...");

      const checkSession = async () => {
        const {
          data: { session: supabaseSession },
        } = await supabase.auth.getSession();

        if (!supabaseSession) {
          logger.warn(
            "[Preferences] No valid session found, redirecting to login",
          );
          // Show alert and redirect
          showAlert(
            "Sign In Required",
            "You need to sign in to set up your preferences. If you just registered, please check your email to verify your account first.",
            [
              {
                text: "Sign In",
                onPress: async () => {
                  await supabase.auth.signOut();
                  router.replace("/(auth)/login");
                },
              },
            ],
          );
        }
      };

      checkSession();
    }
  }, [session, isFirstTime]);

  // Load existing preferences
  useEffect(() => {
    // Ensure mounted ref is set to true on mount
    isMountedRef.current = true;

    // Reset saving state on mount to prevent stuck spinner
    setSaving(false);

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      if (isMountedRef.current) {
        setLoading(false);
      }
      return;
    }

    const loadUserPreferences = async () => {
      try {
        const categories = await loadPreferences(user.id);

        if (isMountedRef.current) {
          setSelected(categories);
        }
      } catch (error) {
        logger.error("[Preferences] Load error:", error);
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    };

    loadUserPreferences();
  }, [user?.id]);

  const loadCategories = useCallback(async (silent = false) => {
    try {
      if (!silent && isMountedRef.current) {
        setCategoriesLoading(true);
      }
      const fetched = await getAvailableFoodCategories();
      const labels = fetched.length > 0 ? fetched : FALLBACK_CATEGORY_LABELS;
      if (isMountedRef.current) {
        setCategories(mapLabelsToOptions(labels));
      }
    } catch (error) {
      logger.error("[Preferences] Category load error:", error);
      if (isMountedRef.current) {
        setCategories(mapLabelsToOptions(FALLBACK_CATEGORY_LABELS));
      }
    } finally {
      if (!silent && isMountedRef.current) {
        setCategoriesLoading(false);
      }
    }
  }, []);

  // Load available categories from restaurant service
  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const shouldRefreshCategories = useCallback((payload: RealtimePayload) => {
    const nextRow = payload.new as { food_category?: string | null } | null;
    const prevRow = payload.old as { food_category?: string | null } | null;
    return (
      payload.eventType !== "UPDATE" ||
      (nextRow?.food_category ?? null) !== (prevRow?.food_category ?? null)
    );
  }, []);

  useRealtimeRefresh({
    tables: [],
    enabled: true,
    debounceMs: 250,
    subscriptions: [{ table: "dining_spots" }],
    shouldRefresh: shouldRefreshCategories,
    onRefresh: () => {
      void loadCategories(true);
    },
  });

  // Ensure previously selected categories remain visible even if not returned by service
  useEffect(() => {
    if (
      !isMountedRef.current ||
      selected.length === 0 ||
      categories.length === 0
    ) {
      return;
    }

    setCategories((prev) => {
      const existing = new Set(prev.map((item) => item.id));
      let changed = false;
      const additions: FoodCategoryOption[] = [];

      selected.forEach((label) => {
        const option = createCategoryOption(label);
        if (!option) return;
        if (existing.has(option.id)) return;
        existing.add(option.id);
        additions.push(option);
        changed = true;
      });

      if (!changed) {
        return prev;
      }

      const combined = [...prev, ...additions];
      combined.sort((a, b) => a.label.localeCompare(b.label));
      return combined;
    });
  }, [selected, categories.length]);

  const toggleCategory = (label: string) => {
    haptics.light();
    setSelected((prev) =>
      prev.includes(label)
        ? prev.filter((item) => item !== label)
        : [...prev, label],
    );
  };

  const saveUserPreferences = async () => {
    if (!user?.id) {
      showAlert("Error", "You must be logged in", [
        { text: "OK", onPress: () => router.back() },
      ]);
      return;
    }

    // Check network connectivity before saving
    if (!isOnline()) {
      if (isFirstTime) {
        // First-time flow must remain escapable while offline.
        requestAnimationFrame(() => {
          router.replace("/(tabs)/for-you");
        });
        return;
      }

      haptics.error();
      showAlert(
        "No Internet Connection",
        "Please check your connection and try again.",
      );
      return;
    }

    // Prevent double-submit
    if (saving) {
      logger.log(
        "[Preferences] Save already in progress, ignoring duplicate call",
      );
      return;
    }

    setSaving(true);
    haptics.medium();
    logger.log("[Preferences] Starting save process...", {
      isFirstTime,
      selectedCount: selected.length,
    });

    try {
      // Save using service (single source of truth)
      const result = await savePreferences(user.id, selected);

      if (!result.success) {
        throw new Error(result.error || "Failed to save preferences");
      }

      logger.log("[Preferences] Save complete");
      haptics.success();

      // Reset saving state before navigation
      if (isMountedRef.current) {
        setSaving(false);
      }

      // Navigate based on mode
      if (isFirstTime) {
        logger.log(
          "[Preferences] First-time setup complete, navigating to for-you",
        );

        // Ensure component is still mounted
        if (!isMountedRef.current) {
          logger.warn("[Preferences] Component unmounted before navigation");
          return;
        }

        // Use requestAnimationFrame for smooth navigation
        requestAnimationFrame(() => {
          if (isMountedRef.current) {
            router.replace("/(tabs)/for-you");
          }
        });
      } else {
        logger.log(
          "[Preferences] Edit mode save complete, showing success alert",
        );

        // Reset saving state BEFORE alert
        if (isMountedRef.current) {
          setSaving(false);
        }

        // Show success alert
        showAlert("Success", "Your preferences have been updated.", [
          {
            text: "OK",
            onPress: () => {
              logger.log("[Preferences] User dismissed alert, navigating back");

              // Navigate back or to for-you
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/(tabs)/for-you");
              }
            },
          },
        ]);
      }
    } catch (error: any) {
      logger.error("[Preferences] Save error:", error);
      haptics.error();

      // Reset saving state on error
      if (isMountedRef.current) {
        setSaving(false);
      }

      // Check if this is an auth/RLS error
      const errorMessage = error?.message || "";
      const isAuthError =
        errorMessage.includes("row-level security") ||
        errorMessage.includes("not authenticated") ||
        errorMessage.includes("session") ||
        error?.code === "42501";

      if (isAuthError) {
        showAlert("Session Expired", "Please sign in again to continue.", [
          {
            text: "Sign In",
            onPress: async () => {
              await supabase.auth.signOut();
              router.replace("/(auth)/login");
            },
          },
        ]);
      } else {
        showAlert(
          "Error",
          errorMessage || "Could not save preferences. Please try again.",
        );
      }
    }
  };

  const skipSetup = async () => {
    if (!isFirstTime || !user?.id) return;

    // Never block first-time users offline; bypass directly.
    if (!isOnline()) {
      requestAnimationFrame(() => {
        router.replace("/(tabs)/for-you");
      });
      return;
    }

    // Prevent double-submit
    if (saving) {
      logger.log(
        "[Preferences] Skip already in progress, ignoring duplicate call",
      );
      return;
    }

    setSaving(true);
    haptics.light();
    logger.log("[Preferences] Skipping preferences setup");

    try {
      // Save minimal preferences using service (whatever is selected, even if empty)
      const result = await savePreferences(user.id, selected);

      if (!result.success) {
        throw new Error(result.error || "Failed to skip setup");
      }

      logger.log("[Preferences] Skip preferences saved");
      haptics.success();

      // Reset saving state before navigation
      if (isMountedRef.current) {
        setSaving(false);
      }

      logger.log("[Preferences] Skip complete, navigating to for-you");

      // Ensure component is still mounted
      if (!isMountedRef.current) {
        logger.warn("[Preferences] Component unmounted before skip navigation");
        return;
      }

      // Use requestAnimationFrame for smooth navigation
      requestAnimationFrame(() => {
        if (isMountedRef.current) {
          router.replace("/(tabs)/for-you");
        }
      });
    } catch (error: any) {
      logger.error("[Preferences] Skip error:", error);
      haptics.error();

      if (isMountedRef.current) {
        setSaving(false);
      }

      // Check if this is an auth/RLS error
      const errorMessage = error?.message || "";
      const isAuthError =
        errorMessage.includes("row-level security") ||
        errorMessage.includes("not authenticated") ||
        errorMessage.includes("session") ||
        error?.code === "42501";

      if (isAuthError) {
        showAlert("Session Expired", "Please sign in again to continue.", [
          {
            text: "Sign In",
            onPress: async () => {
              await supabase.auth.signOut();
              router.replace("/(auth)/login");
            },
          },
        ]);
      } else {
        showAlert("Error", errorMessage || "Could not skip. Please try again.");
      }
    }
  };

  if (loading || categoriesLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const canSave = true; // Always allow saving
  const buttonText = isFirstTime ? "Continue" : "Save Changes";

  return (
    <>
      <View
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.border,
              paddingTop: Math.max(insets.top + 12, 60),
            },
          ]}
        >
          {!isFirstTime ? (
            <SimplePressable
              onPress={() => router.back()}
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
            </SimplePressable>
          ) : (
            <View style={styles.backButton} />
          )}
          <ThemedText variant="h3" weight="bold">
            {isFirstTime ? "Choose Preferences" : "Edit Preferences"}
          </ThemedText>
          <View style={styles.backButton} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
        >
          {/* Description */}
          <ThemedText
            variant="body"
            color="secondary"
            style={styles.description}
          >
            {isFirstTime
              ? "Choose your preferences you love to get personalized recommendations"
              : "Update your favorite preferences to improve your recommendations"}
          </ThemedText>

          {/* Categories grid */}
          <View style={styles.grid}>
            {categories.map((category, index) => {
              const isSelected = selected.includes(category.label);
              return (
                <Animated.View
                  key={category.id}
                  entering={FadeInDown.delay(index * 30)
                    .springify()
                    .damping(15)}
                >
                  <SimplePressable
                    style={[
                      styles.chip,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.surface,
                        borderColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.border,
                        ...theme.shadows.sm,
                      },
                    ]}
                    onPress={() => toggleCategory(category.label)}
                    disabled={saving}
                  >
                    <ThemedText
                      variant="body"
                      weight="medium"
                      style={{
                        color: isSelected
                          ? theme.colors.textInverse
                          : theme.colors.text,
                      }}
                    >
                      {category.label}
                    </ThemedText>
                    {isSelected && (
                      <Animated.View entering={FadeIn.duration(200)}>
                        <Ionicons
                          name="checkmark-circle"
                          size={18}
                          color={theme.colors.textInverse}
                        />
                      </Animated.View>
                    )}
                  </SimplePressable>
                </Animated.View>
              );
            })}
          </View>
        </ScrollView>

        {/* Footer */}
        <View
          style={[
            styles.footer,
            {
              borderTopColor: theme.colors.border,
              backgroundColor: theme.colors.surface,
              paddingBottom: 16 + Math.max(insets.bottom, 0),
            },
          ]}
        >
          <ThemedButton
            onPress={saveUserPreferences}
            disabled={saving || !canSave}
            loading={saving}
            fullWidth
          >
            {buttonText}
          </ThemedButton>

          {isFirstTime && (
            <SimplePressable
              onPress={skipSetup}
              style={styles.skip}
              disabled={saving}
            >
              <ThemedText variant="body" color="secondary">
                Skip for now
              </ThemedText>
            </SimplePressable>
          )}
        </View>
      </View>

      <CustomAlert
        visible={alertVisible}
        title={alertTitle}
        message={alertMessage}
        buttons={alertButtons}
        onClose={() => setAlertVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  counter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
  },
  description: {
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 22,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1.5,
    gap: 8,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 24,
    borderTopWidth: 1,
  },
  skip: {
    paddingVertical: 12,
    alignItems: "center",
  },
});

