import EmptyStateView from "@/components/common/EmptyState";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { AnimatedCard } from "@/components/ui/motion";
import { DesignTokens } from "@/constants/designTokens";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { PageHeader } from "@/components/ui/PageHeader";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  createServiceItem,
  deleteServiceItem,
  getServiceItems,
  ServiceItem,
  updateServiceItem,
} from "@/services/adminService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Section {
  name: string;
  items: ServiceItem[];
}

interface ItemFormData {
  name: string;
  description: string;
  price: string;
  is_available: boolean;
}

interface SectionFormData {
  name: string;
}

const INITIAL_ITEM_FORM: ItemFormData = {
  name: "",
  description: "",
  price: "",
  is_available: true,
};

const INITIAL_SECTION_FORM: SectionFormData = {
  name: "",
};

export default function ServiceItemsScreen() {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const isCompact = width <= DesignTokens.density.compactWidth;
  const insets = useSafeAreaInsets();
  const { showAlert, AlertComponent } = useCustomAlert();
  const params = useLocalSearchParams<{ spotId: string; spotName: string }>();
  const spotId = params.spotId;
  const spotName = decodeURIComponent(params.spotName || "Service");

  const [items, setItems] = useState<ServiceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Section modal state
  const [sectionModalVisible, setSectionModalVisible] = useState(false);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [sectionForm, setSectionForm] =
    useState<SectionFormData>(INITIAL_SECTION_FORM);

  // Item modal state
  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<ServiceItem | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormData>(INITIAL_ITEM_FORM);

  const [isSaving, setIsSaving] = useState(false);
  const styles = React.useMemo(() => createStyles(isCompact), [isCompact]);

  const fetchItems = useCallback(async () => {
    if (!spotId) return;
    setIsLoading(true);
    try {
      const data = await getServiceItems(spotId);
      setItems(data);
    } catch (error) {
      logger.error("[ServiceItems] Error fetching items:", error);
      showAlert({
        title: "Error",
        message: "Failed to load items",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
    }
  }, [showAlert, spotId]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useFocusEffect(
    useCallback(() => {
      fetchItems();
    }, [fetchItems]),
  );

  useRealtimeRefresh({
    tables: ["service_items"],
    enabled: !!spotId,
    onRefresh: () => {
      logger.log("[ServiceItems] Real-time event detected, reloading items...");
      fetchItems();
    },
  });

  // Group items by section (category)
  const sections: Section[] = React.useMemo(() => {
    const grouped = items.reduce(
      (acc, item) => {
        const sectionName = item.category || "Uncategorized";
        if (!acc[sectionName]) {
          acc[sectionName] = [];
        }
        acc[sectionName].push(item);
        return acc;
      },
      {} as Record<string, ServiceItem[]>,
    );

    return Object.entries(grouped)
      .sort(([a], [b]) => {
        if (a === "Uncategorized") return 1;
        if (b === "Uncategorized") return -1;
        return a.localeCompare(b);
      })
      .map(([name, sectionItems]) => ({ name, items: sectionItems }));
  }, [items]);

  // Section handlers
  const openAddSectionModal = () => {
    setEditingSection(null);
    setSectionForm(INITIAL_SECTION_FORM);
    setSectionModalVisible(true);
  };

  const openEditSectionModal = (sectionName: string) => {
    setEditingSection(sectionName);
    setSectionForm({ name: sectionName });
    setSectionModalVisible(true);
  };

  const closeSectionModal = () => {
    setSectionModalVisible(false);
    setEditingSection(null);
    setSectionForm(INITIAL_SECTION_FORM);
  };

  const handleSaveSection = async () => {
    if (!sectionForm.name.trim()) {
      showAlert({
        title: "Error",
        message: "Section name is required",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    if (editingSection) {
      // Rename section - update all items in this section
      setIsSaving(true);
      try {
        const itemsInSection = items.filter(
          (i) => i.category === editingSection,
        );
        for (const item of itemsInSection) {
          const result = await updateServiceItem(item.id, {
            category: sectionForm.name.trim(),
          });
          if (result.queued) {
            showAlert({
              title: "Saved Offline",
              message: result.message || "Changes will sync once online.",
              buttons: [{ text: "OK" }],
            });
            break;
          }
        }
        closeSectionModal();
        fetchItems();
      } catch (error) {
        logger.error("[ServiceItems] Error renaming section:", error);
        showAlert({
          title: "Error",
          message: "Failed to rename section",
          buttons: [{ text: "OK" }],
        });
      } finally {
        setIsSaving(false);
      }
    } else {
      // Just close - the section will be created when an item is added to it
      closeSectionModal();
      // Open item modal with this section selected
      setSelectedSection(sectionForm.name.trim());
      setEditingItem(null);
      setItemForm(INITIAL_ITEM_FORM);
      setItemModalVisible(true);
    }
  };

  const handleDeleteSection = (sectionName: string) => {
    const itemsInSection = items.filter((i) => i.category === sectionName);
    showAlert({
      title: "Delete Section",
      message: `Are you sure you want to delete "${sectionName}" and all ${itemsInSection.length} item(s) in it?`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              for (const item of itemsInSection) {
                const result = await deleteServiceItem(item.id);
                if (result.queued) {
                  showAlert({
                    title: "Saved Offline",
                    message: result.message || "Changes will sync once online.",
                    buttons: [{ text: "OK" }],
                  });
                  break;
                }
              }
              fetchItems();
            } catch (error) {
              logger.error("[ServiceItems] Error deleting section:", error);
              showAlert({
                title: "Error",
                message: "Failed to delete section",
                buttons: [{ text: "OK" }],
              });
            }
          },
        },
      ],
    });
  };

  // Item handlers
  const openAddItemModal = (sectionName: string) => {
    setSelectedSection(sectionName);
    setEditingItem(null);
    setItemForm(INITIAL_ITEM_FORM);
    setItemModalVisible(true);
  };

  const openEditItemModal = (item: ServiceItem) => {
    setSelectedSection(item.category || "Uncategorized");
    setEditingItem(item);
    setItemForm({
      name: item.name,
      description: item.description || "",
      price: item.price?.toString() || "",
      is_available: item.is_available,
    });
    setItemModalVisible(true);
  };

  const closeItemModal = () => {
    setItemModalVisible(false);
    setEditingItem(null);
    setSelectedSection(null);
    setItemForm(INITIAL_ITEM_FORM);
  };

  const handleSaveItem = async () => {
    if (!itemForm.name.trim()) {
      showAlert({
        title: "Error",
        message: "Item name is required",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setIsSaving(true);
    try {
      const itemData = {
        campus_service_id: spotId!,
        name: itemForm.name.trim(),
        description: itemForm.description.trim() || null,
        price: itemForm.price ? parseFloat(itemForm.price) : null,
        category: selectedSection || null,
        is_available: itemForm.is_available,
        sort_order: editingItem?.sort_order || items.length,
      };

      if (editingItem) {
        const result = await updateServiceItem(editingItem.id, itemData);
        if (result.queued) {
          showAlert({
            title: "Saved Offline",
            message: result.message || "Changes will sync once online.",
            buttons: [{ text: "OK" }],
          });
        }
      } else {
        const result = await createServiceItem(itemData);
        if (result.queued) {
          showAlert({
            title: "Saved Offline",
            message: result.message || "Changes will sync once online.",
            buttons: [{ text: "OK" }],
          });
        }
      }

      closeItemModal();
      fetchItems();
    } catch (error) {
      logger.error("[ServiceItems] Error saving item:", error);
      showAlert({
        title: "Error",
        message: "Failed to save item",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteItem = (item: ServiceItem) => {
    showAlert({
      title: "Delete Item",
      message: `Are you sure you want to delete "${item.name}"?`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const result = await deleteServiceItem(item.id);
              if (result.queued) {
                showAlert({
                  title: "Saved Offline",
                  message: result.message || "Changes will sync once online.",
                  buttons: [{ text: "OK" }],
                });
              }
              fetchItems();
            } catch (error) {
              logger.error("[ServiceItems] Error deleting item:", error);
              showAlert({
                title: "Error",
                message: "Failed to delete item",
                buttons: [{ text: "OK" }],
              });
            }
          },
        },
      ],
    });
  };

  const toggleAvailability = async (item: ServiceItem) => {
    try {
      const result = await updateServiceItem(item.id, {
        is_available: !item.is_available,
      });
      if (result.queued) {
        showAlert({
          title: "Saved Offline",
          message: result.message || "Changes will sync once online.",
          buttons: [{ text: "OK" }],
        });
      }
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, is_available: !i.is_available } : i,
        ),
      );
    } catch (error) {
      logger.error("[ServiceItems] Error toggling availability:", error);
      showAlert({
        title: "Error",
        message: "Failed to update availability",
        buttons: [{ text: "OK" }],
      });
    }
  };

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      {AlertComponent}
      <Stack.Screen
        options={{
          title: "Manage Items",
          headerBackTitle: "Back",
        }}
      />

      <PageHeader
        title={spotName}
        subtitle={`${sections.length} section${sections.length !== 1 ? "s" : ""} • ${items.length} item${items.length !== 1 ? "s" : ""}`}
        align="center"
        rightElement={
          <SimplePressable
            style={[
              styles.addSectionButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={openAddSectionModal}
          >
            <Ionicons name="add" size={18} color={theme.colors.textInverse} />
            <ThemedText
              variant="caption"
              weight="semiBold"
              style={[
                styles.addSectionText,
                { color: theme.colors.textInverse },
              ]}
            >
              Section
            </ThemedText>
          </SimplePressable>
        }
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />

      {isLoading ? (
        <AdminListSkeleton />
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
        >
          {sections.length === 0 ? (
            <EmptyStateView
              variant="empty"
              icon="folder-open-outline"
              title="No sections yet"
              description='Tap "Section" to create your first section.'
              compact
            />
          ) : (
            sections.map((section, index) => (
              <AnimatedCard
                key={section.name}
                delayIndex={index % 8}
                style={[
                  styles.sectionCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                  },
                ]}
              >
                {/* Section Header */}
                <View style={styles.sectionHeader}>
                  <View style={{ flex: 1 }}>
                    <ThemedText
                      variant="subtitle"
                      style={{ fontWeight: "600" }}
                    >
                      {section.name}
                    </ThemedText>
                    <ThemedText
                      variant="caption"
                      style={{ color: theme.colors.textSecondary }}
                    >
                      {section.items.length} item
                      {section.items.length !== 1 ? "s" : ""}
                    </ThemedText>
                  </View>
                  <View style={styles.sectionActions}>
                    <SimplePressable
                      style={styles.iconButton}
                      onPress={() => openAddItemModal(section.name)}
                    >
                      <Ionicons
                        name="add-circle-outline"
                        size={22}
                        color={theme.colors.primary}
                      />
                    </SimplePressable>
                    <SimplePressable
                      style={styles.iconButton}
                      onPress={() => openEditSectionModal(section.name)}
                    >
                      <Ionicons
                        name="create-outline"
                        size={20}
                        color={theme.colors.primary}
                      />
                    </SimplePressable>
                    <SimplePressable
                      style={styles.iconButton}
                      onPress={() => handleDeleteSection(section.name)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={20}
                        color={theme.colors.error}
                      />
                    </SimplePressable>
                  </View>
                </View>

                {/* Items */}
                {section.items.length === 0 ? (
                  <View
                    style={[
                      styles.emptyItems,
                      { borderTopColor: theme.colors.border },
                    ]}
                  >
                    <ThemedText
                      variant="caption"
                      style={{ color: theme.colors.textSecondary }}
                    >
                      No items in this section
                    </ThemedText>
                    <SimplePressable
                      onPress={() => openAddItemModal(section.name)}
                    >
                      <ThemedText
                        variant="caption"
                        style={{ color: theme.colors.primary, marginTop: 4 }}
                      >
                        + Add item
                      </ThemedText>
                    </SimplePressable>
                  </View>
                ) : (
                  section.items.map((item) => (
                    <SimplePressable
                      key={item.id}
                      style={[
                        styles.itemCard,
                        {
                          borderTopColor: theme.colors.border,
                          opacity: item.is_available ? 1 : 0.6,
                        },
                      ]}
                      onPress={() => openEditItemModal(item)}
                    >
                      <View style={styles.itemInfo}>
                        <ThemedText variant="body" numberOfLines={1}>
                          {item.name}
                        </ThemedText>
                        {item.description ? (
                          <ThemedText
                            variant="caption"
                            style={{ color: theme.colors.textSecondary }}
                            numberOfLines={1}
                          >
                            {item.description}
                          </ThemedText>
                        ) : null}
                      </View>
                      <View style={styles.itemRight}>
                        {item.price != null && (
                          <ThemedText
                            variant="body"
                            style={{
                              color: theme.colors.primary,
                              fontWeight: "600",
                              marginRight: 12,
                            }}
                          >
                            ₱{item.price.toFixed(2)}
                          </ThemedText>
                        )}
                        <Switch
                          value={item.is_available}
                          onValueChange={() => toggleAvailability(item)}
                          trackColor={{
                            false: theme.colors.border,
                            true: theme.colors.primary + "80",
                          }}
                          thumbColor={
                            item.is_available
                              ? theme.colors.primary
                              : theme.colors.textSecondary
                          }
                          style={{ transform: [{ scale: 0.8 }] }}
                        />
                      </View>
                    </SimplePressable>
                  ))
                )}
              </AnimatedCard>
            ))
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* Section Modal */}
      <Modal
        visible={sectionModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeSectionModal}
      >
        <KeyboardAvoidingView
          style={[
            styles.modalContainer,
            { backgroundColor: theme.colors.background },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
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
            <SimplePressable onPress={closeSectionModal}>
              <ThemedText style={{ color: theme.colors.primary }}>
                Cancel
              </ThemedText>
            </SimplePressable>
            <ThemedText variant="h3">
              {editingSection ? "Edit Section" : "Add Section"}
            </ThemedText>
            <SimplePressable onPress={handleSaveSection} disabled={isSaving}>
              {isSaving ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <ThemedText
                  style={{ color: theme.colors.primary, fontWeight: "600" }}
                >
                  {editingSection ? "Save" : "Next"}
                </ThemedText>
              )}
            </SimplePressable>
          </View>

          <ScrollView style={styles.modalContent}>
            <View style={styles.inputGroup}>
              <ThemedText variant="subtitle">Section Name *</ThemedText>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                  },
                ]}
                value={sectionForm.name}
                onChangeText={(text) => setSectionForm({ name: text })}
                placeholder="e.g., Services, Products, Rentals"
                placeholderTextColor={theme.colors.textSecondary}
                autoFocus
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Item Modal */}
      <Modal
        visible={itemModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeItemModal}
      >
        <KeyboardAvoidingView
          style={[
            styles.modalContainer,
            { backgroundColor: theme.colors.background },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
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
            <SimplePressable onPress={closeItemModal}>
              <ThemedText style={{ color: theme.colors.primary }}>
                Cancel
              </ThemedText>
            </SimplePressable>
            <ThemedText variant="h3">
              {editingItem ? "Edit Item" : "Add Item"}
            </ThemedText>
            <SimplePressable onPress={handleSaveItem} disabled={isSaving}>
              {isSaving ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <ThemedText
                  style={{ color: theme.colors.primary, fontWeight: "600" }}
                >
                  Save
                </ThemedText>
              )}
            </SimplePressable>
          </View>

          <ScrollView style={styles.modalContent}>
            {/* Section indicator */}
            <View
              style={[
                styles.sectionIndicator,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Ionicons
                name="folder-outline"
                size={16}
                color={theme.colors.textInverse}
              />
              <ThemedText
                variant="caption"
                style={{ color: theme.colors.textInverse, marginLeft: 8 }}
              >
                Adding to: {selectedSection}
              </ThemedText>
            </View>

            {/* Name */}
            <View style={styles.inputGroup}>
              <ThemedText variant="subtitle">Name *</ThemedText>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                  },
                ]}
                value={itemForm.name}
                onChangeText={(text) =>
                  setItemForm({ ...itemForm, name: text })
                }
                placeholder="Item name"
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>

            {/* Description */}
            <View style={styles.inputGroup}>
              <ThemedText variant="subtitle">Description</ThemedText>
              <TextInput
                style={[
                  styles.input,
                  styles.textArea,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                  },
                ]}
                value={itemForm.description}
                onChangeText={(text) =>
                  setItemForm({ ...itemForm, description: text })
                }
                placeholder="Optional description"
                placeholderTextColor={theme.colors.textSecondary}
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Price */}
            <View style={styles.inputGroup}>
              <ThemedText variant="subtitle">Price</ThemedText>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                  },
                ]}
                value={itemForm.price}
                onChangeText={(text) =>
                  setItemForm({ ...itemForm, price: text })
                }
                placeholder="0.00"
                placeholderTextColor={theme.colors.textSecondary}
                keyboardType="decimal-pad"
              />
            </View>

            {/* Availability */}
            <View style={styles.inputGroup}>
              <View style={styles.switchRow}>
                <View>
                  <ThemedText variant="subtitle">Available</ThemedText>
                  <ThemedText
                    variant="caption"
                    style={{ color: theme.colors.textSecondary }}
                  >
                    Show this item to users
                  </ThemedText>
                </View>
                <Switch
                  value={itemForm.is_available}
                  onValueChange={(value) =>
                    setItemForm({ ...itemForm, is_available: value })
                  }
                  trackColor={{
                    false: theme.colors.border,
                    true: theme.colors.primary + "80",
                  }}
                  thumbColor={
                    itemForm.is_available
                      ? theme.colors.primary
                      : theme.colors.textSecondary
                  }
                />
              </View>
            </View>

            {/* Delete button for editing */}
            {editingItem ? (
              <SimplePressable
                style={styles.deleteItemButton}
                onPress={() => {
                  closeItemModal();
                  handleDeleteItem(editingItem);
                }}
              >
                <Ionicons
                  name="trash-outline"
                  size={18}
                  color={theme.colors.error}
                />
                <ThemedText
                  variant="body"
                  weight="medium"
                  style={[styles.deleteItemText, { color: theme.colors.error }]}
                >
                  Delete Item
                </ThemedText>
              </SimplePressable>
            ) : null}

            <View style={{ height: 50 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenLayout>
  );
}

const createStyles = (isCompact: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      paddingHorizontal: 16,
      paddingBottom: 16,
      borderBottomWidth: 1,
    },
    headerTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    headerActionSpacer: {
      width: 92,
    },
    headerTitleWrap: {
      flex: 1,
      alignItems: "center",
    },
    addSectionButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: DesignTokens.spacing.md,
      paddingVertical: DesignTokens.spacing.sm,
      borderRadius: DesignTokens.radius.sm,
      gap: DesignTokens.spacing.xs,
    },
    addSectionText: {
      fontSize: DesignTokens.typography.fontSize.sm,
      fontWeight: "600",
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      padding: DesignTokens.spacing.base,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingTop: 100,
      paddingHorizontal: 32,
    },
    sectionCard: {
      borderRadius: DesignTokens.radius.md,
      marginBottom: DesignTokens.spacing.base,
      overflow: "hidden",
      minHeight: isCompact
        ? DesignTokens.density.compactCardMinHeight
        : DesignTokens.density.comfyCardMinHeight,
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      padding: DesignTokens.spacing.base,
    },
    sectionActions: {
      flexDirection: "row",
      alignItems: "center",
    },
    iconButton: {
      padding: 8,
    },
    emptyItems: {
      padding: DesignTokens.spacing.base,
      alignItems: "center",
      borderTopWidth: 1,
    },
    itemCard: {
      flexDirection: "row",
      alignItems: "center",
      padding: DesignTokens.spacing.md,
      paddingLeft: DesignTokens.spacing.base,
      borderTopWidth: 1,
    },
    itemInfo: {
      flex: 1,
    },
    itemRight: {
      flexDirection: "row",
      alignItems: "center",
    },
    modalContainer: {
      flex: 1,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingBottom: 16,
      borderBottomWidth: 1,
    },
    modalContent: {
      flex: 1,
      padding: DesignTokens.spacing.base,
    },
    sectionIndicator: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: DesignTokens.spacing.md,
      paddingVertical: DesignTokens.spacing.sm,
      borderRadius: DesignTokens.radius.sm,
      marginBottom: DesignTokens.spacing.base,
    },
    inputGroup: {
      marginBottom: DesignTokens.spacing.lg,
    },
    input: {
      borderWidth: 1,
      borderRadius: DesignTokens.radius.sm,
      padding: DesignTokens.spacing.md,
      fontSize: DesignTokens.typography.fontSize.base,
      marginTop: DesignTokens.spacing.sm,
    },
    textArea: {
      height: 80,
      textAlignVertical: "top",
    },
    switchRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    deleteItemButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: DesignTokens.spacing.md,
      marginTop: DesignTokens.spacing.base,
      gap: DesignTokens.spacing.sm,
    },
    deleteItemText: {
      fontSize: DesignTokens.typography.fontSize.base,
      fontWeight: "500",
    },
  });
