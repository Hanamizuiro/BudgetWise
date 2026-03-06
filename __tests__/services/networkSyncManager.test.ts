/**
 * Network Sync Manager Tests
 *
 * Tests for the offline sync queue processing when network returns.
 */

// Mock modules before imports
// Import after mocks
import { isOnline, subscribeToNetworkChanges } from '@/services/networkDetector';
import { syncQueue } from '@/services/offlineCache';
import networkSyncManager from '@/services/networkSyncManager';

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

let mockNetworkCallback: ((status: string) => void) | null = null;

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn().mockReturnValue(true),
  subscribeToNetworkChanges: jest.fn((cb: (status: string) => void) => {
    mockNetworkCallback = cb;
    return () => {
      mockNetworkCallback = null;
    };
  }),
}));

jest.mock("@/services/offlineCache", () => ({
  syncQueue: {
    processQueue: jest.fn().mockResolvedValue({ processed: 0, failed: 0 }),
    getPendingCount: jest.fn().mockResolvedValue(0),
  },
}));

jest.mock("@/services/favoritesService", () => ({
  addFavorite: jest.fn().mockResolvedValue({ data: {}, error: null }),
  removeFavorite: jest.fn().mockResolvedValue({ error: null }),
}));

jest.mock("@/services/reviewsService", () => ({
  createReview: jest.fn().mockResolvedValue({ success: true }),
  updateReview: jest.fn().mockResolvedValue({ success: true }),
  deleteReview: jest.fn().mockResolvedValue({ success: true }),
}))
} from "@/services/networkDetector";
import { syncQueue } from "@/services/offlineCache";
import networkSyncManager from "@/services/networkSyncManager";

const mockIsOnline = isOnline as jest.MockedFunction<typeof isOnline>;
const mockSubscribeToNetworkChanges =
  subscribeToNetworkChanges as jest.MockedFunction<
    typeof subscribeToNetworkChanges
  >;
const mockSyncQueue = syncQueue as jest.Mocked<typeof syncQueue>;

describe("NetworkSyncManager", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockNetworkCallback = null;

    // Reset mock return values to defaults
    mockIsOnline.mockReturnValue(true);
    mockSyncQueue.processQueue.mockResolvedValue({ processed: 0, failed: 0 });
    mockSyncQueue.getPendingCount.mockResolvedValue(0);
  });

  afterEach(() => {
    networkSyncManager.cleanup();
    jest.useRealTimers();
  });

  describe("getInstance", () => {
    it("should return singleton instance", () => {
      // The default export is already a singleton instance
      const instance1 = networkSyncManager;
      const instance2 = networkSyncManager;

      expect(instance1).toBe(instance2);
    });
  });

  describe("initialize", () => {
    it("should subscribe to network changes", () => {
      networkSyncManager.initialize();

      expect(mockSubscribeToNetworkChanges).toHaveBeenCalled();
    });

    it("should not initialize twice", () => {
      networkSyncManager.initialize();
      networkSyncManager.initialize();

      // Should only subscribe once
      expect(mockSubscribeToNetworkChanges).toHaveBeenCalledTimes(1);
    });

    it("should trigger sync when online at startup", async () => {
      mockIsOnline.mockReturnValue(true);
      mockSyncQueue.processQueue.mockResolvedValue({
        processed: 0,
        failed: 0,
      });

      networkSyncManager.initialize();

      // Fast-forward debounce timer
      jest.advanceTimersByTime(2500);

      // Allow async operations to complete
      await Promise.resolve();

      expect(mockSyncQueue.processQueue).toHaveBeenCalled();
    });
  });

  describe("cleanup", () => {
    it("should unsubscribe from network changes", () => {
      networkSyncManager.initialize();
      networkSyncManager.cleanup();

      // Simulate network change after cleanup
      if (mockNetworkCallback) {
        mockNetworkCallback("online");
      }

      // No new sync should be triggered
      jest.advanceTimersByTime(5000);
    });
  });

  describe("processSyncQueue", () => {
    it("should process queue when online", async () => {
      mockIsOnline.mockReturnValue(true);
      mockSyncQueue.processQueue.mockResolvedValue({
        processed: 5,
        failed: 0,
      });

      networkSyncManager.initialize();
      const result = await networkSyncManager.processSyncQueue();

      expect(result.success).toBe(true);
      expect(result.processed).toBe(5);
      expect(result.failed).toBe(0);
    });

    it("should skip sync when offline", async () => {
      mockIsOnline.mockReturnValue(false);
      mockSyncQueue.getPendingCount.mockResolvedValue(3);

      const result = await networkSyncManager.processSyncQueue();

      expect(result.success).toBe(false);
      expect(result.pending).toBe(3);
      expect(mockSyncQueue.processQueue).not.toHaveBeenCalled();
    });

    it("should not allow concurrent syncs", async () => {
      mockIsOnline.mockReturnValue(true);

      // Make processQueue take time
      let resolveProcess: () => void;
      const processPromise = new Promise<{ processed: number; failed: number }>(
        (resolve) => {
          resolveProcess = () => resolve({ processed: 1, failed: 0 });
        },
      );
      mockSyncQueue.processQueue.mockReturnValue(processPromise);

      // Start first sync
      const sync1Promise = networkSyncManager.processSyncQueue();

      // Try second sync while first is running
      const sync2Promise = networkSyncManager.processSyncQueue();
      const result2 = await sync2Promise;

      // Second sync should return immediately
      expect(result2.success).toBe(false);

      // Complete first sync
      resolveProcess!();
      await sync1Promise;
    });

    it("should handle sync errors with retry", async () => {
      mockIsOnline.mockReturnValue(true);
      mockSyncQueue.processQueue.mockRejectedValue(new Error("Sync error"));
      mockSyncQueue.getPendingCount.mockResolvedValue(5);

      const result = await networkSyncManager.processSyncQueue();

      expect(result.success).toBe(false);
      expect(result.failed).toBe(1);
    });
  });

  describe("sync listeners", () => {
    it("should notify listeners of sync status", async () => {
      mockIsOnline.mockReturnValue(true);
      mockSyncQueue.processQueue.mockResolvedValue({
        processed: 3,
        failed: 0,
      });

      const listener = jest.fn();
      const unsubscribe = networkSyncManager.subscribe(listener);

      await networkSyncManager.processSyncQueue();

      // Listener should be called with sync status
      expect(listener).toHaveBeenCalled();
      const lastCall = listener.mock.calls[listener.mock.calls.length - 1][0];
      expect(lastCall.isSyncing).toBe(false);
      expect(lastCall.lastSyncResult.processed).toBe(3);

      unsubscribe();
    });

    it("should remove listeners correctly", async () => {
      const listener = jest.fn();
      const unsubscribe = networkSyncManager.subscribe(listener);
      unsubscribe();

      mockIsOnline.mockReturnValue(true);
      mockSyncQueue.processQueue.mockResolvedValue({
        processed: 0,
        failed: 0,
      });

      // Clear previous calls from subscribe initial notification
      listener.mockClear();

      await networkSyncManager.processSyncQueue();

      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe("network change handling", () => {
    it("should trigger sync when coming back online", async () => {
      mockSyncQueue.processQueue.mockResolvedValue({
        processed: 0,
        failed: 0,
      });

      networkSyncManager.initialize();

      // Simulate coming back online
      mockIsOnline.mockReturnValue(true);
      if (mockNetworkCallback) {
        mockNetworkCallback("online");
      }

      // Fast-forward debounce timer
      jest.advanceTimersByTime(2500);
      await Promise.resolve();

      expect(mockSyncQueue.processQueue).toHaveBeenCalled();
    });
  });
});
