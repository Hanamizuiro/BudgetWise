import { logger } from "@/utils/logger";

const DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes
const CLEANUP_INTERVAL_MS = 60 * 1000;

const seenEvents = new Map<string, number>();
let lastCleanupAt = 0;

function cleanup(now: number): void {
  if (now - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = now;

  for (const [key, seenAt] of seenEvents.entries()) {
    if (now - seenAt > DEFAULT_TTL_MS) {
      seenEvents.delete(key);
    }
  }
}

function normalizeEventKey(key: string): string {
  return key.trim().toLowerCase();
}

export function claimLiveEventKey(key: string, ttlMs: number = DEFAULT_TTL_MS): boolean {
  if (!key || typeof key !== "string") return true;

  const now = Date.now();
  cleanup(now);

  const normalized = normalizeEventKey(key);
  const seenAt = seenEvents.get(normalized);
  if (typeof seenAt === "number" && now - seenAt < Math.max(1000, ttlMs)) {
    return false;
  }

  seenEvents.set(normalized, now);
  return true;
}

export function claimLiveEventBatch(
  keys: string[],
  ttlMs: number = DEFAULT_TTL_MS,
): boolean {
  if (!Array.isArray(keys) || keys.length === 0) return true;

  const normalizedKeys = Array.from(
    new Set(
      keys
        .filter((key): key is string => typeof key === "string" && key.trim().length > 0)
        .map((key) => normalizeEventKey(key)),
    ),
  );
  if (normalizedKeys.length === 0) return true;

  const now = Date.now();
  cleanup(now);

  for (const key of normalizedKeys) {
    const seenAt = seenEvents.get(key);
    if (typeof seenAt === "number" && now - seenAt < Math.max(1000, ttlMs)) {
      return false;
    }
  }

  for (const key of normalizedKeys) {
    seenEvents.set(key, now);
  }
  return true;
}

export function pruneLiveEventDedupeCache(): void {
  try {
    cleanup(Date.now());
  } catch (error) {
    logger.warn("[LiveEventDedupe] Failed to prune cache:", error);
  }
}

