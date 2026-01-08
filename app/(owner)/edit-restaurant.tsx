import { LocationPickerButton } from "@/components/features/submission/LocationPickerButton";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import {
  DiningSpot,
  getOwnedRestaurants,
  updateDiningSpot,
} from "@/services/restaurantService";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function EditRestaurantScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [restaurant, setRestaurant] = useState<DiningSpot | null>(null);

  // Form state matching admin structure
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    address: "",
    food_category: "",
    phone: "",
    website: "",
    image_url: "",
    latitude: "",
    longitude: "",
  });

  const loadRestaurant = useCallback(async () => {
    if (!user) return;

    try {
      const restaurants = await getOwnedRestaurants(true);
      if (restaurants.length > 0) {
        const resto = restaurants[0];
        setRestaurant(resto);
        setFormData({
          name: resto.name || "",
          description: resto.description || "",
          address: resto.address || "",
          food_category: resto.food_category || "",
          phone: resto.phone || "",
          website: resto.website || "",
          image_url: resto.image_url || "",
          latitude: resto.latitude?.toString() || "",
          longitude: resto.longitude?.toString() || "",
        });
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
  }, [user, router, showAlert]);

  useEffect(() => {
    loadRestaurant();
  }, [loadRestaurant]);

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

    setIsSaving(true);

    try {
      const lat = formData.latitude ? parseFloat(formData.latitude) : undefined;
      const lng = formData.longitude
        ? parseFloat(formData.longitude)
        : undefined;

      const result = await updateDiningSpot(restaurant.id, {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        address: formData.address.trim() || null,
        food_category: formData.food_category.trim() || null,
        phone: formData.phone.trim() || null,
        website: formData.website.trim() || null,
        image_url: formData.image_url.trim() || null,
        ...(lat && !isNaN(lat) ? { latitude: lat } : {}),
        ...(lng && !isNaN(lng) ? { longitude: lng } : {}),
      });

      if (result.success) {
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
          <ThemedText variant="title">Edit Restaurant</ThemedText>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="close" size={28} color={theme.colors.text} />
          </TouchableOpacity>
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
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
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
        <ThemedText variant="title">Edit Restaurant</ThemedText>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="close" size={28} color={theme.colors.text} />
        </TouchableOpacity>
      </View>

      {/* Form - matching admin structure */}
      <ScrollView
        style={styles.formScroll}
        contentContainerStyle={styles.formContent}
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
          placeholder="Brief description"
          placeholderTextColor={theme.colors.textSecondary}
          multiline
          numberOfLines={4}
        />

        <ThemedText variant="subtitle" style={styles.formLabel}>
          Address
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
          placeholder="Full address"
          placeholderTextColor={theme.colors.textSecondary}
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
          placeholder="Filipino, Fast Food, etc."
          placeholderTextColor={theme.colors.textSecondary}
        />
        <Text
          style={[styles.formHelperText, { color: theme.colors.textSecondary }]}
        >
          Separate multiple categories with commas (e.g., "Coffee, Snacks,
          Desserts")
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
          onChangeText={(text) => setFormData({ ...formData, website: text })}
          placeholder="https://example.com"
          placeholderTextColor={theme.colors.textSecondary}
          keyboardType="url"
          autoCapitalize="none"
        />

        <ThemedText variant="subtitle" style={styles.formLabel}>
          Image URL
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
          value={formData.image_url}
          onChangeText={(text) => setFormData({ ...formData, image_url: text })}
          placeholder="https://example.com/image.jpg"
          placeholderTextColor={theme.colors.textSecondary}
          keyboardType="url"
          autoCapitalize="none"
        />

        <ThemedText variant="subtitle" style={styles.formLabel}>
          Location Coordinates
        </ThemedText>
        <LocationPickerButton
          onLocationPicked={(lat, lng) =>
            setFormData({ ...formData, latitude: lat, longitude: lng })
          }
          currentLatitude={formData.latitude}
          currentLongitude={formData.longitude}
        />

        {/* Manual coordinate inputs */}
        <View style={styles.coordRow}>
          <View style={styles.coordInput}>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.coordLabel}
            >
              Latitude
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
              placeholder="e.g., 14.7568"
              placeholderTextColor={theme.colors.textSecondary}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={styles.coordInput}>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.coordLabel}
            >
              Longitude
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
              placeholder="e.g., 121.0583"
              placeholderTextColor={theme.colors.textSecondary}
              keyboardType="decimal-pad"
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
          onPress={handleSave}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Text style={styles.saveButtonText}>Update Restaurant</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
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
    padding: 20,
    paddingBottom: 40,
  },
  formLabel: {
    marginBottom: 8,
    marginTop: 16,
  },
  formHelperText: {
    fontSize: 12,
    marginTop: 4,
    fontStyle: "italic",
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  textArea: {
    height: 100,
    textAlignVertical: "top",
  },
  coordRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  coordInput: {
    flex: 1,
  },
  coordLabel: {
    marginBottom: 4,
  },
  saveButton: {
    marginTop: 32,
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  saveButtonText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "bold",
  },
});
