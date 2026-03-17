import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import PendingSubmissionsScreen from "@/app/admin/pending-submissions";

const mockShowAlert = jest.fn();
const mockApproveRestaurantSubmission = jest.fn();
const mockFindExistingDiningSpotMatch = jest.fn();
const mockFinalizeApprovedSubmission = jest.fn();
const mockGetPendingSubmissions = jest.fn();

jest.mock("@/components/common/EmptyState", () => ({
  EmptyState: () => null,
}));

jest.mock("@/components/common/OptimizedImage", () => () => null);

jest.mock("@/components/features/dashboard/AdminOwnerSkeletons", () => ({
  AdminListSkeleton: () => null,
}));

jest.mock("@/components/ui/CustomAlert", () => ({
  useCustomAlert: () => ({
    showAlert: mockShowAlert,
    AlertComponent: null,
  }),
}));

jest.mock("@/components/ui/motion", () => ({
  AnimatedCard: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("@/components/ui/PageHeader", () => ({
  PageHeader: () => null,
}));

jest.mock("@/components/ui/ScreenLayout", () => ({
  ScreenLayout: ({ children }: { children: React.ReactNode }) => children,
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

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "admin-123" } }),
}));

jest.mock("@/hooks/usePullToRefresh", () => ({
  usePullToRefresh: () => ({ isRefreshing: false, handleRefresh: jest.fn() }),
}));

jest.mock("@/services/adminService", () => ({
  approveRestaurantSubmission: (...args: any[]) =>
    mockApproveRestaurantSubmission(...args),
  findExistingDiningSpotMatch: (...args: any[]) =>
    mockFindExistingDiningSpotMatch(...args),
  finalizeApprovedSubmission: (...args: any[]) =>
    mockFinalizeApprovedSubmission(...args),
  getPendingSubmissions: (...args: any[]) => mockGetPendingSubmissions(...args),
  rejectRestaurantSubmission: jest.fn(),
}));

jest.mock("@/stores/realtimeStore", () => ({
  useRealtimeTableVersion: jest.fn(() => 0),
}));

jest.mock("@/stores/themeStore", () => ({
  useThemeCompat: () => ({
    theme: {
      colors: {
        surface: "#fff",
        background: "#fff",
        primary: "#4caf50",
        error: "#f44336",
        warning: "#f59e0b",
        text: "#111",
        textSecondary: "#666",
        textInverse: "#fff",
        border: "#ddd",
      },
      shadows: { sm: {} },
    },
  }),
}));

jest.mock("@/utils/haptics", () => ({
  haptics: {
    warning: jest.fn(),
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/utils/performance", () => ({
  FLASHLIST_CONFIG: {},
}));

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("@shopify/flash-list", () => ({
  FlashList: ({ data, renderItem }: any) => {
    const React = require("react");
    const { View } = require("react-native");
    return React.createElement(
      View,
      null,
      data.map((item: any, index: number) => renderItem({ item, index })),
    );
  },
}));

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn() },
}));

describe("PendingSubmissionsScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPendingSubmissions.mockResolvedValue([
      {
        id: "submission-1",
        owner_id: "owner-1",
        name: "Tryyy",
        description: "Tastiest Siomai",
        address: "Vista Mall",
        latitude: 14.1,
        longitude: 121.2,
        food_category: "Japanese",
        image_url: null,
        logo_image: null,
        phone: null,
        website: null,
        foodpanda_url: null,
        hours: null,
        submission_status: "pending",
        reviewed_at: null,
        reviewed_by: null,
        admin_notes: null,
        rejection_reason: null,
        dining_spot_id: null,
        created_at: "2026-03-17T00:00:00.000Z",
        updated_at: "2026-03-17T00:00:00.000Z",
      },
    ]);
  });

  it("removes the approved submission card immediately after successful approval", async () => {
    mockApproveRestaurantSubmission.mockResolvedValue({
      success: true,
      diningSpotId: "spot-123",
    });

    const screen = render(<PendingSubmissionsScreen />);

    await waitFor(() => {
      expect(mockGetPendingSubmissions).toHaveBeenCalled();
    });

    fireEvent.press(screen.getByText("Approve"));

    const approveConfig = mockShowAlert.mock.calls.find(
      ([config]) => config.title === "Approve Submission?",
    )?.[0];

    expect(approveConfig).toBeTruthy();

    await approveConfig.buttons[1].onPress();

    expect(mockShowAlert).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Approved!" }),
    );

    await waitFor(() => {
      expect(mockGetPendingSubmissions).toHaveBeenCalledTimes(2);
    });
  });
});
