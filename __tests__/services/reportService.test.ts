/**
 * Unit tests for report service
 * @module __tests__/services/reportService.test
 */

// Mock dependencies before imports
const mockGetUser = jest.fn();
const mockFrom = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    auth: {
      getUser: () => mockGetUser(),
    },
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

jest.mock("@/utils/rateLimit", () => ({
  checkRateLimit: jest.fn().mockResolvedValue(true),
}));

// Import after mocks
import {
  getPendingReports,
  getReportCategoriesForType,
  getReportStats,
  hasUserReported,
  REPORT_CATEGORIES,
  submitReport,
  updateReportStatus,
} from "@/services/reportService";
import { checkRateLimit } from "@/utils/rateLimit";

describe("Report Service", () => {
  const mockUser = {
    id: "user-123",
    email: "test@example.com",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: mockUser }, error: null });
  });

  describe("REPORT_CATEGORIES", () => {
    it("should have all expected categories", () => {
      expect(REPORT_CATEGORIES).toHaveProperty("spam");
      expect(REPORT_CATEGORIES).toHaveProperty("inappropriate");
      expect(REPORT_CATEGORIES).toHaveProperty("fake_review");
      expect(REPORT_CATEGORIES).toHaveProperty("incorrect_info");
      expect(REPORT_CATEGORIES).toHaveProperty("closed_permanently");
      expect(REPORT_CATEGORIES).toHaveProperty("offensive_content");
      expect(REPORT_CATEGORIES).toHaveProperty("harassment");
      expect(REPORT_CATEGORIES).toHaveProperty("pickup_no_show");
      expect(REPORT_CATEGORIES).toHaveProperty("pickup_abusive_behavior");
      expect(REPORT_CATEGORIES).toHaveProperty("pickup_fraudulent_order");
      expect(REPORT_CATEGORIES).toHaveProperty("pickup_other_misconduct");
      expect(REPORT_CATEGORIES).toHaveProperty("other");
    });

    it("should have label and description for each category", () => {
      Object.values(REPORT_CATEGORIES).forEach((category) => {
        expect(category).toHaveProperty("label");
        expect(category).toHaveProperty("description");
        expect(typeof category.label).toBe("string");
        expect(typeof category.description).toBe("string");
      });
    });
  });

  describe("getReportCategoriesForType", () => {
    it("should return review-specific categories for review type", () => {
      const categories = getReportCategoriesForType("review");
      expect(categories).toContain("spam");
      expect(categories).toContain("fake_review");
      expect(categories).toContain("inappropriate");
      expect(categories).toContain("offensive_content");
      expect(categories).toContain("harassment");
      expect(categories).toContain("other");
    });

    it("should return restaurant-specific categories for restaurant type", () => {
      const categories = getReportCategoriesForType("restaurant");
      expect(categories).toContain("incorrect_info");
      expect(categories).toContain("closed_permanently");
      expect(categories).toContain("spam");
      expect(categories).toContain("inappropriate");
      expect(categories).toContain("other");
    });

    it("should return user-specific categories for user type", () => {
      const categories = getReportCategoriesForType("user");
      expect(categories).toContain("spam");
      expect(categories).toContain("inappropriate");
      expect(categories).toContain("harassment");
      expect(categories).toContain("offensive_content");
      expect(categories).toContain("pickup_no_show");
      expect(categories).toContain("pickup_abusive_behavior");
      expect(categories).toContain("pickup_fraudulent_order");
      expect(categories).toContain("pickup_other_misconduct");
      expect(categories).toContain("other");
    });

    it("should return menu_item-specific categories for menu_item type", () => {
      const categories = getReportCategoriesForType("menu_item");
      expect(categories).toContain("incorrect_info");
      expect(categories).toContain("inappropriate");
      expect(categories).toContain("spam");
      expect(categories).toContain("other");
    });
  });

  describe("submitReport", () => {
    it("should successfully submit a report", async () => {
      // Chain for checking existing report - should return null (no existing report)
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest
                    .fn()
                    .mockResolvedValue({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      });

      // Chain for insert
      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest
              .fn()
              .mockResolvedValue({ data: { id: "report-123" }, error: null }),
          }),
        }),
      });

      const result = await submitReport(
        "review",
        "review-123",
        "fake_review",
        "This review seems fake",
      );

      expect(result.success).toBe(true);
      expect(result.reportId).toBe("report-123");
    });

    it("should include metadata when submitting a report", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest
                    .fn()
                    .mockResolvedValue({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      });

      const insert = jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          single: jest
            .fn()
            .mockResolvedValue({ data: { id: "report-456" }, error: null }),
        }),
      });
      mockFrom.mockReturnValueOnce({ insert });

      await submitReport(
        "user",
        "user-456",
        "pickup_no_show",
        "Customer did not arrive.",
        {
          metadata: {
            pickupOrderId: "pickup-1",
            source: "pickup_owner_report",
          },
        },
      );

      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            pickupOrderId: "pickup-1",
            source: "pickup_owner_report",
          }),
        }),
      );
    });

    it("should return error when user is not logged in", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

      const result = await submitReport("review", "review-123", "spam");

      expect(result.success).toBe(false);
      expect(result.error).toBe("You must be logged in to submit a report");
    });

    it("should return error when rate limited", async () => {
      (checkRateLimit as jest.Mock).mockResolvedValueOnce(false);

      const result = await submitReport("review", "review-123", "spam");

      expect(result.success).toBe(false);
      expect(result.error).toContain("too many reports");
    });

    it("should return error when already reported", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({
                    data: { id: "existing-report" },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      });

      const result = await submitReport("review", "review-123", "spam");

      expect(result.success).toBe(false);
      expect(result.error).toContain("already reported");
    });
  });

  describe("getPendingReports", () => {
    it("should fetch pending reports with default options", async () => {
      const mockReports = [
        { id: "report-1", status: "pending", category: "spam" },
        { id: "report-2", status: "under_review", category: "fake_review" },
      ];

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          in: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              range: jest.fn().mockResolvedValue({
                data: mockReports,
                error: null,
                count: 2,
              }),
            }),
          }),
        }),
      });

      const result = await getPendingReports();

      expect(result.data).toEqual([
        expect.objectContaining(mockReports[0]),
        expect.objectContaining(mockReports[1]),
      ]);
      expect(result.total).toBe(2);
      expect(result.error).toBeUndefined();
    });

    it("should handle fetch error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          in: jest.fn().mockReturnValue({
            order: jest.fn().mockReturnValue({
              range: jest.fn().mockResolvedValue({
                data: null,
                error: { message: "Database error" },
                count: 0,
              }),
            }),
          }),
        }),
      });

      const result = await getPendingReports();

      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.error).toBe("Failed to fetch reports");
    });
  });

  describe("updateReportStatus", () => {
    it("should successfully update report status", async () => {
      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockResolvedValue({ data: null, error: null }),
        }),
      });

      const result = await updateReportStatus(
        "report-123",
        "resolved",
        "Action taken",
      );

      expect(result.success).toBe(true);
    });

    it("should return error when not authenticated", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

      const result = await updateReportStatus("report-123", "resolved");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Authentication required");
    });
  });

  describe("getReportStats", () => {
    it("should fetch report statistics", async () => {
      // Mock each count query
      mockFrom
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ count: 5 }),
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ count: 3 }),
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              gte: jest.fn().mockResolvedValue({ count: 10 }),
            }),
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            in: jest.fn().mockResolvedValue({
              data: [
                { category: "spam" },
                { category: "spam" },
                { category: "fake_review" },
              ],
            }),
          }),
        });

      const result = await getReportStats();

      expect(result).toHaveProperty("pending");
      expect(result).toHaveProperty("underReview");
      expect(result).toHaveProperty("resolvedThisWeek");
      expect(result).toHaveProperty("byCategory");
    });
  });

  describe("hasUserReported", () => {
    it("should return true when user has reported the item", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { id: "report-123" },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      const result = await hasUserReported("review", "review-123");

      expect(result).toBe(true);
    });

    it("should return false when user has not reported", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest
                  .fn()
                  .mockResolvedValue({ data: null, error: null }),
              }),
            }),
          }),
        }),
      });

      const result = await hasUserReported("review", "review-123");

      expect(result).toBe(false);
    });

    it("should return false when user is not logged in", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

      const result = await hasUserReported("review", "review-123");

      expect(result).toBe(false);
    });
  });
});
