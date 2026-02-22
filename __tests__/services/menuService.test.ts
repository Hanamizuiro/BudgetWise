/**
 * Unit tests for menu service
 * @module __tests__/services/menuService.test
 */

// Mock dependencies before imports
const mockFrom = jest.fn();
const mockSelect = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
const mockEq = jest.fn();
const mockOrder = jest.fn();
const mockSingle = jest.fn();
const mockMaybeSingle = jest.fn();
const mockGetUser = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    auth: {
      getUser: () => mockGetUser(),
    },
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("@/services/offlineCache", () => ({
  cacheMenu: jest.fn(),
  cacheMenuVariants: jest.fn(),
  getCachedMenu: jest.fn(),
  getCachedMenuOffline: jest.fn(),
  getCachedMenuVariantsOffline: jest.fn(),
  clearMenuCache: jest.fn(),
}));

jest.mock("@/services/nutritionService", () => ({
  getNutritionWithFallback: jest.fn(),
  parseServingSizeToGrams: jest.fn(),
}));

jest.mock("@/services/priceHistoryService", () => ({
  recordPriceChange: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

import {
  createMenuCategory,
  createMenuItem,
  deleteMenuCategory,
  deleteMenuItem,
  getRestaurantMenu,
  updateMenuCategory,
  updateMenuItem,
  type MenuCategory,
  type MenuItem,
} from "@/services/menuService";
import { isOnline } from "@/services/networkDetector";
import {
  cacheMenu,
  clearMenuCache,
  getCachedMenu,
  getCachedMenuOffline,
} from "@/services/offlineCache";

describe("Menu Service", () => {
  // Test fixtures
  const mockRestaurantId = "restaurant-123";

  const mockCategory: MenuCategory = {
    id: "cat-1",
    dining_spot_id: mockRestaurantId,
    name: "Main Dishes",
    description: "Our signature dishes",
    display_order: 1,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const mockMenuItem: MenuItem = {
    id: "item-1",
    section_id: "cat-1",
    dining_spot_id: mockRestaurantId,
    name: "Chicken Adobo",
    description: "Classic Filipino dish",
    price: 120,
    image_url: null,
    is_available: true,
    is_popular: true,
    allergens: null,
    dietary_tags: null,
    spice_level: 2,
    serving_size: "1 plate",
    calories: 450,
    protein_g: 35,
    carbs_g: 15,
    fat_g: 25,
    fiber_g: 2,
    sugar_g: 5,
    sodium_mg: 800,
    saturated_fat_g: 8,
    cholesterol_mg: 95,
    serving_size_g: 250,
    nutrition_source: "api",
    nutrition_fetched_at: new Date().toISOString(),
    display_order: 1,
    has_variants: false,
    base_price: 120,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const setupMockChain = (returnValue: { data?: unknown; error?: unknown }) => {
    const chain: Record<string, jest.Mock> = {
      select: mockSelect,
      insert: mockInsert,
      update: mockUpdate,
      delete: mockDelete,
      eq: mockEq,
      order: mockOrder,
      single: mockSingle,
      maybeSingle: mockMaybeSingle,
    };

    mockFrom.mockReturnValue(chain);
    mockSelect.mockReturnValue(chain);
    mockInsert.mockReturnValue(chain);
    mockUpdate.mockReturnValue(chain);
    mockDelete.mockReturnValue(chain);
    mockEq.mockReturnValue(chain);
    mockOrder.mockReturnValue(returnValue);
    mockSingle.mockReturnValue(returnValue);
    mockMaybeSingle.mockReturnValue(returnValue);

    return chain;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (isOnline as jest.Mock).mockReturnValue(true);
  });

  describe("getRestaurantMenu", () => {
    it("should fetch menu categories with items when online", async () => {
      // First call for categories
      const categoriesChain = setupMockChain({
        data: [mockCategory],
        error: null,
      });

      // Second call for items
      mockFrom.mockReturnValueOnce(categoriesChain);
      mockFrom.mockReturnValueOnce({
        ...categoriesChain,
        order: jest.fn().mockReturnValue({
          data: [mockMenuItem],
          error: null,
        }),
      });

      const result = await getRestaurantMenu(mockRestaurantId);

      expect(mockFrom).toHaveBeenCalledWith("menu_sections");
      expect(result).toHaveLength(1);
      expect(cacheMenu).toHaveBeenCalled();
    });

    it("should return cached menu when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedMenu as jest.Mock).mockResolvedValueOnce({
        categories: [mockCategory],
        items: [mockMenuItem],
      });

      const result = await getRestaurantMenu(mockRestaurantId);

      expect(mockFrom).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].items).toHaveLength(1);
    });

    it("should return empty array when offline with no cache", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedMenu as jest.Mock).mockResolvedValueOnce(null);

      const result = await getRestaurantMenu(mockRestaurantId);

      expect(result).toEqual([]);
    });

    it("should fall back to cache on error", async () => {
      setupMockChain({ data: null, error: { message: "Database error" } });
      (getCachedMenuOffline as jest.Mock).mockResolvedValueOnce({
        categories: [mockCategory],
        items: [mockMenuItem],
      });

      const result = await getRestaurantMenu(mockRestaurantId);

      expect(result).toHaveLength(1);
    });

    it("should return empty array when no categories exist", async () => {
      setupMockChain({ data: [], error: null });

      const result = await getRestaurantMenu(mockRestaurantId);

      expect(result).toEqual([]);
    });
  });

  describe("createMenuCategory", () => {
    it("should create a new category successfully", async () => {
      // Chain: .from().insert().select().single()
      const singleMock = jest
        .fn()
        .mockReturnValue({ data: mockCategory, error: null });
      const selectMock = jest.fn().mockReturnValue({ single: singleMock });
      const insertMock = jest.fn().mockReturnValue({ select: selectMock });

      mockFrom.mockReturnValue({ insert: insertMock });

      const result = await createMenuCategory(
        mockRestaurantId,
        "Main Dishes",
        "Our signature dishes",
        1,
      );

      expect(mockFrom).toHaveBeenCalledWith("menu_sections");
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          dining_spot_id: mockRestaurantId,
          name: "Main Dishes",
        }),
      );
      expect(result).toEqual(mockCategory);
    });

    it("should handle database errors", async () => {
      // Chain: .from().insert().select().single()
      const singleMock = jest
        .fn()
        .mockReturnValue({ data: null, error: { message: "Insert failed" } });
      const selectMock = jest.fn().mockReturnValue({ single: singleMock });
      const insertMock = jest.fn().mockReturnValue({ select: selectMock });

      mockFrom.mockReturnValue({ insert: insertMock });

      await expect(
        createMenuCategory(mockRestaurantId, "Main Dishes"),
      ).rejects.toBeDefined();
    });
  });

  describe("updateMenuCategory", () => {
    it("should update category successfully", async () => {
      // Chain: .from().update().eq().select().single()
      const singleMock = jest
        .fn()
        .mockReturnValue({ data: mockCategory, error: null });
      const selectMock = jest.fn().mockReturnValue({ single: singleMock });
      const eqMock = jest.fn().mockReturnValue({ select: selectMock });
      const updateMock = jest.fn().mockReturnValue({ eq: eqMock });

      mockFrom.mockReturnValue({ update: updateMock });

      const result = await updateMenuCategory("cat-1", {
        name: "Updated Name",
      });

      expect(mockFrom).toHaveBeenCalledWith("menu_sections");
      expect(updateMock).toHaveBeenCalled();
      expect(result).toEqual(mockCategory);
    });

    it("should clear menu cache after update", async () => {
      // Chain: .from().update().eq().select().single()
      const singleMock = jest
        .fn()
        .mockReturnValue({ data: mockCategory, error: null });
      const selectMock = jest.fn().mockReturnValue({ single: singleMock });
      const eqMock = jest.fn().mockReturnValue({ select: selectMock });
      const updateMock = jest.fn().mockReturnValue({ eq: eqMock });

      mockFrom.mockReturnValue({ update: updateMock });

      await updateMenuCategory("cat-1", { name: "Updated" });

      expect(clearMenuCache).toHaveBeenCalled();
    });
  });

  describe("deleteMenuCategory", () => {
    it("should delete category successfully", async () => {
      // First call: .from().select().eq().maybeSingle() - returns category
      const maybeSingleMock = jest.fn().mockReturnValue({
        data: { dining_spot_id: mockRestaurantId },
        error: null,
      });
      const selectEqMock = jest
        .fn()
        .mockReturnValue({ maybeSingle: maybeSingleMock });
      const selectMock = jest.fn().mockReturnValue({ eq: selectEqMock });

      // Second call: .from().delete().eq() - returns no error
      const deleteEqMock = jest.fn().mockReturnValue({ error: null });
      const deleteMock = jest.fn().mockReturnValue({ eq: deleteEqMock });

      mockFrom
        .mockReturnValueOnce({ select: selectMock }) // First call for select
        .mockReturnValueOnce({ delete: deleteMock }); // Second call for delete

      await expect(deleteMenuCategory("cat-1")).resolves.toBeUndefined();

      expect(mockFrom).toHaveBeenCalledWith("menu_sections");
    });
  });

  describe("createMenuItem", () => {
    it("should create a new menu item", async () => {
      // Chain: .from().insert().select().single()
      const singleMock = jest
        .fn()
        .mockReturnValue({ data: mockMenuItem, error: null });
      const selectMock = jest.fn().mockReturnValue({ single: singleMock });
      const insertMock = jest.fn().mockReturnValue({ select: selectMock });

      mockFrom.mockReturnValue({ insert: insertMock });

      const result = await createMenuItem("cat-1", mockRestaurantId, {
        name: "Chicken Adobo",
        price: 120,
      });

      expect(mockFrom).toHaveBeenCalledWith("menu_items");
      expect(result).toEqual(mockMenuItem);
    });

    it("should handle database errors", async () => {
      // Chain: .from().insert().select().single()
      const singleMock = jest
        .fn()
        .mockReturnValue({ data: null, error: { message: "Insert failed" } });
      const selectMock = jest.fn().mockReturnValue({ single: singleMock });
      const insertMock = jest.fn().mockReturnValue({ select: selectMock });

      mockFrom.mockReturnValue({ insert: insertMock });

      await expect(
        createMenuItem("cat-1", mockRestaurantId, {
          name: "Chicken Adobo",
          price: 120,
        }),
      ).rejects.toBeDefined();
    });
  });

  describe("updateMenuItem", () => {
    it("should update menu item successfully", async () => {
      // When not updating price, service only calls: .from().update().eq().select().single()
      const singleMock = jest
        .fn()
        .mockReturnValue({ data: mockMenuItem, error: null });
      const selectMock = jest.fn().mockReturnValue({ single: singleMock });
      const eqMock = jest.fn().mockReturnValue({ select: selectMock });
      const updateMock = jest.fn().mockReturnValue({ eq: eqMock });

      mockFrom.mockReturnValue({ update: updateMock });

      const result = await updateMenuItem("item-1", {
        name: "Updated Name", // Not updating price, so no initial select needed
      });

      expect(result).toEqual(mockMenuItem);
    });

    it("should record price change when price is updated", async () => {
      const { recordPriceChange } = require("@/services/priceHistoryService");

      // First call: .from().select().eq().maybeSingle() to get current price
      const selectMaybeSingleMock = jest
        .fn()
        .mockReturnValue({ data: { price: 100 }, error: null });
      const selectEqMock = jest
        .fn()
        .mockReturnValue({ maybeSingle: selectMaybeSingleMock });
      const selectMock = jest.fn().mockReturnValue({ eq: selectEqMock });

      // Second call: .from().update().eq().select().single() to update item
      const updateSingleMock = jest.fn().mockReturnValue({
        data: { ...mockMenuItem, price: 150, dining_spot_id: mockRestaurantId },
        error: null,
      });
      const updateSelectMock = jest
        .fn()
        .mockReturnValue({ single: updateSingleMock });
      const updateEqMock = jest
        .fn()
        .mockReturnValue({ select: updateSelectMock });
      const updateMock = jest.fn().mockReturnValue({ eq: updateEqMock });

      mockFrom
        .mockReturnValueOnce({ select: selectMock }) // First: get current price
        .mockReturnValueOnce({ update: updateMock }); // Second: update item

      // Mock getUser for price history
      mockGetUser.mockResolvedValueOnce({ data: { user: { id: "user-123" } } });

      await updateMenuItem("item-1", { price: 150 });

      // Price history should be recorded
      expect(recordPriceChange).toHaveBeenCalled();
    });
  });

  describe("deleteMenuItem", () => {
    it("should delete menu item successfully", async () => {
      // First call: .from().select().eq().maybeSingle() - returns item
      const maybeSingleMock = jest.fn().mockReturnValue({
        data: { dining_spot_id: mockRestaurantId },
        error: null,
      });
      const selectEqMock = jest
        .fn()
        .mockReturnValue({ maybeSingle: maybeSingleMock });
      const selectMock = jest.fn().mockReturnValue({ eq: selectEqMock });

      // Second call: .from().delete().eq() - returns no error
      const deleteEqMock = jest.fn().mockReturnValue({ error: null });
      const deleteMock = jest.fn().mockReturnValue({ eq: deleteEqMock });

      mockFrom
        .mockReturnValueOnce({ select: selectMock }) // First call: select
        .mockReturnValueOnce({ delete: deleteMock }); // Second call: delete

      await expect(deleteMenuItem("item-1")).resolves.toBeUndefined();

      expect(mockFrom).toHaveBeenCalledWith("menu_items");
    });
  });
});
