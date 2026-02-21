import { storage } from "@/services/mmkvStorage";
import { logger } from "@/utils/logger";
import { persistQueryClient } from "@tanstack/query-persist-client-core";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { queryClient } from "./queryClient";

const QUERY_PERSIST_KEY = "budgetwise_query_cache_v1";
const QUERY_BUSTER = "budgetwise-query-2026-02-offline-first";
const QUERY_MAX_AGE_MS = 1000 * 60 * 60 * 24; // 24 hours

let isInitialized = false;
let unsubscribePersist: (() => void) | null = null;

const persister = createSyncStoragePersister({
  storage: {
    getItem: (key: string) => storage.getString(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.remove(key);
    },
  },
  key: QUERY_PERSIST_KEY,
  throttleTime: 1000,
});

export async function initializeQueryCachePersistence(): Promise<void> {
  if (isInitialized) {
    return;
  }

  isInitialized = true;

  const [unsubscribe, restorePromise] = persistQueryClient({
    queryClient,
    persister,
    buster: QUERY_BUSTER,
    maxAge: QUERY_MAX_AGE_MS,
    dehydrateOptions: {
      shouldDehydrateQuery: (query) => query.state.status === "success",
      shouldDehydrateMutation: () => false,
    },
  });

  unsubscribePersist = unsubscribe;

  try {
    await restorePromise;
    logger.log("[QueryPersistence] Query cache restored");
  } catch (error) {
    logger.error("[QueryPersistence] Failed to restore cache:", error);
  }
}

export function cleanupQueryCachePersistence(): void {
  if (unsubscribePersist) {
    unsubscribePersist();
    unsubscribePersist = null;
  }
  isInitialized = false;
}
