import * as collaboratorService from "@/services/collaboratorService";
import { supabase } from "@/services/supabase";

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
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
  const mockRpc = supabase.rpc as jest.Mock;
  const mockGetUser = supabase.auth.getUser as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-123", email: "test@example.com" } },
    });
  });

  it("generateInviteCode inserts when owner and no pending placeholder exists", async () => {
    mockFrom
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({
              data: { id: "spot-1", owner_id: "user-123", name: "Cafe One" },
              error: null,
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({
                data: null,
                error: null,
              }),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              is: jest.fn().mockReturnValue({
                select: jest.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        insert: jest.fn().mockResolvedValue({ error: null }),
      });

    const result = await collaboratorService.generateInviteCode("spot-1");
    expect(result.success).toBe(true);
    expect(result.invite_code).toHaveLength(8);
  });

  it("acceptInvite calls join_restaurant_team rpc with normalized 8-char code", async () => {
    mockRpc.mockResolvedValueOnce({
      data: { success: true, restaurant_name: "Cafe One" },
      error: null,
    });

    const result = await collaboratorService.acceptInvite("ab-cd 12_34");

    expect(mockRpc).toHaveBeenCalledWith("join_restaurant_team", {
      p_invite_code: "ABCD1234",
    });
    expect(result).toEqual({ success: true, restaurant_name: "Cafe One" });
  });

  it("acceptInvite rejects invalid code length before rpc", async () => {
    const result = await collaboratorService.acceptInvite("short");
    expect(result.success).toBe(false);
    expect(result.error).toContain("exactly 8 characters");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("getMyCollaborations returns unique spots with owner names", async () => {
    mockFrom
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({
              data: [
                { dining_spot_id: "spot-1" },
                { dining_spot_id: "spot-1" },
                { dining_spot_id: "spot-2" },
              ],
              error: null,
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          in: jest.fn().mockResolvedValue({
            data: [
              { id: "spot-1", name: "Cafe One", owner_id: "owner-1" },
              { id: "spot-2", name: "Cafe Two", owner_id: "owner-2" },
            ],
            error: null,
          }),
        }),
      })
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          in: jest.fn().mockResolvedValue({
            data: [
              { id: "owner-1", full_name: "Owner One" },
              { id: "owner-2", full_name: "Owner Two" },
            ],
          }),
        }),
      });

    const result = await collaboratorService.getMyCollaborations();
    expect(result).toEqual([
      { id: "spot-1", name: "Cafe One", owner_name: "Owner One" },
      { id: "spot-2", name: "Cafe Two", owner_name: "Owner Two" },
    ]);
  });

  it("removeCollaborator rejects cross-store collaborator removal", async () => {
    mockFrom.mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          maybeSingle: jest.fn().mockResolvedValue({
            data: {
              user_id: "collab-1",
              invited_by: "user-123",
              dining_spot_id: "spot-other",
            },
            error: null,
          }),
        }),
      }),
    });

    const result = await collaboratorService.removeCollaborator(
      "collab-row",
      "spot-1",
    );
    expect(result.success).toBe(false);
    expect(result.error).toContain("does not belong to this store");
  });

  it("leaveCollaboration scopes delete to accepted records", async () => {
    const eq3 = jest.fn().mockResolvedValue({ error: null });
    const eq2 = jest.fn().mockReturnValue({ eq: eq3 });
    const eq1 = jest.fn().mockReturnValue({ eq: eq2 });
    const del = jest.fn().mockReturnValue({ eq: eq1 });

    mockFrom.mockReturnValueOnce({ delete: del });

    const result = await collaboratorService.leaveCollaboration("spot-1");
    expect(result.success).toBe(true);
    expect(del).toHaveBeenCalledTimes(1);
    expect(eq1).toHaveBeenCalledWith("dining_spot_id", "spot-1");
    expect(eq2).toHaveBeenCalledWith("user_id", "user-123");
    expect(eq3).toHaveBeenCalledWith("status", "accepted");
  });
});
