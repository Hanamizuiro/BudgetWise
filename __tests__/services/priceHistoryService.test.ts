/**
 * Unit tests for Price History service
 * @module __tests__/services/priceHistoryService.test
 */

// Mock dependencies before imports
const mockFrom = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Import after mocks
import {
  getMenuItemPriceHistory,
  getMenuItemsStability,
  getPriceHistory,
  recordPriceChange,
} from "@/services/priceHistoryService";

describe("Price History Service", () => {
  const mockMenuItems = [
    { id: "menu-1", name: "Sizzling Sisig" },
    { id: "menu-2", name: "Adobo" },
  ];

  const mockPriceHistory = [
    {
      id: "ph-1",
      menu_item_id: "menu-1",
      old_price: 100,
      new_price: 120,
      changed_at: "2024-01-15T00:00:00Z",
      changed_by: "owner-123",
    },
    {
      id: "ph-2",
      menu_item_id: "menu-1",
      old_price: 90,
      new_price: 100,
      changed_at: "2024-01-10T00:00:00Z",
      changed_by: "owner-123",
    },
    {
      id: "ph-3",
      menu_item_id: "menu-2",
      old_price: 80,
      new_price: 75,
      changed_at: "2024-01-12T00:00:00Z",
      changed_by: "owner-123",
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getPriceHistory", () => {
    it("should fetch price history for all menu items in a restaurant", async () => {
      // Mock single query with join
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue({
                data: [
                  {
                    ...mockPriceHistory[0],
                    menu_items: {
                      id: "menu-1",
                      name: "Sizzling Sisig",
                      dining_spot_id: "restaurant-123",
                    },
                  },
                  {
                    ...mockPriceHistory[1],
                    menu_items: {
                      id: "menu-1",
                      name: "Sizzling Sisig",
                      dining_spot_id: "restaurant-123",
                    },
                  },
                  {
                    ...mockPriceHistory[2],
                    menu_items: {
                      id: "menu-2",
                      name: "Adobo",
                      dining_spot_id: "restaurant-123",
                    },
                  },
                ],
                error: null,
              }),
            }),
          }),
        }),
      });

      const result = await getPriceHistory("restaurant-123");

      expect(result).toHaveLength(3);
      expect(result[0]).toHaveProperty("menu_item_name");
      expect(result[0]).toHaveProperty("price_change");
      expect(result[0]).toHaveProperty("price_change_percent");
    });

    it("should calculate price change correctly", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue({
                data: [
                  {
                    ...mockPriceHistory[0],
                    menu_items: {
                      id: "menu-1",
                      name: "Sizzling Sisig",
                      dining_spot_id: "restaurant-123",
                    },
                  },
                  {
                    ...mockPriceHistory[1],
                    menu_items: {
                      id: "menu-1",
                      name: "Sizzling Sisig",
                      dining_spot_id: "restaurant-123",
                    },
                  },
                  {
                    ...mockPriceHistory[2],
                    menu_items: {
                      id: "menu-2",
                      name: "Adobo",
                      dining_spot_id: "restaurant-123",
                    },
                  },
                ],
                error: null,
              }),
            }),
          }),
        }),
      });

      const result = await getPriceHistory("restaurant-123");

      // First item: 100 -> 120, change = 20, percent = 20%
      const sisigHistory = result.find(
        (r) => r.menu_item_id === "menu-1" && r.new_price === 120,
      );
      expect(sisigHistory?.price_change).toBe(20);
      expect(sisigHistory?.price_change_percent).toBeCloseTo(20, 1);

      // Adobo: 80 -> 75, change = -5, percent = -6.25%
      const adoboHistory = result.find((r) => r.menu_item_id === "menu-2");
      expect(adoboHistory?.price_change).toBe(-5);
      expect(adoboHistory?.price_change_percent).toBeCloseTo(-6.25, 1);
    });

    it("should return empty array when no menu items found", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue({
                data: [],
                error: null,
              }),
            }),
          }),
        }),
      });

      const result = await getPriceHistory("restaurant-123");

      expect(result).toEqual([]);
    });

    it("should handle menu items query error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue({
                data: null,
                error: { message: "Database error" },
              }),
            }),
          }),
        }),
      });

      const result = await getPriceHistory("restaurant-123");

      expect(result).toEqual([]);
    });

    it("should handle price history query error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue({
                data: null,
                error: { message: "Database error" },
              }),
            }),
          }),
        }),
      });

      const result = await getPriceHistory("restaurant-123");

      expect(result).toEqual([]);
    });
  });

  describe("getMenuItemPriceHistory", () => {
    it("should fetch price history for a specific menu item", async () => {
      // Single joined query: price history with menu item name
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue({
                data: [
                  {
                    id: "ph-1",
                    menu_item_id: "menu-1",
                    old_price: 100,
                    new_price: 120,
                    changed_at: "2024-01-15T00:00:00Z",
                    changed_by: "owner-123",
                    menu_items: { name: "Sizzling Sisig" },
                  },
                ],
                error: null,
              }),
            }),
          }),
        }),
      });

      const result = await getMenuItemPriceHistory("menu-1");

      expect(result).toHaveLength(1);
      expect(result[0].menu_item_id).toBe("menu-1");
      expect(result[0].menu_item_name).toBe("Sizzling Sisig");
    });

    it("should return empty array on error", async () => {
      // Single joined query returning error
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue({
                data: null,
                error: { message: "Database error" },
              }),
            }),
          }),
        }),
      });

      const result = await getMenuItemPriceHistory("menu-1");

      expect(result).toEqual([]);
    });
  });

  describe("recordPriceChange", () => {
    it("should record a price change successfully", async () => {
      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({
            data: [
              {
                id: "ph-new",
                menu_item_id: "menu-1",
                old_price: 100,
                new_price: 120,
              },
            ],
            error: null,
          }),
        }),
      });

      const result = await recordPriceChange("menu-1", 100, 120, "owner-123");

      expect(result).toBe(true);
      expect(mockFrom).toHaveBeenCalledWith("menu_item_price_history");
    });

    it("should skip recording when prices are the same", async () => {
      const result = await recordPriceChange("menu-1", 100, 100, "owner-123");

      expect(result).toBe(true);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("should handle duplicate entry errors gracefully", async () => {
      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({
            data: null,
            error: { code: "23505", message: "Duplicate key" },
          }),
        }),
      });

      const result = await recordPriceChange("menu-1", 100, 120, "owner-123");

      expect(result).toBe(true);
    });

    it("should return false on database error", async () => {
      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({
            data: null,
            error: { code: "OTHER", message: "Database error" },
          }),
        }),
      });

      const result = await recordPriceChange("menu-1", 100, 120, "owner-123");

      expect(result).toBe(false);
    });
  });

  describe("getMenuItemsStability", () => {
    it("should return stability status for all menu items", async () => {
      // Mock menu items query
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [
                { id: "menu-1", name: "Sizzling Sisig", price: 120 },
                { id: "menu-2", name: "Adobo", price: 75 },
                { id: "menu-3", name: "Kare-Kare", price: 180 },
              ],
              error: null,
            }),
          }),
        }),
      });

      // Mock price history query
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          in: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [
                // menu-1: 1 change (changed)
                {
                  menu_item_id: "menu-1",
                  old_price: 100,
                  new_price: 120,
                  changed_at: "2024-01-15",
                },
                // menu-2: 3 changes (volatile)
                {
                  menu_item_id: "menu-2",
                  old_price: 70,
                  new_price: 75,
                  changed_at: "2024-01-15",
                },
                {
                  menu_item_id: "menu-2",
                  old_price: 65,
                  new_price: 70,
                  changed_at: "2024-01-10",
                },
                {
                  menu_item_id: "menu-2",
                  old_price: 60,
                  new_price: 65,
                  changed_at: "2024-01-05",
                },
                // menu-3: no changes (stable)
              ],
              error: null,
            }),
          }),
        }),
      });

      const result = await getMenuItemsStability("restaurant-123");

      expect(result).toHaveLength(3);

      const sisig = result.find((r) => r.id === "menu-1");
      const adobo = result.find((r) => r.id === "menu-2");
      const kareKare = result.find((r) => r.id === "menu-3");

      expect(sisig?.status).toBe("changed");
      expect(sisig?.change_count).toBe(1);
      expect(adobo?.status).toBe("volatile");
      expect(adobo?.change_count).toBe(3);
      expect(kareKare?.status).toBe("stable");
      expect(kareKare?.change_count).toBe(0);
    });

    it("should return empty array when no menu items found", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [],
              error: null,
            }),
          }),
        }),
      });

      const result = await getMenuItemsStability("restaurant-123");

      expect(result).toEqual([]);
    });

    it("should handle menu items query error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: null,
              error: { message: "Database error" },
            }),
          }),
        }),
      });

      const result = await getMenuItemsStability("restaurant-123");

      expect(result).toEqual([]);
    });

    it("should calculate total change percent correctly", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [{ id: "menu-1", name: "Test Item", price: 120 }],
              error: null,
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          in: jest.fn().mockReturnValue({
            order: jest.fn().mockResolvedValue({
              data: [
                {
                  menu_item_id: "menu-1",
                  old_price: 100,
                  new_price: 110,
                  changed_at: "2024-01-15",
                },
                {
                  menu_item_id: "menu-1",
                  old_price: 110,
                  new_price: 120,
                  changed_at: "2024-01-16",
                },
              ],
              error: null,
            }),
          }),
        }),
      });

      const result = await getMenuItemsStability("restaurant-123");

      expect(result[0].total_change_percent).toBeCloseTo(19.09, 0); // 10% + ~9.09%
    });
  });
});
