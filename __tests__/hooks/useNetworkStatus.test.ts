/**
 * useNetworkStatus Hook Tests
 *
 * Tests for the network connectivity monitoring hook
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";

// Mock dependencies
jest.mock("@/services/networkDetector", () => ({
  getNetworkStatus: jest.fn(() => "online"),
  subscribeToNetworkChanges: jest.fn(() => jest.fn()),
}));

import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
    getNetworkStatus,
    subscribeToNetworkChanges,
} from "@/services/networkDetector";

describe("useNetworkStatus", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getNetworkStatus as jest.Mock).mockReturnValue("online");
  });

  it("should return initial online status", () => {
    const { result } = renderHook(() => useNetworkStatus());

    expect(result.current.isOnline).toBe(true);
    expect(result.current.status).toBe("online");
  });

  it("should return initial offline status when network is offline", () => {
    (getNetworkStatus as jest.Mock).mockReturnValue("offline");

    const { result } = renderHook(() => useNetworkStatus());

    expect(result.current.isOnline).toBe(false);
    expect(result.current.status).toBe("offline");
  });

  it("should subscribe to network changes on mount", () => {
    renderHook(() => useNetworkStatus());

    expect(subscribeToNetworkChanges).toHaveBeenCalledTimes(1);
    expect(subscribeToNetworkChanges).toHaveBeenCalledWith(expect.any(Function));
  });

  it("should unsubscribe on unmount", () => {
    const unsubscribe = jest.fn();
    (subscribeToNetworkChanges as jest.Mock).mockReturnValue(unsubscribe);

    const { unmount } = renderHook(() => useNetworkStatus());

    expect(unsubscribe).not.toHaveBeenCalled();

    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("should update status when network changes to offline", async () => {
    let networkCallback: ((status: string) => void) | null = null;

    (subscribeToNetworkChanges as jest.Mock).mockImplementation((callback) => {
      networkCallback = callback;
      return jest.fn();
    });

    const { result } = renderHook(() => useNetworkStatus());

    expect(result.current.isOnline).toBe(true);
    expect(result.current.status).toBe("online");

    // Simulate network going offline
    act(() => {
      if (networkCallback) {
        networkCallback("offline");
      }
    });

    await waitFor(() => {
      expect(result.current.isOnline).toBe(false);
      expect(result.current.status).toBe("offline");
    });
  });

  it("should update status when network changes to online", async () => {
    (getNetworkStatus as jest.Mock).mockReturnValue("offline");

    let networkCallback: ((status: string) => void) | null = null;

    (subscribeToNetworkChanges as jest.Mock).mockImplementation((callback) => {
      networkCallback = callback;
      return jest.fn();
    });

    const { result } = renderHook(() => useNetworkStatus());

    expect(result.current.isOnline).toBe(false);
    expect(result.current.status).toBe("offline");

    // Simulate network coming back online
    act(() => {
      if (networkCallback) {
        networkCallback("online");
      }
    });

    await waitFor(() => {
      expect(result.current.isOnline).toBe(true);
      expect(result.current.status).toBe("online");
    });
  });

  it("should handle multiple status changes", async () => {
    let networkCallback: ((status: string) => void) | null = null;

    (subscribeToNetworkChanges as jest.Mock).mockImplementation((callback) => {
      networkCallback = callback;
      return jest.fn();
    });

    const { result } = renderHook(() => useNetworkStatus());

    // Start online
    expect(result.current.isOnline).toBe(true);

    // Go offline
    act(() => {
      networkCallback?.("offline");
    });

    await waitFor(() => {
      expect(result.current.isOnline).toBe(false);
    });

    // Back online
    act(() => {
      networkCallback?.("online");
    });

    await waitFor(() => {
      expect(result.current.isOnline).toBe(true);
    });

    // Offline again
    act(() => {
      networkCallback?.("offline");
    });

    await waitFor(() => {
      expect(result.current.isOnline).toBe(false);
    });
  });
});
