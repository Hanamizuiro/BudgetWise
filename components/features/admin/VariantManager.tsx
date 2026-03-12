import { useCustomAlert } from "@/components/ui/CustomAlert";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  addMenuItemVariant,
  deleteMenuItemVariant,
  MenuItemVariant,
  setDefaultVariant,
  updateMenuItemVariant,
} from "@/services/menuService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import React, { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

interface VariantManagerProps {
  menuItemId: string;
  variants: MenuItemVariant[];
  onVariantsChange: () => void;
}

export default function VariantManager({
  menuItemId,
  variants,
  onVariantsChange,
}: VariantManagerProps) {
  const { theme } = useTheme();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [localVariants, setLocalVariants] =
    useState<MenuItemVariant[]>(variants);
  const [isAdding, setIsAdding] = useState(false);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form state
  const [variantForm, setVariantForm] = useState({
    name: "",
    price: "",
    sizeValue: "",
    isDefault: false,
  });

  // Sync local variants when prop changes
  React.useEffect(() => {
    setLocalVariants(variants);
  }, [variants]);

  const resetForm = () => {
    setVariantForm({
      name: "",
      price: "",
      sizeValue: "",
      isDefault: false,
    });
  };

  const handleAddVariant = () => {
    setIsAdding(true);
    setEditingVariantId(null);
    resetForm();
  };

  const handleEditVariant = (variant: MenuItemVariant) => {
    setEditingVariantId(variant.id);
    setIsAdding(true);
    setVariantForm({
      name: variant.name,
      price: variant.price != null ? variant.price.toString() : "",
      sizeValue: variant.size_value || "",
      isDefault: variant.is_default,
    });
  };

  const handleSaveVariant = async () => {
    // Validation
    if (!variantForm.name.trim()) {
      showAlert({
        title: "Name Required",
        message:
          "Please enter a name for this variant (e.g., 'Small', 'Medium', 'Large').",
      });
      return;
    }

    const price = parseFloat(variantForm.price);
    if (isNaN(price) || price < 0) {
      showAlert({
        title: "Invalid Price",
        message: "Please enter a valid price of ₱0 or more.",
      });
      return;
    }

    setIsSaving(true);

    try {
      const normalizedSizeValue = variantForm.sizeValue.trim();

      if (editingVariantId) {
        // Update existing variant
        await updateMenuItemVariant(editingVariantId, {
          name: variantForm.name.trim(),
          price: price,
          size_value:
            normalizedSizeValue.length > 0 ? normalizedSizeValue : null,
        });

        if (variantForm.isDefault) {
          await setDefaultVariant(editingVariantId);
        }

        showAlert({
          title: "Variant Updated ✓",
          message: `Changes to "${variantForm.name}" have been saved.`,
        });
      } else {
        // Create new variant
        await addMenuItemVariant(menuItemId, {
          name: variantForm.name.trim(),
          price: price,
          size_value:
            normalizedSizeValue.length > 0 ? normalizedSizeValue : undefined,
          is_default: variantForm.isDefault,
          sort_order: localVariants.length,
        });
        showAlert({
          title: "Variant Added ✓",
          message: `"${variantForm.name}" has been added to the menu item.`,
        });
      }

      setIsAdding(false);
      setEditingVariantId(null);
      resetForm();
      onVariantsChange();
    } catch (error) {
      logger.error("[VariantManager] Error saving variant:", error);
      const resolveVariantErrorMessage = (err: unknown) => {
        const fallback =
          "Something went wrong while saving. Please check your connection and try again.";
        const raw = err instanceof Error ? err.message : "";
        const lowered = raw.toLowerCase();

        if (!raw) return fallback;
        if (
          lowered.includes("duplicate key value") ||
          lowered.includes("variant_name_unique") ||
          lowered.includes("variant name already exists")
        ) {
          return "A variant with the same name already exists for this item.";
        }
        if (
          lowered.includes("permission denied") ||
          lowered.includes("row-level security") ||
          lowered.includes("not allowed")
        ) {
          return "You do not have permission to update this variant.";
        }
        if (lowered.includes("network") || lowered.includes("fetch")) {
          return "Network issue detected while saving. Please try again.";
        }
        if (lowered.includes("maximum 10 variants")) {
          return "This item already has the maximum of 10 variants.";
        }

        return raw;
      };

      const message = resolveVariantErrorMessage(error);
      showAlert({
        title: "Couldn't Save Variant",
        message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteVariant = (variant: MenuItemVariant) => {
    showAlert({
      title: "Delete Variant?",
      message: `Are you sure you want to remove "${variant.name}"? This action cannot be undone.`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteMenuItemVariant(variant.id);
              showAlert({
                title: "Variant Removed",
                message: `"${variant.name}" has been removed from this item.`,
              });
              onVariantsChange();
            } catch (error) {
              logger.error("[VariantManager] Error deleting variant:", error);
              showAlert({
                title: "Couldn't Delete",
                message:
                  "Something went wrong while deleting the variant. Please try again.",
              });
            }
          },
        },
      ],
    });
  };

  const handleSetDefault = async (variant: MenuItemVariant) => {
    try {
      await setDefaultVariant(variant.id);
      showAlert({
        title: "Default Changed",
        message: `"${variant.name}" is now shown as the default option for customers.`,
      });
      onVariantsChange();
    } catch (error) {
      logger.error("[VariantManager] Error setting default variant:", error);
      showAlert({
        title: "Couldn't Change Default",
        message: "Something went wrong. Please try again.",
      });
    }
  };

  const renderVariantItem = ({ item }: { item: MenuItemVariant }) => {
    return (
      <View
        style={[
          styles.variantItem,
          {
            backgroundColor: theme.colors.background,
            borderColor: theme.colors.border,
          },
        ]}
      >
        {/* Variant Info */}
        <View style={styles.variantInfo}>
          <View style={styles.variantHeader}>
            <Text style={[styles.variantName, { color: theme.colors.text }]}>
              {item.name}
              {item.size_value ? (
                <Text
                  style={[
                    styles.sizeValue,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {" "}
                  ({item.size_value})
                </Text>
              ) : null}
            </Text>
            {item.is_default ? (
              <View
                style={[
                  styles.defaultBadge,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={styles.defaultBadgeText}>Default</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.variantPrice, { color: theme.colors.primary }]}>
            ₱{(item.price ?? 0).toFixed(2)}
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.variantActions}>
          {!item.is_default && (
            <SimplePressable
              style={styles.actionButton}
              onPress={() => handleSetDefault(item)}
            >
              <Ionicons
                name="star-outline"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          )}
          <SimplePressable
            style={styles.actionButton}
            onPress={() => handleEditVariant(item)}
          >
            <Ionicons
              name="create-outline"
              size={20}
              color={theme.colors.primary}
            />
          </SimplePressable>
          <SimplePressable
            style={styles.actionButton}
            onPress={() => handleDeleteVariant(item)}
          >
            <Ionicons
              name="trash-outline"
              size={20}
              color={theme.colors.error}
            />
          </SimplePressable>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {AlertComponent}

      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Size Variants
        </Text>
        <SimplePressable
          style={[styles.addButton, { backgroundColor: theme.colors.primary }]}
          onPress={handleAddVariant}
        >
          <Ionicons name="add" size={16} color="#FFF" />
          <Text style={styles.addButtonText}>Add Variant</Text>
        </SimplePressable>
      </View>

      {/* Variants List */}
      {localVariants.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons
            name="resize-outline"
            size={48}
            color={theme.colors.border}
          />
          <Text
            style={[styles.emptyText, { color: theme.colors.textSecondary }]}
          >
            No variants yet
          </Text>
          <Text
            style={[styles.emptySubtext, { color: theme.colors.textSecondary }]}
          >
            Add different sizes or variants for this item
          </Text>
        </View>
      ) : (
        <FlashList
          data={localVariants}
          renderItem={renderVariantItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          {...FLASHLIST_CONFIG}
        />
      )}

      {/* Add/Edit Form */}
      {isAdding ? (
        <View
          style={[
            styles.formContainer,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.formHeader}>
            <Text style={[styles.formTitle, { color: theme.colors.text }]}>
              {editingVariantId ? "Edit Variant" : "Add New Variant"}
            </Text>
            <SimplePressable
              onPress={() => {
                setIsAdding(false);
                setEditingVariantId(null);
                resetForm();
              }}
            >
              <Ionicons
                name="close"
                size={24}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          </View>

          {/* Variant Name */}
          <Text style={[styles.label, { color: theme.colors.text }]}>
            Name *
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.background,
                color: theme.colors.text,
                borderColor: theme.colors.border,
              },
            ]}
            value={variantForm.name}
            onChangeText={(text) =>
              setVariantForm({ ...variantForm, name: text })
            }
            placeholder="e.g., Small, Regular, Large"
            placeholderTextColor={theme.colors.textSecondary}
          />

          {/* Price */}
          <Text style={[styles.label, { color: theme.colors.text }]}>
            Price (₱) *
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.background,
                color: theme.colors.text,
                borderColor: theme.colors.border,
              },
            ]}
            value={variantForm.price}
            onChangeText={(text) =>
              setVariantForm({ ...variantForm, price: text })
            }
            placeholder="0.00"
            placeholderTextColor={theme.colors.textSecondary}
            keyboardType="decimal-pad"
          />

          {/* Size Value (Optional) */}
          <Text style={[styles.label, { color: theme.colors.text }]}>
            Size (optional)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.background,
                color: theme.colors.text,
                borderColor: theme.colors.border,
              },
            ]}
            value={variantForm.sizeValue}
            onChangeText={(text) =>
              setVariantForm({ ...variantForm, sizeValue: text })
            }
            placeholder="e.g., 75ml, 8oz, 500g"
            placeholderTextColor={theme.colors.textSecondary}
          />

          {/* Default Checkbox */}
          <SimplePressable
            style={styles.checkboxRow}
            onPress={() =>
              setVariantForm({
                ...variantForm,
                isDefault: !variantForm.isDefault,
              })
            }
          >
            <View
              style={[styles.checkbox, { borderColor: theme.colors.border }]}
            >
              {variantForm.isDefault ? (
                <Ionicons
                  name="checkmark"
                  size={18}
                  color={theme.colors.primary}
                />
              ) : null}
            </View>
            <Text style={[styles.checkboxLabel, { color: theme.colors.text }]}>
              Set as default variant
            </Text>
          </SimplePressable>

          {/* Save Button */}
          <SimplePressable
            style={[
              styles.saveButton,
              { backgroundColor: theme.colors.primary },
              isSaving && styles.saveButtonDisabled,
            ]}
            onPress={handleSaveVariant}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={styles.saveButtonText}>
                {editingVariantId ? "Update Variant" : "Add Variant"}
              </Text>
            )}
          </SimplePressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  addButtonText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "600",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "600",
    marginTop: 12,
  },
  emptySubtext: {
    fontSize: 14,
    marginTop: 4,
    textAlign: "center",
  },
  listContainer: {
    minHeight: 100,
  },
  variantItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
    gap: 12,
  },
  variantInfo: {
    flex: 1,
  },
  variantHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
    gap: 8,
  },
  variantName: {
    fontSize: 15,
    fontWeight: "600",
  },
  sizeValue: {
    fontSize: 14,
    fontWeight: "normal",
  },
  variantPrice: {
    fontSize: 16,
    fontWeight: "bold",
  },
  defaultBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  defaultBadgeText: {
    color: "#FFF",
    fontSize: 11,
    fontWeight: "bold",
  },
  variantActions: {
    flexDirection: "row",
    gap: 4,
  },
  actionButton: {
    padding: 8,
  },
  formContainer: {
    marginTop: 16,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  formHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  formTitle: {
    fontSize: 16,
    fontWeight: "bold",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
    gap: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxLabel: {
    fontSize: 15,
  },
  saveButton: {
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "bold",
  },
});
