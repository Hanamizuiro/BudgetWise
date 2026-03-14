import React from "react";
import { render, waitFor } from "@testing-library/react-native";

import MenuManagementScreen from "@/app/admin/menu-management";
import { getOwnedRestaurants } from "@/services/restaurantService";

jest.mock("@/components/common/EmptyState", () => {
  const React = require("react");
  return function EmptyStateView(props: Record<string, unknown>) {
    return React.createElement(
      React.Fragment,
      null,
      props.description as string,
    );
  };
});

jest.mock("@/components/features/admin/VariantManager", () => () => null);
jest.mock("@/components/features/dashboard/AdminOwnerSkeletons", () => ({
  MenuManagementSkeleton: () => null,
}));
jest.mock("@/components/features/realtime/DomainSyncStatus", () => () => null);
jest.mock("@/components/ui/CustomAlert", () => ({
  useCustomAlert: () => ({ showAlert: jest.fn(), AlertComponent: null }),
}));
jest.mock("@/components/ui/motion", () => ({
  AnimatedCard: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/components/ui/PageHeader", () => () => null);
jest.mock("@/components/ui/ScreenLayout", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenLayout: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
  };
});
jest.mock("@/components/ui/ThemedComponents", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    ThemedText: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});
jest.mock("@/components/ui/ThemedPressable", () => {
  const React = require("react");
  const { Pressable } = require("react-native");
  return {
    SimplePressable: ({ children, onPress }: any) =>
      React.createElement(Pressable, { onPress }, children),
  };
});
jest.mock("@/hooks/useDomainRealtime", () => ({
  useDomainRealtime: jest.fn(),
}));
jest.mock("@/services/menuService", () => ({
  getRestaurantMenuForAdmin: jest.fn().mockResolvedValue([]),
  createMenuCategory: jest.fn(),
  createMenuItem: jest.fn(),
  deleteMenuCategory: jest.fn(),
  deleteMenuItem: jest.fn(),
  getMenuItemVariants: jest.fn().mockResolvedValue([]),
  updateCategoryDisplayOrders: jest.fn(),
  updateItemDisplayOrders: jest.fn(),
  updateMenuCategory: jest.fn(),
  updateMenuItem: jest.fn(),
}));
jest.mock("@/services/storeUpdateService", () => ({
  recordNewItemUpdate: jest.fn(),
  recordPriceChangeUpdate: jest.fn(),
}));
jest.mock("@/stores/themeStore", () => ({
  useThemeCompat: () => ({
    theme: {
      colors: {
        background: "#fff",
        border: "#ddd",
        primary: "#4caf50",
        surface: "#fff",
        text: "#111",
        textSecondary: "#666",
      },
      shadows: { sm: {} },
    },
  }),
}));
jest.mock("@/utils/logger", () => ({
  logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock("@/utils/validation", () => ({
  combineValidators: jest.fn(),
  sanitizeInput: jest.fn((value) => value),
  validateMaxLength: jest.fn(),
  validateMinLength: jest.fn(),
  validateNumber: jest.fn(),
  validateRequired: jest.fn(),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ back: jest.fn() }),
}));

jest.mock("@/services/restaurantService", () => ({
  getOwnedRestaurants: jest.fn().mockResolvedValue([
    {
      id: "collab-spot-1",
      name: "Collaborator Stall",
      food_category: "Snacks",
      owner_id: "owner-999",
    },
  ]),
}));

describe("MenuManagementScreen owner mode", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loads collaborator-manageable stalls in owner-only mode", async () => {
    render(<MenuManagementScreen ownerOnlyOverride />);

    await waitFor(() => {
      expect(getOwnedRestaurants).toHaveBeenCalledWith(true, true);
    });
  });
});
