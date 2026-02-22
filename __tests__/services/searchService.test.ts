/**
 * Unit tests for search service variant pricing behavior
 * @module __tests__/services/searchService.test
 */

import { isOnline } from "@/services/networkDetector";
import { trackQualitySignal } from "@/services/qualityTelemetryService";
import { searchWithMenuItems } from "@/services/searchService";

const mockRpc = jest.fn();
const mockFrom = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("@/services/offlineCache", () => ({
  getCachedDiningSpotsOffline: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));
jest.mock("@/services/qualityTelemetryService", () => ({
  trackQualitySignal: jest.fn(async () => true),
}));

type QueryChain = {
  select: jest.Mock;
  or?: jest.Mock;
  range?: jest.Mock;
  in?: jest.Mock;
};

const makeDiningSpotsChain = (): QueryChain => {
  const chain: QueryChain = {
    select: jest.fn(),
    or: jest.fn(),
    range: jest.fn(),
  };
  chain.select.mockReturnValue(chain);
  chain.or?.mockReturnValue(chain);
  chain.range?.mockResolvedValue({ data: [], error: null });
  return chain;
};

const makeMenuItemsChain = (menuItems: unknown[]): QueryChain => {
  const chain: QueryChain = {
    select: jest.fn(),
    or: jest.fn(),
    range: jest.fn(),
  };
  chain.select.mockReturnValue(chain);
  chain.or?.mockReturnValue(chain);
  chain.range?.mockResolvedValue({ data: menuItems, error: null });
  return chain;
};

const makeVariantsChain = (variants: unknown[]): QueryChain => {
  const chain: QueryChain = {
    select: jest.fn(),
    in: jest.fn(),
  };
  chain.select.mockReturnValue(chain);
  chain.in?.mockResolvedValue({ data: variants, error: null });
  return chain;
};

describe("searchService variant pricing", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (isOnline as jest.Mock).mockReturnValue(true);
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "42883" }, // Force fallback path with client-side variant computation
    });
  });

  it("uses minimum valid variant price instead of rendering as zero", async () => {
    const menuItems = [
      {
        id: "item-1",
        name: "Duck",
        description: "Variant item",
        price: 0,
        base_price: 0,
        has_variants: true,
        calories: 300,
        is_popular: false,
        dining_spot_id: "spot-1",
        dining_spots: {
          id: "spot-1",
          name: "Zenbook",
          latitude: 14.858,
          longitude: 120.814,
          average_rating: 4.5,
          food_category: "Snacks",
          price_range_text: "₱60 - ₱100",
          image_url: null,
          logo_image: null,
        },
      },
    ];
    const variants = [
      { menu_item_id: "item-1", name: "Small", price: 60 },
      { menu_item_id: "item-1", name: "Large", price: 90 },
    ];

    mockFrom.mockImplementation((table: string) => {
      if (table === "dining_spots") return makeDiningSpotsChain();
      if (table === "menu_items") return makeMenuItemsChain(menuItems);
      if (table === "menu_item_variants") return makeVariantsChain(variants);
      throw new Error(`Unexpected table: ${table}`);
    });

    const results = await searchWithMenuItems("duck");
    const menuResult = results.find((result) => result.type === "menu_item");

    expect(menuResult?.menuItem?.price).toBe(60);
  });

  it("applies budget filtering using effective variant price", async () => {
    const menuItems = [
      {
        id: "item-2",
        name: "Juice",
        description: "Variant item",
        price: 0,
        base_price: 0,
        has_variants: true,
        calories: 120,
        is_popular: false,
        dining_spot_id: "spot-1",
        dining_spots: {
          id: "spot-1",
          name: "Zenbook",
          latitude: 14.858,
          longitude: 120.814,
          average_rating: 4.5,
          food_category: "Drinks",
          price_range_text: "₱60 - ₱80",
          image_url: null,
          logo_image: null,
        },
      },
    ];
    const variants = [
      { menu_item_id: "item-2", name: "Small", price: 60 },
      { menu_item_id: "item-2", name: "Large", price: 80 },
    ];

    mockFrom.mockImplementation((table: string) => {
      if (table === "dining_spots") return makeDiningSpotsChain();
      if (table === "menu_items") return makeMenuItemsChain(menuItems);
      if (table === "menu_item_variants") return makeVariantsChain(variants);
      throw new Error(`Unexpected table: ${table}`);
    });

    const results = await searchWithMenuItems("juice", 50);
    const hasMenuItem = results.some((result) => result.type === "menu_item");

    expect(hasMenuItem).toBe(false);
  });

  it("prioritizes exact item match over variant-name match", async () => {
    const menuItems = [
      {
        id: "item-exact",
        name: "Duck",
        description: "Exact match item",
        price: 75,
        base_price: 75,
        has_variants: false,
        calories: 250,
        is_popular: true,
        dining_spot_id: "spot-1",
        dining_spots: {
          id: "spot-1",
          name: "Zenbook",
          latitude: 14.858,
          longitude: 120.814,
          average_rating: 4.5,
          food_category: "Meals",
          price_range_text: "₱60 - ₱120",
          image_url: null,
          logo_image: null,
        },
      },
      {
        id: "item-variant",
        name: "Combo Meal",
        description: "Variant-only match",
        price: 80,
        base_price: 80,
        has_variants: true,
        calories: 320,
        is_popular: false,
        dining_spot_id: "spot-1",
        dining_spots: {
          id: "spot-1",
          name: "Zenbook",
          latitude: 14.858,
          longitude: 120.814,
          average_rating: 4.5,
          food_category: "Meals",
          price_range_text: "₱60 - ₱120",
          image_url: null,
          logo_image: null,
        },
      },
    ];
    const variants = [
      { menu_item_id: "item-variant", name: "Duck Flavor", price: 82 },
    ];

    mockFrom.mockImplementation((table: string) => {
      if (table === "dining_spots") return makeDiningSpotsChain();
      if (table === "menu_items") return makeMenuItemsChain(menuItems);
      if (table === "menu_item_variants") return makeVariantsChain(variants);
      throw new Error(`Unexpected table: ${table}`);
    });

    const results = await searchWithMenuItems("duck");
    const menuItemsOnly = results.filter((result) => result.type === "menu_item");

    expect(menuItemsOnly[0]?.menuItem?.id).toBe("item-exact");
    expect(menuItemsOnly[1]?.menuItem?.id).toBe("item-variant");
  });

  it("tracks zero-price menu result telemetry when no valid price exists", async () => {
    const menuItems = [
      {
        id: "item-zero",
        name: "Mystery Item",
        description: "No valid prices",
        price: 0,
        base_price: 0,
        has_variants: true,
        calories: null,
        is_popular: false,
        dining_spot_id: "spot-1",
        dining_spots: {
          id: "spot-1",
          name: "Zenbook",
          latitude: 14.858,
          longitude: 120.814,
          average_rating: 4.5,
          food_category: "Meals",
          price_range_text: null,
          image_url: null,
          logo_image: null,
        },
      },
    ];

    mockFrom.mockImplementation((table: string) => {
      if (table === "dining_spots") return makeDiningSpotsChain();
      if (table === "menu_items") return makeMenuItemsChain(menuItems);
      if (table === "menu_item_variants") return makeVariantsChain([]);
      throw new Error(`Unexpected table: ${table}`);
    });

    const results = await searchWithMenuItems("mystery");
    const menuResult = results.find((result) => result.type === "menu_item");

    expect(menuResult?.menuItem?.price).toBe(0);
    expect(trackQualitySignal).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "search_zero_price_render",
        metadata: expect.objectContaining({
          itemId: "item-zero",
        }),
      }),
    );
  });
});
