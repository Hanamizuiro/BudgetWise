import { LocationPickerButton } from "@/components/features/submission/LocationPickerButton";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { Theme } from "@/constants/theme.config";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  DiningSpot,
  getDiningSpotById,
  getOwnedRestaurants,
  updateDiningSpot,
} from "@/services/restaurantService";
import { updateDiningSpotPriceRange } from "@/services/menuService";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { compressImage } from "@/utils/imageCompression";
import { logger } from "@/utils/logger";
import {
  getValidImageUrl,
  normalizePhilippinePhone,
  validateBusinessHours,
} from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

export default function EditRestaurantScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [restaurant, setRestaurant] = useState<DiningSpot | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [localImageUri, setLocalImageUri] = useState<string | null>(null);
  const shouldRecomputePriceRangeRef = useRef(false);

  // Form state matching submit-spot structure
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    address: "",
    food_category: "",
    phone: "",
    website: "",
    hours: "",
    image_url: "",
    latitude: "",
    longitude: "",
    accepts_gcash: false,
  });

  const applyRestaurantToForm = useCallback((resto: DiningSpot) => {
    setRestaurant(resto);
    setFormData({
      name: resto.name || "",
      description: resto.description || "",
      address: resto.address || "",
      food_category: resto.food_category || "",
      phone: resto.phone || "",
      website: resto.website || "",
      hours: resto.hours || "",
      image_url: getValidImageUrl(resto.image_url) || "",
      latitude: resto.latitude?.toString() || "",
      longitude: resto.longitude?.toString() || "",
      accepts_gcash: resto.accepts_gcash ?? false,
    });
  }, []);

  const loadRestaurant = useCallback(async () => {
    if (!user) return;

    try {
      const restaurants = await getOwnedRestaurants(true, true, {
        forceRefresh: true,
      });
      if (restaurants.length > 0) {
        const resto = restaurants[0];
        applyRestaurantToForm(resto);

        if (
          resto.id &&
          (resto.min_price === null ||
            resto.min_price === undefined ||
            resto.max_price === null ||
            resto.max_price === undefined)
        ) {
          await updateDiningSpotPriceRange(resto.id);
        }
      }
    } catch (error) {
      logger.error("[EditRestaurant] Error loading restaurant:", error);
      showAlert({
        title: "Error",
        message: "Failed to load restaurant information",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
    } finally {
      setIsLoading(false);
    }
  }, [applyRestaurantToForm, user, router, showAlert]);

  const refreshRestaurantFromRealtime = useCallback(async () => {
    if (!restaurant?.id) return;
    try {
      if (shouldRecomputePriceRangeRef.current) {
        shouldRecomputePriceRangeRef.current = false;
        await updateDiningSpotPriceRange(restaurant.id);
      }

      const latest = await getDiningSpotById(restaurant.id);
      if (!latest) return;
      applyRestaurantToForm(latest);
    } catch (error) {
      logger.error("[EditRestaurant] Realtime refresh failed:", error);
    }
  }, [applyRestaurantToForm, restaurant?.id]);

  const restaurantRealtimeSubscriptions = useMemo(() => {
    if (!restaurant?.id) return [];
    return [
      {
        table: "dining_spots",
        channelName: "owner_edit_dining_spot_changes",
        filter: `id=eq.${restaurant.id}`,
      },
      {
        table: "menu_items",
        channelName: "owner_edit_menu_items_changes",
        filter: `dining_spot_id=eq.${restaurant.id}`,
      },
    ];
  }, [restaurant?.id]);

  useEffect(() => {
    loadRestaurant();
  }, [loadRestaurant]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: restaurantRealtimeSubscriptions,
    onEvent: (payload) => {
      if (payload.table === "menu_items") {
        shouldRecomputePriceRangeRef.current = true;
      }
    },
    onRefresh: refreshRestaurantFromRealtime,
    enabled: restaurantRealtimeSubscriptions.length > 0,
    debounceMs: 250,
    reconcileIntervalMs: 12000,
  });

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
          logger.error("[EditRestaurant] Error compressing image:", error);
          setLocalImageUri(result.assets[0].uri);
        } finally {
          setIsUploadingImage(false);
        }
      }
    } catch (error) {
      logger.error("[EditRestaurant] Error picking image:", error);
      setIsUploadingImage(false);
      showToast({
        message: "Couldn't load that image. Please try another one.",
        type: "error",
      });
    }
  };

  const uploadImageToStorage = async (
    restaurantId: string,
  ): Promise<string | null> => {
    if (!localImageUri) return getValidImageUrl(formData.image_url) || null;

    const response = await fetch(localImageUri);
    const blob = await response.blob();
    const arrayBuffer = await new Response(blob).arrayBuffer();

    const fileName = `restaurants/${restaurantId}/${Date.now()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from("restaurant-images")
      .upload(fileName, arrayBuffer, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (uploadError) {
      logger.error("[EditRestaurant] Upload error:", uploadError);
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
    if (!restaurant) return;

    if (!formData.name.trim()) {
      showAlert({
        title: "Validation Error",
        message: "Restaurant name is required",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    if (!formData.address.trim()) {
      showAlert({
        title: "Validation Error",
        message: "Address is required",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    if (formData.phone.trim() && !normalizePhilippinePhone(formData.phone)) {
      showAlert({
        title: "Validation Error",
        message: "Please enter a valid Philippine phone number.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    if (formData.hours.trim() && !validateBusinessHours(formData.hours)) {
      showAlert({
        title: "Validation Error",
        message:
          "Please enter valid operating hours (e.g., Mon-Sat 7:00 AM-8:00 PM, Sun Closed).",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    if (!formData.latitude || !formData.longitude) {
      showAlert({
        title: "Validation Error",
        message:
          "Location coordinates are required. Use the map picker or enter manually.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);

    if (isNaN(lat) || isNaN(lng)) {
      showAlert({
        title: "Invalid Location",
        message: "Please enter valid latitude and longitude values",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setIsSaving(true);

    try {
      const manualImageUrl = getValidImageUrl(formData.image_url.trim());

      // Upload image if a local image was selected
      let imageUrl = manualImageUrl;
      if (localImageUri) {
        try {
          imageUrl = await uploadImageToStorage(restaurant.id);
        } catch (uploadError) {
          logger.error("[EditRestaurant] Upload failed:", uploadError);
          showAlert({
            title: "Image Upload Failed",
            message:
              "Could not upload the image. Please check your connection and try again.",
            buttons: [{ text: "OK" }],
          });
          return;
        }
      }

      const result = await updateDiningSpot(restaurant.id, {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        address: formData.address.trim(),
        food_category: formData.food_category.trim() || null,
        phone: formData.phone.trim() || null,
        website: formData.website.trim() || null,
        hours: formData.hours.trim() || null,
        image_url: imageUrl,
        accepts_gcash: formData.accepts_gcash,
        latitude: lat,
        longitude: lng,
      });

      if (result.success) {
        setLocalImageUri(null); // Clear local image on success
        setFormData((prev) => ({
          ...prev,
          image_url: imageUrl || "",
        }));
        showAlert({
          title: "Success",
          message: "Restaurant information updated successfully",
          buttons: [{ text: "OK", onPress: () => router.back() }],
        });
      } else {
        showAlert({
          title: "Error",
          message: result.error || "Failed to update restaurant",
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      logger.error("[EditRestaurant] Error saving:", error);
      showAlert({
        title: "Error",
        message: "An unexpected error occurred",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      </View>
    );
  }

  if (!restaurant) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.border,
            },
          ]}
        >
          <ThemedText variant="title">Edit Information</ThemedText>
          <SimplePressable onPress={() => router.back()}>
            <Ionicons name="close" size={28} color={theme.colors.text} />
          </SimplePressable>
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons
            name="restaurant-outline"
            size={64}
            color={theme.colors.textSecondary}
          />
          <ThemedText variant="body" color="secondary" style={styles.emptyText}>
            No restaurant found
          </ThemedText>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {AlertComponent}

      {/* Header - matching admin style */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <ThemedText variant="title">Edit Information</ThemedText>
        <SimplePressable onPress={() => router.back()}>
          <Ionicons name="close" size={28} color={theme.colors.text} />
        </SimplePressable>
      </View>
      <View
        style={[
          styles.headerSubtleDivider,
          { backgroundColor: theme.colors.backgroundSecondary },
        ]}
      />

      {/* Form - matching submit-spot structure */}
      <ScrollView
        style={styles.formScroll}
        contentContainerStyle={styles.formContent}
      >
        {/* Basic Information Section */}
        <View style={styles.formSection}>
          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIcon,
                { backgroundColor: theme.colors.successBackground },
              ]}
            >
              <Ionicons
                name="storefront"
                size={18}
                color={theme.colors.success}
              />
            </View>
            <ThemedText variant="body" weight="bold">
              Basic Information
            </ThemedText>
          </View>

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
            placeholder="Restaurant name"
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
            placeholder="Tell students about your food..."
            placeholderTextColor={theme.colors.textSecondary}
            multiline
            numberOfLines={4}
          />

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
            placeholder="e.g., Filipino, Chinese, Japanese, Street Food"
            placeholderTextColor={theme.colors.textSecondary}
          />
          <Text
            style={[
              styles.formHelperText,
              { color: theme.colors.textSecondary },
            ]}
          >
            Separate multiple categories with commas
          </Text>
        </View>

        {/* Location Section */}
        <View style={styles.formSection}>
          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIcon,
                { backgroundColor: theme.colors.infoBackground },
              ]}
            >
              <Ionicons name="location" size={18} color={theme.colors.info} />
            </View>
            <ThemedText variant="body" weight="bold">
              Location
            </ThemedText>
          </View>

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
            onChangeText={(text) => setFormData({ ...formData, address: text })}
            placeholder="Complete address of your store"
            placeholderTextColor={theme.colors.textSecondary}
          />

          <View style={styles.coordRow}>
            <View style={styles.coordInput}>
              <ThemedText variant="subtitle" style={styles.formLabel}>
                Latitude *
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
                value={formData.latitude}
                onChangeText={(text) =>
                  setFormData({ ...formData, latitude: text })
                }
                placeholder="14.8578"
                placeholderTextColor={theme.colors.textSecondary}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.coordInput}>
              <ThemedText variant="subtitle" style={styles.formLabel}>
                Longitude *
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
                value={formData.longitude}
                onChangeText={(text) =>
                  setFormData({ ...formData, longitude: text })
                }
                placeholder="120.8136"
                placeholderTextColor={theme.colors.textSecondary}
                keyboardType="decimal-pad"
              />
            </View>
          </View>

          <LocationPickerButton
            onLocationPicked={(lat, lng) =>
              setFormData({ ...formData, latitude: lat, longitude: lng })
            }
            currentLatitude={formData.latitude}
            currentLongitude={formData.longitude}
          />
        </View>

        {/* Contact & Hours Section */}
        <View style={styles.formSection}>
          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIcon,
                { backgroundColor: theme.colors.warningBackground },
              ]}
            >
              <Ionicons name="call" size={18} color={theme.colors.warning} />
            </View>
            <ThemedText variant="body" weight="bold">
              Contact & Hours
            </ThemedText>
          </View>

          <ThemedText variant="subtitle" style={styles.formLabel}>
            Phone Number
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
            placeholder="e.g., 0917-123-4567"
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
            onChangeText={(text) => setFormData({ ...formData, website: text })}
            placeholder="https://yourstore.com"
            placeholderTextColor={theme.colors.textSecondary}
            keyboardType="url"
            autoCapitalize="none"
          />

          <ThemedText variant="subtitle" style={styles.formLabel}>
            Operating Hours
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
            value={formData.hours}
            onChangeText={(text) => setFormData({ ...formData, hours: text })}
            placeholder="e.g., Mon-Sat 7AM-8PM, Sun Closed"
            placeholderTextColor={theme.colors.textSecondary}
          />

          <View
            style={[
              styles.toggleRow,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <View>
              <ThemedText variant="body" weight="bold">
                Accepts GCash
              </ThemedText>
              <ThemedText
                variant="caption"
                style={{ marginTop: 4, color: theme.colors.textSecondary }}
              >
                Show GCash payment badge
              </ThemedText>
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

        {/* Store Image Section */}
        <View style={styles.formSection}>
          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIcon,
                { backgroundColor: theme.colors.purpleBackground },
              ]}
            >
              <Ionicons name="image" size={18} color={theme.colors.purple} />
            </View>
            <ThemedText variant="body" weight="bold">
              Store Image
            </ThemedText>
          </View>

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
                  name="close"
                  size={16}
                  color={theme.colors.textInverse}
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
                <Text style={styles.uploadButtonText}>
                  {localImageUri || formData.image_url
                    ? "Change Image"
                    : "Upload Image"}
                </Text>
              </>
            )}
          </SimplePressable>

          {/* Or enter URL */}
          <Text style={[styles.orText, { color: theme.colors.textSecondary }]}>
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
            autoCapitalize="none"
          />
          <ThemedText
            variant="small"
            color="secondary"
            style={{ textAlign: "center", marginTop: 8 }}
          >
            Add a photo of your store to attract more customers
          </ThemedText>
        </View>

        <SimplePressable
          style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
          onPress={handleSave}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={theme.colors.textInverse} />
          ) : (
            <Text style={styles.saveButtonText}>Update </Text>
          )}
        </SimplePressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: 60,
      paddingBottom: 14,
      borderBottomWidth: 1,
    },
    headerSubtleDivider: {
      height: 8,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 32,
    },
    emptyText: {
      marginTop: 16,
      textAlign: "center",
    },
    formScroll: {
      flex: 1,
    },
    formContent: {
      paddingHorizontal: 16,
      paddingTop: 18,
      paddingBottom: 48,
    },
    formSection: {
      marginBottom: 14,
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      ...theme.shadows.sm,
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 10,
    },
    sectionIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    formLabel: {
      marginBottom: 6,
      marginTop: 10,
    },
    formHelperText: {
      fontSize: 12,
      marginTop: 6,
      fontStyle: "italic",
    },
    input: {
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
    },
    textArea: {
      height: 108,
      textAlignVertical: "top",
    },
    coordRow: {
      flexDirection: "row",
      gap: 10,
      marginTop: 6,
    },
    coordInput: {
      flex: 1,
    },
    coordLabel: {
      marginBottom: 4,
    },
    saveButton: {
      marginTop: 16,
      paddingVertical: 15,
      borderRadius: 14,
      alignItems: "center",
      ...theme.shadows.md,
    },
    saveButtonText: {
      color: theme.colors.textInverse,
      fontSize: 16,
      fontWeight: "700",
    },
    imagePreviewContainer: {
      position: "relative",
      marginBottom: 12,
      borderRadius: 12,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: theme.colors.border,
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
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: `${theme.colors.error}E6`,
      borderWidth: 1,
      borderColor: `${theme.colors.surface}CC`,
    },
    uploadButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 12,
      gap: 8,
      marginBottom: 12,
      ...theme.shadows.sm,
    },
    uploadButtonText: {
      color: theme.colors.textInverse,
      fontSize: 14,
      fontWeight: "600",
    },
    orText: {
      fontSize: 12,
      marginBottom: 8,
      textAlign: "center",
    },
    toggleRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 12,
      marginBottom: 8,
      marginTop: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
  });
