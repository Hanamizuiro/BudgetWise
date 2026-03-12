/**
 * spotSubmissionService tests
 *
 * Tests for restaurant owner registration, dining spot submissions,
 * and visibility management.
 */

import * as networkDetector from "@/services/networkDetector";
import * as offlineCache from "@/services/offlineCache";
import * as spotSubmissionService from "@/services/spotSubmissionService";
import { supabase } from "@/services/supabase";

// Mock dependencies
jest.mock("@/services/supabase", () => ({
  supabase: {
    from: jest.fn(),
    auth: {
      getUser: jest.fn(),
    },
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(),
}));

jest.mock("@/services/offlineCache", () => ({
  clearDiningSpotsCache: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe("spotSubmissionService", () => {
  const mockFrom = supabase.from as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFrom.mockReset();
    (networkDetector.isOnline as jest.Mock).mockReturnValue(true);
  });

  describe("registerAsOwner", () => {
    const validOwnerData = {
      user_id: "user-123",
      business_name: "Test Restaurant",
      owner_name: "John Doe",
      phone: "09171234567",
      email: "john@test.com",
    };

    it("should successfully register a new owner", async () => {
      // Mock: no existing owner
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null }),
      });

      // Mock: successful insert
      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { id: "owner-123" },
          error: null,
        }),
      });

      const result =
        await spotSubmissionService.registerAsOwner(validOwnerData);

      expect(result.success).toBe(true);
      expect(result.ownerId).toBe("owner-123");
    });

    it("should reject if user is already registered", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: { id: "existing-owner", verification_status: "approved" },
        }),
      });

      const result =
        await spotSubmissionService.registerAsOwner(validOwnerData);

      expect(result.success).toBe(false);
      expect(result.error).toContain("already registered");
    });

    it("should reject if offline", async () => {
      (networkDetector.isOnline as jest.Mock).mockReturnValue(false);

      const result =
        await spotSubmissionService.registerAsOwner(validOwnerData);

      expect(result.success).toBe(false);
      expect(result.error).toContain("offline");
    });

    it("should handle database errors", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null }),
      });

      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { message: "Database error" },
        }),
      });

      const result =
        await spotSubmissionService.registerAsOwner(validOwnerData);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Database error");
    });

    it("should handle unexpected exceptions", async () => {
      mockFrom.mockImplementation(() => {
        throw new Error("Unexpected error");
      });

      const result =
        await spotSubmissionService.registerAsOwner(validOwnerData);

      expect(result.success).toBe(false);
      expect(result.error).toBe("An unexpected error occurred");
    });
  });

  describe("getOwnerStatus", () => {
    it("should return owner data when found", async () => {
      const mockOwner = {
        id: "owner-123",
        user_id: "user-123",
        business_name: "Test Restaurant",
        verification_status: "approved",
      };

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ data: mockOwner, error: null }),
      });

      const result = await spotSubmissionService.getOwnerStatus("user-123");

      expect(result).toEqual(expect.objectContaining(mockOwner));
    });

    it("should return null when no owner found", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      });

      const result = await spotSubmissionService.getOwnerStatus("user-456");

      expect(result).toBeNull();
    });

    it("should return null on error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ error: { message: "Error" } }),
      });

      const result = await spotSubmissionService.getOwnerStatus("user-123");

      expect(result).toBeNull();
    });
  });

  describe("submitDiningSpot", () => {
    const validSubmission = {
      owner_id: "owner-123",
      name: "Test Restaurant",
      description: "A great place to eat",
      address: "123 Main St",
      latitude: 14.5995,
      longitude: 120.9842,
      price_range: 2,
      food_category: "Filipino",
      phone: "09171234567",
      website: null,
      foodpanda_url: null,
      hours: "9:00 AM - 9:00 PM",
      image_url: null,
      logo_image: null,
    };

    it("should successfully submit a new dining spot", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { id: "submission-123" },
          error: null,
        }),
      });

      const result =
        await spotSubmissionService.submitDiningSpot(validSubmission);

      expect(result.success).toBe(true);
      expect(result.submissionId).toBe("submission-123");
    });

    it("should reject if user already has an active submission", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({
          data: [
            {
              id: "existing-sub",
              name: "Existing Restaurant",
              submission_status: "pending",
            },
          ],
          error: null,
        }),
      });

      const result =
        await spotSubmissionService.submitDiningSpot(validSubmission);

      expect(result.success).toBe(false);
      expect(result.error).toContain("already submitted");
    });

    it("should reject if offline", async () => {
      (networkDetector.isOnline as jest.Mock).mockReturnValue(false);

      const result =
        await spotSubmissionService.submitDiningSpot(validSubmission);

      expect(result.success).toBe(false);
      expect(result.error).toContain("offline");
    });

    it("should handle database insert error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { message: "Insert failed" },
        }),
      });

      const result =
        await spotSubmissionService.submitDiningSpot(validSubmission);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Insert failed");
    });
  });

  describe("getUserSubmissions", () => {
    it("should return user submissions", async () => {
      const mockSubmissions = [
        { id: "sub-1", name: "Restaurant 1", submission_status: "pending" },
        {
          id: "sub-2",
          name: "Restaurant 2",
          submission_status: "approved",
          dining_spot_id: "spot-123",
        },
      ];

      // Mock the initial query for submissions
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        neq: jest.fn().mockReturnThis(),
        order: jest
          .fn()
          .mockResolvedValue({ data: mockSubmissions, error: null }),
      });

      // Mock the dining spot existence check for the approved submission
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ data: { id: "spot-123" }, error: null }),
      });

      const result =
        await spotSubmissionService.getUserSubmissions("owner-123");

      expect(result).toEqual([
        expect.objectContaining(mockSubmissions[0]),
        expect.objectContaining({
          ...mockSubmissions[1],
          restaurant_id: "spot-123",
        }),
      ]);
    });

    it("should return empty array on error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        neq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ error: { message: "Error" } }),
      });

      const result =
        await spotSubmissionService.getUserSubmissions("owner-123");

      expect(result).toEqual([]);
    });
  });

  describe("getSubmissionById", () => {
    it("should return submission when found", async () => {
      const mockSubmission = {
        id: "sub-123",
        name: "Test Restaurant",
        submission_status: "pending",
      };

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ data: mockSubmission, error: null }),
      });

      const result = await spotSubmissionService.getSubmissionById("sub-123");

      expect(result).toEqual(expect.objectContaining(mockSubmission));
    });

    it("should return null when not found", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ data: null, error: { message: "Not found" } }),
      });

      const result =
        await spotSubmissionService.getSubmissionById("invalid-id");

      expect(result).toBeNull();
    });
  });

  describe("updateSubmission", () => {
    it("should successfully update a submission", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        neq: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      const result = await spotSubmissionService.updateSubmission("sub-123", {
        name: "Updated Name",
      });

      expect(result.success).toBe(true);
    });

    it("should reject if offline", async () => {
      (networkDetector.isOnline as jest.Mock).mockReturnValue(false);

      const result = await spotSubmissionService.updateSubmission("sub-123", {
        name: "Updated Name",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("offline");
    });

    it("should handle update error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        neq: jest.fn().mockReturnThis(),
        not: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnThis(),
        eq: jest
          .fn()
          .mockResolvedValue({ error: { message: "Update failed" } }),
      });

      const result = await spotSubmissionService.updateSubmission("sub-123", {
        name: "Updated Name",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Update failed");
    });
  });

  describe("deleteSubmission", () => {
    it("should successfully delete a pending submission", async () => {
      const mockDelete = {
        delete: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
      };
      mockFrom.mockReturnValueOnce(mockDelete);

      const result = await spotSubmissionService.deleteSubmission("sub-123");

      expect(result.success).toBe(true);
    });

    it("should reject if offline", async () => {
      (networkDetector.isOnline as jest.Mock).mockReturnValue(false);

      const result = await spotSubmissionService.deleteSubmission("sub-123");

      expect(result.success).toBe(false);
      expect(result.error).toContain("offline");
    });
  });

  describe("toggleDiningSpotVisibility", () => {
    beforeEach(() => {
      // Reset mocks for each test in this describe block
      mockFrom.mockReset();
      (networkDetector.isOnline as jest.Mock).mockReturnValue(true);
    });

    it("should successfully toggle visibility", async () => {
      mockFrom
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          maybeSingle: jest.fn().mockResolvedValue({
            data: { phone: "09171234567", hours: null },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          update: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          select: jest.fn().mockReturnThis(),
          maybeSingle: jest.fn().mockResolvedValue({
            data: { is_visible: false },
            error: null,
          }),
        });

      (offlineCache.clearDiningSpotsCache as jest.Mock).mockResolvedValue(
        undefined,
      );

      const result = await spotSubmissionService.toggleDiningSpotVisibility(
        "spot-123",
        false,
      );

      expect(result.success).toBe(true);
      expect(offlineCache.clearDiningSpotsCache).toHaveBeenCalled();
    });

    it("should reject invalid dining spot ID", async () => {
      const result = await spotSubmissionService.toggleDiningSpotVisibility(
        "",
        false,
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("Invalid dining spot ID");
    });

    it("should reject if offline", async () => {
      (networkDetector.isOnline as jest.Mock).mockReturnValue(false);

      const result = await spotSubmissionService.toggleDiningSpotVisibility(
        "spot-123",
        false,
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("offline");
    });

    it("should handle visibility update failure when data mismatch", async () => {
      const mockChain = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: { is_visible: true }, // Didn't update to false
          error: null,
        }),
      };
      mockFrom.mockReturnValue(mockChain);

      const result = await spotSubmissionService.toggleDiningSpotVisibility(
        "spot-123",
        false,
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("permission");
    });

    it("should handle database error", async () => {
      const mockChain = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: null,
          error: { message: "Database error" },
        }),
      };
      mockFrom.mockReturnValue(mockChain);

      const result = await spotSubmissionService.toggleDiningSpotVisibility(
        "spot-123",
        false,
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe("Database error");
    });
  });

  describe("getDiningSpotVisibility", () => {
    it("should return visibility status", async () => {
      const mockChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: { is_visible: true },
          error: null,
        }),
      };
      mockFrom.mockReturnValue(mockChain);

      const result =
        await spotSubmissionService.getDiningSpotVisibility("spot-123");

      expect(result.isVisible).toBe(true);
    });

    it("should return null on error", async () => {
      const mockChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: null,
          error: { message: "Not found" },
        }),
      };
      mockFrom.mockReturnValue(mockChain);

      const result =
        await spotSubmissionService.getDiningSpotVisibility("invalid-id");

      expect(result.isVisible).toBeNull();
      expect(result.error).toBe("Not found");
    });

    it("should default to true if is_visible is undefined", async () => {
      const mockChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {},
          error: null,
        }),
      };
      mockFrom.mockReturnValue(mockChain);

      const result =
        await spotSubmissionService.getDiningSpotVisibility("spot-123");

      expect(result.isVisible).toBe(true);
    });
  });
});
