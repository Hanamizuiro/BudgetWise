import * as networkDetector from "@/services/networkDetector";
import {
  approveRestaurantSubmission,
  getPendingSubmissions,
} from "@/services/adminService";
import { supabase } from "@/services/supabase";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  multiGet: jest.fn(),
  multiSet: jest.fn(),
  multiRemove: jest.fn(),
}));

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(),
}));

jest.mock("@/services/offlineCache", () => ({
  clearCampusServicesCache: jest.fn(),
  clearDiningSpotsCache: jest.fn(),
  clearRecommendationsCache: jest.fn(),
  syncQueue: [],
}));

jest.mock("@/services/restaurantService", () => ({
  invalidateCampusServiceCaches: jest.fn(),
  invalidateDiningSpotCaches: jest.fn(),
  invalidateOwnedRestaurantsCache: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe("adminService", () => {
  const mockFrom = supabase.from as jest.Mock;
  const mockRpc = supabase.rpc as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFrom.mockReset();
    mockRpc.mockReset();
    (networkDetector.isOnline as jest.Mock).mockReturnValue(true);
  });

  describe("getPendingSubmissions", () => {
    it("returns pending submissions ordered by newest first", async () => {
      const order = jest.fn().mockResolvedValue({
        data: [{ id: "submission-1", name: "Test Spot" }],
        error: null,
        count: 1,
      });
      const eq = jest.fn().mockReturnValue({ order });
      const select = jest.fn().mockReturnValue({ eq });

      mockFrom.mockReturnValue({ select });

      const result = await getPendingSubmissions();

      expect(mockFrom).toHaveBeenCalledWith("restaurant_submissions");
      expect(select).toHaveBeenCalledWith("*", { count: "exact" });
      expect(eq).toHaveBeenCalledWith("submission_status", "pending");
      expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
      expect(result).toEqual([{ id: "submission-1", name: "Test Spot" }]);
    });
  });

  describe("approveRestaurantSubmission", () => {
    it("approves a submission through the secure RPC", async () => {
      mockRpc.mockResolvedValue({
        data: { success: true, dining_spot_id: "spot-123" },
        error: null,
      });

      const result = await approveRestaurantSubmission(
        "submission-123",
        "admin-123",
      );

      expect(mockRpc).toHaveBeenCalledWith("approve_restaurant_submission", {
        submission_uuid: "submission-123",
        admin_uuid: "admin-123",
      });
      expect(mockFrom).not.toHaveBeenCalledWith("dining_spots");
      expect(result).toBe("spot-123");
    });

    it("returns null when the approval RPC fails", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "permission denied" },
      });

      const result = await approveRestaurantSubmission(
        "submission-123",
        "admin-123",
      );

      expect(result).toBeNull();
    });
  });
});
