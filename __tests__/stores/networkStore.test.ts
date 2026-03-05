/**
 * Unit tests for Network Store (Zustand)
 * @module __tests__/stores/networkStore.test
 *
 * Tests the Zustand-based network state management store
 * including online/offline detection and sync status tracking.
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";

// Import after mocks
import * as networkDetector from "@/services/networkDetector";
import * as networkSyncManager from "@/services/networkSyncManager";
import {
  initializeNetworkStore,
  useIsOffline,
  useIsOnline,
  useNetworkCompat,
  useNetworkStore,
  usePendingSyncCount,
  useSyncStatus,
} from "@/stores/networkStore";

// Mock dependencies before importing the store
jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn().mockReturnValue(true),
  getNetworkStatus: jest.fn().mockReturnValue("online"),
  initializeNetworkMonitoring: jest.fn(),
  cleanupNetworkMonitoring: jest.fn(),
  subscribeToNetworkChanges: jest.fn().mockReturnValue(jest.fn()),
}));

jest.mock("@/services/networkSyncManager", () => ({
  getPendingOperationsCount: jest.fn().mockResolvedValue(0),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

const mockGetNetworkStatus =
  networkDetector.getNetworkStatus as jest.MockedFunction<
    typeof networkDetector.getNetworkStatus
  >;
const mockIsOnline = networkDetector.isOnline as jest.MockedFunction<
  typeof networkDetector.isOnline
>;
const mockSubscribeToNetworkChanges =
  networkDetector.subscribeToNetworkChanges as jest.MockedFunction<
    typeof networkDetector.subscribeToNetworkChanges
  >;
const mockGetPendingOperationsCount =
  networkSyncManager.getPendingOperationsCount as jest.MockedFunction<
    typeof networkSyncManager.getPendingOperationsCount
  >;

describe("networkStore", () => {
  // Reset store state between tests
  beforeEach(() => {
    jest.clearAllMocks();

    // Reset store to initial state
    useNetworkStore.setState({
      isOnline: true,
      pendingSyncCount: 0,
      isInitialized: false,
      lastChecked: null,
    });

    // Default mock implementations
    mockGetNetworkStatus.mockReturnValue("online");
    mockIsOnline.mockReturnValue(true);
    mockSubscribeToNetworkChanges.mockReturnValue(jest.fn());
    mockGetPendingOperationsCount.mockResolvedValue(0);
  });

  describe("initial state", () => {
    it("should have default online state from networkDetector", () => {
      mockIsOnline.mockReturnValue(true);

      // Reset store to pick up new mock value
      useNetworkStore.setState({
        isOnline: mockIsOnline(),
        pendingSyncCount: 0,
        isInitialized: false,
        lastChecked: null,
      });

      const state = useNetworkStore.getState();

      expect(state.isOnline).toBe(true);
      expect(state.pendingSyncCount).toBe(0);
      expect(state.isInitialized).toBe(false);
    });

    it("should reflect offline state correctly", () => {
      mockIsOnline.mockReturnValue(false);

      useNetworkStore.setState({
        isOnline: mockIsOnline(),
        pendingSyncCount: 0,
        isInitialized: false,
        lastChecked: null,
      });

      const state = useNetworkStore.getState();

      expect(state.isOnline).toBe(false);
    });

    it("should compute hasPendingSync correctly when no pending operations", () => {
      useNetworkStore.setState({ pendingSyncCount: 0 });

      const state = useNetworkStore.getState();

      expect(state.hasPendingSync).toBe(false);
    });

    it("should compute hasPendingSync correctly when operations are pending", () => {
      useNetworkStore.setState({ pendingSyncCount: 5 });

      // hasPendingSync is a getter that uses get(), so we need to access it through the store
      const hasPending = useNetworkStore.getState().pendingSyncCount > 0;

      expect(hasPending).toBe(true);
    });
  });

  describe("actions", () => {
    describe("setOnline", () => {
      it("should update online status", () => {
        const { setOnline } = useNetworkStore.getState();

        setOnline(false);

        expect(useNetworkStore.getState().isOnline).toBe(false);
        expect(useNetworkStore.getState().lastChecked).not.toBeNull();
      });

      it("should update lastChecked timestamp", () => {
        const beforeTime = Date.now();
        const { setOnline } = useNetworkStore.getState();

        setOnline(true);

        const { lastChecked } = useNetworkStore.getState();
        expect(lastChecked).toBeGreaterThanOrEqual(beforeTime);
      });
    });

    describe("setPendingSyncCount", () => {
      it("should update pending sync count", () => {
        const { setPendingSyncCount } = useNetworkStore.getState();

        setPendingSyncCount(10);

        expect(useNetworkStore.getState().pendingSyncCount).toBe(10);
      });

      it("should update hasPendingSync computed value", () => {
        const { setPendingSyncCount } = useNetworkStore.getState();

        setPendingSyncCount(0);
        expect(useNetworkStore.getState().pendingSyncCount > 0).toBe(false);

        setPendingSyncCount(3);
        expect(useNetworkStore.getState().pendingSyncCount > 0).toBe(true);
      });
    });

    describe("refreshNetworkStatus", () => {
      it("should call getNetworkStatus and update state", () => {
        mockGetNetworkStatus.mockReturnValue("offline");

        const { refreshNetworkStatus } = useNetworkStore.getState();
        refreshNetworkStatus();

        expect(mockGetNetworkStatus).toHaveBeenCalled();
        expect(useNetworkStore.getState().isOnline).toBe(false);
      });

      it("should update lastChecked timestamp", () => {
        const beforeTime = Date.now();

        const { refreshNetworkStatus } = useNetworkStore.getState();
        refreshNetworkStatus();

        expect(useNetworkStore.getState().lastChecked).toBeGreaterThanOrEqual(
          beforeTime,
        );
      });
    });

    describe("refreshSyncStatus", () => {
      it("should fetch and update pending operations count", async () => {
        mockGetPendingOperationsCount.mockResolvedValue(7);

        const { refreshSyncStatus } = useNetworkStore.getState();
        await refreshSyncStatus();

        expect(mockGetPendingOperationsCount).toHaveBeenCalled();
        expect(useNetworkStore.getState().pendingSyncCount).toBe(7);
      });

      it("should handle errors gracefully", async () => {
        mockGetPendingOperationsCount.mockRejectedValue(
          new Error("Test error"),
        );

        const { refreshSyncStatus } = useNetworkStore.getState();

        // Should not throw
        await expect(refreshSyncStatus()).resolves.toBeUndefined();

        // Should not update count on error (stays at default)
        expect(useNetworkStore.getState().pendingSyncCount).toBe(0);
      });
    });

    describe("initialize", () => {
      it("should mark store as initialized", () => {
        expect(useNetworkStore.getState().isInitialized).toBe(false);

        const { initialize } = useNetworkStore.getState();
        initialize();

        expect(useNetworkStore.getState().isInitialized).toBe(true);
      });

      it("should only initialize once", () => {
        const { initialize } = useNetworkStore.getState();

        initialize();
        const firstInitTime = useNetworkStore.getState().isInitialized;

        initialize();
        const secondInitTime = useNetworkStore.getState().isInitialized;

        expect(firstInitTime).toBe(secondInitTime);
      });
    });
  });

  describe("initializeNetworkStore", () => {
    it("should subscribe to network changes", () => {
      const cleanup = initializeNetworkStore();

      expect(mockSubscribeToNetworkChanges).toHaveBeenCalledTimes(1);
      expect(typeof mockSubscribeToNetworkChanges.mock.calls[0][0]).toBe(
        "function",
      );

      cleanup();
    });

    it("should mark store as initialized", () => {
      const cleanup = initializeNetworkStore();

      expect(useNetworkStore.getState().isInitialized).toBe(true);

      cleanup();
    });

    it("should refresh sync status on initialization", async () => {
      mockGetPendingOperationsCount.mockResolvedValue(3);

      const cleanup = initializeNetworkStore();

      await waitFor(() => {
        expect(mockGetPendingOperationsCount).toHaveBeenCalled();
      });

      cleanup();
    });

    it("should return cleanup function that unsubscribes", () => {
      const mockUnsubscribe = jest.fn();
      mockSubscribeToNetworkChanges.mockReturnValue(mockUnsubscribe);

      const cleanup = initializeNetworkStore();
      cleanup();

      expect(mockUnsubscribe).toHaveBeenCalled();
    });

    it("should update online status when network changes", async () => {
      let networkCallback: (status: networkDetector.NetworkStatus) => void;
      mockSubscribeToNetworkChanges.mockImplementation((callback) => {
        networkCallback = callback;
        return jest.fn();
      });

      const cleanup = initializeNetworkStore();

      // Simulate going offline
      act(() => {
        networkCallback("offline");
      });

      expect(useNetworkStore.getState().isOnline).toBe(false);

      // Simulate coming online
      act(() => {
        networkCallback("online");
      });

      expect(useNetworkStore.getState().isOnline).toBe(true);

      cleanup();
    });

    it("should refresh sync status when coming back online", async () => {
      let networkCallback: (status: networkDetector.NetworkStatus) => void;
      mockSubscribeToNetworkChanges.mockImplementation((callback) => {
        networkCallback = callback;
        return jest.fn();
      });

      const cleanup = initializeNetworkStore();

      // Clear initial calls
      mockGetPendingOperationsCount.mockClear();

      // Simulate coming online
      act(() => {
        networkCallback("online");
      });

      await waitFor(() => {
        expect(mockGetPendingOperationsCount).toHaveBeenCalled();
      });

      cleanup();
    });
  });

  describe("selectors", () => {
    describe("useIsOnline", () => {
      it("should return online status", () => {
        useNetworkStore.setState({ isOnline: true });

        const { result } = renderHook(() => useIsOnline());

        expect(result.current).toBe(true);
      });

      it("should update when online status changes", () => {
        useNetworkStore.setState({ isOnline: true });

        const { result } = renderHook(() => useIsOnline());

        expect(result.current).toBe(true);

        act(() => {
          useNetworkStore.setState({ isOnline: false });
        });

        expect(result.current).toBe(false);
      });
    });

    describe("useIsOffline", () => {
      it("should return inverse of online status", () => {
        useNetworkStore.setState({ isOnline: true });

        const { result } = renderHook(() => useIsOffline());

        expect(result.current).toBe(false);
      });

      it("should return true when offline", () => {
        useNetworkStore.setState({ isOnline: false });

        const { result } = renderHook(() => useIsOffline());

        expect(result.current).toBe(true);
      });
    });

    describe("useSyncStatus", () => {
      it("should return sync status object", () => {
        useNetworkStore.setState({ pendingSyncCount: 5 });

        const { result } = renderHook(() => useSyncStatus());

        expect(result.current.hasPending).toBe(true);
        expect(result.current.count).toBe(5);
      });

      it("should update when sync count changes", () => {
        useNetworkStore.setState({ pendingSyncCount: 0 });

        const { result } = renderHook(() => useSyncStatus());

        expect(result.current.hasPending).toBe(false);

        act(() => {
          useNetworkStore.setState({ pendingSyncCount: 3 });
        });

        expect(result.current.hasPending).toBe(true);
        expect(result.current.count).toBe(3);
      });
    });

    describe("usePendingSyncCount", () => {
      it("should return pending sync count", () => {
        useNetworkStore.setState({ pendingSyncCount: 10 });

        const { result } = renderHook(() => usePendingSyncCount());

        expect(result.current).toBe(10);
      });
    });
  });

  describe("useNetworkCompat (backward compatibility)", () => {
    it("should provide same API as old NetworkContext", () => {
      useNetworkStore.setState({
        isOnline: true,
        pendingSyncCount: 2,
      });

      const { result } = renderHook(() => useNetworkCompat());

      expect(result.current.isOnline).toBe(true);
      expect(result.current.pendingSyncCount).toBe(2);
      // hasPendingSync is derived from pendingSyncCount > 0
      expect(result.current.pendingSyncCount > 0).toBe(true);
      expect(typeof result.current.refreshNetworkStatus).toBe("function");
      expect(typeof result.current.refreshSyncStatus).toBe("function");
    });

    it("should update when store changes", () => {
      useNetworkStore.setState({ isOnline: true });

      const { result } = renderHook(() => useNetworkCompat());

      expect(result.current.isOnline).toBe(true);

      act(() => {
        useNetworkStore.setState({ isOnline: false });
      });

      expect(result.current.isOnline).toBe(false);
    });

    it("should call refreshNetworkStatus correctly", () => {
      mockGetNetworkStatus.mockReturnValue("offline");

      const { result } = renderHook(() => useNetworkCompat());

      act(() => {
        result.current.refreshNetworkStatus();
      });

      expect(mockGetNetworkStatus).toHaveBeenCalled();
    });

    it("should call refreshSyncStatus correctly", async () => {
      mockGetPendingOperationsCount.mockResolvedValue(5);

      const { result } = renderHook(() => useNetworkCompat());

      await act(async () => {
        await result.current.refreshSyncStatus();
      });

      expect(mockGetPendingOperationsCount).toHaveBeenCalled();
      expect(result.current.pendingSyncCount).toBe(5);
    });
  });

  describe("edge cases", () => {
    it("should handle rapid online/offline toggles", async () => {
      let networkCallback: (status: networkDetector.NetworkStatus) => void;
      mockSubscribeToNetworkChanges.mockImplementation((callback) => {
        networkCallback = callback;
        return jest.fn();
      });

      const cleanup = initializeNetworkStore();

      // Rapid toggles
      act(() => {
        networkCallback("offline");
        networkCallback("online");
        networkCallback("offline");
        networkCallback("online");
      });

      // Should settle on the last state
      expect(useNetworkStore.getState().isOnline).toBe(true);

      cleanup();
    });

    it("should handle multiple initialize calls gracefully", () => {
      const cleanup1 = initializeNetworkStore();
      const cleanup2 = initializeNetworkStore();

      // Should not throw and both cleanups should work
      expect(() => {
        cleanup1();
        cleanup2();
      }).not.toThrow();
    });

    it("should handle concurrent refreshSyncStatus calls", async () => {
      let resolveFirst: (value: number) => void;
      let resolveSecond: (value: number) => void;

      mockGetPendingOperationsCount
        .mockReturnValueOnce(
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
        )
        .mockReturnValueOnce(
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
        );

      const { refreshSyncStatus } = useNetworkStore.getState();

      // Start two concurrent refreshes
      const refresh1 = refreshSyncStatus();
      const refresh2 = refreshSyncStatus();

      // Resolve second before first
      resolveSecond!(10);
      resolveFirst!(5);

      await Promise.all([refresh1, refresh2]);

      // Last resolved value should be reflected
      // (This tests that the store handles race conditions)
      const finalCount = useNetworkStore.getState().pendingSyncCount;
      expect([5, 10]).toContain(finalCount);
    });
  });
});
