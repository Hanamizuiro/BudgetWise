import * as networkDetector from "@/services/networkDetector";
import {
  approveRestaurantSubmission,
  finalizeApprovedSubmission,
  findExistingDiningSpotMatch,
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
      expect(result).toEqual({ success: true, diningSpotId: "spot-123" });
    });

    it("falls back to a direct approval flow when the RPC fails", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: 'record "new" has no field "restaurant_image"' },
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            submission_status: "pending",
            dining_spot_id: null,
          },
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            name: "Test Spot",
            address: "Food Court",
            latitude: 14.1,
            longitude: 121.2,
            submission_status: "pending",
            dining_spot_id: null,
          },
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        ilike: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: null,
          error: null,
        }),
      });

      const fetchSubmission = {
        id: "submission-123",
        owner_id: "owner-123",
        name: "Test Spot",
        description: "Great food",
        address: "Food Court",
        latitude: 14.1,
        longitude: 121.2,
        food_category: "Filipino",
        image_url: "https://example.com/spot.jpg",
        logo_image: null,
        phone: "09171234567",
        website: null,
        foodpanda_url: null,
        hours: "9 AM - 5 PM",
        submission_status: "pending",
        reviewed_at: null,
        reviewed_by: null,
        admin_notes: null,
        rejection_reason: null,
        dining_spot_id: null,
        created_at: "2026-03-17T00:00:00.000Z",
        updated_at: "2026-03-17T00:00:00.000Z",
      };

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: fetchSubmission,
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: { user_id: "owner-user-123" },
          error: null,
        }),
      });

      const insertSingle = jest.fn().mockResolvedValue({
        data: { id: "spot-123" },
        error: null,
      });
      const insertSelect = jest.fn().mockReturnValue({ single: insertSingle });
      const insert = jest.fn().mockReturnValue({ select: insertSelect });
      mockFrom.mockReturnValueOnce({ insert });

      const updateSubmissionEq = jest.fn().mockResolvedValue({ error: null });
      const updateSubmission = jest
        .fn()
        .mockReturnValue({ eq: updateSubmissionEq });
      mockFrom.mockReturnValueOnce({ update: updateSubmission });

      const updateSpotEq = jest.fn().mockResolvedValue({ error: null });
      const updateSpot = jest.fn().mockReturnValue({ eq: updateSpotEq });
      mockFrom.mockReturnValueOnce({ update: updateSpot });

      const result = await approveRestaurantSubmission(
        "submission-123",
        "admin-123",
      );

      expect(result).toEqual({ success: true, diningSpotId: "spot-123" });
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Test Spot",
          owner_id: "owner-user-123",
          is_visible: false,
        }),
      );
      expect(updateSubmission).toHaveBeenCalledWith(
        expect.objectContaining({
          submission_status: "approved",
          reviewed_by: "admin-123",
          dining_spot_id: "spot-123",
        }),
      );
      expect(updateSpot).toHaveBeenCalledWith(
        expect.objectContaining({ is_visible: true }),
      );
    });

    it("returns the backend error when the approval RPC fails", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "permission denied" },
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            submission_status: "pending",
            dining_spot_id: null,
          },
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            name: "Test Spot",
            address: "Food Court",
            latitude: 14.1,
            longitude: 121.2,
            submission_status: "pending",
            dining_spot_id: null,
          },
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        ilike: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: null,
          error: null,
        }),
      });

      const result = await approveRestaurantSubmission(
        "submission-123",
        "admin-123",
      );

      expect(result).toEqual({
        success: false,
        error: "permission denied",
      });
    });

    it("treats duplicate-name rpc errors as success when the submission is already approved", async () => {
      mockRpc.mockResolvedValue({
        data: {
          success: false,
          error: "A stall with a similar name already exists",
        },
        error: null,
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            submission_status: "approved",
            dining_spot_id: "spot-123",
          },
          error: null,
        }),
      });

      const result = await approveRestaurantSubmission(
        "submission-123",
        "admin-123",
      );

      expect(result).toEqual({ success: true, diningSpotId: "spot-123" });
    });

    it("recovers when a matching dining spot already exists from a partial approval", async () => {
      mockRpc.mockResolvedValue({
        data: {
          success: false,
          error: "A stall with a similar name already exists",
        },
        error: null,
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            submission_status: "pending",
            dining_spot_id: null,
          },
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            name: "Kamping",
            description: "Healthiest Chicken",
            address: "Inside Vista Mall",
            latitude: 14.8384505,
            longitude: 120.8579886,
            submission_status: "pending",
          },
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        ilike: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "spot-123",
            name: "Kamping",
            address: "Inside Vista Mall",
            latitude: 14.8384505,
            longitude: 120.8579886,
          },
          error: null,
        }),
      });

      const updateEq = jest.fn().mockResolvedValue({ error: null });
      const update = jest.fn().mockReturnValue({ eq: updateEq });
      mockFrom.mockReturnValueOnce({ update });

      const result = await approveRestaurantSubmission(
        "submission-123",
        "admin-123",
      );

      expect(result).toEqual({ success: true, diningSpotId: "spot-123" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          submission_status: "approved",
          dining_spot_id: "spot-123",
          reviewed_by: "admin-123",
        }),
      );
    });

    it("recovers from top-level rpc errors when the stall was already created", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "A stall with a similar name already exists" },
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "submission-123",
            submission_status: "approved",
            dining_spot_id: "spot-123",
          },
          error: null,
        }),
      });

      const result = await approveRestaurantSubmission(
        "submission-123",
        "admin-123",
      );

      expect(result).toEqual({ success: true, diningSpotId: "spot-123" });
    });
  });

  describe("findExistingDiningSpotMatch", () => {
    it("returns a matching spot when name and address match", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        ilike: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "spot-123",
            name: "Wasabi",
            address: "Vista Mall",
            latitude: 14.1,
            longitude: 121.2,
          },
          error: null,
        }),
      });

      const result = await findExistingDiningSpotMatch({
        name: "Wasabi",
        address: "Vista Mall",
        latitude: 14.1,
        longitude: 121.2,
      });

      expect(result).toEqual(
        expect.objectContaining({ id: "spot-123", name: "Wasabi" }),
      );
    });
  });

  describe("finalizeApprovedSubmission", () => {
    it("marks the submission as approved with the matched dining spot id", async () => {
      const updateEq = jest.fn().mockResolvedValue({ error: null });
      const update = jest.fn().mockReturnValue({ eq: updateEq });
      mockFrom.mockReturnValueOnce({ update });

      const result = await finalizeApprovedSubmission(
        "submission-123",
        "admin-123",
        "spot-123",
      );

      expect(result).toBe(true);
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          submission_status: "approved",
          dining_spot_id: "spot-123",
          reviewed_by: "admin-123",
        }),
      );
    });

    it("returns false when the submission finalization update fails", async () => {
      const updateEq = jest.fn().mockResolvedValue({
        error: { message: "permission denied" },
      });
      const update = jest.fn().mockReturnValue({ eq: updateEq });
      mockFrom.mockReturnValueOnce({ update });

      const result = await finalizeApprovedSubmission(
        "submission-123",
        "admin-123",
        "spot-123",
      );

      expect(result).toBe(false);
    });
  });
});
