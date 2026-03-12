import { EmptyState } from "@/components/common/EmptyState";
import { ServiceItemsTabSkeleton } from "@/components/features/restaurant/tabs/TabSkeletons";
import { AnimatedCard } from "@/components/ui/motion";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  createServiceItem,
  deleteServiceItem,
  getServiceItems,
  ServiceItem,
  updateServiceItem,
} from "@/services/adminService";
import { type RealtimePayload } from "@/services/realtimeSync";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  findNodeHandle,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

interface ServiceItemsTabProps {
  diningSpotId: string;
  useBottomSheet?: boolean;
  isAdmin?: boolean;
  highlightedItemId?: string;
  scrollEnabled?: boolean;
  onScrollTo?: (y: number) => void;
}

type ItemFormData = {
  name: string;
  description: string;
  price: string;
  category: string;
  is_available: boolean;
};

const INITIAL_ITEM_FORM: ItemFormData = {
  name: "",
  description: "",
  price: "",
  category: "",
  is_available: true,
};

export default function ServiceItemsTab({
  diningSpotId,
  useBottomSheet = true,
  isAdmin = false,
  highlightedItemId,
  scrollEnabled = true,
  onScrollTo,
}: ServiceItemsTabProps) {
  const { theme } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const isCompactScreen = screenWidth <= 360;
  const elevatedCardStyle = {
    borderColor: theme.colors.border,
    shadowColor: theme.colors.shadow || "#000",
    shadowOpacity: theme.isDark ? 0.24 : 0.08,
  };
  const [items, setItems] = useState<ServiceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<ServiceItem | null>(null);
  const [formData, setFormData] = useState<ItemFormData>(INITIAL_ITEM_FORM);
  const [isSaving, setIsSaving] = useState(false);

  const [highlightedItem, setHighlightedItem] = useState<string | null>(
    highlightedItemId || null,
  );
  const scrollViewRef = React.useRef<ScrollView>(null);
  const itemRefsMap = React.useRef<Record<string, View | null>>({});
  const highlightTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const containerRef = React.useRef<View>(null);
  const hasScrolledRef = React.useRef(false);
  const isMountedRef = React.useRef(true);
  const refreshInFlightRef = React.useRef(false);
  const refreshQueuedRef = React.useRef(false);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Reset hasScrolled flag if highlighted item ID changes
  useEffect(() => {
    if (highlightedItemId) {
      hasScrolledRef.current = false;
    }
  }, [highlightedItemId]);

  const loadItems = useCallback(
    async ({ showLoader = false }: { showLoader?: boolean } = {}) => {
      if (refreshInFlightRef.current) {
        refreshQueuedRef.current = true;
        return;
      }

      refreshInFlightRef.current = true;
      let shouldShowLoader = showLoader;

      try {
        do {
          refreshQueuedRef.current = false;
          if (shouldShowLoader && isMountedRef.current) {
            setIsLoading(true);
          }

          const data = await getServiceItems(diningSpotId);
          if (!isMountedRef.current) {
            return;
          }

          setItems(data);
          shouldShowLoader = false;
        } while (refreshQueuedRef.current);
      } catch (error) {
        logger.error("[ServiceItemsTab] Failed loading service items:", error);
      } finally {
        refreshInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [diningSpotId],
  );

  useEffect(() => {
    loadItems({ showLoader: true });
  }, [loadItems]);

  const onServiceItemsRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      logger.log(
        "[ServiceItemsTab] Service item changed, refreshing items:",
        payload.eventType,
      );
    },
    [],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!diningSpotId,
    debounceMs: 240,
    subscriptions: [{ table: "service_items" }],
    onEvent: onServiceItemsRealtimeEvent,
    shouldRefresh: (payload) => {
      const serviceItem = (payload.new || payload.old) as {
        dining_spot_id?: string | null;
        campus_service_id?: string | null;
      } | null;
      return (
        serviceItem?.campus_service_id === diningSpotId ||
        serviceItem?.dining_spot_id === diningSpotId
      );
    },
    onRefresh: () => {
      void loadItems();
    },
  });

  // Auto-scroll to highlighted item after items load
  useEffect(() => {
    if (highlightedItemId && !isLoading && items.length > 0) {
      const clearHighlightLater = () => {
        highlightTimerRef.current = setTimeout(
          () => setHighlightedItem(null),
          2000,
        );
      };

      const scrollToHighlightedItem = (attemptsLeft: number) => {
        if (hasScrolledRef.current) return;

        const itemRef = itemRefsMap.current[highlightedItemId];
        if (!itemRef) {
          if (attemptsLeft > 0) {
            setTimeout(() => scrollToHighlightedItem(attemptsLeft - 1), 120);
          } else {
            logger.warn("[ServiceItemsTab] Highlighted item ref unavailable");
          }
          return;
        }

        if (useBottomSheet && onScrollTo && containerRef.current) {
          itemRef.measureLayout(
            containerRef.current,
            (_left: number, top: number) => {
              hasScrolledRef.current = true;
              logger.log("[ServiceItemsTab] Scrolling to item at y:", top);
              onScrollTo(Math.max(top - 12, 0));
              clearHighlightLater();
            },
            () => {
              if (attemptsLeft > 0) {
                setTimeout(
                  () => scrollToHighlightedItem(attemptsLeft - 1),
                  120,
                );
              } else {
                logger.warn("[ServiceItemsTab] Failed to measure item");
              }
            },
          );
          return;
        }

        const scrollViewNode = scrollViewRef.current
          ? findNodeHandle(scrollViewRef.current)
          : null;

        if (scrollViewNode) {
          itemRef.measureLayout(
            scrollViewNode,
            (_left: number, top: number) => {
              hasScrolledRef.current = true;
              scrollViewRef.current?.scrollTo({
                y: Math.max(top - 20, 0),
                animated: true,
              });
              clearHighlightLater();
            },
            () => {
              if (attemptsLeft > 0) {
                setTimeout(
                  () => scrollToHighlightedItem(attemptsLeft - 1),
                  120,
                );
              } else {
                logger.warn("[ServiceItemsTab] Failed to measure item");
              }
            },
          );
          return;
        }

        if (onScrollTo && containerRef.current) {
          itemRef.measureLayout(
            containerRef.current,
            (_left: number, top: number) => {
              hasScrolledRef.current = true;
              logger.log(
                "[ServiceItemsTab] Calling parent onScrollTo with y:",
                top,
              );
              onScrollTo(Math.max(top - 12, 0));
              clearHighlightLater();
            },
            () => {
              if (attemptsLeft > 0) {
                setTimeout(
                  () => scrollToHighlightedItem(attemptsLeft - 1),
                  120,
                );
              } else {
                logger.warn("[ServiceItemsTab] Failed to measure item");
              }
            },
          );
        }
      };

      const timer = setTimeout(() => {
        scrollToHighlightedItem(4);
      }, 360);

      return () => {
        clearTimeout(timer);
        if (highlightTimerRef.current) {
          clearTimeout(highlightTimerRef.current);
          highlightTimerRef.current = null;
        }
      };
    }
  }, [highlightedItemId, isLoading, items, onScrollTo, useBottomSheet]);

  // Group items by category
  const groupedItems = items.reduce(
    (acc, item) => {
      const category = item.category || "Other";
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push(item);
      return acc;
    },
    {} as Record<string, ServiceItem[]>,
  );

  const sortedCategories = Object.keys(groupedItems).sort((a, b) => {
    if (a === "Other") return 1;
    if (b === "Other") return -1;
    return a.localeCompare(b);
  });

  const openAddModal = () => {
    setEditingItem(null);
    setFormData(INITIAL_ITEM_FORM);
    setModalVisible(true);
  };

  const openEditModal = (item: ServiceItem) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      description: item.description || "",
      price: item.price?.toString() || "",
      category: item.category || "",
      is_available: item.is_available,
    });
    setModalVisible(true);
  };

  const closeModal = () => {
    setModalVisible(false);
    setEditingItem(null);
    setFormData(INITIAL_ITEM_FORM);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      Alert.alert("Error", "Name is required");
      return;
    }

    setIsSaving(true);

    try {
      const itemData = {
        campus_service_id: diningSpotId,
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        price: formData.price ? parseFloat(formData.price) : null,
        category: formData.category.trim() || null,
        is_available: formData.is_available,
        sort_order: editingItem?.sort_order || items.length,
      };

      let result;
      if (editingItem) {
        result = await updateServiceItem(editingItem.id, itemData);
      } else {
        result = await createServiceItem(itemData);
      }

      if (result.success) {
        if (result.queued) {
          Alert.alert(
            "Saved Offline",
            result.message || "Changes will sync once online.",
          );
        }
        closeModal();
        void loadItems();
      } else {
        Alert.alert("Error", result.error || "Failed to save item");
      }
    } catch (error) {
      logger.error("[ServiceItemsTab] Error saving item:", error);
      Alert.alert("Error", "An unexpected error occurred");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (item: ServiceItem) => {
    Alert.alert(
      "Delete Item",
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await deleteServiceItem(item.id);
            if (result.success) {
              if (result.queued) {
                Alert.alert(
                  "Saved Offline",
                  result.message || "Changes will sync once online.",
                );
              }
              void loadItems();
            } else {
              Alert.alert("Error", result.error || "Failed to delete item");
            }
          },
        },
      ],
    );
  };

  const toggleAvailability = async (item: ServiceItem) => {
    const result = await updateServiceItem(item.id, {
      is_available: !item.is_available,
    });
    if (result.success) {
      if (result.queued) {
        Alert.alert(
          "Saved Offline",
          result.message || "Changes will sync once online.",
        );
      }
      void loadItems();
    }
  };

  const renderHeader = () => (
    <>
      {!isAdmin && !isLoading && items.length === 0 && (
        <View
          style={[
            styles.noticeCard,
            {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.primaryDark,
              shadowColor: theme.colors.shadow || "#000",
              shadowOpacity: theme.isDark ? 0.22 : 0.1,
            },
          ]}
        >
          <Ionicons
            name="information-circle"
            size={24}
            color={theme.colors.textInverse}
          />
          <Text
            style={[styles.noticeText, { color: theme.colors.textInverse }]}
          >
            Services list not available yet.
          </Text>
        </View>
      )}
    </>
  );

  const content = (
    <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      {/* Header with Add Button (Admin only) */}
      {isAdmin ? (
        <View style={styles.headerRow}>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
            Items & Services
          </Text>
          <SimplePressable
            style={[
              styles.addButton,
              { backgroundColor: theme.colors.primary },
              {
                shadowColor: theme.colors.shadow || "#000",
                shadowOpacity: theme.isDark ? 0.22 : 0.1,
              },
            ]}
            onPress={openAddModal}
          >
            <Ionicons name="add" size={20} color={theme.colors.textInverse} />
            <Text
              style={[
                styles.addButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              Add Item
            </Text>
          </SimplePressable>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ServiceItemsTabSkeleton />
        </View>
      ) : items.length === 0 ? (
        <View style={{ flex: 1 }}>
          {renderHeader()}
          {isAdmin ? (
            <EmptyState
              variant="empty"
              icon="list-outline"
              title="No Items Listed Yet"
              description='Tap "Add Item" to publish services or products.'
              action={{
                label: "Add Item",
                onPress: openAddModal,
                icon: "add",
              }}
              compact
            />
          ) : null}
        </View>
      ) : (
        <View ref={containerRef} style={{ flex: 1 }}>
          {renderHeader()}
          <View style={styles.itemsList}>
            {sortedCategories.map((category) => (
              <View key={category} style={styles.categorySection}>
                <View style={styles.categoryHeader}>
                  <Ionicons
                    name="pricetag-outline"
                    size={20}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[styles.categoryName, { color: theme.colors.text }]}
                  >
                    {category}
                  </Text>
                </View>

                {groupedItems[category].map((item, itemIndex) => {
                  const isHighlighted = highlightedItem === item.id;

                  return (
                    <AnimatedCard key={item.id} delayIndex={itemIndex}>
                      <SimplePressable
                        ref={(ref) => {
                          if (ref) {
                            itemRefsMap.current[item.id] = ref;
                          }
                        }}
                        style={[
                          styles.itemCard,
                          isCompactScreen && styles.itemCardCompact,
                          isHighlighted && styles.itemCardHighlighted,
                          {
                            backgroundColor: theme.colors.surface,
                            ...elevatedCardStyle,
                            borderColor: isHighlighted
                              ? theme.colors.primary + "80"
                              : theme.colors.border,
                          },
                          isHighlighted && {
                            shadowColor: theme.colors.primary,
                          },
                        ]}
                        onPress={() => isAdmin && openEditModal(item)}
                        activeOpacity={isAdmin ? 0.7 : 1}
                      >
                        <View style={styles.itemHeader}>
                          <View style={styles.itemTitleRow}>
                            <Text
                              style={[
                                styles.itemName,
                                { color: theme.colors.text },
                              ]}
                            >
                              {item.name}
                            </Text>
                            {!item.is_available && (
                              <View style={styles.statusRow}>
                                <View
                                  style={[
                                    styles.unavailableBadge,
                                    {
                                      borderColor: theme.colors.border,
                                      backgroundColor: theme.colors.background,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.unavailableText,
                                      { color: theme.colors.textSecondary },
                                    ]}
                                  >
                                    Sold Out
                                  </Text>
                                </View>
                              </View>
                            )}
                          </View>

                          {item.price !== null && (
                            <View style={styles.priceContainer}>
                              <Text
                                style={[
                                  styles.itemPrice,
                                  { color: theme.colors.primary },
                                ]}
                              >
                                ₱{item.price.toFixed(0)}
                              </Text>
                            </View>
                          )}
                        </View>

                        {item.description ? (
                          <Text
                            style={[
                              styles.itemDescription,
                              { color: theme.colors.textSecondary },
                            ]}
                            numberOfLines={3}
                          >
                            {item.description}
                          </Text>
                        ) : null}

                        {isAdmin ? (
                          <View
                            style={[
                              styles.itemActions,
                              { borderTopColor: theme.colors.border },
                            ]}
                          >
                            <SimplePressable
                              onPress={() => toggleAvailability(item)}
                              style={[
                                styles.actionBtn,
                                {
                                  backgroundColor: theme.colors.surfaceVariant,
                                },
                              ]}
                            >
                              <Ionicons
                                name={
                                  item.is_available
                                    ? "eye-outline"
                                    : "eye-off-outline"
                                }
                                size={18}
                                color={theme.colors.textSecondary}
                              />
                            </SimplePressable>
                            <SimplePressable
                              onPress={() => handleDelete(item)}
                              style={[
                                styles.actionBtn,
                                {
                                  backgroundColor: theme.colors.surfaceVariant,
                                },
                              ]}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={18}
                                color={theme.colors.error}
                              />
                            </SimplePressable>
                          </View>
                        ) : null}
                      </SimplePressable>
                    </AnimatedCard>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      )}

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
            <SimplePressable onPress={closeModal}>
              <Text style={{ color: theme.colors.primary, fontSize: 16 }}>
                Cancel
              </Text>
            </SimplePressable>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              {editingItem ? "Edit Item" : "Add Item"}
            </Text>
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

          <ScrollView style={styles.modalContent}>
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
                placeholder="Item name"
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>

            {/* Category */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Category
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
                value={formData.category}
                onChangeText={(text) =>
                  setFormData({ ...formData, category: text })
                }
                placeholder="e.g., Printing, Binding, Products"
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>

            {/* Price */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: theme.colors.text }]}>
                Price (₱)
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
                value={formData.price}
                onChangeText={(text) =>
                  setFormData({
                    ...formData,
                    price: text.replace(/[^0-9.]/g, ""),
                  })
                }
                placeholder="0.00"
                placeholderTextColor={theme.colors.textSecondary}
                keyboardType="decimal-pad"
              />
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
                placeholder="Optional description"
                placeholderTextColor={theme.colors.textSecondary}
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Available Toggle */}
            <View style={styles.formGroup}>
              <View style={styles.toggleRow}>
                <Text style={[styles.label, { color: theme.colors.text }]}>
                  Available
                </Text>
                <SimplePressable
                  style={[
                    styles.toggleButton,
                    {
                      backgroundColor: formData.is_available
                        ? theme.colors.primary
                        : theme.colors.border,
                    },
                  ]}
                  onPress={() =>
                    setFormData({
                      ...formData,
                      is_available: !formData.is_available,
                    })
                  }
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    {formData.is_available ? "Yes" : "No"}
                  </Text>
                </SimplePressable>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );

  if (useBottomSheet) {
    return (
      <View style={styles.container}>
        {scrollEnabled ? (
          <ScrollView
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {content}
          </ScrollView>
        ) : (
          <View style={styles.scrollContent}>{content}</View>
        )}
      </View>
    );
  }

  if (scrollEnabled === false) {
    return (
      <View style={styles.container}>
        <View style={styles.scrollContent}>{content}</View>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollViewRef}
      style={{ flex: 1 }}
      contentContainerStyle={styles.scrollContent}
    >
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 16,
    paddingBottom: 120,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    paddingHorizontal: 20,
  },
  headerTitle: {
    fontSize: 22, // Larger
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 100, // Pill
    gap: 6,
    // Add Shadow
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  addButtonText: {
    fontSize: 14,
    fontWeight: "700",
  },
  loadingContainer: {
    paddingVertical: 4,
  },
  noticeCard: {
    flexDirection: "row",
    padding: 16,
    borderRadius: 16,
    marginBottom: 24,
    marginHorizontal: 16,
    gap: 12,
    alignItems: "flex-start",
    // Shadow
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    borderWidth: 0,
  },
  noticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
  },
  itemsList: {
    paddingTop: 8,
  },
  categorySection: {
    marginBottom: 32,
  },
  categoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  categoryName: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  itemCard: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    marginHorizontal: 16,
    // Premium shadow aligned with MenuTab cards
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: "transparent",
    minHeight: 102,
  },
  itemCardCompact: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 96,
  },
  itemCardHighlighted: {
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 6,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  itemTitleRow: {
    flex: 1,
    marginRight: 12,
  },
  priceContainer: {
    alignItems: "flex-end",
    gap: 4,
  },
  itemName: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
    lineHeight: 22,
    marginBottom: 6,
  },
  itemDescription: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  unavailableBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 100,
    borderWidth: 1,
  },
  unavailableText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  itemPrice: {
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  itemActions: {
    flexDirection: "row",
    marginTop: 12,
    gap: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "transparent",
  },
  actionBtn: {
    padding: 8,
    borderRadius: 100,
  },
  // Modal styles
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "600",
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
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggleButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    minWidth: 60,
    alignItems: "center",
  },
  toggleButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
