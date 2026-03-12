import { getItem, setItem } from "@/services/mmkvStorage";
import { Json } from "@/types/database";
import { isOnline } from "./networkDetector";
import { supabase } from "./supabase";
import { logger } from "@/utils/logger";

export type QualitySignalType =
  | "navigation_distance_mismatch"
  | "search_zero_price_render"
  | "offline_banner_collision"
  | "realtime_event_lag"
  | "realtime_reconcile_refresh"
  | "realtime_refresh_error";

type QualitySignalMetadata = Record<string, unknown>;

type TrackQualitySignalInput = {
  type: QualitySignalType;
  userId?: string | null;
  metricValue?: number;
  metadata?: QualitySignalMetadata;
  occurredAt?: string;
  dedupeKey?: string;
  throttleMs?: number;
};

const QUALITY_SIGNAL_THROTTLE_PREFIX = "quality_signal_throttle";
const DEFAULT_THROTTLE_MS = 60_000;
let qualitySignalTableExists: boolean | null = null;

const getThrottleStorageKey = (type: QualitySignalType, dedupeKey: string) =>
  `${QUALITY_SIGNAL_THROTTLE_PREFIX}:${type}:${dedupeKey}`;

const shouldSkipByThrottle = (
  type: QualitySignalType,
  dedupeKey: string,
  throttleMs: number,
): boolean => {
  const key = getThrottleStorageKey(type, dedupeKey);
  const lastFired = getItem<number>(key);
  const now = Date.now();

  if (typeof lastFired === "number" && now - lastFired < throttleMs) {
    return true;
  }

  setItem(key, now);
  return false;
};

const checkQualitySignalTable = async (): Promise<boolean> => {
  if (qualitySignalTableExists !== null) return qualitySignalTableExists;

  try {
    const { error } = await supabase
      .from("app_quality_signals")
      .select("id")
      .limit(1);
    qualitySignalTableExists =
      !error || (error.code !== "PGRST205" && error.code !== "42P01");
    return qualitySignalTableExists;
  } catch {
    qualitySignalTableExists = false;
    return false;
  }
};

export const trackQualitySignal = async (
  input: TrackQualitySignalInput,
): Promise<boolean> => {
  const occurredAt = input.occurredAt || new Date().toISOString();
  const dedupeKey = input.dedupeKey || "global";
  const throttleMs = input.throttleMs ?? DEFAULT_THROTTLE_MS;

  if (shouldSkipByThrottle(input.type, dedupeKey, throttleMs)) {
    return false;
  }

  logger.log("[QualityTelemetry] Signal captured", {
    type: input.type,
    userId: input.userId ?? null,
    metricValue: input.metricValue ?? null,
    metadata: input.metadata ?? {},
    occurredAt,
  });

  if (!isOnline()) {
    return true;
  }

  if (!(await checkQualitySignalTable())) {
    return true;
  }

  const { error } = await supabase.from("app_quality_signals").insert({
    user_id: input.userId ?? null,
    event_type: input.type,
    metric_value: input.metricValue ?? null,
    metadata: (input.metadata ?? {}) as Json,
    occurred_at: occurredAt,
  });

  if (!error) {
    return true;
  }

  if (error.code === "PGRST205" || error.code === "42P01") {
    qualitySignalTableExists = false;
    return true;
  }

  logger.warn("[QualityTelemetry] Failed to persist signal:", error);
  return false;
};
