import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import OwnerDashboardScreen from "@/app/(owner)/dashboard";
import { safePush } from "@/utils/router";

jest.mock("@/components/common/SkeletonLoader", () => ({
  DashboardStatsSkeleton: () => null,
}));

jest.mock("@/components/features/dashboard/AnalyticsCharts", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/features/dashboard/PriceHistoryCharts", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/features/dashboard/SalesAnalytics", () => ({
  SalesAnalytics: () => null,
}));

jest.mock("@/components/ui/CustomAlert", () => ({
  useCustomAlert: () => ({
    showAlert: jest.fn(),
    AlertComponent: null,
  }),
}));

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("@/components/ui/ThemedComponents", () => ({
  ThemedText: ({ children }: { children: React.ReactNode }) => {
    const React = require("react");
    const { Text } = require("react-native");
    return React.createElement(Text, null, children);
  },
}));

jest.mock("@/components/ui/ThemedPressable", () => ({
  SimplePressable: ({ children, onPress }: any) => {
    const React = require("react");
    const { Pressable } = require("react-native");
    return React.createElement(Pressable, { onPress }, children);
  },
}));

jest.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ showToast: jest.fn() }),
}));

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "owner-123" },
  }),
}));

jest.mock("@/hooks/useDomainRealtime", () => ({
  useDomainRealtime: jest.fn(),
}));

jest.mock("@/hooks/useRealtimeRefresh", () => ({
  useRealtimeRefresh: jest.fn(),
}));

jest.mock("@/services/adminService", () => ({
  deleteDiningSpot: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/services/collaboratorService", () => ({
  generateInviteCode: jest.fn().mockResolvedValue("invite-code"),
  getCollaborators: jest.fn().mockResolvedValue([]),
  removeCollaborator: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/services/favoritesService", () => ({
  getRestaurantFavoritesCount: jest.fn().mockResolvedValue({ count: 0 }),
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn().mockReturnValue(true),
}));

jest.mock("@/services/offlineCache", () => ({
  getCachedDiningSpotsOffline: jest.fn().mockResolvedValue([]),
}));

jest.mock("@/services/ownerPickupService", () => ({
  getOwnerPendingPickupOrdersCount: jest.fn().mockResolvedValue(0),
}));

jest.mock("@/services/priceHistoryService", () => ({
  getMenuItemsStability: jest.fn().mockResolvedValue([]),
  getPriceHistory: jest.fn().mockResolvedValue([]),
}));

jest.mock("@/services/restaurantService", () => ({
  getOwnedRestaurants: jest.fn().mockResolvedValue([
    {
      id: "restaurant-123",
      name: "Test Stall",
      address: "Campus Food Court",
      owner_id: "owner-123",
      is_visible: true,
    },
  ]),
}));

jest.mock("@/services/reviewsService", () => ({
  getReviewStats: jest.fn().mockResolvedValue({
    average_rating: 4.5,
    total_reviews: 12,
  }),
}));

jest.mock("@/services/spotSubmissionService", () => ({
  getDiningSpotVisibility: jest.fn().mockResolvedValue({ isVisible: true }),
  getOwnerStatus: jest.fn().mockResolvedValue(null),
  getUserSubmissions: jest.fn().mockResolvedValue([]),
  toggleDiningSpotVisibility: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/stores/themeStore", () => ({
  useThemeCompat: () => ({
    theme: {
      colors: {
        surface: "#ffffff",
        primary: "#4caf50",
        background: "#f7f7f7",
        error: "#f44336",
        textInverse: "#ffffff",
        text: "#111111",
        textSecondary: "#666666",
        border: "#dddddd",
      },
      shadows: {
        sm: {},
      },
    },
  }),
}));

jest.mock("@/utils/haptics", () => ({
  haptics: {
    impact: jest.fn(),
    notification: jest.fn(),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/utils/router", () => ({
  safePush: jest.fn(),
}));

describe("OwnerDashboardScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("navigates Manage Menu to the owner route", async () => {
    const screen = render(<OwnerDashboardScreen />);

    await waitFor(() => {
      expect(screen.getByText("Manage Menu")).toBeTruthy();
    });

    fireEvent.press(screen.getByText("Manage Menu"));

    expect(safePush).toHaveBeenCalledWith("/(owner)/menu-management");
  });
});
