/**
 * Unit tests for NetworkContext
 * @module __tests__/contexts/NetworkContext.test
 */

import { NetworkProvider, useNetwork } from '@/contexts/NetworkContext';
import * as networkDetector from '@/services/networkDetector';
import * as networkSyncManager from '@/services/networkSyncManager';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import React, { ReactNode } from 'react';

// Mock the dependencies
jest.mock('@/services/networkDetector', () => ({
  isOnline: jest.fn(),
  subscribeToNetworkChanges: jest.fn(),
}));

jest.mock('@/services/networkSyncManager', () => ({
  getPendingOperationsCount: jest.fn(),
}));

// Type the mocked modules
const mockedNetworkDetector = networkDetector as jest.Mocked<typeof networkDetector>;
const mockedSyncManager = networkSyncManager as jest.Mocked<typeof networkSyncManager>;

describe('NetworkContext', () => {
  // Wrapper component for providing context
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NetworkProvider>{children}</NetworkProvider>
  );

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Default mocks
    mockedNetworkDetector.isOnline.mockReturnValue(true);
    mockedNetworkDetector.subscribeToNetworkChanges.mockReturnValue(jest.fn());
    mockedSyncManager.getPendingOperationsCount.mockResolvedValue(0);
  });

  describe('initial state', () => {
    it('should provide online status from networkDetector', () => {
      mockedNetworkDetector.isOnline.mockReturnValue(true);

      const { result } = renderHook(() => useNetwork(), { wrapper });

      expect(result.current.isOnline).toBe(true);
      expect(mockedNetworkDetector.isOnline).toHaveBeenCalled();
    });

    it('should reflect offline status correctly', () => {
      mockedNetworkDetector.isOnline.mockReturnValue(false);

      const { result } = renderHook(() => useNetwork(), { wrapper });

      expect(result.current.isOnline).toBe(false);
    });

    it('should have no pending sync initially', async () => {
      mockedSyncManager.getPendingOperationsCount.mockResolvedValue(0);

      const { result } = renderHook(() => useNetwork(), { wrapper });

      await waitFor(() => {
        expect(result.current.hasPendingSync).toBe(false);
        expect(result.current.pendingSyncCount).toBe(0);
      });
    });
  });

  describe('network subscription', () => {
    it('should subscribe to network changes on mount', () => {
      renderHook(() => useNetwork(), { wrapper });

      expect(mockedNetworkDetector.subscribeToNetworkChanges).toHaveBeenCalledTimes(1);
      expect(typeof mockedNetworkDetector.subscribeToNetworkChanges.mock.calls[0][0]).toBe('function');
    });

    it('should unsubscribe on unmount', () => {
      const mockUnsubscribe = jest.fn();
      mockedNetworkDetector.subscribeToNetworkChanges.mockReturnValue(mockUnsubscribe);

      const { unmount } = renderHook(() => useNetwork(), { wrapper });
      unmount();

      expect(mockUnsubscribe).toHaveBeenCalled();
    });

    it('should update online status when network changes', async () => {
      let networkCallback: (status: networkDetector.NetworkStatus) => void;
      mockedNetworkDetector.subscribeToNetworkChanges.mockImplementation((callback) => {
        networkCallback = callback;
        return jest.fn();
      });

      const { result } = renderHook(() => useNetwork(), { wrapper });

      expect(result.current.isOnline).toBe(true);

      // Simulate going offline
      act(() => {
        networkCallback('offline');
      });

      expect(result.current.isOnline).toBe(false);

      // Simulate coming back online
      act(() => {
        networkCallback('online');
      });

      expect(result.current.isOnline).toBe(true);
    });
  });

  describe('sync status', () => {
    it('should show pending sync when there are pending operations', async () => {
      mockedSyncManager.getPendingOperationsCount.mockResolvedValue(5);

      const { result } = renderHook(() => useNetwork(), { wrapper });

      await waitFor(() => {
        expect(result.current.hasPendingSync).toBe(true);
        expect(result.current.pendingSyncCount).toBe(5);
      });
    });

    it('should refresh sync status when coming online', async () => {
      let networkCallback: (status: networkDetector.NetworkStatus) => void;
      mockedNetworkDetector.subscribeToNetworkChanges.mockImplementation((callback) => {
        networkCallback = callback;
        return jest.fn();
      });
      mockedNetworkDetector.isOnline.mockReturnValue(false);
      mockedSyncManager.getPendingOperationsCount.mockResolvedValue(3);

      const { result } = renderHook(() => useNetwork(), { wrapper });

      // Clear initial calls
      mockedSyncManager.getPendingOperationsCount.mockClear();

      // Simulate coming online
      act(() => {
        networkCallback('online');
      });

      await waitFor(() => {
        expect(mockedSyncManager.getPendingOperationsCount).toHaveBeenCalled();
      });
    });
  });

  describe('refresh functions', () => {
    it('should provide refreshNetworkStatus function', () => {
      const { result } = renderHook(() => useNetwork(), { wrapper });

      expect(typeof result.current.refreshNetworkStatus).toBe('function');
    });

    it('should provide refreshSyncStatus function', () => {
      const { result } = renderHook(() => useNetwork(), { wrapper });

      expect(typeof result.current.refreshSyncStatus).toBe('function');
    });

    it('should update online status when refreshNetworkStatus is called', () => {
      mockedNetworkDetector.isOnline
        .mockReturnValueOnce(true) // Initial
        .mockReturnValueOnce(false); // After refresh

      const { result } = renderHook(() => useNetwork(), { wrapper });

      expect(result.current.isOnline).toBe(true);

      act(() => {
        result.current.refreshNetworkStatus();
      });

      expect(result.current.isOnline).toBe(false);
    });

    it('should update sync count when refreshSyncStatus is called', async () => {
      mockedSyncManager.getPendingOperationsCount
        .mockResolvedValueOnce(0) // Initial
        .mockResolvedValueOnce(10); // After refresh

      const { result } = renderHook(() => useNetwork(), { wrapper });

      await waitFor(() => {
        expect(result.current.pendingSyncCount).toBe(0);
      });

      await act(async () => {
        await result.current.refreshSyncStatus();
      });

      expect(result.current.pendingSyncCount).toBe(10);
    });
  });

  describe('error handling', () => {
    it('should handle errors when getting pending operations', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      mockedSyncManager.getPendingOperationsCount.mockRejectedValue(new Error('Test error'));

      const { result } = renderHook(() => useNetwork(), { wrapper });

      await waitFor(() => {
        // Should not throw, should gracefully handle error
        expect(result.current.pendingSyncCount).toBe(0);
      });

      consoleSpy.mockRestore();
    });
  });
});

describe('useNetwork hook', () => {
  it('should throw error when used outside provider', () => {
    // Suppress console.error for this test
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    expect(() => {
      renderHook(() => useNetwork());
    }).toThrow('useNetwork must be used within a NetworkProvider');

    consoleSpy.mockRestore();
  });
});
