import { EmptyState } from "@/components/common/EmptyState";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { LocationPickerButton } from "@/components/features/submission/LocationPickerButton";
import { AnimatedCard } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import {
  CampusServiceSpot,
  checkIsAdmin,
  createCampusService,
  deleteCampusService,
  getAllUsersForOwnerAssignment,
  getCampusServices,
  SERVICE_CATEGORY_LABELS,
  updateCampusService,
} from "@/services/adminService";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { CampusServiceCategory } from "@/types";
import { compressImage } from "@/utils/imageCompression";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ProfilesClient = typeof supabase & {
  from: (table: "users_profiles") => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => {
        maybeSingle: () => Promise<{
          data: {
            id: string;
            full_name: string | null;
            email: string | null;
          } | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
};

type FormData = {
  name: string;
  description: string;
  address: string;
  latitude: string;
  longitude: string;
  service_categories: CampusServiceCategory[];
  custom_category: string; // For "other" custom input
  phone: string;
  hours: string;
  image_url: string;
  is_visible: boolean;
  has_items: boolean; // Enable items/services list feature
  accepts_gcash: boolean;
};

type UserOption = {
  id: string;
  full_name: string | null;
  email: string | null;
  restaurant_owner_id: string | null;
};

type CampusServiceRealtimeRow = Partial<CampusServiceSpot> & {
  id?: string | null;
  owner_id?: string | null;
};

const INITIAL_FORM: FormData = {
  name: "",
  description: "",
  address: "",
  latitude: "",
  longitude: "",
  service_categories: [],
  custom_category: "",
  phone: "",
  hours: "",
  image_url: "",
  is_visible: true,
  has_items: false,
  accepts_gcash: false,
};

const CATEGORY_ICONS: Record<
  CampusServiceCategory,
  keyof typeof Ionicons.glyphMap
> = {
  printing: "print",
  photocopy: "documents",
  souvenir: "gift",
  laundry: "shirt",
  school_supplies: "pencil",
  services: "construct",
  other: "ellipsis-horizontal",
};

// Helper to get display text for service categories
const getCategoryDisplayText = (categoryString: string): string => {
  const categories = categoryString
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  return categories
    .map((cat) => {
      const label = SERVICE_CATEGORY_LABELS[cat as CampusServiceCategory];
      return (
        label || cat.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      );
    })
    .join(", ");
};

// Helper to get the first category icon
const getFirstCategoryIcon = (
  categoryString: string,
): keyof typeof Ionicons.glyphMap => {
  const firstCategory = categoryString
    .split(",")[0]
    ?.trim() as CampusServiceCategory;
  return CATEGORY_ICONS[firstCategory] || "ellipsis-horizontal";
};

const getOwnerDisplayName = (service: CampusServiceSpot): string =>
  service.owner_info?.full_name ||
  service.owner_info?.owner_name ||
  service.owner_info?.business_name ||
  "Owner assigned";

export default function CampusServicesScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();

  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [services, setServices] = useState<CampusServiceSpot[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingService, setEditingService] =
    useState<CampusServiceSpot | null>(null);
  const [formData, setFormData] = useState<FormData>(INITIAL_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [localImageUri, setLocalImageUri] = useState<string | null>(null);
  const [availableUsers, setAvailableUsers] = useState<UserOption[]>([]);
  const [loadingOwners, setLoadingOwners] = useState(false);
  const [ownerPickerVisible, setOwnerPickerVisible] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");

  const loadServices = useCallback(async () => {
    const data = await getCampusServices();
    setServices(
      [...data].sort((a, b) =>
        (a.name || "").localeCompare(b.name || "", undefined, {
          sensitivity: "base",
        }),
      ),
    );
    setIsRefreshing(false);
  }, []);

  const loadOwners = useCallback(async () => {
    setLoadingOwners(true);
    const users = await getAllUsersForOwnerAssignment();
    setAvailableUsers(users);
    setLoadingOwners(false);
  }, []);

  const checkAdminAccess = useCallback(async () => {
    if (!user) {
      showAlert({
        title: "Access Denied",
        message: "Please log in to access this page",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      return;
    }

    const adminStatus = await checkIsAdmin(user.id);
    setIsAdmin(adminStatus);

    if (!adminStatus) {
      showAlert({
        title: "Access Denied",
        message: "You do not have admin privileges",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      return;
    }

    await Promise.all([loadServices(), loadOwners()]);
    setIsLoading(false);
  }, [loadOwners, loadServices, router, showAlert, user]);

  useEffect(() => {
    checkAdminAccess();
  }, [checkAdminAccess]);

  useFocusEffect(
    useCallback(() => {
      checkAdminAccess();
    }, [checkAdminAccess]),
  );

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    void loadServices();
  }, [loadServices]);

  const getOwnerInfoByUserId = useCallback(async (userId: string) => {
    const profilesClient = supabase as ProfilesClient;

    const [{ data: profile }, { data: owner }] = await Promise.all([
      profilesClient
        .from("users_profiles")
        .select("id,full_name,email")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("restaurant_owners")
        .select("user_id,owner_name,business_name")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    return {
      user_id: userId,
      full_name: profile?.full_name || null,
      email: profile?.email || null,
      owner_name: owner?.owner_name || null,
      business_name: owner?.business_name || null,
    };
  }, []);

  const removeServiceByRealtime = useCallback((serviceId: string) => {
    setServices((prev) => prev.filter((service) => service.id !== serviceId));
  }, []);

  const upsertServiceByRealtime = useCallback(
    async (row: CampusServiceRealtimeRow) => {
      const serviceId = row.id;
      if (!serviceId) return;

      const ownerInfo =
        typeof row.owner_id === "string" && row.owner_id
          ? await getOwnerInfoByUserId(row.owner_id)
          : row.owner_id === null
            ? null
            : undefined;

      setServices((prev) => {
        const existingIndex = prev.findIndex(
          (service) => service.id === serviceId,
        );
        if (existingIndex === -1) {
          if (!row.name) return prev;

          const inserted: CampusServiceSpot = {
            id: serviceId,
            name: row.name,
            description: row.description ?? null,
            address: row.address ?? null,
            latitude: Number(row.latitude ?? 0),
            longitude: Number(row.longitude ?? 0),
            service_category: row.service_category ?? "",
            image_url: row.image_url ?? null,
            phone: row.phone ?? null,
            hours: row.hours ?? null,
            is_visible: row.is_visible ?? true,
            has_items: row.has_items ?? false,
            owner_id: row.owner_id ?? null,
            accepts_gcash: row.accepts_gcash ?? false,
            average_rating: Number(row.average_rating ?? 0),
            total_reviews: Number(row.total_reviews ?? 0),
            created_at:
              typeof row.created_at === "string"
                ? row.created_at
                : new Date().toISOString(),
            owner_info: ownerInfo ?? null,
          };

          return [...prev, inserted].sort((a, b) =>
            (a.name || "").localeCompare(b.name || "", undefined, {
              sensitivity: "base",
            }),
          );
        }

        const existing = prev[existingIndex];
        const merged: CampusServiceSpot = {
          ...existing,
          ...(row as Partial<CampusServiceSpot>),
          owner_info: ownerInfo ?? existing.owner_info ?? null,
        };

        const next = [...prev];
        next[existingIndex] = merged;
        return next.sort((a, b) =>
          (a.name || "").localeCompare(b.name || "", undefined, {
            sensitivity: "base",
          }),
        );
      });
    },
    [getOwnerInfoByUserId],
  );

  const refreshOwnerDisplayByUserId = useCallback(
    async (userId: string) => {
      const ownerInfo = await getOwnerInfoByUserId(userId);
      setServices((prev) =>
        prev.map((service) =>
          service.owner_id === userId
            ? {
                ...service,
                owner_info: ownerInfo,
              }
            : service,
        ),
      );
    },
    [getOwnerInfoByUserId],
  );

  const realtimeSubscriptions = useMemo(
    () => [
      {
        table: "campus_services",
        channelName: "admin_campus_services_changes",
      },
      {
        table: "restaurant_owners",
        channelName: "admin_campus_services_owner_changes",
      },
      {
        table: "users_profiles",
        channelName: "admin_campus_services_profile_changes",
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
      if (payload.table === "campus_services") {
        const row = (payload.new ??
          payload.old) as CampusServiceRealtimeRow | null;
        const serviceId = row?.id;
        if (!serviceId) return;

        if (payload.eventType === "DELETE") {
          removeServiceByRealtime(serviceId);
          return;
        }

        void upsertServiceByRealtime(row);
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
    [
      refreshOwnerDisplayByUserId,
      removeServiceByRealtime,
      upsertServiceByRealtime,
    ],
  );

  useDomainRealtime({
    domain: "admin",
    subscriptions: realtimeSubscriptions,
    onEvent: handleRealtimeEvent,
    shouldRefresh: () => false,
    onRefresh: loadServices,
    enabled: true,
    bufferMs: 250,
    reconcileIntervalMs: 10000,
  });

  const openAddModal = () => {
    setEditingService(null);
    setFormData(INITIAL_FORM);
    setSelectedUserId("");
    setOwnerPickerVisible(false);
    setModalVisible(true);
  };

  const openEditModal = (service: CampusServiceSpot) => {
    setEditingService(service);
    // Parse comma-separated categories
    const categories = service.service_category
      ? (service.service_category
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean) as CampusServiceCategory[])
      : [];
    // Check if there's a custom category (not in predefined list)
    const predefinedCategories: CampusServiceCategory[] = [
      "printing",
      "photocopy",
      "souvenir",
      "laundry",
      "school_supplies",
      "services",
      "other",
    ];
    const customCats = categories.filter(
      (c) => !predefinedCategories.includes(c),
    );
    const standardCats = categories.filter((c) =>
      predefinedCategories.includes(c),
    );

    setFormData({
      name: service.name,
      description: service.description || "",
      address: service.address || "",
      latitude: service.latitude.toString(),
      longitude: service.longitude.toString(),
      service_categories:
        standardCats.length > 0
          ? standardCats
          : customCats.length > 0
            ? ["other"]
            : [],
      custom_category: customCats.join(", "),
      phone: service.phone || "",
      hours: service.hours || "",
      image_url: service.image_url || "",
      is_visible: service.is_visible,
      has_items: service.has_items ?? false,
      accepts_gcash: service.accepts_gcash ?? false,
    });
    setSelectedUserId(service.owner_id || "");
    setOwnerPickerVisible(false);
    setLocalImageUri(null);
    setModalVisible(true);
  };

  const closeModal = () => {
    setModalVisible(false);
    setEditingService(null);
    setFormData(INITIAL_FORM);
    setSelectedUserId("");
    setOwnerPickerVisible(false);
    setLocalImageUri(null);
  };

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
          // Compress the image
          const compressedUri = await compressImage(result.assets[0].uri, {
            maxWidth: 1200,
            maxHeight: 800,
            quality: 0.8,
          });
          setLocalImageUri(compressedUri);
          showToast({ message: "Image selected", type: "success" });
        } catch (error) {
          logger.error("[CampusServices] Error compressing image:", error);
          // Use original if compression fails
          setLocalImageUri(result.assets[0].uri);
        } finally {
          setIsUploadingImage(false);
        }
      }
    } catch (error) {
      logger.error("[CampusServices] Error picking image:", error);
      setIsUploadingImage(false);
      showToast({
        message: "Couldn't load that image. Please try another one.",
        type: "error",
      });
    }
  };

  const uploadImageToStorage = async (
    serviceId: string,
  ): Promise<string | null> => {
    if (!localImageUri) return formData.image_url || null;

    const response = await fetch(localImageUri);
    const blob = await response.blob();
    const arrayBuffer = await new Response(blob).arrayBuffer();

    const fileName = `campus-services/${serviceId}/${Date.now()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from("restaurant-images")
      .upload(fileName, arrayBuffer, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (uploadError) {
      logger.error("[CampusServices] Upload error:", uploadError);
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

  const removeImage = () => {
    setLocalImageUri(null);
    setFormData({ ...formData, image_url: "" });
  };

  const handleSave = async () => {
    // Validation
    if (!formData.name.trim()) {
      showToast({ message: "Name is required", type: "error" });
      return;
    }

    if (formData.service_categories.length === 0) {
      showToast({
        message: "Please select at least one category",
        type: "error",
      });
      return;
    }

    if (!formData.latitude || !formData.longitude) {
      showToast({
        message: "Location coordinates are required",
        type: "error",
      });
      return;
    }

    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);

    if (isNaN(lat) || isNaN(lng)) {
      showToast({ message: "Invalid coordinates", type: "error" });
      return;
    }

    setIsSaving(true);

    try {
      // First, create/update with temporary image_url if needed
      let imageUrl = formData.image_url.trim() || null;

      // If editing, use existing ID; if creating, we'll upload after creation
      if (editingService && localImageUri) {
        try {
          imageUrl = await uploadImageToStorage(editingService.id);
        } catch (uploadError) {
          logger.error("[CampusServices] Image upload failed:", uploadError);
          showToast({
            message: "Image upload failed. Please try again.",
            type: "error",
          });
          return;
        }
      }

      // Build the service_category string
      let categoryString: string;
      if (
        formData.service_categories.includes("other") &&
        formData.custom_category.trim()
      ) {
        // Replace 'other' with custom category, keep other selected categories
        const nonOtherCategories = formData.service_categories.filter(
          (c) => c !== "other",
        );
        const allCategories = [
          ...nonOtherCategories,
          formData.custom_category.trim(),
        ];
        categoryString = allCategories.join(", ");
      } else {
        categoryString = formData.service_categories.join(", ");
      }

      const serviceData = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        address: formData.address.trim() || null,
        latitude: lat,
        longitude: lng,
        service_category: categoryString,
        phone: formData.phone.trim() || null,
        hours: formData.hours.trim() || null,
        image_url: imageUrl,
        is_visible: formData.is_visible,
        has_items: formData.has_items,
        owner_id: selectedUserId || null,
        accepts_gcash: formData.accepts_gcash,
      };

      let result;

      if (editingService) {
        result = await updateCampusService(editingService.id, serviceData);
      } else {
        result = await createCampusService(serviceData);

        // If we created a new service and have a local image, upload it now
        if (result.success && result.id && localImageUri) {
          try {
            const uploadedUrl = await uploadImageToStorage(result.id);
            if (uploadedUrl) {
              // Update the service with the uploaded image URL
              await updateCampusService(result.id, { image_url: uploadedUrl });
            }
          } catch (uploadError) {
            logger.error(
              "[CampusServices] Image upload after creation failed:",
              uploadError,
            );
            showToast({
              message:
                "Service was created, but image upload failed. You can re-upload it by editing the service.",
              type: "error",
            });
          }
        }
      }

      if (result.success) {
        showToast({
          message: editingService
            ? "Service updated successfully"
            : "Service created successfully",
          type: "success",
        });
        closeModal();
        loadServices();
      } else {
        showToast({
          message: result.error || "Failed to save service",
          type: "error",
        });
      }
    } catch (_error) {
      showToast({ message: "An error occurred", type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (service: CampusServiceSpot) => {
    showAlert({
      title: "Delete Service",
      message: `Are you sure you want to delete "${service.name}"? This action cannot be undone.`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await deleteCampusService(service.id);
            if (result.success) {
              showToast({ message: "Service deleted", type: "success" });
              loadServices();
            } else {
              showToast({
                message: result.error || "Failed to delete",
                type: "error",
              });
            }
          },
        },
      ],
    });
  };

  if (isLoading) {
    return (
      <ScreenLayout
        noPadding
        style={{ backgroundColor: theme.colors.background }}
      >
        {AlertComponent}
        <AdminListSkeleton />
      </ScreenLayout>
    );
  }

  if (!isAdmin) {
    return <>{AlertComponent}</>;
  }

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      {AlertComponent}

      <PageHeader
        title="Campus Services"
        subtitle="Manage Non-Food Spots"
        align="center"
        rightElement={
          <SimplePressable onPress={openAddModal} style={styles.addButton}>
            <Ionicons name="add" size={24} color={theme.colors.primary} />
          </SimplePressable>
        }
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 16,
        }}
      />

      {/* Services List */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
      >
        {services.length === 0 ? (
          <EmptyState
            variant="empty"
            icon="storefront-outline"
            title="No campus services yet"
            description="Add your first non-food spot to start managing services."
            action={{
              label: "Add First Service",
              onPress: openAddModal,
              icon: "add",
            }}
          />
        ) : (
          services.map((service, index) => (
            <AnimatedCard key={service.id} delayIndex={index % 8}>
              <SimplePressable
                style={[
                  styles.serviceCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                    opacity: service.is_visible ? 1 : 0.6,
                  },
                ]}
                onPress={() => openEditModal(service)}
              >
                <View style={styles.serviceContent}>
                  {service.image_url ? (
                    <Image
                      source={{ uri: service.image_url }}
                      style={styles.serviceImage}
                    />
                  ) : (
                    <View
                      style={[
                        styles.servicePlaceholder,
                        { backgroundColor: theme.colors.primary },
                      ]}
                    >
                      <Ionicons
                        name={getFirstCategoryIcon(service.service_category)}
                        size={24}
                        color={theme.colors.textInverse}
                      />
                    </View>
                  )}

                  <View style={styles.serviceInfo}>
                    <ThemedText
                      variant="title"
                      style={styles.serviceName}
                      numberOfLines={1}
                    >
                      {service.name}
                    </ThemedText>
                    <View style={styles.categoryBadge}>
                      <Ionicons
                        name={getFirstCategoryIcon(service.service_category)}
                        size={12}
                        color={theme.colors.primary}
                      />
                      <ThemedText
                        variant="caption"
                        weight="medium"
                        style={styles.categoryText}
                        color="success"
                        numberOfLines={1}
                      >
                        {getCategoryDisplayText(service.service_category)}
                      </ThemedText>
                    </View>
                    {service.address ? (
                      <ThemedText
                        variant="caption"
                        color="secondary"
                        style={styles.serviceAddress}
                        numberOfLines={1}
                      >
                        {service.address}
                      </ThemedText>
                    ) : null}
                    <View style={styles.serviceStats}>
                      <Ionicons
                        name="star"
                        size={12}
                        color={theme.colors.accent}
                      />
                      <ThemedText
                        variant="caption"
                        color="secondary"
                        style={styles.statsText}
                      >
                        {service.average_rating.toFixed(1)} (
                        {service.total_reviews} reviews)
                      </ThemedText>
                    </View>
                    <View
                      style={[
                        styles.ownerPill,
                        {
                          backgroundColor: service.owner_id
                            ? theme.colors.success + "15"
                            : theme.colors.warning + "15",
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          service.owner_id
                            ? "person-circle"
                            : "person-circle-outline"
                        }
                        size={14}
                        color={
                          service.owner_id
                            ? theme.colors.success
                            : theme.colors.warning
                        }
                      />
                      <ThemedText
                        variant="small"
                        weight="semiBold"
                        style={[
                          styles.ownerPillText,
                          {
                            color: service.owner_id
                              ? theme.colors.success
                              : theme.colors.warning,
                          },
                        ]}
                      >
                        {service.owner_id
                          ? `Owner: ${getOwnerDisplayName(service)}`
                          : "No owner assigned"}
                      </ThemedText>
                    </View>
                  </View>

                  <View style={styles.serviceActions}>
                    {!service.is_visible && (
                      <View
                        style={[
                          styles.hiddenBadge,
                          { backgroundColor: theme.colors.warning },
                        ]}
                      >
                        <ThemedText
                          variant="small"
                          weight="semiBold"
                          color="inverse"
                          style={styles.hiddenText}
                        >
                          Hidden
                        </ThemedText>
                      </View>
                    )}
                    <SimplePressable
                      onPress={() => handleDelete(service)}
                      style={styles.deleteButton}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={20}
                        color={theme.colors.error}
                      />
                    </SimplePressable>
                  </View>
                </View>

                {/* Manage Items Section */}
                {service.has_items ? (
                  <SimplePressable
                    onPress={() =>
                      router.push(
                        `/admin/service-items?spotId=${service.id}&spotName=${encodeURIComponent(service.name)}`,
                      )
                    }
                    style={[
                      styles.manageItemsSection,
                      {
                        backgroundColor: theme.colors.surface,
                        borderTopColor: theme.colors.primary + "22",
                      },
                    ]}
                  >
                    <View style={styles.manageItemsContent}>
                      <View
                        style={[
                          styles.manageItemsIconWrap,
                          { backgroundColor: theme.colors.primary + "14" },
                        ]}
                      >
                        <Ionicons
                          name="cube-outline"
                          size={18}
                          color={theme.colors.primary}
                        />
                      </View>
                      <ThemedText
                        variant="subtitle"
                        weight="semiBold"
                        style={[
                          styles.manageItemsSectionText,
                          { color: theme.colors.primary },
                        ]}
                      >
                        Manage Items & Services
                      </ThemedText>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color={theme.colors.primary}
                    />
                  </SimplePressable>
                ) : null}
              </SimplePressable>
            </AnimatedCard>
          ))
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Add/Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={[
            styles.modalContainer,
            { backgroundColor: theme.colors.background },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
        >
          {/* Modal Header */}
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: theme.colors.surface,
                borderBottomColor: theme.colors.border,
                paddingTop: insets.top + 16,
              },
            ]}
          >
            <SimplePressable onPress={closeModal}>
              <Text style={{ color: theme.colors.primary, fontSize: 16 }}>
                Cancel
              </Text>
            </SimplePressable>
            <ThemedText variant="h3">
              {editingService ? "Edit Service" : "Add Service"}
            </ThemedText>
            <SimplePressable onPress={handleSave} disabled={isSaving}>
              {isSaving ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Text
                  style={{
                    color: theme.colors.primary,
                    fontSize: 16,
                    fontWeight: "600",
                  }}
                >
                  Save
                </Text>
              )}
            </SimplePressable>
          </View>

          {/* Modal Form */}
          <ScrollView
            style={styles.modalContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{
              paddingBottom: 120 + Math.max(insets.bottom, 0),
            }}
          >
            {/* Name */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Name *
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
                value={formData.name}
                onChangeText={(text) =>
                  setFormData({ ...formData, name: text })
                }
                placeholder="Service name"
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>

            {/* Category - Multi-select */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Categories * (Select one or more)
              </Text>
              <View style={styles.categoryChipsContainer}>
                {(
                  Object.keys(
                    SERVICE_CATEGORY_LABELS,
                  ) as CampusServiceCategory[]
                ).map((category) => {
                  const isSelected =
                    formData.service_categories.includes(category);
                  return (
                    <SimplePressable
                      key={category}
                      style={[
                        styles.categoryChipSelect,
                        {
                          backgroundColor: isSelected
                            ? theme.colors.primary
                            : theme.colors.surface,
                          borderColor: isSelected
                            ? theme.colors.primary
                            : theme.colors.border,
                        },
                      ]}
                      onPress={() => {
                        const newCategories = isSelected
                          ? formData.service_categories.filter(
                              (c) => c !== category,
                            )
                          : [...formData.service_categories, category];
                        setFormData({
                          ...formData,
                          service_categories: newCategories,
                        });
                      }}
                    >
                      <Ionicons
                        name={CATEGORY_ICONS[category]}
                        size={16}
                        color={
                          isSelected
                            ? theme.colors.textInverse
                            : theme.colors.primary
                        }
                      />
                      <ThemedText
                        variant="small"
                        weight="medium"
                        style={[
                          styles.categoryChipText,
                          {
                            color: isSelected
                              ? theme.colors.textInverse
                              : theme.colors.text,
                          },
                        ]}
                      >
                        {SERVICE_CATEGORY_LABELS[category]}
                      </ThemedText>
                      {isSelected ? (
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={theme.colors.textInverse}
                        />
                      ) : null}
                    </SimplePressable>
                  );
                })}
              </View>

              {/* Custom "Other" input */}
              {formData.service_categories.includes("other") && (
                <View style={{ marginTop: 12 }}>
                  <Text
                    style={[
                      styles.label,
                      { color: theme.colors.textSecondary, fontSize: 12 },
                    ]}
                  >
                    Specify &quot;Other&quot; category:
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
                    value={formData.custom_category}
                    onChangeText={(text) =>
                      setFormData({ ...formData, custom_category: text })
                    }
                    placeholder="e.g., Bookbinding, Photography"
                    placeholderTextColor={theme.colors.textSecondary}
                  />
                </View>
              )}
            </View>

            {/* Description */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Description
              </Text>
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
                numberOfLines={3}
              />
            </View>

            {/* Address */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Address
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
                value={formData.address}
                onChangeText={(text) =>
                  setFormData({ ...formData, address: text })
                }
                placeholder="Physical address"
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>

            {/* Location */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Location Coordinates *
              </Text>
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
              <View style={styles.coordRow}>
                <TextInput
                  style={[
                    styles.input,
                    styles.coordInput,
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
                  placeholder="Latitude"
                  placeholderTextColor={theme.colors.textSecondary}
                  keyboardType="numeric"
                />
                <TextInput
                  style={[
                    styles.input,
                    styles.coordInput,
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
                  placeholder="Longitude"
                  placeholderTextColor={theme.colors.textSecondary}
                  keyboardType="numeric"
                />
              </View>
            </View>

            {/* Phone */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Phone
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
                value={formData.phone}
                onChangeText={(text) =>
                  setFormData({ ...formData, phone: text })
                }
                placeholder="Contact number"
                placeholderTextColor={theme.colors.textSecondary}
                keyboardType="phone-pad"
              />
            </View>

            {/* Hours */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Operating Hours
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
                value={formData.hours}
                onChangeText={(text) =>
                  setFormData({ ...formData, hours: text })
                }
                placeholder="e.g., Mon-Fri 8AM-5PM"
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>

            {/* Image Section */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Service Image
              </Text>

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

              {/* Upload/URL Options */}
              <View style={styles.imageOptionsRow}>
                <SimplePressable
                  style={[
                    styles.imageOptionButton,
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
                        name="image"
                        size={18}
                        color={theme.colors.textInverse}
                      />
                      <ThemedText
                        variant="body"
                        weight="semiBold"
                        style={[
                          styles.imageOptionText,
                          { color: theme.colors.textInverse },
                        ]}
                      >
                        Upload Image
                      </ThemedText>
                    </>
                  )}
                </SimplePressable>
              </View>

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
                  if (text) setLocalImageUri(null); // Clear local image if URL is entered
                }}
                placeholder="https://..."
                placeholderTextColor={theme.colors.textSecondary}
                autoCapitalize="none"
                keyboardType="url"
              />
            </View>

            {/* Owner Assignment */}
            <View style={styles.formGroup}>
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
                  style={{ marginVertical: 8 }}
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
            </View>

            {/* Visibility Toggle */}
            <View style={styles.formGroup}>
              <View style={styles.toggleRow}>
                <View>
                  <Text style={[styles.label, { color: theme.colors.text }]}>
                    Visible to Users
                  </Text>
                  <Text
                    style={[
                      styles.toggleHint,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Show this service on the map
                  </Text>
                </View>
                <Switch
                  value={formData.is_visible}
                  onValueChange={(value) =>
                    setFormData({ ...formData, is_visible: value })
                  }
                  trackColor={{
                    false: theme.colors.border,
                    true: theme.colors.primary,
                  }}
                />
              </View>
            </View>

            {/* GCash Toggle */}
            <View style={styles.formGroup}>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: theme.colors.text }]}>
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

            {/* Items List Toggle */}
            <View style={styles.formGroup}>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: theme.colors.text }]}>
                    Enable Items/Services List
                  </Text>
                  <Text
                    style={[
                      styles.toggleHint,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Allow adding a list of items or services offered (e.g.,
                    printing prices, products)
                  </Text>
                </View>
                <Switch
                  value={formData.has_items}
                  onValueChange={(value) =>
                    setFormData({ ...formData, has_items: value })
                  }
                  trackColor={{
                    false: theme.colors.border,
                    true: theme.colors.primary,
                  }}
                />
              </View>
            </View>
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

              {availableUsers.map((userOption) => (
                <SimplePressable
                  key={userOption.id}
                  style={[
                    styles.ownerPickerItem,
                    {
                      borderBottomColor: theme.colors.border,
                      backgroundColor:
                        selectedUserId === userOption.id
                          ? theme.colors.primary + "15"
                          : "transparent",
                    },
                  ]}
                  onPress={() => {
                    setSelectedUserId(userOption.id);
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
                      {userOption.full_name || "No name"}
                    </Text>
                    <Text
                      style={[
                        styles.ownerPickerItemEmail,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {userOption.email || "No email"}
                    </Text>
                  </View>
                  {selectedUserId === userOption.id && (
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
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  headerContent: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    fontWeight: "700",
  },
  addButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: DesignTokens.spacing.base,
    paddingTop: DesignTokens.spacing.lg,
    paddingBottom: DesignTokens.spacing["3xl"],
    gap: DesignTokens.spacing.md,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 100,
  },
  emptyButton: {
    marginTop: 24,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyButtonText: {
    fontWeight: "600",
  },
  serviceCard: {
    borderRadius: DesignTokens.radius.md,
    marginBottom: DesignTokens.spacing.md,
    overflow: "hidden",
    minHeight: DesignTokens.density.comfyCardMinHeight,
  },
  serviceContent: {
    flexDirection: "row",
    padding: DesignTokens.spacing.md,
    alignItems: "center",
  },
  serviceImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },
  servicePlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  serviceInfo: {
    flex: 1,
    marginLeft: DesignTokens.spacing.md,
  },
  serviceName: {
    marginBottom: DesignTokens.spacing.xs,
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 4,
  },
  categoryText: {
    flex: 1,
  },
  serviceAddress: {
    marginBottom: 4,
  },
  serviceStats: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ownerPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ownerPillText: {
    flexShrink: 1,
  },
  statsText: {
    lineHeight: 16,
  },
  serviceActions: {
    alignItems: "flex-end",
    gap: 8,
  },
  hiddenBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  hiddenText: {
    fontSize: 10,
    fontWeight: "600",
  },
  manageItemsSection: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.md + 2,
    borderTopWidth: 1,
  },
  manageItemsContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  manageItemsIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  manageItemsSectionText: {
    letterSpacing: -0.1,
  },
  deleteButton: {
    padding: 8,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  modalContent: {
    flex: 1,
    padding: 16,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  locationButton: {
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
  textArea: {
    height: 80,
    textAlignVertical: "top",
  },
  coordRow: {
    flexDirection: "row",
    gap: 12,
  },
  coordInput: {
    flex: 1,
  },
  pickerButton: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  pickerText: {
    flex: 1,
    fontSize: 16,
  },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggleHint: {
    fontSize: 12,
    marginTop: 2,
  },
  categoryChipsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryChipSelect: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "500",
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  pickerModal: {
    width: "100%",
    borderRadius: 12,
    padding: 16,
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 16,
    textAlign: "center",
  },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 8,
    gap: 12,
  },
  pickerOptionText: {
    flex: 1,
    fontSize: 16,
  },
  imagePreviewContainer: {
    position: "relative",
    marginBottom: 12,
    borderRadius: 8,
    overflow: "hidden",
  },
  imagePreview: {
    width: "100%",
    height: 200,
    borderRadius: 8,
  },
  removeImageButton: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  imageOptionsRow: {
    marginBottom: 12,
  },
  imageOptionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  imageOptionText: {
    fontSize: 14,
    fontWeight: "600",
  },
  orText: {
    fontSize: 12,
    marginBottom: 8,
    textAlign: "center",
  },
  ownerSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
    paddingTop: 16,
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
    flex: 1,
    fontSize: 16,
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
});
