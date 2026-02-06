/**
 * collaboratorService tests
 *
 * Tests for invite code generation, accepting invites,
 * collaborator management, and access control.
 */

import * as collaboratorService from "@/services/collaboratorService";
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

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe("collaboratorService", () => {
  const mockFrom = supabase.from as jest.Mock;
  const mockGetUser = supabase.auth.getUser as jest.Mock;

  const mockUser = {
    user: { id: "user-123", email: "test@example.com" },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: mockUser });
  });

  describe("generateInviteCode", () => {
    it("should generate an invite code for owner", async () => {
      // Mock: verify user is owner
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "spot-123",
            owner_id: "user-123",
            name: "Test Restaurant",
          },
          error: null,
        }),
      });

      // Mock: check for existing pending invite (none)
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ data: null, error: null }),
      });

      // Mock: create new invite
      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockResolvedValue({ error: null }),
      });

      const result = await collaboratorService.generateInviteCode("spot-123");

      expect(result.success).toBe(true);
      expect(result.invite_code).toBeDefined();
      expect(result.invite_code).toHaveLength(8);
    });

    it("should regenerate code if pending invite exists", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "spot-123",
            owner_id: "user-123",
            name: "Test Restaurant",
          },
          error: null,
        }),
      });

      // Existing pending invite
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: { id: "existing-invite", invite_code: "OLDCODE1" },
          error: null,
        }),
      });

      // Update existing invite
      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      const result = await collaboratorService.generateInviteCode("spot-123");

      expect(result.success).toBe(true);
      expect(result.invite_code).toBeDefined();
    });

    it("should reject if user is not authenticated", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const result = await collaboratorService.generateInviteCode("spot-123");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Not authenticated");
    });

    it("should reject if restaurant not found", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ data: null, error: { message: "Not found" } }),
      });

      const result =
        await collaboratorService.generateInviteCode("invalid-spot");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Restaurant not found");
    });

    it("should reject if user is not the owner", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "spot-123",
            owner_id: "different-user",
            name: "Test Restaurant",
          },
          error: null,
        }),
      });

      const result = await collaboratorService.generateInviteCode("spot-123");

      expect(result.success).toBe(false);
      expect(result.error).toContain("Only the owner");
    });

    it("should handle create invite failure", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "spot-123",
            owner_id: "user-123",
            name: "Test Restaurant",
          },
          error: null,
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      });

      mockFrom.mockReturnValueOnce({
        insert: jest
          .fn()
          .mockResolvedValue({ error: { message: "Insert failed" } }),
      });

      const result = await collaboratorService.generateInviteCode("spot-123");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Failed to create invite");
    });
  });

  describe("acceptInvite", () => {
    it("should successfully accept a valid invite", async () => {
      // Find the pending invite
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "invite-123",
            dining_spot_id: "spot-123",
            invited_by: "owner-user",
            status: "pending",
            dining_spots: { name: "Test Restaurant", owner_id: "owner-user" },
          },
          error: null,
        }),
      });

      // Check if already a collaborator
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      });

      // Update invite to accepted
      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      const result = await collaboratorService.acceptInvite("TESTCODE");

      expect(result.success).toBe(true);
      expect(result.restaurant_name).toBe("Test Restaurant");
    });

    it("should reject if not authenticated", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const result = await collaboratorService.acceptInvite("TESTCODE");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Not authenticated");
    });

    it("should reject invalid or expired code", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest
          .fn()
          .mockResolvedValue({ data: null, error: { code: "PGRST116" } }),
      });

      const result = await collaboratorService.acceptInvite("INVALID1");

      expect(result.success).toBe(false);
      expect(result.error).toContain("Invalid or expired");
    });

    it("should reject if user owns the restaurant", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "invite-123",
            dining_spot_id: "spot-123",
            invited_by: "user-123",
            status: "pending",
            dining_spots: { name: "Test Restaurant", owner_id: "user-123" }, // Same as current user
          },
          error: null,
        }),
      });

      const result = await collaboratorService.acceptInvite("TESTCODE");

      expect(result.success).toBe(false);
      expect(result.error).toContain("already own");
    });

    it("should reject if already a collaborator", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: {
            id: "invite-123",
            dining_spot_id: "spot-123",
            invited_by: "owner-user",
            status: "pending",
            dining_spots: { name: "Test Restaurant", owner_id: "owner-user" },
          },
          error: null,
        }),
      });

      // Already a collaborator
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({
          data: { id: "existing-collab" },
          error: null,
        }),
      });

      const result = await collaboratorService.acceptInvite("TESTCODE");

      expect(result.success).toBe(false);
      expect(result.error).toContain("already a collaborator");
    });
  });

  describe("getCollaborators", () => {
    it("should return collaborators with user profiles", async () => {
      const mockCollaborators = [
        {
          id: "collab-1",
          user_id: "user-1",
          dining_spot_id: "spot-123",
          status: "accepted",
        },
        {
          id: "collab-2",
          user_id: "user-2",
          dining_spot_id: "spot-123",
          status: "accepted",
        },
      ];

      const mockProfiles = [
        { id: "user-1", full_name: "User One", email: "user1@test.com" },
        { id: "user-2", full_name: "User Two", email: "user2@test.com" },
      ];

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest
          .fn()
          .mockResolvedValue({ data: mockCollaborators, error: null }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValue({ data: mockProfiles, error: null }),
      });

      const result = await collaboratorService.getCollaborators("spot-123");

      expect(result).toHaveLength(2);
      expect(result[0].user_name).toBe("User One");
      expect(result[1].user_name).toBe("User Two");
    });

    it("should return empty array on error", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ error: { message: "Error" } }),
      });

      const result = await collaboratorService.getCollaborators("spot-123");

      expect(result).toEqual([]);
    });

    it("should return empty array when no collaborators", async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      const result = await collaboratorService.getCollaborators("spot-123");

      expect(result).toEqual([]);
    });
  });

  describe("getMyCollaborations", () => {
    it("should return collaborations with owner names", async () => {
      const mockCollaborations = [
        { dining_spot_id: "spot-1" },
        { dining_spot_id: "spot-2" },
      ];

      const mockSpots = [
        { id: "spot-1", name: "Restaurant 1", owner_id: "owner-1" },
        { id: "spot-2", name: "Restaurant 2", owner_id: "owner-2" },
      ];

      const mockOwners = [
        { id: "owner-1", full_name: "Owner One" },
        { id: "owner-2", full_name: "Owner Two" },
      ];

      // First query: get collaborations (needs two .eq() chains)
      const eqMock = jest.fn().mockResolvedValue({ data: mockCollaborations, error: null });
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: eqMock,
          }),
        }),
      });

      // Second query: get dining spots
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValue({ data: mockSpots, error: null }),
      });

      // Third query: get owner profiles
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValue({ data: mockOwners, error: null }),
      });

      const result = await collaboratorService.getMyCollaborations();

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: "spot-1",
        name: "Restaurant 1",
        owner_name: "Owner One",
      });
      expect(result[1]).toEqual({
        id: "spot-2",
        name: "Restaurant 2",
        owner_name: "Owner Two",
      });
    });

    it("should return empty array if not authenticated", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const result = await collaboratorService.getMyCollaborations();

      expect(result).toEqual([]);
    });
  });

  describe("removeCollaborator", () => {
    beforeEach(() => {
      mockFrom.mockReset();
      mockGetUser.mockResolvedValue({ data: mockUser });
    });

    it("should successfully remove a collaborator", async () => {
      // Track which table is being queried
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // Get collaborator details
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { user_id: "collab-user", invited_by: "user-123" },
                  error: null,
                }),
              }),
            }),
          };
        } else if (callCount === 2) {
          // Get store owner
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { owner_id: "user-123" },
                  error: null,
                }),
              }),
            }),
          };
        } else {
          // Delete collaborator
          return {
            delete: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
      });

      const result = await collaboratorService.removeCollaborator(
        "collab-123",
        "spot-123",
      );

      expect(result.success).toBe(true);
    });

    it("should reject if not authenticated", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const result = await collaboratorService.removeCollaborator(
        "collab-123",
        "spot-123",
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe("Not authenticated");
    });

    it("should reject removing the store owner", async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { user_id: "owner-user", invited_by: "owner-user" },
                  error: null,
                }),
              }),
            }),
          };
        } else {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { owner_id: "owner-user" }, // Same as collab user_id
                  error: null,
                }),
              }),
            }),
          };
        }
      });

      const result = await collaboratorService.removeCollaborator(
        "collab-123",
        "spot-123",
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("Cannot remove the store owner");
    });

    it("should reject if collaborator not found", async () => {
      mockFrom.mockImplementation(() => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest
              .fn()
              .mockResolvedValue({
                data: null,
                error: { message: "Not found" },
              }),
          }),
        }),
      }));

      const result = await collaboratorService.removeCollaborator(
        "invalid-id",
        "spot-123",
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe("Collaborator not found");
    });
  });

  describe("leaveCollaboration", () => {
    beforeEach(() => {
      mockFrom.mockReset();
      mockGetUser.mockResolvedValue({ data: mockUser });
    });

    it("should successfully leave a collaboration", async () => {
      mockFrom.mockImplementation(() => ({
        delete: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ error: null }),
          }),
        }),
      }));

      const result = await collaboratorService.leaveCollaboration("spot-123");

      expect(result.success).toBe(true);
    });

    it("should reject if not authenticated", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const result = await collaboratorService.leaveCollaboration("spot-123");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Not authenticated");
    });
  });

  describe("hasStoreAccess", () => {
    beforeEach(() => {
      mockFrom.mockReset();
      mockGetUser.mockResolvedValue({ data: mockUser });
    });

    it("should return true for owner", async () => {
      mockFrom.mockImplementation(() => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({
              data: { owner_id: "user-123" },
              error: null,
            }),
          }),
        }),
      }));

      const result = await collaboratorService.hasStoreAccess("spot-123");

      expect(result).toBe(true);
    });

    it("should return true for accepted collaborator", async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // Owner check - not the owner
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { owner_id: "different-user" },
                  error: null,
                }),
              }),
            }),
          };
        } else {
          // Collaborator check - is a collaborator
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  eq: jest.fn().mockReturnValue({
                    maybeSingle: jest.fn().mockResolvedValue({
                      data: { id: "collab-123" },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
      });

      const result = await collaboratorService.hasStoreAccess("spot-123");

      expect(result).toBe(true);
    });

    it("should return false if not authenticated", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const result = await collaboratorService.hasStoreAccess("spot-123");

      expect(result).toBe(false);
    });

    it("should return false for non-owner/non-collaborator", async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { owner_id: "different-user" },
                  error: null,
                }),
              }),
            }),
          };
        } else {
          return {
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
          };
        }
      });

      const result = await collaboratorService.hasStoreAccess("spot-123");

      expect(result).toBe(false);
    });
  });
});
