import VariantManager from "@/components/features/admin/VariantManager";
import FeatureSyncBadge from "@/components/features/offline/FeatureSyncBadge";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  createMenuCategory,
  createMenuItem,
  deleteMenuCategory,
  deleteMenuItem,
  fetchNutritionForMenuItem,
  getMenuItemVariants,
  getRestaurantMenuForAdmin,
  MenuCategoryWithItems,
  MenuItemVariant,
  updateCategoryDisplayOrders,
  updateItemDisplayOrders,
  updateMenuCategory,
  updateMenuItem,
} from "@/services/menuService";
import {
  getNutritionWithFallback,
  parseServingSizeToGrams,
} from "@/services/nutritionService";
import {
  subscribeToMenuCategoriesChanges,
  subscribeToMenuItemsChanges,
  subscribeToMenuItemVariantsChanges,
  unsubscribeChannel,
} from "@/services/realtimeSync";
import { DiningSpot, getOwnedRestaurants } from "@/services/restaurantService";
import {
  recordNewItemUpdate,
  recordPriceChangeUpdate,
} from "@/services/storeUpdateService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { MenuItem } from "@/types";
import { logger } from "@/utils/logger";
import {
  combineValidators,
  sanitizeInput,
  validateMaxLength,
  validateMinLength,
  validateNumber,
  validateRequired,
} from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import { RealtimeChannel } from "@supabase/supabase-js";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

function useStableCallback<Args extends unknown[], ReturnValue>(
  callback: (...args: Args) => ReturnValue,
): (...args: Args) => ReturnValue {
  const ref = useRef(callback);
  useLayoutEffect(() => {
    ref.current = callback;
  });
  return useCallback((...args: Args) => (0, ref.current)(...args), []);
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    justifyContent: "center",
    marginHorizontal: 8,
    gap: 2,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 28,
  },
  headerSubtitle: {
    fontSize: 14,
    lineHeight: 18,
  },
  scrollView: { flex: 1 },
  section: { padding: 20 },
  sectionTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 16 },
  restaurantCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  restaurantInfo: { flex: 1 },
  restaurantName: { fontSize: 16, fontWeight: "600", marginBottom: 4 },
  restaurantCategory: { fontSize: 14 },
  selectedHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  selectedName: { fontSize: 16, fontWeight: "bold" },
  selectedSubtext: { fontSize: 13, marginTop: 2 },
  selectedStatusRow: { marginTop: 6 },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  addButtonText: { fontSize: 14, fontWeight: "600" },
  menuScroll: { flex: 1, padding: 16 },
  emptyState: {
    alignItems: "center",
    paddingVertical: 60,
    padding: 20,
    borderRadius: 12,
    marginTop: 8,
  },
  emptyText: { fontSize: 18, fontWeight: "600", marginTop: 16 },
  emptySubtext: {
    fontSize: 14,
    marginTop: 8,
    textAlign: "center",
    paddingHorizontal: 40,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 16,
  },
  sectionCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  sectionName: { fontSize: 18, fontWeight: "bold", marginBottom: 4 },
  sectionDesc: { fontSize: 14 },
  sectionActions: { flexDirection: "row", gap: 8 },
  iconButton: { padding: 8 },
  emptyItems: { paddingVertical: 20, alignItems: "center" },
  emptyItemsText: { fontSize: 14 },
  itemCard: {
    flexDirection: "row",
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 4,
  },
  itemName: { fontSize: 16, fontWeight: "600", flexShrink: 1 },
  popularBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 2,
  },
  popularText: { fontSize: 10, fontWeight: "bold" },
  nutritionBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    gap: 2,
  },
  nutritionBadgeText: {
    fontSize: 9,
    fontWeight: "600",
  },
  itemDesc: { fontSize: 14, marginBottom: 6 },
  itemMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  itemPrice: { fontSize: 16, fontWeight: "bold" },
  itemServing: { fontSize: 13 },
  spiceLevel: { fontSize: 13 },
  itemActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignContent: "flex-start",
    gap: 4,
    marginLeft: 8,
    maxWidth: 124,
  },
  addItemButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    marginTop: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    gap: 6,
  },
  addItemText: { fontSize: 14, fontWeight: "600" },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  modalScroll: { flex: 1 },
  modalContent: { padding: 20, flexGrow: 1 },
  variantSetupCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 6,
  },
  variantSetupTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  variantSetupDescription: {
    fontSize: 12,
    marginTop: 2,
  },
  label: { marginBottom: 8, marginTop: 16 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  textArea: { height: 80, textAlignVertical: "top" },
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
  checkboxLabel: { fontSize: 16 },
  checkboxSubtext: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  allergenGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  allergenChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  allergenChipText: {
    fontSize: 13,
    fontWeight: "500",
    textTransform: "capitalize",
  },
  calorieInputRow: {
    flexDirection: "row",
    gap: 10,
  },
  calorieInput: {
    flex: 1,
  },
  calorieInputFull: {
    flex: 1,
    width: "100%",
  },
  fetchNutritionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 6,
    minWidth: 110,
  },
  fetchNutritionText: {
    fontSize: 13,
    fontWeight: "600",
  },
  helperText: {
    fontSize: 12,
    marginTop: 6,
  },
  nutrientToggleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  nutrientToggleText: {
    fontSize: 14,
    fontWeight: "600",
  },
  bulkActionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    marginBottom: 12,
  },
  bulkChip: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bulkSectionList: {
    marginTop: 8,
    gap: 8,
  },
  bulkSectionOption: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  nutritionGrid: {
    flexDirection: "row",
    gap: 10,
  },
  nutritionInputWrapper: {
    flex: 1,
  },
  nutritionLabel: {
    fontSize: 12,
    marginBottom: 4,
    fontWeight: "500",
  },
  nutritionInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    textAlign: "center",
  },
  infoBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 16,
    gap: 8,
  },
  infoText: {
    fontSize: 14,
    flex: 1,
    lineHeight: 20,
  },
  saveButton: {
    marginTop: 24,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  saveButtonText: { fontSize: 16, fontWeight: "bold" },
});

type MoveDirection = "up" | "down";
type ThemeLike = { colors: Record<string, string> };

interface MenuItemRowProps {
  item: MenuItem;
  isFirst: boolean;
  isLast: boolean;
  onMove: (item: MenuItem, direction: MoveDirection) => void;
  theme: ThemeLike;
  isOwnerOnly: boolean;
  isFetchingNutrition: boolean;
  onFetchNutrition: (item: MenuItem) => void;
  onEdit?: (item: MenuItem) => void;
  onDelete?: (item: MenuItem) => void;
  onToggleAvailability?: (item: MenuItem) => void;
  isAvailabilityUpdating?: boolean;
  bulkMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (item: MenuItem) => void;
}

const MenuItemRowComponent = ({
  item,
  isFirst,
  isLast,
  onMove,
  theme,
  isOwnerOnly,
  isFetchingNutrition,
  onFetchNutrition,
  onEdit,
  onDelete,
  onToggleAvailability,
  isAvailabilityUpdating = false,
  bulkMode = false,
  isSelected = false,
  onToggleSelect,
}: MenuItemRowProps) => {
    return (
      <View
        style={[
          styles.itemCard,
          {
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <View style={styles.itemHeader}>
            {bulkMode ? (
              <SimplePressable
                style={styles.iconButton}
                onPress={() => onToggleSelect?.(item)}
              >
                <Ionicons
                  name={isSelected ? "checkbox" : "square-outline"}
                  size={18}
                  color={
                    isSelected ? theme.colors.primary : theme.colors.textSecondary
                  }
                />
              </SimplePressable>
            ) : null}
            <Text style={[styles.itemName, { color: theme.colors.text }]}>
              {item.name}
            </Text>
            {!item.is_available ? (
              <View
                style={[
                  styles.popularBadge,
                  { backgroundColor: theme.colors.error + "20" },
                ]}
              >
                <Ionicons
                  name="eye-off-outline"
                  size={12}
                  color={theme.colors.error}
                />
                <Text style={[styles.popularText, { color: theme.colors.error }]}>
                  Hidden
                </Text>
              </View>
            ) : null}
            {!!item.calories && (
              <View
                style={[
                  styles.nutritionBadge,
                  {
                    backgroundColor: theme.colors.warningBackground,
                    borderColor: theme.colors.warning,
                  },
                ]}
              >
                <Ionicons name="flame" size={10} color={theme.colors.warning} />
                <Text
                  style={[
                    styles.nutritionBadgeText,
                    { color: theme.colors.warning },
                  ]}
                >
                  {Math.round(item.calories)}
                </Text>
              </View>
            )}
            {item.is_popular ? (
              <View
                style={[
                  styles.popularBadge,
                  { backgroundColor: theme.colors.accent },
                ]}
              >
                <Ionicons
                  name="star"
                  size={12}
                  color={theme.colors.textInverse}
                />
                <Text
                  style={[
                    styles.popularText,
                    { color: theme.colors.textInverse },
                  ]}
                >
                  Popular
                </Text>
              </View>
            ) : null}
          </View>
          {item.description ? (
            <Text
              style={[styles.itemDesc, { color: theme.colors.textSecondary }]}
            >
              {item.description}
            </Text>
          ) : null}
          <View style={styles.itemMeta}>
            <Text style={[styles.itemPrice, { color: theme.colors.primary }]}>
              ₱{item.price.toFixed(2)}
            </Text>
            {item.serving_size ? (
              <Text
                style={[
                  styles.itemServing,
                  { color: theme.colors.textSecondary },
                ]}
              >
                • {item.serving_size}
              </Text>
            ) : null}
            {item.spice_level !== null && item.spice_level > 0 && (
              <Text style={styles.spiceLevel}>Spice: {item.spice_level}</Text>
            )}
          </View>
        </View>
        <View style={styles.itemActions}>
          <SimplePressable
            style={styles.iconButton}
            onPress={() => onToggleAvailability?.(item)}
            disabled={isAvailabilityUpdating}
          >
            <Ionicons
              name={item.is_available ? "eye-outline" : "eye-off-outline"}
              size={18}
              color={
                isAvailabilityUpdating
                  ? theme.colors.border
                  : item.is_available
                    ? theme.colors.success
                    : theme.colors.warning
              }
            />
          </SimplePressable>
          <SimplePressable
            style={styles.iconButton}
            onPress={() => onMove(item, "up")}
            disabled={isFirst}
          >
            <Ionicons
              name="chevron-up"
              size={18}
              color={isFirst ? theme.colors.border : theme.colors.textSecondary}
            />
          </SimplePressable>
          <SimplePressable
            style={styles.iconButton}
            onPress={() => onMove(item, "down")}
            disabled={isLast}
          >
            <Ionicons
              name="chevron-down"
              size={18}
              color={isLast ? theme.colors.border : theme.colors.textSecondary}
            />
          </SimplePressable>
          {!isOwnerOnly && (
            <SimplePressable
              style={styles.iconButton}
              onPress={() => onFetchNutrition(item)}
              disabled={isFetchingNutrition}
            >
              <Ionicons
                name="nutrition"
                size={18}
                color={
                  isFetchingNutrition
                    ? theme.colors.textSecondary
                    : theme.colors.success
                }
              />
            </SimplePressable>
          )}
          <SimplePressable
            style={styles.iconButton}
            onPress={() => onEdit?.(item)}
          >
            <Ionicons
              name="create-outline"
              size={18}
              color={theme.colors.primary}
            />
          </SimplePressable>
          <SimplePressable
            style={styles.iconButton}
            onPress={() => onDelete?.(item)}
          >
            <Ionicons
              name="trash-outline"
              size={18}
              color={theme.colors.error}
            />
          </SimplePressable>
        </View>
      </View>
    );
};

MenuItemRowComponent.displayName = "MenuItemRow";
const MenuItemRow = memo(MenuItemRowComponent);
MenuItemRow.displayName = "MenuItemRow";

interface MenuSectionRowProps {
  section: MenuCategoryWithItems;
  isFirst: boolean;
  isLast: boolean;
  onMove: (section: MenuCategoryWithItems, direction: MoveDirection) => void;
  theme: ThemeLike;
  isOwnerOnly: boolean;
  onEditSection: (section: MenuCategoryWithItems) => void;
  onDeleteSection: (section: MenuCategoryWithItems) => void;
  onAddSection: (section: MenuCategoryWithItems) => void;
  onMoveItem: (
    section: MenuCategoryWithItems,
    item: MenuItem,
    direction: MoveDirection,
  ) => void;
  onEditItem?: (item: MenuItem, section: MenuCategoryWithItems) => void;
  onDeleteItem?: (item: MenuItem) => void;
  onToggleItemAvailability?: (item: MenuItem) => void;
  pendingAvailabilityItemIds?: Set<string>;
  bulkMode?: boolean;
  selectedItemIds?: Set<string>;
  onToggleItemSelection?: (item: MenuItem) => void;
  onFetchNutritionItem: (item: MenuItem) => void;
  isFetchingNutrition: boolean;
}

const MenuSectionRowComponent = ({
  section,
  isFirst,
  isLast,
  onMove,
  theme,
  isOwnerOnly,
  onEditSection,
  onDeleteSection,
  onAddSection,
  onMoveItem,
  onEditItem,
  onDeleteItem,
  onToggleItemAvailability,
  pendingAvailabilityItemIds,
  bulkMode,
  selectedItemIds,
  onToggleItemSelection,
  onFetchNutritionItem,
  isFetchingNutrition,
}: MenuSectionRowProps) => {
    return (
      <View
        style={[
          styles.sectionCard,
          {
            backgroundColor: theme.colors.surface,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 3,
          },
        ]}
      >
        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sectionName, { color: theme.colors.text }]}>
              {section.name}
            </Text>
            {section.description ? (
              <Text
                style={[
                  styles.sectionDesc,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {section.description}
              </Text>
            ) : null}
          </View>
          <View style={styles.sectionActions}>
            <SimplePressable
              style={styles.iconButton}
              onPress={() => onMove(section, "up")}
              disabled={isFirst}
            >
              <Ionicons
                name="chevron-up"
                size={24}
                color={
                  isFirst ? theme.colors.border : theme.colors.textSecondary
                }
              />
            </SimplePressable>
            <SimplePressable
              style={styles.iconButton}
              onPress={() => onMove(section, "down")}
              disabled={isLast}
            >
              <Ionicons
                name="chevron-down"
                size={24}
                color={
                  isLast ? theme.colors.border : theme.colors.textSecondary
                }
              />
            </SimplePressable>
            <SimplePressable
              style={styles.iconButton}
              onPress={() => onEditSection(section)}
            >
              <Ionicons
                name="create-outline"
                size={20}
                color={theme.colors.primary}
              />
            </SimplePressable>
            <SimplePressable
              style={styles.iconButton}
              onPress={() => onDeleteSection(section)}
            >
              <Ionicons
                name="trash-outline"
                size={20}
                color={theme.colors.error}
              />
            </SimplePressable>
          </View>
        </View>

        {section.items.length === 0 ? (
          <View style={styles.emptyItems}>
            <Text
              style={[
                styles.emptyItemsText,
                { color: theme.colors.textSecondary },
              ]}
            >
              No items in this section
            </Text>
          </View>
        ) : (
          <View>
            {section.items.map((item: MenuItem, index: number) => (
              <MenuItemRow
                key={item.id}
                item={item}
                isFirst={index === 0}
                isLast={index === section.items.length - 1}
                onMove={(nextItem: MenuItem, direction: MoveDirection) =>
                  onMoveItem(section, nextItem, direction)
                }
                theme={theme}
                isOwnerOnly={isOwnerOnly}
                isFetchingNutrition={isFetchingNutrition}
                onFetchNutrition={onFetchNutritionItem}
                onEdit={
                  onEditItem ? () => onEditItem(item, section) : undefined
                }
                onDelete={onDeleteItem}
                onToggleAvailability={onToggleItemAvailability}
                isAvailabilityUpdating={!!pendingAvailabilityItemIds?.has(item.id)}
                bulkMode={bulkMode}
                isSelected={!!selectedItemIds?.has(item.id)}
                onToggleSelect={onToggleItemSelection}
              />
            ))}
          </View>
        )}

        <SimplePressable
          style={[styles.addItemButton, { borderColor: theme.colors.primary }]}
          onPress={() => onAddSection(section)}
        >
          <Ionicons
            name="add-circle-outline"
            size={20}
            color={theme.colors.primary}
          />
          <Text style={[styles.addItemText, { color: theme.colors.primary }]}>
            Add Item to {section.name}
          </Text>
        </SimplePressable>
      </View>
    );
};

MenuSectionRowComponent.displayName = "MenuSectionRow";
const MenuSectionRow = memo(MenuSectionRowComponent);
MenuSectionRow.displayName = "MenuSectionRow";

export default function MenuManagementScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ ownerOnly?: string }>();
  const isOwnerOnly = params.ownerOnly === "true";
  const insets = useSafeAreaInsets();

  const { showAlert, AlertComponent } = useCustomAlert();
  const showAlertStable = useStableCallback(showAlert);
  const [restaurants, setRestaurants] = useState<DiningSpot[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<DiningSpot | null>(null);
  const [menu, setMenu] = useState<MenuCategoryWithItems[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMenu, setIsLoadingMenu] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [bulkModalVisible, setBulkModalVisible] = useState(false);
  const [bulkActionType, setBulkActionType] = useState<
    "price" | "availability" | "move_category"
  >("price");
  const [bulkPriceMode, setBulkPriceMode] = useState<"amount" | "percent">(
    "amount",
  );
  const [bulkPriceValue, setBulkPriceValue] = useState("");
  const [bulkAvailabilityValue, setBulkAvailabilityValue] = useState<
    "available" | "unavailable"
  >("available");
  const [bulkTargetSectionId, setBulkTargetSectionId] = useState<string>("");
  const [pendingAvailabilityItemIds, setPendingAvailabilityItemIds] = useState<
    Set<string>
  >(new Set());

  // Real-time sync refs
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
  const menuRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const isMenuRefreshInProgressRef = useRef(false);
  const hasPendingMenuRefreshRef = useRef(false);

  // Modals
  const [sectionModalVisible, setSectionModalVisible] = useState(false);
  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [editingSection, setEditingSection] =
    useState<MenuCategoryWithItems | null>(null);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [selectedSectionForItem, setSelectedSectionForItem] =
    useState<MenuCategoryWithItems | null>(null);

  // Form state for section
  const [sectionForm, setSectionForm] = useState({
    name: "",
    description: "",
  });

  // Form state for item
  const [itemForm, setItemForm] = useState({
    name: "",
    description: "",
    price: "",
    serving_size: "",
    spice_level: "0",
    calories: "",
    protein_g: "",
    carbs_g: "",
    fat_g: "",
    fiber_g: "",
    sugar_g: "",
    saturated_fat_g: "",
    cholesterol_mg: "",
    sodium_mg: "",
    allergens: [] as string[],
    is_popular: false,
    has_variants: false,
    is_available: true,
  });

  // State for managing variants
  const [itemVariants, setItemVariants] = useState<MenuItemVariant[]>([]);
  const [, setIsLoadingVariants] = useState(false);
  const [isFetchingNutrition, setIsFetchingNutrition] = useState(false);
  const [showNutrients, setShowNutrients] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);

  const loadMenu = useCallback(
    async (restaurant: DiningSpot) => {
      setIsLoadingMenu(true);
      try {
        // Use admin function to include unavailable items
        const menuData = await getRestaurantMenuForAdmin(restaurant.id);
        setMenu(menuData);
      } catch (error) {
        logger.error(
          "[MenuManagement] Error loading menu for restaurant:",
          restaurant.id,
          error,
        );
        setMenu([]);
        showAlertStable({
          title: "Error Loading Menu",
          message: `Failed to load menu for "${restaurant.name}". The restaurant may have incomplete details or there may be a database issue. You can still add menu sections and items.`,
          buttons: [{ text: "OK" }],
        });
      } finally {
        setIsLoadingMenu(false);
      }
    },
    [showAlertStable],
  );

  const runLoadMenu = useCallback(
    async (restaurant: DiningSpot) => {
      if (isMenuRefreshInProgressRef.current) {
        hasPendingMenuRefreshRef.current = true;
        return;
      }

      do {
        hasPendingMenuRefreshRef.current = false;
        isMenuRefreshInProgressRef.current = true;
        try {
          await loadMenu(restaurant);
        } finally {
          isMenuRefreshInProgressRef.current = false;
        }
      } while (hasPendingMenuRefreshRef.current);
    },
    [loadMenu],
  );

  const loadRestaurants = useCallback(async () => {
    setLoadError(null);
    try {
      // Pass ownerOnly flag to only show owner's restaurants (not all for admins)
      const spots = await getOwnedRestaurants(isOwnerOnly);
      setRestaurants(spots);

      if (spots.length === 0) {
        if (isOwnerOnly) {
          setLoadError(
            "No restaurants found. You need to own a restaurant to manage its menu.",
          );
        } else {
          setLoadError(
            "No restaurants found. Please create a restaurant first or check admin privileges.",
          );
        }
      }

      // Auto-select if only one restaurant (skip selection screen)
      if (spots.length === 1) {
        setSelectedRestaurant(spots[0]);
        void runLoadMenu(spots[0]);
      }
    } catch (error) {
      logger.error("[MenuManagement] Error loading restaurants:", error);
      setLoadError(
        "Failed to load restaurants. Please check your connection and try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [isOwnerOnly, runLoadMenu]);

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  const handleRefresh = useCallback(async () => {
    if (!selectedRestaurant) {
      setIsRefreshing(true);
      await loadRestaurants();
      setIsRefreshing(false);
    } else {
      setIsRefreshing(true);
      await runLoadMenu(selectedRestaurant);
      setIsRefreshing(false);
    }
  }, [loadRestaurants, runLoadMenu, selectedRestaurant]);
  const handleRefreshStable = useStableCallback(handleRefresh);

  useFocusEffect(
    useCallback(() => {
      void handleRefreshStable();
    }, [handleRefreshStable]),
  );

  const handleSelectRestaurant = (restaurant: DiningSpot) => {
    setSelectedRestaurant(restaurant);
    void runLoadMenu(restaurant);
  };

  useEffect(() => {
    setIsBulkMode(false);
    setSelectedItemIds(new Set());
    setBulkTargetSectionId("");
  }, [selectedRestaurant?.id]);

  // Real-time synchronization: Refresh menu when changes detected
  useEffect(() => {
    if (!selectedRestaurant) return;

    logger.log("[MenuManagement] Setting up real-time subscriptions");

    const scheduleRealtimeMenuRefresh = () => {
      if (menuRefreshTimeoutRef.current) {
        clearTimeout(menuRefreshTimeoutRef.current);
      }
      menuRefreshTimeoutRef.current = setTimeout(() => {
        void runLoadMenu(selectedRestaurant);
      }, 300);
    };

    // Subscribe to menu items changes
    const menuItemsChannel = subscribeToMenuItemsChanges((payload) => {
      logger.log(
        "[MenuManagement] Menu item changed, refreshing menu:",
        payload.eventType,
      );
      scheduleRealtimeMenuRefresh();
    });

    // Subscribe to menu categories changes
    const categoriesChannel = subscribeToMenuCategoriesChanges((payload) => {
      logger.log(
        "[MenuManagement] Menu category changed, refreshing menu:",
        payload.eventType,
      );
      scheduleRealtimeMenuRefresh();
    });

    // Subscribe to menu item variants changes
    const variantsChannel = subscribeToMenuItemVariantsChanges((payload) => {
      logger.log(
        "[MenuManagement] Menu item variant changed, refreshing menu:",
        payload.eventType,
      );
      scheduleRealtimeMenuRefresh();
    });

    realtimeChannelsRef.current = [
      menuItemsChannel,
      categoriesChannel,
      variantsChannel,
    ];

    // Cleanup subscriptions
    return () => {
      logger.log("[MenuManagement] Cleaning up real-time subscriptions");
      if (menuRefreshTimeoutRef.current) {
        clearTimeout(menuRefreshTimeoutRef.current);
        menuRefreshTimeoutRef.current = null;
      }
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, [runLoadMenu, selectedRestaurant]);

  // ========================================================================
  // Section Management
  // ========================================================================

  const handleAddSection = () => {
    setEditingSection(null);
    setSectionForm({ name: "", description: "" });
    setSectionModalVisible(true);
  };

  const handleEditSection = (section: MenuCategoryWithItems) => {
    setEditingSection(section);
    setSectionForm({
      name: section.name,
      description: section.description || "",
    });
    setSectionModalVisible(true);
  };

  const handleSaveSection = async () => {
    // Validate section name
    const nameError = combineValidators(
      () => validateRequired(sectionForm.name, "Section name"),
      () => validateMinLength(sectionForm.name, 2, "Section name"),
      () => validateMaxLength(sectionForm.name, 50, "Section name"),
    );

    if (nameError) {
      showAlert({
        title: "Validation Error",
        message: nameError,
        buttons: [{ text: "OK" }],
      });
      return;
    }

    // Validate description if provided
    if (sectionForm.description && sectionForm.description.trim()) {
      const descError = validateMaxLength(
        sectionForm.description,
        200,
        "Description",
      );
      if (descError) {
        showAlert({
          title: "Validation Error",
          message: descError,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (!selectedRestaurant) return;

    try {
      const sanitizedName = sanitizeInput(sectionForm.name);
      // Use null to actually clear the description from database when empty
      const sanitizedDesc = sectionForm.description.trim()
        ? sanitizeInput(sectionForm.description)
        : null;

      if (editingSection) {
        // Update existing section
        await updateMenuCategory(editingSection.id, {
          name: sanitizedName,
          description: sanitizedDesc,
        });
        showAlert({
          title: "Section Updated ✓",
          message: `"${sanitizedName}" has been updated.`,
          buttons: [{ text: "OK" }],
        });
      } else {
        // Create new section
        await createMenuCategory(
          selectedRestaurant.id,
          sanitizedName,
          sanitizedDesc,
          menu.length,
        );
        showAlert({
          title: "Section Created ✓",
          message: `"${sanitizedName}" has been added to your menu.`,
          buttons: [{ text: "OK" }],
        });
      }

      setSectionModalVisible(false);
      loadMenu(selectedRestaurant);
    } catch (error) {
      logger.error("[MenuManagement] Error saving section:", error);
      showAlert({
        title: "Couldn't Save Section",
        message:
          "Something went wrong while saving. Please check your connection and try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const handleDeleteSection = (section: MenuCategoryWithItems) => {
    showAlert({
      title: "Delete Section?",
      message: `This will permanently remove "${section.name}" and all ${section.items?.length || 0} items in it. This cannot be undone.`,
      buttons: [
        { text: "Keep", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const previousMenu = [...menu];
            try {
              setMenu((prev) => prev.filter((candidate) => candidate.id !== section.id));
              await deleteMenuCategory(section.id);
              showAlert({
                title: "Section Deleted",
                message: `"${section.name}" and all its items have been removed.`,
                buttons: [{ text: "OK" }],
              });
            } catch (error) {
              setMenu(previousMenu);
              logger.error("[MenuManagement] Error deleting section:", error);
              showAlert({
                title: "Couldn't Delete Section",
                message: "Something went wrong. Please try again.",
                buttons: [{ text: "OK" }],
              });
            }
          },
        },
      ],
    });
  };

  const _handleDragEndSections = async (
    reorderedSections: MenuCategoryWithItems[],
  ) => {
    try {
      setMenu(reorderedSections); // Optimistic update

      // Update display orders in database
      const updates = reorderedSections.map((section, index) => ({
        id: section.id,
        display_order: index,
      }));

      if (selectedRestaurant) {
        await updateCategoryDisplayOrders(updates, selectedRestaurant.id);
      }

      // Refresh to ensure sync
      if (selectedRestaurant) {
        await loadMenu(selectedRestaurant);
      }
    } catch (error) {
      logger.error("[MenuManagement] Error updating section order:", error);
      // Revert on error
      if (selectedRestaurant) {
        await loadMenu(selectedRestaurant);
      }
      showAlert({
        title: "Couldn't Reorder Sections",
        message: "Something went wrong. Please try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const handleDragEndItems = async (
    sectionId: string,
    reorderedItems: MenuItem[],
  ) => {
    try {
      // Optimistic update
      const newMenu = menu.map((section) => {
        if (section.id === sectionId) {
          return { ...section, items: reorderedItems };
        }
        return section;
      });
      setMenu(newMenu);

      // Update display orders in database
      const updates = reorderedItems.map((item, index) => ({
        id: item.id,
        display_order: index,
      }));

      if (selectedRestaurant) {
        await updateItemDisplayOrders(updates, selectedRestaurant.id);
      }

      // Refresh to ensure sync
      if (selectedRestaurant) {
        await loadMenu(selectedRestaurant);
      }
    } catch (error) {
      logger.error("[MenuManagement] Error updating item order:", error);
      // Revert on error
      if (selectedRestaurant) {
        await loadMenu(selectedRestaurant);
      }
      showAlert({
        title: "Couldn't Reorder Items",
        message: "Something went wrong. Please try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  // ========================================================================
  // Item Management
  // ========================================================================

  const handleAddItem = (section: MenuCategoryWithItems) => {
    setEditingItem(null);
    setSelectedSectionForItem(section);
    setItemForm({
      name: "",
      description: "",
      price: "",
      serving_size: "",
      spice_level: "0",
      calories: "",
      protein_g: "",
      carbs_g: "",
      fat_g: "",
      fiber_g: "",
      sugar_g: "",
      saturated_fat_g: "",
      cholesterol_mg: "",
      sodium_mg: "",
      allergens: [],
      is_popular: false,
      has_variants: false,
      is_available: true,
    });
    setItemModalVisible(true);
  };

  const handleEditItem = async (
    item: MenuItem,
    section: MenuCategoryWithItems,
  ) => {
    setEditingItem(item);
    setSelectedSectionForItem(section);
    setItemForm({
      name: item.name,
      description: item.description || "",
      price: item.price.toString(),
      serving_size: item.serving_size || "",
      spice_level: (item.spice_level || 0).toString(),
      calories: item.calories ? item.calories.toString() : "",
      protein_g: item.protein_g ? item.protein_g.toString() : "",
      carbs_g: item.carbs_g ? item.carbs_g.toString() : "",
      fat_g: item.fat_g ? item.fat_g.toString() : "",
      fiber_g: item.fiber_g ? item.fiber_g.toString() : "",
      sugar_g: item.sugar_g ? item.sugar_g.toString() : "",
      saturated_fat_g: item.saturated_fat_g
        ? item.saturated_fat_g.toString()
        : "",
      cholesterol_mg: item.cholesterol_mg ? item.cholesterol_mg.toString() : "",
      sodium_mg: item.sodium_mg ? item.sodium_mg.toString() : "",
      allergens: item.allergens || [],
      is_popular: item.is_popular,
      has_variants: item.has_variants || false,
      is_available: item.is_available !== undefined ? item.is_available : true,
    });

    // Load variants if the item has them
    if (item.has_variants) {
      await loadItemVariants(item.id);
    } else {
      setItemVariants([]);
    }

    setItemModalVisible(true);
  };

  const loadItemVariants = async (menuItemId: string) => {
    setIsLoadingVariants(true);
    try {
      const variants = await getMenuItemVariants(menuItemId);
      setItemVariants(variants);
    } catch (error) {
      logger.error("[MenuManagement] Error loading variants:", error);
      setItemVariants([]);
    } finally {
      setIsLoadingVariants(false);
    }
  };

  const handleFetchNutrition = async () => {
    if (!itemForm.name.trim()) {
      showAlert({
        title: "Item Name Required",
        message: "Please enter the item name before fetching nutrition data.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setIsFetchingNutrition(true);
    try {
      // Parse serving size if provided
      const servingGrams = itemForm.serving_size
        ? parseServingSizeToGrams(itemForm.serving_size)
        : undefined;

      const result = await getNutritionWithFallback(itemForm.name, {
        portionGrams: servingGrams || 100,
      });

      if (result && result.data) {
        const nutrition = result.data;
        // Update the form with fetched nutrition data
        setItemForm((prev) => ({
          ...prev,
          calories: Math.round(nutrition.calories).toString(),
          protein_g: nutrition.protein_g ? nutrition.protein_g.toFixed(1) : "",
          carbs_g: nutrition.carbs_g ? nutrition.carbs_g.toFixed(1) : "",
          fat_g: nutrition.fat_g ? nutrition.fat_g.toFixed(1) : "",
          fiber_g: nutrition.fiber_g ? nutrition.fiber_g.toFixed(1) : "",
          sugar_g: nutrition.sugar_g ? nutrition.sugar_g.toFixed(1) : "",
          saturated_fat_g: nutrition.saturated_fat_g
            ? nutrition.saturated_fat_g.toFixed(1)
            : "",
          cholesterol_mg: nutrition.cholesterol_mg
            ? Math.round(nutrition.cholesterol_mg).toString()
            : "",
          sodium_mg: nutrition.sodium_mg
            ? Math.round(nutrition.sodium_mg).toString()
            : "",
        }));

        showAlert({
          title: "Nutrition Data Fetched",
          message:
            `Found nutrition data for "${itemForm.name}":\n\n` +
            `• Calories: ${Math.round(nutrition.calories)} kcal\n` +
            `• Protein: ${nutrition.protein_g?.toFixed(1)}g\n` +
            `• Carbs: ${nutrition.carbs_g?.toFixed(1)}g\n` +
            `• Fat: ${nutrition.fat_g?.toFixed(1)}g\n\n` +
            `Per ${servingGrams || 100}g serving (Source: ${result.source}).\n\n` +
            `The form has been updated with the fetched data.`,
          buttons: [{ text: "OK" }],
        });
      } else {
        showAlert({
          title: "No Data Found",
          message: `Could not find nutrition data for "${itemForm.name}". You can enter calories manually or try a different item name.`,
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      logger.error("[MenuManagement] Error fetching nutrition:", error);
      showAlert({
        title: "Couldn't Fetch Nutrition",
        message:
          "We couldn't get nutrition data right now. Please try again or enter the values manually.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsFetchingNutrition(false);
    }
  };

  // Handler to fetch nutrition for existing menu item and save to DB
  const handleFetchNutritionForExistingItem = async (item: MenuItem) => {
    setIsFetchingNutrition(true);
    try {
      const updatedItem = await fetchNutritionForMenuItem(item.id);

      if (updatedItem) {
        showAlert({
          title: "Nutrition Updated",
          message:
            `Nutrition data for "${item.name}" has been updated:\n\n` +
            `• Calories: ${Math.round(updatedItem.calories || 0)} kcal\n` +
            `• Protein: ${updatedItem.protein_g?.toFixed(1) || "N/A"}g\n` +
            `• Carbs: ${updatedItem.carbs_g?.toFixed(1) || "N/A"}g\n` +
            `• Fat: ${updatedItem.fat_g?.toFixed(1) || "N/A"}g`,
          buttons: [{ text: "OK" }],
        });

        // Refresh menu to show updated data
        if (selectedRestaurant) {
          await loadMenu(selectedRestaurant);
        }
      } else {
        showAlert({
          title: "No Data Found",
          message: `Could not find nutrition data for "${item.name}".`,
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      logger.error(
        "[MenuManagement] Error fetching nutrition for item:",
        error,
      );
      showAlert({
        title: "Couldn't Fetch Nutrition",
        message:
          "We couldn't get nutrition data right now. Please try again later.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsFetchingNutrition(false);
    }
  };

  const handleSaveItem = async () => {
    // Validate item name
    const nameError = combineValidators(
      () => validateRequired(itemForm.name, "Item name"),
      () => validateMinLength(itemForm.name, 2, "Item name"),
      () => validateMaxLength(itemForm.name, 100, "Item name"),
    );

    if (nameError) {
      showAlert({
        title: "Validation Error",
        message: nameError,
        buttons: [{ text: "OK" }],
      });
      return;
    }

    // Validate description if provided
    if (itemForm.description && itemForm.description.trim()) {
      const descError = validateMaxLength(
        itemForm.description,
        500,
        "Description",
      );
      if (descError) {
        showAlert({
          title: "Validation Error",
          message: descError,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    // Validate price for non-variant items. For variant items, preserve existing base
    // price so we don't overwrite it with zero.
    let price =
      editingItem?.price !== undefined && editingItem?.price !== null
        ? editingItem.price
        : 0;
    if (!itemForm.has_variants) {
      const priceError = combineValidators(
        () => validateRequired(itemForm.price, "Price"),
        () => validateNumber(itemForm.price, 0, 100000),
      );

      if (priceError) {
        showAlert({
          title: "Validation Error",
          message: priceError,
          buttons: [{ text: "OK" }],
        });
        return;
      }

      price = parseFloat(itemForm.price);
    } else {
      // New variant items should still keep a valid base price for search/sorting
      // until variants are added.
      const typedPrice = parseFloat(itemForm.price);
      if (Number.isFinite(typedPrice) && typedPrice >= 0) {
        price = typedPrice;
      }
    }

    // Validate optional numeric fields
    if (itemForm.spice_level && itemForm.spice_level.trim()) {
      const spiceError = validateNumber(itemForm.spice_level, 0, 5);
      if (spiceError) {
        showAlert({
          title: "Validation Error",
          message: `Spice level ${spiceError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.calories && itemForm.calories.trim()) {
      const caloriesError = validateNumber(itemForm.calories, 0, 10000);
      if (caloriesError) {
        showAlert({
          title: "Validation Error",
          message: `Calories ${caloriesError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    // Validate nutrition fields
    if (itemForm.protein_g && itemForm.protein_g.trim()) {
      const proteinError = validateNumber(itemForm.protein_g, 0, 500);
      if (proteinError) {
        showAlert({
          title: "Validation Error",
          message: `Protein ${proteinError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.carbs_g && itemForm.carbs_g.trim()) {
      const carbsError = validateNumber(itemForm.carbs_g, 0, 500);
      if (carbsError) {
        showAlert({
          title: "Validation Error",
          message: `Carbs ${carbsError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.fat_g && itemForm.fat_g.trim()) {
      const fatError = validateNumber(itemForm.fat_g, 0, 500);
      if (fatError) {
        showAlert({
          title: "Validation Error",
          message: `Fat ${fatError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.fiber_g && itemForm.fiber_g.trim()) {
      const fiberError = validateNumber(itemForm.fiber_g, 0, 100);
      if (fiberError) {
        showAlert({
          title: "Validation Error",
          message: `Fiber ${fiberError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.sugar_g && itemForm.sugar_g.trim()) {
      const sugarError = validateNumber(itemForm.sugar_g, 0, 200);
      if (sugarError) {
        showAlert({
          title: "Validation Error",
          message: `Sugar ${sugarError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.saturated_fat_g && itemForm.saturated_fat_g.trim()) {
      const satFatError = validateNumber(itemForm.saturated_fat_g, 0, 200);
      if (satFatError) {
        showAlert({
          title: "Validation Error",
          message: `Saturated fat ${satFatError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.cholesterol_mg && itemForm.cholesterol_mg.trim()) {
      const cholesterolError = validateNumber(itemForm.cholesterol_mg, 0, 1000);
      if (cholesterolError) {
        showAlert({
          title: "Validation Error",
          message: `Cholesterol ${cholesterolError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (itemForm.sodium_mg && itemForm.sodium_mg.trim()) {
      const sodiumError = validateNumber(itemForm.sodium_mg, 0, 5000);
      if (sodiumError) {
        showAlert({
          title: "Validation Error",
          message: `Sodium ${sodiumError.toLowerCase()}`,
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (!selectedRestaurant || !selectedSectionForItem) return;

    try {
      const sanitizedName = sanitizeInput(itemForm.name);
      // Use null instead of undefined to actually clear the field in database
      const sanitizedDesc = itemForm.description.trim()
        ? sanitizeInput(itemForm.description)
        : null;
      const sanitizedServingSize = itemForm.serving_size
        ? sanitizeInput(itemForm.serving_size)
        : undefined;

      if (editingItem) {
        // Update existing item
        await updateMenuItem(editingItem.id, {
          name: sanitizedName,
          description: sanitizedDesc,
          price: price,
          serving_size: sanitizedServingSize,
          // Fix: check for empty/whitespace before parsing, preserves zero values
          spice_level:
            itemForm.spice_level && itemForm.spice_level.trim()
              ? parseInt(itemForm.spice_level)
              : undefined,
          calories:
            itemForm.calories && itemForm.calories.trim()
              ? parseInt(itemForm.calories)
              : undefined,
          protein_g:
            itemForm.protein_g && itemForm.protein_g.trim()
              ? parseFloat(itemForm.protein_g)
              : undefined,
          carbs_g:
            itemForm.carbs_g && itemForm.carbs_g.trim()
              ? parseFloat(itemForm.carbs_g)
              : undefined,
          fat_g:
            itemForm.fat_g && itemForm.fat_g.trim()
              ? parseFloat(itemForm.fat_g)
              : undefined,
          fiber_g:
            itemForm.fiber_g && itemForm.fiber_g.trim()
              ? parseFloat(itemForm.fiber_g)
              : undefined,
          sugar_g:
            itemForm.sugar_g && itemForm.sugar_g.trim()
              ? parseFloat(itemForm.sugar_g)
              : undefined,
          saturated_fat_g:
            itemForm.saturated_fat_g && itemForm.saturated_fat_g.trim()
              ? parseFloat(itemForm.saturated_fat_g)
              : undefined,
          cholesterol_mg:
            itemForm.cholesterol_mg && itemForm.cholesterol_mg.trim()
              ? parseFloat(itemForm.cholesterol_mg)
              : undefined,
          sodium_mg:
            itemForm.sodium_mg && itemForm.sodium_mg.trim()
              ? parseFloat(itemForm.sodium_mg)
              : undefined,
          nutrition_source:
            (itemForm.protein_g && itemForm.protein_g.trim()) ||
            (itemForm.carbs_g && itemForm.carbs_g.trim()) ||
            (itemForm.fat_g && itemForm.fat_g.trim())
              ? "manual"
              : undefined,
          allergens:
            itemForm.allergens.length > 0 ? itemForm.allergens : undefined,
          is_popular: itemForm.is_popular,
          has_variants: itemForm.has_variants,
          is_available: itemForm.is_available,
        });

        // Record price change update if price changed
        if (editingItem.price !== price) {
          recordPriceChangeUpdate(
            selectedRestaurant.id,
            selectedRestaurant.name,
            sanitizedName,
            editingItem.price,
            price,
          ).catch((err) =>
            logger.warn("[MenuManagement] Failed to record price update:", err),
          );
        }

        showAlert({
          title: "Item Updated ✓",
          message: `"${sanitizedName}" has been updated.`,
          buttons: [{ text: "OK" }],
        });
      } else {
        // Create new item
        await createMenuItem(selectedSectionForItem.id, selectedRestaurant.id, {
          name: sanitizedName,
          description: sanitizedDesc,
          price: price,
          serving_size: sanitizedServingSize,
          // Fix: Check if field has value before parsing to preserve zero values
          spice_level:
            itemForm.spice_level && itemForm.spice_level.trim()
              ? parseInt(itemForm.spice_level)
              : undefined,
          calories:
            itemForm.calories && itemForm.calories.trim()
              ? parseInt(itemForm.calories)
              : undefined,
          protein_g:
            itemForm.protein_g && itemForm.protein_g.trim()
              ? parseFloat(itemForm.protein_g)
              : undefined,
          carbs_g:
            itemForm.carbs_g && itemForm.carbs_g.trim()
              ? parseFloat(itemForm.carbs_g)
              : undefined,
          fat_g:
            itemForm.fat_g && itemForm.fat_g.trim()
              ? parseFloat(itemForm.fat_g)
              : undefined,
          fiber_g:
            itemForm.fiber_g && itemForm.fiber_g.trim()
              ? parseFloat(itemForm.fiber_g)
              : undefined,
          sugar_g:
            itemForm.sugar_g && itemForm.sugar_g.trim()
              ? parseFloat(itemForm.sugar_g)
              : undefined,
          saturated_fat_g:
            itemForm.saturated_fat_g && itemForm.saturated_fat_g.trim()
              ? parseFloat(itemForm.saturated_fat_g)
              : undefined,
          cholesterol_mg:
            itemForm.cholesterol_mg && itemForm.cholesterol_mg.trim()
              ? parseFloat(itemForm.cholesterol_mg)
              : undefined,
          sodium_mg:
            itemForm.sodium_mg && itemForm.sodium_mg.trim()
              ? parseFloat(itemForm.sodium_mg)
              : undefined,
          nutrition_source:
            (itemForm.protein_g && itemForm.protein_g.trim()) ||
            (itemForm.carbs_g && itemForm.carbs_g.trim()) ||
            (itemForm.fat_g && itemForm.fat_g.trim())
              ? "manual"
              : undefined,
          allergens:
            itemForm.allergens.length > 0 ? itemForm.allergens : undefined,
          is_popular: itemForm.is_popular,
          is_available: itemForm.is_available,
          display_order: selectedSectionForItem.items.length,
        });

        // Record new item update
        recordNewItemUpdate(
          selectedRestaurant.id,
          selectedRestaurant.name,
          sanitizedName,
          price,
        ).catch((err) =>
          logger.warn(
            "[MenuManagement] Failed to record new item update:",
            err,
          ),
        );

        showAlert({
          title: "Item Added ✓",
          message: `"${sanitizedName}" has been added to the menu.`,
          buttons: [{ text: "OK" }],
        });
      }

      setItemModalVisible(false);
      loadMenu(selectedRestaurant);
    } catch (error) {
      logger.error("[MenuManagement] Error saving item:", error);
      showAlert({
        title: "Couldn't Save Item",
        message:
          "Something went wrong while saving. Please check your connection and try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const handleDeleteItem = (item: MenuItem) => {
    showAlert({
      title: "Delete Menu Item?",
      message: `This will permanently remove "${item.name}" from your menu. This cannot be undone.`,
      buttons: [
        { text: "Keep", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const previousMenu = [...menu];
            try {
              setMenu((prev) =>
                prev.map((section) => ({
                  ...section,
                  items: section.items.filter((candidate) => candidate.id !== item.id),
                })),
              );
              await deleteMenuItem(item.id);
              showAlert({
                title: "Item Deleted",
                message: `"${item.name}" has been removed from the menu.`,
                buttons: [{ text: "OK" }],
              });
            } catch (error) {
              setMenu(previousMenu);
              logger.error("[MenuManagement] Error deleting item:", error);
              showAlert({
                title: "Couldn't Delete Item",
                message: "Something went wrong. Please try again.",
                buttons: [{ text: "OK" }],
              });
            }
          },
        },
      ],
    });
  };

  const toggleItemSelection = useCallback((item: MenuItem) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) {
        next.delete(item.id);
      } else {
        next.add(item.id);
      }
      return next;
    });
  }, []);

  const toggleItemAvailability = useCallback(
    async (item: MenuItem) => {
      const previousMenu = [...menu];
      const nextValue = !item.is_available;

      setPendingAvailabilityItemIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });

      setMenu((prev) =>
        prev.map((section) => ({
          ...section,
          items: section.items.map((candidate) =>
            candidate.id === item.id
              ? { ...candidate, is_available: nextValue }
              : candidate,
          ),
        })),
      );

      try {
        await updateMenuItem(item.id, { is_available: nextValue });
      } catch (error) {
        setMenu(previousMenu);
        logger.error("[MenuManagement] Error toggling availability:", error);
        showAlert({
          title: "Couldn't Update Visibility",
          message: "Something went wrong. Please try again.",
          buttons: [{ text: "OK" }],
        });
      } finally {
        setPendingAvailabilityItemIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
      }
    },
    [menu, showAlert],
  );

  const applyBulkAction = useCallback(async () => {
    if (!selectedRestaurant) return;
    if (selectedItemIds.size === 0) {
      showAlert({
        title: "No Items Selected",
        message: "Select at least one item first.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const selectedIds = new Set(selectedItemIds);
    const selectedItems = menu
      .flatMap((section) => section.items)
      .filter((item) => selectedIds.has(item.id));

    if (selectedItems.length === 0) return;

    if (bulkActionType === "price") {
      const parsed = parseFloat(bulkPriceValue);
      if (Number.isNaN(parsed)) {
        showAlert({
          title: "Invalid Price Value",
          message: "Enter a valid number for bulk price update.",
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    if (bulkActionType === "move_category" && !bulkTargetSectionId) {
      showAlert({
        title: "Select Target Section",
        message: "Choose a destination section before moving items.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const previousMenu = [...menu];

    const computeNewPrice = (price: number): number => {
      const parsed = parseFloat(bulkPriceValue);
      if (bulkPriceMode === "percent") {
        const adjusted = price + price * (parsed / 100);
        return Math.max(0, Number(adjusted.toFixed(2)));
      }
      return Math.max(0, Number((price + parsed).toFixed(2)));
    };

    let optimisticMenu = [...menu];

    if (bulkActionType === "price") {
      optimisticMenu = optimisticMenu.map((section) => ({
        ...section,
        items: section.items.map((item) =>
          selectedIds.has(item.id)
            ? { ...item, price: computeNewPrice(item.price) }
            : item,
        ),
      }));
    } else if (bulkActionType === "availability") {
      const nextAvailability = bulkAvailabilityValue === "available";
      optimisticMenu = optimisticMenu.map((section) => ({
        ...section,
        items: section.items.map((item) =>
          selectedIds.has(item.id)
            ? { ...item, is_available: nextAvailability }
            : item,
        ),
      }));
    } else if (bulkActionType === "move_category") {
      const movedItems = optimisticMenu
        .flatMap((section) => section.items)
        .filter((item) => selectedIds.has(item.id));
      optimisticMenu = optimisticMenu.map((section) => ({
        ...section,
        items:
          section.id === bulkTargetSectionId
            ? [
                ...section.items,
                ...movedItems.map((item) => ({
                  ...item,
                  section_id: bulkTargetSectionId,
                })),
              ]
            : section.items.filter((item) => !selectedIds.has(item.id)),
      }));
    }

    setMenu(optimisticMenu);
    setBulkModalVisible(false);

    try {
      if (bulkActionType === "price") {
        await Promise.all(
          selectedItems.map((item) =>
            updateMenuItem(item.id, { price: computeNewPrice(item.price) }),
          ),
        );
      } else if (bulkActionType === "availability") {
        const nextAvailability = bulkAvailabilityValue === "available";
        await Promise.all(
          selectedItems.map((item) =>
            updateMenuItem(item.id, { is_available: nextAvailability }),
          ),
        );
      } else if (bulkActionType === "move_category") {
        const targetSection = optimisticMenu.find(
          (section) => section.id === bulkTargetSectionId,
        );
        const movedItems = targetSection
          ? targetSection.items.filter((item) => selectedIds.has(item.id))
          : [];

        await Promise.all(
          movedItems.map((item, index) =>
            updateMenuItem(item.id, {
              section_id: bulkTargetSectionId,
              display_order:
                (targetSection?.items.length || movedItems.length) -
                movedItems.length +
                index,
            }),
          ),
        );

        await Promise.all(
          optimisticMenu.map((section) =>
            updateItemDisplayOrders(
              section.items.map((item, index) => ({
                id: item.id,
                display_order: index,
              })),
              selectedRestaurant.id,
            ),
          ),
        );
      }

      setSelectedItemIds(new Set());
      setIsBulkMode(false);
    } catch (error) {
      setMenu(previousMenu);
      logger.error("[MenuManagement] Error applying bulk action:", error);
      showAlert({
        title: "Bulk Action Failed",
        message: "Some changes could not be saved. Nothing was applied.",
        buttons: [{ text: "OK" }],
      });
    }
  }, [
    bulkActionType,
    bulkAvailabilityValue,
    bulkPriceMode,
    bulkPriceValue,
    bulkTargetSectionId,
    menu,
    selectedItemIds,
    selectedRestaurant,
    showAlert,
  ]);

  // Move section up or down in display order
  const handleMoveSection = async (
    section: MenuCategoryWithItems,
    direction: "up" | "down",
  ) => {
    if (!selectedRestaurant) return;

    const currentIndex = menu.findIndex((s) => s.id === section.id);
    const targetIndex =
      direction === "up" ? currentIndex - 1 : currentIndex + 1;

    // Check bounds
    if (targetIndex < 0 || targetIndex >= menu.length) return;

    // 1. Snapshot previous state for rollback
    const previousMenu = [...menu];

    try {
      // Create new order array by swapping
      const newOrder = [...menu];
      [newOrder[currentIndex], newOrder[targetIndex]] = [
        newOrder[targetIndex],
        newOrder[currentIndex],
      ];
      setMenu(newOrder); // Update UI immediately

      // Update display orders
      const orderedCategories = newOrder.map((s, index) => ({
        id: s.id,
        display_order: index,
      }));

      await updateCategoryDisplayOrders(
        orderedCategories,
        selectedRestaurant.id,
      );

      // Refresh menu
      // No loadMenu() needed - UI is already updated
    } catch (error) {
      // 4. Rollback on error
      setMenu(previousMenu);
      logger.error("[MenuManagement] Error moving section:", error);
      showAlert({
        title: "Couldn't Reorder",
        message: "Something went wrong. Please try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  // Move item up or down within its section
  const handleMoveItem = async (
    section: MenuCategoryWithItems,
    item: MenuItem,
    direction: "up" | "down",
  ) => {
    if (!selectedRestaurant) return;

    const currentIndex = section.items.findIndex((i) => i.id === item.id);
    const targetIndex =
      direction === "up" ? currentIndex - 1 : currentIndex + 1;

    // Check bounds
    if (targetIndex < 0 || targetIndex >= section.items.length) return;

    // 1. Snapshot previous state for rollback
    const previousMenu = [...menu];
    try {
      // Create new order array by swapping
      const newOrder = [...section.items];
      [newOrder[currentIndex], newOrder[targetIndex]] = [
        newOrder[targetIndex],
        newOrder[currentIndex],
      ];

      // 2. Optimistic Update
      const newMenu = menu.map((s) =>
        s.id === section.id ? { ...s, items: newOrder } : s,
      );
      setMenu(newMenu);

      // Update display orders
      const orderedItems = newOrder.map((i, index) => ({
        id: i.id,
        display_order: index,
      }));

      await updateItemDisplayOrders(orderedItems, selectedRestaurant.id);

      // Refresh menu
      // No loadMenu() needed - UI is already updated
    } catch (error) {
      // 4. Rollback on error
      setMenu(previousMenu);
      logger.error("[MenuManagement] Error moving item:", error);
      showAlert({
        title: "Couldn't Reorder",
        message: "Something went wrong. Please try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  // Stable callbacks for performance optimization
  const onEditSectionStable = useStableCallback(handleEditSection);
  const onDeleteSectionStable = useStableCallback(handleDeleteSection);
  const onAddItemStable = useStableCallback(handleAddItem); // Maps to 'onAddSection' prop in MenuSectionRow
  const _onReorderItemsStable = useStableCallback(handleDragEndItems);
  const onFetchNutritionItemStable = useStableCallback(
    handleFetchNutritionForExistingItem,
  );
  const onEditItemStable = useStableCallback(handleEditItem);
  const onDeleteItemStable = useStableCallback(handleDeleteItem);
  const _onAddSectionStable = useStableCallback(handleAddSection); // For top-level button, if needed elsewhere

  if (isLoading) {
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

  return (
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
            paddingTop: insets.top + 16,
          },
        ]}
      >
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
        </SimplePressable>
        <View style={styles.headerTitleWrap}>
          <ThemedText style={styles.headerTitle} numberOfLines={1}>
            {isOwnerOnly ? "Menu Management" : "Admin Menu Management"}
          </ThemedText>
          <ThemedText
            style={styles.headerSubtitle}
            color="secondary"
            numberOfLines={1}
          >
            {isOwnerOnly
              ? "Manage sections and items for your stall"
              : "Choose a stall and update sections, items, and prices"}
          </ThemedText>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {!selectedRestaurant ? (
        /* Restaurant Selection */
        <ScrollView
          style={styles.scrollView}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
            />
          }
        >
          <View style={styles.section}>
            <ThemedText variant="subtitle" style={styles.sectionTitle}>
              {isOwnerOnly ? "Select Your Stall" : "Select a Stall to Manage"}
            </ThemedText>

            {/* Show error message if no restaurants found */}
            {loadError && restaurants.length === 0 ? (
              <View
                style={[
                  styles.emptyState,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={48}
                  color={theme.colors.warning}
                />
                <ThemedText
                  variant="body"
                  style={{ marginTop: 12, textAlign: "center" }}
                >
                  {loadError}
                </ThemedText>
                <SimplePressable
                  style={[
                    styles.retryButton,
                    { backgroundColor: theme.colors.primary },
                  ]}
                  onPress={loadRestaurants}
                >
                  <Ionicons
                    name="refresh"
                    size={18}
                    color={theme.colors.textInverse}
                  />
                  <Text
                    style={{
                      color: theme.colors.textInverse,
                      marginLeft: 8,
                      fontWeight: "600",
                    }}
                  >
                    Retry
                  </Text>
                </SimplePressable>
              </View>
            ) : null}

            {restaurants.map((restaurant) => (
              <SimplePressable
                key={restaurant.id}
                style={[
                  styles.restaurantCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                  },
                ]}
                onPress={() => handleSelectRestaurant(restaurant)}
              >
                <View style={styles.restaurantInfo}>
                  <Text
                    style={[
                      styles.restaurantName,
                      { color: theme.colors.text },
                    ]}
                  >
                    {restaurant.name}
                  </Text>
                  {restaurant.food_category ? (
                    <Text
                      style={[
                        styles.restaurantCategory,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {restaurant.food_category}
                    </Text>
                  ) : null}
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={24}
                  color={theme.colors.textSecondary}
                />
              </SimplePressable>
            ))}
          </View>
        </ScrollView>
      ) : (
        /* Menu Management */
        <View style={{ flex: 1 }}>
          {/* Selected Restaurant Header */}
          <View
            style={[
              styles.selectedHeader,
              {
                backgroundColor: theme.colors.surface,
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            {/* Only show back arrow if there are multiple restaurants */}
            {restaurants.length > 1 && (
              <SimplePressable onPress={() => setSelectedRestaurant(null)}>
                <Ionicons
                  name="arrow-back"
                  size={20}
                  color={theme.colors.primary}
                />
              </SimplePressable>
            )}
          <View
            style={{ flex: 1, marginLeft: restaurants.length > 1 ? 12 : 0 }}
          >
              <Text style={[styles.selectedName, { color: theme.colors.text }]}>
                {selectedRestaurant.name}
              </Text>
              <Text
                style={[
                  styles.selectedSubtext,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {menu.length} sections,{" "}
                {menu.reduce((sum, s) => sum + s.items.length, 0)} items
                {isBulkMode ? ` • ${selectedItemIds.size} selected` : ""}
              </Text>
              <View style={styles.selectedStatusRow}>
                <FeatureSyncBadge
                  label="Menu"
                  trackedOperations={["UPDATE_MENU_ITEM"]}
                />
              </View>
            </View>
            <View style={styles.sectionActions}>
              <SimplePressable
                style={[
                  styles.addButton,
                  {
                    backgroundColor: isBulkMode
                      ? theme.colors.surface
                      : theme.colors.primary,
                    borderWidth: isBulkMode ? 1 : 0,
                    borderColor: theme.colors.border,
                  },
                ]}
                onPress={() => {
                  if (isBulkMode) {
                    setIsBulkMode(false);
                    setSelectedItemIds(new Set());
                    return;
                  }
                  setIsBulkMode(true);
                }}
              >
                <Ionicons
                  name={isBulkMode ? "close" : "layers-outline"}
                  size={18}
                  color={isBulkMode ? theme.colors.text : theme.colors.textInverse}
                />
                <Text
                  style={[
                    styles.addButtonText,
                    {
                      color: isBulkMode
                        ? theme.colors.text
                        : theme.colors.textInverse,
                    },
                  ]}
                >
                  {isBulkMode ? "Cancel" : "Bulk"}
                </Text>
              </SimplePressable>
              {isBulkMode && selectedItemIds.size > 0 ? (
                <SimplePressable
                  style={[
                    styles.addButton,
                    { backgroundColor: theme.colors.primary },
                  ]}
                  onPress={() => {
                    if (!bulkTargetSectionId && menu.length > 0) {
                      setBulkTargetSectionId(menu[0].id);
                    }
                    setBulkModalVisible(true);
                  }}
                >
                  <Ionicons
                    name="options-outline"
                    size={18}
                    color={theme.colors.textInverse}
                  />
                  <Text
                    style={[
                      styles.addButtonText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    Apply
                  </Text>
                </SimplePressable>
              ) : null}
              <SimplePressable
                style={[
                  styles.addButton,
                  { backgroundColor: theme.colors.primary },
                ]}
                onPress={handleAddSection}
              >
                <Ionicons name="add" size={20} color={theme.colors.textInverse} />
                <Text
                  style={[
                    styles.addButtonText,
                    { color: theme.colors.textInverse },
                  ]}
                >
                  Section
                </Text>
              </SimplePressable>
            </View>
          </View>

          {isLoadingMenu ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
          ) : (
            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  colors={[theme.colors.primary]}
                  tintColor={theme.colors.primary}
                />
              }
            >
              {menu.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons
                    name="restaurant-outline"
                    size={64}
                    color={theme.colors.border}
                  />
                  <Text
                    style={[
                      styles.emptyText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    No menu sections yet
                  </Text>
                  <Text
                    style={[
                      styles.emptySubtext,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Tap the &quot;+ Section&quot; button to add your first menu
                    section
                  </Text>
                </View>
              ) : (
                menu.map((section, index) => (
                  <MenuSectionRow
                    key={section.id}
                    section={section}
                    isFirst={index === 0}
                    isLast={index === menu.length - 1}
                    onMove={handleMoveSection}
                    onMoveItem={handleMoveItem}
                    theme={theme}
                    isOwnerOnly={isOwnerOnly}
                    onEditSection={onEditSectionStable}
                    onDeleteSection={onDeleteSectionStable}
                    onAddSection={onAddItemStable}
                    onFetchNutritionItem={onFetchNutritionItemStable}
                    isFetchingNutrition={isFetchingNutrition}
                    onToggleItemAvailability={toggleItemAvailability}
                    pendingAvailabilityItemIds={pendingAvailabilityItemIds}
                    bulkMode={isBulkMode}
                    selectedItemIds={selectedItemIds}
                    onToggleItemSelection={toggleItemSelection}
                    onEditItem={onEditItemStable}
                    onDeleteItem={onDeleteItemStable}
                  />
                ))
              )}
            </ScrollView>
          )}
        </View>
      )}

      {/* Section Modal */}
      <Modal
        visible={sectionModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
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
                paddingTop: insets.top + 16,
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            <ThemedText variant="title">
              {editingSection ? "Edit Section" : "New Section"}
            </ThemedText>
            <SimplePressable
              onPress={() => setSectionModalVisible(false)}
              hitSlop={16}
              style={{ padding: 4 }}
            >
              <Ionicons name="close" size={28} color={theme.colors.text} />
            </SimplePressable>
          </View>
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalContent}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
          >
            <ThemedText variant="subtitle" style={styles.label}>
              Section Name *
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
              value={sectionForm.name}
              onChangeText={(text) =>
                setSectionForm({ ...sectionForm, name: text })
              }
              placeholder="e.g., Appetizers, Main Course, Desserts"
              placeholderTextColor={theme.colors.textSecondary}
            />

            <ThemedText variant="subtitle" style={styles.label}>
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
              value={sectionForm.description}
              onChangeText={(text) =>
                setSectionForm({ ...sectionForm, description: text })
              }
              placeholder="Optional description"
              placeholderTextColor={theme.colors.textSecondary}
              multiline
              numberOfLines={3}
            />

            <SimplePressable
              style={[
                styles.saveButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={handleSaveSection}
            >
              <Text
                style={[
                  styles.saveButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                {editingSection ? "Update Section" : "Create Section"}
              </Text>
            </SimplePressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Item Modal */}
      <Modal
        visible={itemModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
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
                paddingTop: insets.top + 16,
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            <ThemedText variant="title">
              {editingItem ? "Edit Item" : "New Item"}
            </ThemedText>
            <SimplePressable
              onPress={() => setItemModalVisible(false)}
              hitSlop={16}
              style={{ padding: 4 }}
            >
              <Ionicons name="close" size={28} color={theme.colors.text} />
            </SimplePressable>
          </View>
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalContent}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={[
                styles.variantSetupCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <ThemedText variant="subtitle" style={styles.variantSetupTitle}>
                Pricing Setup
              </ThemedText>
              <Text
                style={[
                  styles.variantSetupDescription,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Choose one: single price or size variants.
              </Text>

              <SimplePressable
                style={styles.checkboxRow}
                onPress={() => {
                  const newHasVariants = !itemForm.has_variants;
                  setItemForm({
                    ...itemForm,
                    has_variants: newHasVariants,
                    price: newHasVariants ? "" : itemForm.price,
                  });
                  if (!newHasVariants) {
                    setItemVariants([]);
                  }
                }}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: itemForm.has_variants
                        ? theme.colors.primary
                        : theme.colors.border,
                      backgroundColor: itemForm.has_variants
                        ? theme.colors.primary + "15"
                        : "transparent",
                    },
                  ]}
                >
                  {itemForm.has_variants ? (
                    <Ionicons
                      name="checkmark"
                      size={18}
                      color={theme.colors.primary}
                    />
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.checkboxLabel, { color: theme.colors.text }]}
                  >
                    Use size variants (Small / Regular / Large)
                  </Text>
                  <Text
                    style={[
                      styles.checkboxSubtext,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Recommended for drinks, combos, and items with multiple prices.
                  </Text>
                </View>
              </SimplePressable>
            </View>

            {itemForm.has_variants && editingItem ? (
              <VariantManager
                key={editingItem.id}
                menuItemId={editingItem.id}
                variants={itemVariants}
                onVariantsChange={() => {
                  loadItemVariants(editingItem.id);
                  if (selectedRestaurant) {
                    runLoadMenu(selectedRestaurant);
                  }
                }}
              />
            ) : null}

            {itemForm.has_variants && !editingItem ? (
              <View
                style={[
                  styles.infoBox,
                  {
                    backgroundColor: theme.colors.primaryLight + "20",
                    borderColor: theme.colors.primary,
                  },
                ]}
              >
                <Ionicons
                  name="information-circle"
                  size={20}
                  color={theme.colors.primary}
                />
                <Text style={[styles.infoText, { color: theme.colors.text }]}>
                  Save this item first, then add and arrange size variants at the
                  top.
                </Text>
              </View>
            ) : null}

            <ThemedText variant="subtitle" style={styles.label}>
              Item Name *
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
              value={itemForm.name}
              onChangeText={(text) => setItemForm({ ...itemForm, name: text })}
              placeholder="e.g., Chicken Adobo"
              placeholderTextColor={theme.colors.textSecondary}
            />

            <ThemedText variant="subtitle" style={styles.label}>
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
              value={itemForm.description}
              onChangeText={(text) =>
                setItemForm({ ...itemForm, description: text })
              }
              placeholder="Brief description of the dish"
              placeholderTextColor={theme.colors.textSecondary}
              multiline
              numberOfLines={3}
            />

            {!itemForm.has_variants ? (
              <>
                <ThemedText variant="subtitle" style={styles.label}>
                  Price (₱) *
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
                  value={itemForm.price}
                  onChangeText={(text) =>
                    setItemForm({ ...itemForm, price: text })
                  }
                  placeholder="0.00"
                  placeholderTextColor={theme.colors.textSecondary}
                  keyboardType="decimal-pad"
                />
              </>
            ) : (
              <View
                style={[
                  styles.infoBox,
                  {
                    marginTop: 16,
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="pricetags-outline"
                  size={18}
                  color={theme.colors.textSecondary}
                />
                <Text
                  style={[styles.infoText, { color: theme.colors.textSecondary }]}
                >
                  Base price is managed by variants.
                </Text>
              </View>
            )}

            <ThemedText variant="subtitle" style={styles.label}>
              Serving Size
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
              value={itemForm.serving_size}
              onChangeText={(text) =>
                setItemForm({ ...itemForm, serving_size: text })
              }
              placeholder="e.g., Serves 2, 250g"
              placeholderTextColor={theme.colors.textSecondary}
            />

            <ThemedText variant="subtitle" style={styles.label}>
              Spice Level (0-5)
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
              value={itemForm.spice_level}
              onChangeText={(text) =>
                setItemForm({ ...itemForm, spice_level: text })
              }
              placeholder="0 = Not spicy, 5 = Very spicy"
              placeholderTextColor={theme.colors.textSecondary}
              keyboardType="number-pad"
              maxLength={1}
            />

            <ThemedText variant="subtitle" style={styles.label}>
              Calories
            </ThemedText>
            <View style={styles.calorieInputRow}>
              <TextInput
                style={[
                  styles.input,
                  isOwnerOnly ? styles.calorieInputFull : styles.calorieInput,
                  {
                    backgroundColor: theme.colors.surface,
                    color: theme.colors.text,
                    borderColor: theme.colors.border,
                  },
                ]}
                value={itemForm.calories}
                onChangeText={(text) =>
                  setItemForm({ ...itemForm, calories: text })
                }
                placeholder="e.g., 450"
                placeholderTextColor={theme.colors.textSecondary}
                keyboardType="number-pad"
              />
              {!isOwnerOnly && (
                <SimplePressable
                  style={[
                    styles.fetchNutritionButton,
                    {
                      backgroundColor: theme.colors.primary,
                      opacity: isFetchingNutrition ? 0.7 : 1,
                    },
                  ]}
                  onPress={handleFetchNutrition}
                  disabled={isFetchingNutrition}
                >
                  {isFetchingNutrition ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.textInverse}
                    />
                  ) : (
                    <>
                      <Ionicons
                        name="nutrition"
                        size={18}
                        color={theme.colors.textInverse}
                      />
                      <Text
                        style={[
                          styles.fetchNutritionText,
                          { color: theme.colors.textInverse },
                        ]}
                      >
                        Auto-Fetch
                      </Text>
                    </>
                  )}
                </SimplePressable>
              )}
            </View>
            {!isOwnerOnly && (
              <Text
                style={[
                  styles.helperText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Tap &quot;Auto-Fetch&quot; to estimate nutrition from the item
                name
              </Text>
            )}

            {/* Toggle Button for Nutrients */}
            <SimplePressable
              style={[
                styles.nutrientToggleButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
              onPress={() => setShowNutrients(!showNutrients)}
            >
              <Ionicons
                name={showNutrients ? "chevron-up" : "chevron-down"}
                size={20}
                color={theme.colors.primary}
              />
              <Text
                style={[
                  styles.nutrientToggleText,
                  { color: theme.colors.primary },
                ]}
              >
                {showNutrients
                  ? "Hide Detailed Nutrients"
                  : "Show Detailed Nutrients"}
              </Text>
            </SimplePressable>

            {/* Macronutrients Section */}
            {showNutrients ? (
              <>
                <ThemedText
                  variant="subtitle"
                  style={{ marginBottom: 8, marginTop: 16 }}
                >
                  Macronutrients
                </ThemedText>
                <View style={styles.nutritionGrid}>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Protein (g)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.protein_g}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, protein_g: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Carbs (g)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.carbs_g}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, carbs_g: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Fat (g)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.fat_g}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, fat_g: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>

                {/* Additional Nutrients Section */}
                <ThemedText
                  variant="subtitle"
                  style={{ marginBottom: 8, marginTop: 16 }}
                >
                  Additional Nutrients
                </ThemedText>
                <View style={styles.nutritionGrid}>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Fiber (g)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.fiber_g}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, fiber_g: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Sugar (g)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.sugar_g}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, sugar_g: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Sat. Fat (g)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.saturated_fat_g}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, saturated_fat_g: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>
                <View style={[styles.nutritionGrid, { marginTop: 8 }]}>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Cholesterol (mg)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.cholesterol_mg}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, cholesterol_mg: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.nutritionInputWrapper}>
                    <Text
                      style={[
                        styles.nutritionLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Sodium (mg)
                    </Text>
                    <TextInput
                      style={[
                        styles.nutritionInput,
                        {
                          backgroundColor: theme.colors.surface,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={itemForm.sodium_mg}
                      onChangeText={(text) =>
                        setItemForm({ ...itemForm, sodium_mg: text })
                      }
                      placeholder="0"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.nutritionInputWrapper} />
                </View>
              </>
            ) : null}

            <ThemedText variant="subtitle" style={styles.label}>
              Allergens
            </ThemedText>
            <View style={styles.allergenGrid}>
              {[
                "peanuts",
                "tree_nuts",
                "milk",
                "eggs",
                "fish",
                "shellfish",
                "soy",
                "wheat",
                "sesame",
                "gluten",
              ].map((allergen) => (
                <SimplePressable
                  key={allergen}
                  style={[
                    styles.allergenChip,
                    {
                      backgroundColor: itemForm.allergens.includes(allergen)
                        ? theme.colors.warningBackground
                        : theme.colors.surface,
                      borderColor: itemForm.allergens.includes(allergen)
                        ? theme.colors.warning
                        : theme.colors.border,
                    },
                  ]}
                  onPress={() => {
                    const newAllergens = itemForm.allergens.includes(allergen)
                      ? itemForm.allergens.filter((a) => a !== allergen)
                      : [...itemForm.allergens, allergen];
                    setItemForm({ ...itemForm, allergens: newAllergens });
                  }}
                >
                  <Text
                    style={[
                      styles.allergenChipText,
                      {
                        color: itemForm.allergens.includes(allergen)
                          ? theme.colors.warning
                          : theme.colors.text,
                      },
                    ]}
                  >
                    {allergen.replace(/_/g, " ")}
                  </Text>
                  {itemForm.allergens.includes(allergen) && (
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={theme.colors.warning}
                    />
                  )}
                </SimplePressable>
              ))}
            </View>

            <SimplePressable
              style={styles.checkboxRow}
              onPress={() =>
                setItemForm({ ...itemForm, is_popular: !itemForm.is_popular })
              }
            >
              <View
                style={[styles.checkbox, { borderColor: theme.colors.border }]}
              >
                {itemForm.is_popular ? (
                  <Ionicons
                    name="checkmark"
                    size={18}
                    color={theme.colors.primary}
                  />
                ) : null}
              </View>
              <Text
                style={[styles.checkboxLabel, { color: theme.colors.text }]}
              >
                Mark as Popular Item
              </Text>
            </SimplePressable>

            <SimplePressable
              style={styles.checkboxRow}
              onPress={() =>
                setItemForm({
                  ...itemForm,
                  is_available: !itemForm.is_available,
                })
              }
            >
              <View
                style={[styles.checkbox, { borderColor: theme.colors.border }]}
              >
                {itemForm.is_available ? (
                  <Ionicons
                    name="checkmark"
                    size={18}
                    color={theme.colors.primary}
                  />
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.checkboxLabel, { color: theme.colors.text }]}
                >
                  Available Today
                </Text>
                <Text
                  style={[
                    styles.checkboxSubtext,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Uncheck to hide this item from customers (sold out, seasonal,
                  etc.)
                </Text>
              </View>
            </SimplePressable>

            <SimplePressable
              style={[
                styles.saveButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={handleSaveItem}
            >
              <Text
                style={[
                  styles.saveButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                {editingItem ? "Update Item" : "Create Item"}
              </Text>
            </SimplePressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={bulkModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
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
                paddingTop: insets.top + 16,
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            <ThemedText variant="title">Bulk Action</ThemedText>
            <SimplePressable
              onPress={() => setBulkModalVisible(false)}
              hitSlop={16}
              style={{ padding: 4 }}
            >
              <Ionicons name="close" size={28} color={theme.colors.text} />
            </SimplePressable>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
          >
            <ThemedText variant="subtitle" style={styles.label}>
              Selected Items: {selectedItemIds.size}
            </ThemedText>

            <View style={styles.bulkActionRow}>
              <SimplePressable
                style={[
                  styles.bulkChip,
                  {
                    borderColor: theme.colors.border,
                    backgroundColor:
                      bulkActionType === "price"
                        ? theme.colors.primary + "20"
                        : theme.colors.surface,
                  },
                ]}
                onPress={() => setBulkActionType("price")}
              >
                <Text style={{ color: theme.colors.text }}>Price</Text>
              </SimplePressable>
              <SimplePressable
                style={[
                  styles.bulkChip,
                  {
                    borderColor: theme.colors.border,
                    backgroundColor:
                      bulkActionType === "availability"
                        ? theme.colors.primary + "20"
                        : theme.colors.surface,
                  },
                ]}
                onPress={() => setBulkActionType("availability")}
              >
                <Text style={{ color: theme.colors.text }}>Availability</Text>
              </SimplePressable>
              <SimplePressable
                style={[
                  styles.bulkChip,
                  {
                    borderColor: theme.colors.border,
                    backgroundColor:
                      bulkActionType === "move_category"
                        ? theme.colors.primary + "20"
                        : theme.colors.surface,
                  },
                ]}
                onPress={() => setBulkActionType("move_category")}
              >
                <Text style={{ color: theme.colors.text }}>Move Category</Text>
              </SimplePressable>
            </View>

            {bulkActionType === "price" ? (
              <>
                <View style={styles.bulkActionRow}>
                  <SimplePressable
                    style={[
                      styles.bulkChip,
                      {
                        borderColor: theme.colors.border,
                        backgroundColor:
                          bulkPriceMode === "amount"
                            ? theme.colors.primary + "20"
                            : theme.colors.surface,
                      },
                    ]}
                    onPress={() => setBulkPriceMode("amount")}
                  >
                    <Text style={{ color: theme.colors.text }}>By Amount</Text>
                  </SimplePressable>
                  <SimplePressable
                    style={[
                      styles.bulkChip,
                      {
                        borderColor: theme.colors.border,
                        backgroundColor:
                          bulkPriceMode === "percent"
                            ? theme.colors.primary + "20"
                            : theme.colors.surface,
                      },
                    ]}
                    onPress={() => setBulkPriceMode("percent")}
                  >
                    <Text style={{ color: theme.colors.text }}>By Percent</Text>
                  </SimplePressable>
                </View>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      color: theme.colors.text,
                      borderColor: theme.colors.border,
                    },
                  ]}
                  value={bulkPriceValue}
                  onChangeText={setBulkPriceValue}
                  keyboardType="decimal-pad"
                  placeholder={
                    bulkPriceMode === "percent"
                      ? "e.g. 10 or -5"
                      : "e.g. 5 or -2.5"
                  }
                  placeholderTextColor={theme.colors.textSecondary}
                />
              </>
            ) : null}

            {bulkActionType === "availability" ? (
              <View style={styles.bulkActionRow}>
                <SimplePressable
                  style={[
                    styles.bulkChip,
                    {
                      borderColor: theme.colors.border,
                      backgroundColor:
                        bulkAvailabilityValue === "available"
                          ? theme.colors.primary + "20"
                          : theme.colors.surface,
                    },
                  ]}
                  onPress={() => setBulkAvailabilityValue("available")}
                >
                  <Text style={{ color: theme.colors.text }}>Set Available</Text>
                </SimplePressable>
                <SimplePressable
                  style={[
                    styles.bulkChip,
                    {
                      borderColor: theme.colors.border,
                      backgroundColor:
                        bulkAvailabilityValue === "unavailable"
                          ? theme.colors.primary + "20"
                          : theme.colors.surface,
                    },
                  ]}
                  onPress={() => setBulkAvailabilityValue("unavailable")}
                >
                  <Text style={{ color: theme.colors.text }}>Set Hidden</Text>
                </SimplePressable>
              </View>
            ) : null}

            {bulkActionType === "move_category" ? (
              <View style={styles.bulkSectionList}>
                {menu.map((section) => (
                  <SimplePressable
                    key={section.id}
                    style={[
                      styles.bulkSectionOption,
                      {
                        borderColor: theme.colors.border,
                        backgroundColor:
                          bulkTargetSectionId === section.id
                            ? theme.colors.primary + "20"
                            : theme.colors.surface,
                      },
                    ]}
                    onPress={() => setBulkTargetSectionId(section.id)}
                  >
                    <Text style={{ color: theme.colors.text, fontWeight: "600" }}>
                      {section.name}
                    </Text>
                  </SimplePressable>
                ))}
              </View>
            ) : null}

            <SimplePressable
              style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
              onPress={applyBulkAction}
            >
              <Text
                style={[styles.saveButtonText, { color: theme.colors.textInverse }]}
              >
                Apply To {selectedItemIds.size} Items
              </Text>
            </SimplePressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Alert Component - Required for showAlert to work */}
      {AlertComponent}
    </View>
  );
}
