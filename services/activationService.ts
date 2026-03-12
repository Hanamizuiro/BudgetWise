import { hasItem, setItem } from "@/services/mmkvStorage";
import { isOnline } from "@/services/networkDetector";
import { supabase } from "@/services/supabase";
import { Json } from "@/types/database";
import { logger } from "@/utils/logger";

export type FirstValueEventName =
  | "first_favorite"
  | "first_route"
  | "first_review";

type FirstValueMetadata = Record<string, unknown>;

const FIRST_VALUE_KEY_PREFIX = "first_value_event";
let activationTableExists: boolean | null = null;

const getFirstValueKey = (userId: string, eventName: FirstValueEventName) =>
  `${FIRST_VALUE_KEY_PREFIX}:${userId}:${eventName}`;

const checkActivationTable = async (): Promise<boolean> => {
  if (activationTableExists !== null) return activationTableExists;

  try {
    const { error } = await supabase
      .from("user_activation_events")
      .select("id")
      .limit(1);

    activationTableExists =
      !error || (error.code !== "PGRST205" && error.code !== "42P01");
    return activationTableExists;
  } catch {
    activationTableExists = false;
    return false;
  }
};

export const trackFirstValueEvent = async (
  userId: string | null | undefined,
  eventName: FirstValueEventName,
  metadata?: FirstValueMetadata,
): Promise<boolean> => {
  if (!userId) return false;

  const key = getFirstValueKey(userId, eventName);
  if (hasItem(key)) return false;

  const occurredAt = new Date().toISOString();
  setItem(key, { occurredAt, metadata: metadata || null });

  logger.info("[Activation] First value achieved", {
    userId,
    eventName,
    metadata,
  });

  if (!isOnline()) return true;
  if (!(await checkActivationTable())) return true;

  const { error } = await supabase.from("user_activation_events").insert({
    user_id: userId,
    event_name: eventName,
    occurred_at: occurredAt,
    metadata: (metadata || {}) as Json,
  });

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      activationTableExists = false;
      return true;
    }
    logger.warn("[Activation] Failed to persist first-value event:", error);
  }

  return true;
};
