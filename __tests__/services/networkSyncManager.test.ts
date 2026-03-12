/**
 * Network Sync Manager Tests
 */

import {
  isOnline,
  subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { syncQueue } from "@/services/offlineCache";
import networkSyncManager from "@/services/networkSyncManager";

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
    getStats: jest.fn().mockResolvedValue({
      total: 0,
      pending: 0,
      processing: 0,
      failed: 0,
      byOperation: {},
    }),
  },
  conflictResolver: {
    subscribe: jest.fn(() => jest.fn()),
    getPendingConflicts: jest.fn(() => []),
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
}));

jest.mock("@/services/ownerPickupService", () => ({
  getPendingOwnerPickupUpdatesCount: jest.fn().mockResolvedValue(0),
  syncPendingOwnerPickupUpdates: jest
    .fn()
    .mockResolvedValue({ synced: 0, failed: 0, remaining: 0 }),
}));

jest.mock("@/services/pickupOrderService", () => ({
  createPickupOrder: jest.fn().mockResolvedValue({ success: true }),
  cancelMyPickupOrderFromSync: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock("@/services/adminService", () => ({
  createServiceItem: jest.fn().mockResolvedValue({ success: true }),
  updateServiceItem: jest.fn().mockResolvedValue({ success: true }),
  deleteServiceItem: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock("@/services/notificationService", () => ({
  savePushToken: jest.fn().mockResolvedValue(true),
  triggerUnsentPushDelivery: jest.fn().mockResolvedValue(undefined),
  markNotificationAsRead: jest.fn().mockResolvedValue(true),
  markAllNotificationsAsRead: jest.fn().mockResolvedValue(true),
  logNotificationInteraction: jest.fn().mockResolvedValue(true),
}));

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
    mockIsOnline.mockReturnValue(true);
    mockSyncQueue.processQueue.mockResolvedValue({ processed: 0, failed: 0 });
    mockSyncQueue.getPendingCount.mockResolvedValue(0);
    mockSyncQueue.getStats.mockResolvedValue({
      total: 0,
      pending: 0,
      processing: 0,
      failed: 0,
      byOperation: {},
    });
  });

  afterEach(() => {
    networkSyncManager.cleanup();
    jest.useRealTimers();
  });

  it("subscribes to network changes once", () => {
    networkSyncManager.initialize();
    networkSyncManager.initialize();

    expect(mockSubscribeToNetworkChanges).toHaveBeenCalledTimes(1);
  });

  it("processes queue when online", async () => {
    mockSyncQueue.processQueue.mockResolvedValue({ processed: 5, failed: 0 });

    const result = await networkSyncManager.processSyncQueue();

    expect(result.success).toBe(true);
    expect(result.processed).toBe(5);
    expect(mockSyncQueue.processQueue).toHaveBeenCalled();
  });

  it("skips sync while offline", async () => {
    mockIsOnline.mockReturnValue(false);
    mockSyncQueue.getPendingCount.mockResolvedValue(3);

    const result = await networkSyncManager.processSyncQueue();

    expect(result.success).toBe(false);
    expect(result.pending).toBe(3);
    expect(mockSyncQueue.processQueue).not.toHaveBeenCalled();
  });

  it("triggers sync after network reconnect", async () => {
    mockIsOnline.mockReturnValue(false);
    networkSyncManager.initialize();

    expect(mockNetworkCallback).toBeTruthy();

    mockIsOnline.mockReturnValue(true);
    mockNetworkCallback?.("online");
    await jest.runOnlyPendingTimersAsync();

    expect(mockSyncQueue.processQueue).toHaveBeenCalled();
  });

  it("notifies listeners with sync status", async () => {
    mockSyncQueue.processQueue.mockResolvedValue({ processed: 2, failed: 0 });
    const listener = jest.fn();

    const unsubscribe = networkSyncManager.subscribe(listener);
    await networkSyncManager.processSyncQueue();

    expect(listener).toHaveBeenCalled();
    const lastCall = listener.mock.calls[listener.mock.calls.length - 1][0];
    expect(lastCall.isSyncing).toBe(false);
    expect(lastCall.lastSyncResult.processed).toBe(2);

    unsubscribe();
  });
});
