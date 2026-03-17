import EmptyStateView from "@/components/common/EmptyState";
import OptimizedImage from "@/components/common/OptimizedImage";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { LocationPickerButton } from "@/components/features/submission/LocationPickerButton";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { AnimatedCard } from "@/components/ui/motion";
import { PageHeader } from "@/components/ui/PageHeader";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { DesignTokens } from "@/constants/designTokens";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import {
  assignUserAsOwner,
  createDiningSpot,
  deleteDiningSpot,
  DiningSpotWithOwner,
  getAllUsersForOwnerAssignment,
  getDiningSpotsWithOwners,
  toggleDiningSpotVisibility,
  updateDiningSpot,
} from "@/services/adminService";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { compressImage } from "@/utils/imageCompression";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

type DiningSpotRealtimeRow = Partial<DiningSpotWithOwner> & {
  id?: string | null;
  owner_id?: string | null;
};

function sortDiningSpotsByName(
  items: DiningSpotWithOwner[],
): DiningSpotWithOwner[] {
  return [...items].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, {
      sensitivity: "base",
    }),
  );
}

export default function DiningSpotsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { showToast } = useToast();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [spots, setSpots] = useState<DiningSpotWithOwner[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSpot, setEditingSpot] = useState<DiningSpotWithOwner | null>(
    null,
  );
  const [visibilityStates, setVisibilityStates] = useState<
    Record<string, boolean>
  >({});
  const [togglingVisibility, setTogglingVisibility] = useState<
    Record<string, boolean>
  >({});

  // Owner assignment state
  type UserOption = {
    id: string; // user_id from profiles
    full_name: string | null;
    email: string | null;
    restaurant_owner_id: string | null;
  };
  const [availableUsers, setAvailableUsers] = useState<UserOption[]>([]);
  const [loadingOwners, setLoadingOwners] = useState(false);
  const [ownerPickerVisible, setOwnerPickerVisible] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");

  // Form state
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    address: "",
    latitude: "",
    longitude: "",
    food_category: "",
    phone: "",
    website: "",
    image_url: "",
    accepts_gcash: false,
    owner_id: "",
  });

  // Image upload state
  const [localImageUri, setLocalImageUri] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const loadSpots = useCallback(async () => {
    const allSpots = await getDiningSpotsWithOwners();
    setSpots(sortDiningSpotsByName(allSpots));

    // Initialize visibility states from loaded spots
    const initialVisibility: Record<string, boolean> = {};
    allSpots.forEach((spot) => {
      initialVisibility[spot.id] = spot.is_visible !== false;
    });
    setVisibilityStates(initialVisibility);

    setIsLoading(false);
  }, []);

  const getOwnerInfoByUserId = useCallback(async (userId: string) => {
    const [{ data: owner }, { data: profile }] = await Promise.all([
      supabase
        .from("restaurant_owners")
        .select("id, user_id, business_name, owner_name, email")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("users_profiles")
        .select("id, email")
        .eq("id", userId)
        .maybeSingle(),
    ]);

    if (!owner) return null;
    return {
      id: owner.id,
      business_name: owner.business_name || "No business",
      owner_name: owner.owner_name || "No owner",
      email: owner.email || profile?.email || "No email",
    };
  }, []);

  const removeSpotByRealtime = useCallback((spotId: string) => {
    setSpots((prev) => prev.filter((spot) => spot.id !== spotId));
    setVisibilityStates((prev) => {
      const next = { ...prev };
      delete next[spotId];
      return next;
    });
  }, []);

  const upsertSpotByRealtime = useCallback(
    async (row: DiningSpotRealtimeRow) => {
      const spotId = row.id;
      if (!spotId) return;

      const ownerInfo =
        typeof row.owner_id === "string" && row.owner_id
          ? await getOwnerInfoByUserId(row.owner_id)
          : row.owner_id === null
            ? null
            : undefined;

      setSpots((prev) => {
        const existingIndex = prev.findIndex((spot) => spot.id === spotId);
        if (existingIndex === -1) {
          if (!row.name) return prev;

          const inserted: DiningSpotWithOwner = {
            id: spotId,
            name: row.name,
            description: row.description ?? null,
            address: row.address ?? null,
            latitude: Number(row.latitude ?? 0),
            longitude: Number(row.longitude ?? 0),
            food_category: row.food_category ?? null,
            image_url: row.image_url ?? null,
            phone: row.phone ?? null,
            website: row.website ?? null,
            accepts_gcash: row.accepts_gcash ?? false,
            owner_id: row.owner_id ?? null,
            is_visible: row.is_visible ?? true,
            created_at:
              typeof row.created_at === "string"
                ? row.created_at
                : new Date().toISOString(),
            owner_info: ownerInfo ?? null,
          };
          return sortDiningSpotsByName([...prev, inserted]);
        }

        const existing = prev[existingIndex];
        const merged: DiningSpotWithOwner = {
          ...existing,
          ...(row as Partial<DiningSpotWithOwner>),
          owner_info: ownerInfo ?? existing.owner_info ?? null,
        };

        const next = [...prev];
        next[existingIndex] = merged;
        return sortDiningSpotsByName(next);
      });

      setVisibilityStates((prev) => ({
        ...prev,
        [spotId]:
          typeof row.is_visible === "boolean"
            ? row.is_visible
            : (prev[spotId] ?? true),
      }));
    },
    [getOwnerInfoByUserId],
  );

  const refreshOwnerDisplayByUserId = useCallback(
    async (userId: string) => {
      const ownerInfo = await getOwnerInfoByUserId(userId);
      setSpots((prev) =>
        prev.map((spot) =>
          spot.owner_id === userId
            ? {
                ...spot,
                owner_info: ownerInfo,
              }
            : spot,
        ),
      );
    },
    [getOwnerInfoByUserId],
  );

  const loadOwners = useCallback(async () => {
    setLoadingOwners(true);
    const users = await getAllUsersForOwnerAssignment();
    setAvailableUsers(users);
    setLoadingOwners(false);
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadSpots();
    setIsRefreshing(false);
  }, [loadSpots]);

  useEffect(() => {
    void loadSpots();
    void loadOwners();
  }, [loadOwners, loadSpots]);

  const realtimeSubscriptions = useMemo(
    () => [
      { table: "dining_spots", channelName: "admin_dining_spots_changes" },
      {
        table: "restaurant_owners",
        channelName: "admin_dining_spot_owner_changes",
      },
      {
        table: "users_profiles",
        channelName: "admin_dining_spot_profile_changes",
      },
    ],
    [],
  );

  const handleRealtimeEvent = useCallback(
    (payload: {
      table: string;
      eventType: string;
      new: unknown;
      old: unknown;
    }) => {
      if (payload.table === "dining_spots") {
        const row = (payload.new ??
          payload.old) as DiningSpotRealtimeRow | null;
        const spotId = row?.id;
        if (!spotId) return;

        if (payload.eventType === "DELETE") {
          removeSpotByRealtime(spotId);
          return;
        }

        void upsertSpotByRealtime(row);
        return;
      }

      if (payload.table === "restaurant_owners") {
        const row = (payload.new ?? payload.old) as {
          user_id?: string | null;
        } | null;
        if (!row?.user_id) return;
        void refreshOwnerDisplayByUserId(row.user_id);
        return;
      }

      if (payload.table === "users_profiles") {
        const row = (payload.new ?? payload.old) as {
          id?: string | null;
        } | null;
        if (!row?.id) return;
        void refreshOwnerDisplayByUserId(row.id);
      }
    },
    [refreshOwnerDisplayByUserId, removeSpotByRealtime, upsertSpotByRealtime],
  );

  useDomainRealtime({
    domain: "admin",
    subscriptions: realtimeSubscriptions,
    onEvent: handleRealtimeEvent,
    shouldRefresh: () => false,
    onRefresh: loadSpots,
    enabled: true,
    bufferMs: 250,
    reconcileIntervalMs: 10000,
  });

  useFocusEffect(
    useCallback(() => {
      void handleRefresh();
    }, [handleRefresh]),
  );

  const handleCreate = () => {
    setEditingSpot(null);
    setFormData({
      name: "",
      description: "",
      address: "",
      latitude: "",
      longitude: "",
      food_category: "",
      phone: "",
      website: "",
      image_url: "",
      accepts_gcash: false,
      owner_id: "",
    });
    setSelectedUserId("");
    setLocalImageUri(null);
    setModalVisible(true);
  };

  const handleEdit = (spot: DiningSpotWithOwner) => {
    setEditingSpot(spot);
    setFormData({
      name: spot.name,
      description: spot.description || "",
      address: spot.address || "",
      latitude: spot.latitude?.toString() || "",
      longitude: spot.longitude?.toString() || "",
      food_category: spot.food_category || "",
      phone: spot.phone || "",
      website: spot.website || "",
      image_url: spot.image_url || "",
      accepts_gcash: spot.accepts_gcash ?? false,
      owner_id: spot.owner_id || "",
    });
    setLocalImageUri(null);
    // owner_id is the user_id directly (not restaurant_owner_id)
    setSelectedUserId(spot.owner_id || "");
    setModalVisible(true);
  };

  // Image picker function
  const pickImage = async () => {
    try {
      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        showToast({
          message: "Allow photo access in settings to add images",
          type: "error",
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setIsUploadingImage(true);
        try {
          const compressedUri = await compressImage(result.assets[0].uri, {
            maxWidth: 1200,
            maxHeight: 800,
            quality: 0.8,
          });
          setLocalImageUri(compressedUri);
          showToast({ message: "Image selected", type: "success" });
        } catch (error) {
          logger.error("[DiningSpots] Error compressing image:", error);
          setLocalImageUri(result.assets[0].uri);
        } finally {
          setIsUploadingImage(false);
        }
      }
    } catch (error) {
      logger.error("[DiningSpots] Error picking image:", error);
      setIsUploadingImage(false);
      showToast({
        message: "Couldn't load that image. Please try another one.",
        type: "error",
      });
    }
  };

  // Upload image to storage
  const uploadImageToStorage = async (
    spotId: string,
  ): Promise<string | null> => {
    if (!localImageUri) return formData.image_url || null;

    const response = await fetch(localImageUri);
    const blob = await response.blob();
    const arrayBuffer = await new Response(blob).arrayBuffer();

    const fileName = `dining-spots/${spotId}/${Date.now()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from("restaurant-images")
      .upload(fileName, arrayBuffer, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (uploadError) {
      logger.error("[DiningSpots] Upload error:", uploadError);
      throw new Error(uploadError.message || "Image upload failed");
    }

    const { data: urlData } = supabase.storage
      .from("restaurant-images")
      .getPublicUrl(fileName);

    if (!urlData?.publicUrl) {
      throw new Error("Failed to get uploaded image URL");
    }

    return urlData.publicUrl;
  };

  // Remove image
  const removeImage = () => {
    setLocalImageUri(null);
    setFormData({ ...formData, image_url: "" });
  };

  const handleSave = async () => {
    if (!formData.name || !formData.address) {
      showAlert({
        title: "Error",
        message: "Name and address are required",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);
    if (isNaN(lat) || isNaN(lng)) {
      showAlert({
        title: "Error",
        message: "Invalid coordinates",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    try {
      if (editingSpot) {
        // Upload image if there's a local image
        let finalImageUrl = formData.image_url || null;
        if (localImageUri) {
          try {
            setIsUploadingImage(true);
            finalImageUrl = await uploadImageToStorage(editingSpot.id);
          } catch (uploadError) {
            logger.error("[DiningSpots] Image upload failed:", uploadError);
            showAlert({
              title: "Image Upload Failed",
              message:
                "Could not upload the image. Please check your connection and try again.",
              buttons: [{ text: "OK" }],
            });
            return;
          } finally {
            setIsUploadingImage(false);
          }
        }

        // Update existing spot (without owner_id - we'll handle that separately)
        const success = await updateDiningSpot(editingSpot.id, {
          name: formData.name,
          description: formData.description || null,
          address: formData.address,
          latitude: lat,
          longitude: lng,
          food_category: formData.food_category || null,
          phone: formData.phone || null,
          website: formData.website || null,
          accepts_gcash: formData.accepts_gcash,
          image_url: finalImageUrl,
        });

        if (!success) {
          showAlert({
            title: "Error",
            message: "Failed to update store",
            buttons: [{ text: "OK" }],
          });
          return;
        }

        // Handle owner assignment separately
        if (selectedUserId) {
          const assignResult = await assignUserAsOwner(
            editingSpot.id,
            selectedUserId,
          );
          if (!assignResult.success) {
            showAlert({
              title: "Warning",
              message: `Store updated but owner assignment failed: ${assignResult.error}`,
              buttons: [{ text: "OK" }],
            });
            setModalVisible(false);
            loadSpots();
            loadOwners();
            return;
          }
        } else if (formData.owner_id && !selectedUserId) {
          // Remove owner assignment
          await updateDiningSpot(editingSpot.id, { owner_id: null });
        }

        showAlert({
          title: "Success",
          message:
            "Store updated successfully. Changes will sync across all devices.",
          buttons: [
            {
              text: "OK",
              onPress: () => {
                setModalVisible(false);
                loadSpots();
                loadOwners();
              },
            },
          ],
        });
      } else {
        // Create new spot - first create without image to get ID
        const newId = await createDiningSpot({
          name: formData.name,
          description: formData.description || null,
          address: formData.address,
          latitude: lat,
          longitude: lng,
          food_category: formData.food_category || null,
          phone: formData.phone || null,
          website: formData.website || null,
          accepts_gcash: formData.accepts_gcash,
          image_url: null,
          logo_image: null,
          foodpanda_url: null,
          hours: null,
        });

        if (newId) {
          // Upload image if there's a local image
          if (localImageUri) {
            try {
              setIsUploadingImage(true);
              const imageUrl = await uploadImageToStorage(newId);
              if (imageUrl) {
                await updateDiningSpot(newId, { image_url: imageUrl });
              }
            } catch (uploadError) {
              logger.error(
                "[DiningSpots] Image upload after create failed:",
                uploadError,
              );
              showAlert({
                title: "Image Upload Failed",
                message:
                  "Store was created, but image upload failed. You can re-upload by editing the store.",
                buttons: [{ text: "OK" }],
              });
            } finally {
              setIsUploadingImage(false);
            }
          }

          showAlert({
            title: "Success",
            message:
              "Store created successfully. Changes will sync across all devices.",
            buttons: [
              {
                text: "OK",
                onPress: () => {
                  setModalVisible(false);
                  loadSpots();
                },
              },
            ],
          });
        } else {
          showAlert({
            title: "Error",
            message: "Failed to create store",
            buttons: [{ text: "OK" }],
          });
        }
      }
    } catch (error) {
      logger.error("[DiningSpots] Error saving spot:", error);
      showAlert({
        title: "Error",
        message: "An error occurred",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const handleToggleVisibility = async (spotId: string | null | undefined) => {
    if (!spotId) {
      showAlert({
        title: "Error",
        message: "Invalid store ID",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const currentVisibility = visibilityStates[spotId] ?? true;
    const newVisibility = !currentVisibility;

    setTogglingVisibility((prev) => ({ ...prev, [spotId]: true }));

    const success = await toggleDiningSpotVisibility(spotId, newVisibility);

    if (success) {
      setVisibilityStates((prev) => ({ ...prev, [spotId]: newVisibility }));
      showAlert({
        title: "Success",
        message: `Store ${
          newVisibility ? "shown" : "hidden"
        } successfully. Changes will sync across all devices.`,
        buttons: [{ text: "OK" }],
      });
    } else {
      showAlert({
        title: "Error",
        message: "Failed to update visibility",
        buttons: [{ text: "OK" }],
      });
    }

    setTogglingVisibility((prev) => ({ ...prev, [spotId]: false }));
  };

  const handleDelete = (spot: DiningSpotWithOwner) => {
    haptics.warning();
    showAlert({
      title: "Delete Store",
      message: `Are you sure you want to delete "${spot.name}"? This action cannot be undone.`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const success = await deleteDiningSpot(spot.id);
            if (success) {
              haptics.success();
              showAlert({
                title: "Success",
                message:
                  "Store deleted successfully. Changes will sync across all devices.",
                buttons: [{ text: "OK", onPress: () => loadSpots() }],
              });
            } else {
              haptics.error();
              showAlert({
                title: "Error",
                message: "Failed to delete store",
                buttons: [{ text: "OK" }],
              });
            }
          },
        },
      ],
    });
  };

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const filteredSpots = useMemo(() => {
    if (!normalizedSearchQuery) return spots;
    return spots.filter(
      (spot) =>
        spot.name.toLowerCase().includes(normalizedSearchQuery) ||
        spot.food_category?.toLowerCase().includes(normalizedSearchQuery) ||
        spot.owner_info?.business_name
          ?.toLowerCase()
          .includes(normalizedSearchQuery) ||
        spot.owner_info?.owner_name
          ?.toLowerCase()
          .includes(normalizedSearchQuery),
    );
  }, [spots, normalizedSearchQuery]);

  const renderSpot = ({
    item,
    index,
  }: {
    item: DiningSpotWithOwner;
    index: number;
  }) => {
    const isVisible = visibilityStates[item.id] ?? item.is_visible !== false;
    const isToggling = togglingVisibility[item.id] ?? false;

    return (
      <AnimatedCard
        delayIndex={index % 8}
        style={[
          styles.spotCard,
          { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
        ]}
      >
        {item.image_url ? (
          <OptimizedImage
            source={item.image_url}
            style={styles.spotImage}
            contentFit="cover"
            recyclingKey={`admin-spot-${item.id}`}
            fallbackIcon="restaurant-outline"
          />
        ) : null}
        <View style={styles.spotContent}>
          <View style={styles.spotHeader}>
            <View style={styles.spotHeaderLeft}>
              <Text style={[styles.spotName, { color: theme.colors.text }]}>
                {item.name}
              </Text>
              {!isVisible && (
                <View
                  style={[
                    styles.hiddenBadge,
                    { backgroundColor: theme.colors.warning },
                  ]}
                >
                  <Ionicons
                    name="eye-off"
                    size={12}
                    color={theme.colors.textInverse}
                  />
                  <Text
                    style={[
                      styles.hiddenBadgeText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    Hidden
                  </Text>
                </View>
              )}
            </View>
          </View>
          {item.food_category ? (
            <Text
              style={[
                styles.spotCategory,
                { color: theme.colors.textSecondary },
              ]}
            >
              {item.food_category}
            </Text>
          ) : null}
          {item.address ? (
            <Text
              style={[
                styles.spotAddress,
                { color: theme.colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {item.address}
            </Text>
          ) : null}

          {/* Owner Info Section */}
          <View
            style={[
              styles.ownerInfoContainer,
              {
                backgroundColor: item.owner_info
                  ? theme.colors.success + "15"
                  : theme.colors.warning + "15",
                borderColor: item.owner_info
                  ? theme.colors.success + "40"
                  : theme.colors.warning + "40",
              },
            ]}
          >
            <Ionicons
              name={item.owner_info ? "person-circle" : "person-circle-outline"}
              size={18}
              color={
                item.owner_info ? theme.colors.success : theme.colors.warning
              }
            />
            <Text
              style={[
                styles.ownerInfoText,
                {
                  color: item.owner_info
                    ? theme.colors.success
                    : theme.colors.warning,
                },
              ]}
              numberOfLines={1}
            >
              {item.owner_info
                ? `Owner: ${item.owner_info.owner_name || item.owner_info.business_name}`
                : "No owner assigned"}
            </Text>
          </View>

          <View
            style={[
              styles.visibilityContainer,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.visibilityLeft}>
              <Ionicons
                name={isVisible ? "eye" : "eye-off"}
                size={20}
                color={
                  isVisible ? theme.colors.primary : theme.colors.textSecondary
                }
              />
              <Text
                style={[styles.visibilityLabel, { color: theme.colors.text }]}
              >
                {isVisible ? "Visible to users" : "Hidden from users"}
              </Text>
            </View>
            {isToggling ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <Switch
                value={isVisible}
                onValueChange={() => handleToggleVisibility(item.id)}
                trackColor={{
                  false: theme.colors.border,
                  true: theme.colors.primary + "80",
                }}
                thumbColor={
                  isVisible ? theme.colors.primary : theme.colors.surfaceVariant
                }
              />
            )}
          </View>

          <View style={styles.spotActions}>
            <SimplePressable
              style={[
                styles.actionButton,
                styles.actionButtonFilled,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={() => handleEdit(item)}
            >
              <Ionicons
                name="create-outline"
                size={18}
                color={theme.colors.textInverse}
              />
              <Text
                style={[
                  styles.actionButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Edit
              </Text>
            </SimplePressable>
            <SimplePressable
              style={[
                styles.actionButton,
                styles.actionButtonFilled,
                { backgroundColor: theme.colors.error },
              ]}
              onPress={() => handleDelete(item)}
            >
              <Ionicons
                name="trash-outline"
                size={18}
                color={theme.colors.textInverse}
              />
              <Text
                style={[
                  styles.actionButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Delete
              </Text>
            </SimplePressable>
          </View>
        </View>
      </AnimatedCard>
    );
  };

  if (isLoading) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <AdminListSkeleton />
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {AlertComponent}
      <PageHeader
        title="Manage Stalls"
        align="center"
        onBackPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/(tabs)/profile");
          }
        }}
        rightElement={
          <SimplePressable onPress={handleCreate} style={styles.createButton}>
            <Ionicons
              name="add-circle"
              size={28}
              color={theme.colors.primary}
            />
          </SimplePressable>
        }
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingTop: 18,
          paddingBottom: 16,
        }}
      />

      {/* Search Bar */}
      <View
        style={[
          styles.searchContainer,
          { backgroundColor: theme.colors.surface },
        ]}
      >
        <Ionicons name="search" size={20} color={theme.colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.colors.text }]}
          placeholder="Search stores..."
          placeholderTextColor={theme.colors.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {/* List */}
      <FlashList
        data={filteredSpots}
        renderItem={renderSpot}
        keyExtractor={(item: DiningSpotWithOwner) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyStateView
            variant="empty"
            icon="storefront-outline"
            title={searchQuery.trim() ? "No matches found" : "No stalls yet"}
            description={
              searchQuery.trim()
                ? "Try a different name or category."
                : "Add your stall to get started."
            }
            action={
              searchQuery.trim()
                ? undefined
                : {
                    label: "Add Stall",
                    onPress: handleCreate,
                    icon: "add",
                  }
            }
            compact
          />
        }
        {...FLASHLIST_CONFIG}
      />

      {/* Edit/Create Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <KeyboardAvoidingView
          style={[
            styles.modalContainer,
            { backgroundColor: theme.colors.background },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
        >
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: theme.colors.surface,
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            <ThemedText variant="title">
              {editingSpot ? "Edit Store" : "Create Store"}
            </ThemedText>
            <SimplePressable onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={28} color={theme.colors.text} />
            </SimplePressable>
          </View>

          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled"
          >
            <ThemedText variant="subtitle" style={styles.formLabel}>
              Name *
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={formData.name}
              onChangeText={(text) => setFormData({ ...formData, name: text })}
              placeholder="Store name"
              placeholderTextColor={theme.colors.textSecondary}
            />

            <ThemedText variant="subtitle" style={styles.formLabel}>
              Description
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                styles.textArea,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={formData.description}
              onChangeText={(text) =>
                setFormData({ ...formData, description: text })
              }
              placeholder="Brief description"
              placeholderTextColor={theme.colors.textSecondary}
              multiline
              numberOfLines={4}
            />

            <ThemedText variant="subtitle" style={styles.formLabel}>
              Address *
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={formData.address}
              onChangeText={(text) =>
                setFormData({ ...formData, address: text })
              }
              placeholder="Full address"
              placeholderTextColor={theme.colors.textSecondary}
            />

            <ThemedText variant="subtitle" style={styles.formLabel}>
              Location Coordinates *
            </ThemedText>
            <LocationPickerButton
              currentLatitude={formData.latitude}
              currentLongitude={formData.longitude}
              onLocationPicked={(lat, lng) => {
                setFormData({
                  ...formData,
                  latitude: lat,
                  longitude: lng,
                });
              }}
            />
            <View style={styles.row}>
              <View style={styles.halfWidth}>
                <Text
                  style={[
                    styles.coordLabel,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Latitude
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      color: theme.colors.text,
                      borderColor: theme.colors.border,
                    },
                  ]}
                  value={formData.latitude}
                  onChangeText={(text) =>
                    setFormData({ ...formData, latitude: text })
                  }
                  placeholder="14.8578"
                  placeholderTextColor={theme.colors.textSecondary}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.halfWidth}>
                <Text
                  style={[
                    styles.coordLabel,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Longitude
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      color: theme.colors.text,
                      borderColor: theme.colors.border,
                    },
                  ]}
                  value={formData.longitude}
                  onChangeText={(text) =>
                    setFormData({ ...formData, longitude: text })
                  }
                  placeholder="120.8136"
                  placeholderTextColor={theme.colors.textSecondary}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <ThemedText variant="subtitle" style={styles.formLabel}>
              Food Category
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={formData.food_category}
              onChangeText={(text) =>
                setFormData({ ...formData, food_category: text })
              }
              placeholder="Filipino, Fast Food, etc."
              placeholderTextColor={theme.colors.textSecondary}
            />
            <Text
              style={[
                styles.formHelperText,
                { color: theme.colors.textSecondary },
              ]}
            >
              Separate multiple categories with commas (e.g., &quot;Coffee,
              Snacks, Desserts&quot;)
            </Text>

            <ThemedText variant="subtitle" style={styles.formLabel}>
              Phone
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={formData.phone}
              onChangeText={(text) => setFormData({ ...formData, phone: text })}
              placeholder="+63 XXX XXXX XXX"
              placeholderTextColor={theme.colors.textSecondary}
              keyboardType="phone-pad"
            />

            <ThemedText variant="subtitle" style={styles.formLabel}>
              Website
            </ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={formData.website}
              onChangeText={(text) =>
                setFormData({ ...formData, website: text })
              }
              placeholder="https://example.com"
              placeholderTextColor={theme.colors.textSecondary}
              keyboardType="url"
            />

            <View style={styles.formGroup}>
              <View style={styles.toggleRow}>
                <View>
                  <Text
                    style={[styles.toggleLabel, { color: theme.colors.text }]}
                  >
                    Accepts GCash
                  </Text>
                  <Text
                    style={[
                      styles.toggleHint,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Show GCash badge and payment link
                  </Text>
                </View>
                <Switch
                  value={formData.accepts_gcash}
                  onValueChange={(value) =>
                    setFormData({ ...formData, accepts_gcash: value })
                  }
                  trackColor={{
                    false: theme.colors.border,
                    true: theme.colors.primary,
                  }}
                />
              </View>
            </View>

            <ThemedText variant="subtitle" style={styles.formLabel}>
              Store Image
            </ThemedText>

            {/* Image Preview */}
            {localImageUri || formData.image_url ? (
              <View style={styles.imagePreviewContainer}>
                <Image
                  source={{ uri: localImageUri || formData.image_url }}
                  style={styles.imagePreview}
                  resizeMode="cover"
                />
                <SimplePressable
                  style={styles.removeImageButton}
                  onPress={removeImage}
                  minTouchTarget={false}
                  hitSlop={10}
                >
                  <Ionicons
                    name="close-circle"
                    size={28}
                    color={theme.colors.error}
                  />
                </SimplePressable>
              </View>
            ) : null}

            {/* Upload Button */}
            <SimplePressable
              style={[
                styles.uploadButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={pickImage}
              disabled={isUploadingImage}
            >
              {isUploadingImage ? (
                <ActivityIndicator
                  size="small"
                  color={theme.colors.textInverse}
                />
              ) : (
                <>
                  <Ionicons
                    name="cloud-upload"
                    size={20}
                    color={theme.colors.textInverse}
                  />
                  <Text
                    style={[
                      styles.uploadButtonText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    {localImageUri || formData.image_url
                      ? "Change Image"
                      : "Upload Image"}
                  </Text>
                </>
              )}
            </SimplePressable>

            {/* Or enter URL */}
            <Text
              style={[styles.orText, { color: theme.colors.textSecondary }]}
            >
              Or enter image URL:
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={formData.image_url}
              onChangeText={(text) => {
                setFormData({ ...formData, image_url: text });
                if (text) setLocalImageUri(null);
              }}
              placeholder="https://example.com/image.jpg"
              placeholderTextColor={theme.colors.textSecondary}
              keyboardType="url"
            />

            {/* Owner Assignment Section */}
            <View
              style={[
                styles.ownerSectionHeader,
                { borderTopColor: theme.colors.border },
              ]}
            >
              <Ionicons
                name="person-add"
                size={20}
                color={theme.colors.primary}
              />
              <ThemedText variant="subtitle" style={styles.ownerSectionTitle}>
                Owner Assignment
              </ThemedText>
            </View>

            {loadingOwners ? (
              <ActivityIndicator
                size="small"
                color={theme.colors.primary}
                style={{ marginVertical: 16 }}
              />
            ) : (
              <SimplePressable
                style={[
                  styles.ownerSelector,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
                onPress={() => setOwnerPickerVisible(true)}
              >
                <Text
                  style={[
                    styles.ownerSelectorText,
                    {
                      color: selectedUserId
                        ? theme.colors.text
                        : theme.colors.textSecondary,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {selectedUserId
                    ? availableUsers.find((u) => u.id === selectedUserId)
                        ?.full_name ||
                      availableUsers.find((u) => u.id === selectedUserId)
                        ?.email ||
                      "Selected user"
                    : "Tap to select an owner"}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={20}
                  color={theme.colors.textSecondary}
                />
              </SimplePressable>
            )}

            {selectedUserId ? (
              <View
                style={[
                  styles.ownerSelectedInfo,
                  { backgroundColor: theme.colors.success + "15" },
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={theme.colors.success}
                />
                <Text
                  style={[
                    styles.ownerSelectedText,
                    { color: theme.colors.success },
                  ]}
                >
                  Owner will be assigned when you save
                </Text>
              </View>
            ) : null}

            <SimplePressable
              style={[
                styles.saveButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={handleSave}
            >
              <Text
                style={[
                  styles.saveButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                {editingSpot ? "Update Store" : "Create Store"}
              </Text>
            </SimplePressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Owner Picker Modal */}
      <Modal
        visible={ownerPickerVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setOwnerPickerVisible(false)}
      >
        <View style={styles.ownerPickerOverlay}>
          <View
            style={[
              styles.ownerPickerContainer,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <View
              style={[
                styles.ownerPickerHeader,
                { borderBottomColor: theme.colors.border },
              ]}
            >
              <ThemedText variant="subtitle" weight="bold">
                Select Owner
              </ThemedText>
              <SimplePressable onPress={() => setOwnerPickerVisible(false)}>
                <Ionicons name="close" size={24} color={theme.colors.text} />
              </SimplePressable>
            </View>

            <ScrollView style={styles.ownerPickerList}>
              {/* No owner option */}
              <SimplePressable
                style={[
                  styles.ownerPickerItem,
                  {
                    borderBottomColor: theme.colors.border,
                    backgroundColor:
                      selectedUserId === ""
                        ? theme.colors.primary + "15"
                        : "transparent",
                  },
                ]}
                onPress={() => {
                  setSelectedUserId("");
                  setOwnerPickerVisible(false);
                }}
              >
                <Ionicons
                  name="person-remove-outline"
                  size={24}
                  color={theme.colors.textSecondary}
                />
                <View style={styles.ownerPickerItemText}>
                  <Text
                    style={[
                      styles.ownerPickerItemName,
                      { color: theme.colors.text },
                    ]}
                  >
                    No owner (unassigned)
                  </Text>
                  <Text
                    style={[
                      styles.ownerPickerItemEmail,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Remove owner assignment
                  </Text>
                </View>
                {selectedUserId === "" && (
                  <Ionicons
                    name="checkmark-circle"
                    size={24}
                    color={theme.colors.primary}
                  />
                )}
              </SimplePressable>

              {/* User options */}
              {availableUsers.map((user) => (
                <SimplePressable
                  key={user.id}
                  style={[
                    styles.ownerPickerItem,
                    {
                      borderBottomColor: theme.colors.border,
                      backgroundColor:
                        selectedUserId === user.id
                          ? theme.colors.primary + "15"
                          : "transparent",
                    },
                  ]}
                  onPress={() => {
                    setSelectedUserId(user.id);
                    setOwnerPickerVisible(false);
                  }}
                >
                  <Ionicons
                    name="person-circle"
                    size={24}
                    color={theme.colors.primary}
                  />
                  <View style={styles.ownerPickerItemText}>
                    <Text
                      style={[
                        styles.ownerPickerItemName,
                        { color: theme.colors.text },
                      ]}
                    >
                      {user.full_name || "No name"}
                    </Text>
                    <Text
                      style={[
                        styles.ownerPickerItemEmail,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {user.email || "No email"}
                    </Text>
                  </View>
                  {selectedUserId === user.id && (
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={theme.colors.primary}
                    />
                  )}
                </SimplePressable>
              ))}

              {availableUsers.length === 0 && (
                <View style={styles.ownerPickerEmpty}>
                  <Ionicons
                    name="information-circle-outline"
                    size={48}
                    color={theme.colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.ownerPickerEmptyText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    No users available
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  createButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.md,
    marginHorizontal: DesignTokens.spacing.base,
    marginTop: DesignTokens.spacing.lg,
    marginBottom: DesignTokens.spacing.base,
    borderRadius: DesignTokens.radius.md,
    gap: DesignTokens.spacing.md,
  },
  searchInput: { flex: 1, fontSize: DesignTokens.typography.fontSize.base },
  listContent: {
    paddingHorizontal: DesignTokens.spacing.base,
    paddingTop: 4,
    paddingBottom: DesignTokens.spacing.base,
  },
  spotCard: {
    borderRadius: DesignTokens.radius.md,
    marginBottom: DesignTokens.spacing.base,
    overflow: "hidden",
    minHeight: DesignTokens.density.comfyCardMinHeight,
  },
  spotImage: { width: "100%", height: 150 },
  spotContent: { padding: DesignTokens.spacing.base },
  spotHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  spotHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  spotName: { fontSize: 18, fontWeight: "bold", flexShrink: 1 },
  hiddenBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  hiddenBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  spotCategory: { fontSize: 14, marginBottom: 4 },
  spotAddress: { fontSize: 13, marginBottom: 12 },
  visibilityContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: DesignTokens.spacing.md,
    paddingVertical: DesignTokens.spacing.sm + 2,
    borderRadius: DesignTokens.radius.sm,
    borderWidth: 1,
    marginBottom: DesignTokens.spacing.md,
  },
  visibilityLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  visibilityLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
  spotActions: {
    flexDirection: "row",
    gap: DesignTokens.spacing.sm,
    width: "100%",
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: DesignTokens.spacing.md,
    paddingVertical: DesignTokens.spacing.md,
    borderRadius: DesignTokens.radius.sm,
    gap: DesignTokens.spacing.xs,
    minHeight: 52,
  },
  actionButtonFilled: { flex: 1 },
  actionButtonText: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "600",
  },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  formScroll: { flex: 1 },
  formContent: { padding: 20 },
  formGroup: { marginTop: 16 },
  formLabel: { marginBottom: 8, marginTop: 16 },
  formHelperText: {
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
    fontStyle: "italic",
  },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  toggleHint: {
    fontSize: 12,
    marginTop: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  textArea: { height: 100, textAlignVertical: "top" },
  row: { flexDirection: "row", gap: 12 },
  halfWidth: { flex: 1 },
  saveButton: {
    marginTop: 24,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  saveButtonText: { fontSize: 16, fontWeight: "bold" },
  // Owner info styles
  ownerInfoContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 12,
  },
  ownerInfoText: {
    fontSize: 13,
    fontWeight: "500",
    flex: 1,
  },
  // Owner section styles
  ownerSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 24,
    marginBottom: 8,
    paddingTop: 20,
    borderTopWidth: 1,
  },
  ownerSectionTitle: {
    marginTop: 0,
    marginBottom: 0,
  },
  ownerSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  ownerSelectorText: {
    fontSize: 16,
    flex: 1,
  },
  ownerSelectedInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  ownerSelectedText: {
    fontSize: 13,
    fontWeight: "500",
  },
  // Owner picker modal styles
  ownerPickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  ownerPickerContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "70%",
  },
  ownerPickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  ownerPickerList: {
    maxHeight: 400,
  },
  ownerPickerItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  ownerPickerItemText: {
    flex: 1,
  },
  ownerPickerItemName: {
    fontSize: 16,
    fontWeight: "600",
  },
  ownerPickerItemEmail: {
    fontSize: 14,
    marginTop: 2,
  },
  ownerPickerEmpty: {
    alignItems: "center",
    padding: 40,
    gap: 12,
  },
  ownerPickerEmptyText: {
    fontSize: 16,
    textAlign: "center",
  },
  locationHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  locationButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  // Coordinate label styles
  coordLabel: {
    fontSize: 13,
    marginBottom: 6,
    fontWeight: "500",
  },
  // Image upload styles
  imagePreviewContainer: {
    position: "relative",
    marginBottom: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
  imagePreview: {
    width: "100%",
    height: 180,
    borderRadius: 12,
  },
  removeImageButton: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  uploadButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 10,
    gap: 8,
    marginBottom: 8,
  },
  uploadButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
  orText: {
    fontSize: 13,
    marginBottom: 8,
    marginTop: 4,
    textAlign: "center",
  },
});
