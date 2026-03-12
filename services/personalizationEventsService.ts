import AsyncStorage from "@react-native-async-storage/async-storage";
import { Json, TablesInsert } from "@/types/database";
import { isOnline } from "./networkDetector";
import { supabase } from "./supabase";
import { logger } from "@/utils/logger";

export type PersonalizationEventType =
  | "impression"
  | "click"
  | "save"
  | "order";
export type PersonalizationEntityType = "menu_item" | "dining_spot";

type PersonalizationEventRecord = {
  eventKey: string;
  eventType: PersonalizationEventType;
  entityType: PersonalizationEntityType;
  entityId: string;
  spotId?: string;
  category?: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
  syncedAt?: string;
  syncAttempts: number;
};

export type PersonalizationSnapshot = {
  generatedAt: string;
  menuItemScores: Record<string, number>;
  spotScores: Record<string, number>;
  categoryScores: Record<string, number>;
};

type TrackPersonalizationEventInput = {
  userId?: string | null;
  eventType: PersonalizationEventType;
  entityType: PersonalizationEntityType;
  entityId?: string | null;
  spotId?: string | null;
  category?: string | null;
  eventKey?: string | null;
  metadata?: Record<string, unknown> | null;
  occurredAt?: string;
};

const EVENTS_KEY_PREFIX = "@budgetwise_personalization_events_";
const SNAPSHOT_KEY_PREFIX = "@budgetwise_personalization_snapshot_";
const MAX_EVENTS_PER_USER = 1500;
const SNAPSHOT_CACHE_TTL_MS = 2 * 60 * 1000;
const HALF_LIFE_DAYS = 14;

const EVENT_WEIGHTS: Record<PersonalizationEventType, number> = {
  impression: 1,
  click: 4,
  save: 8,
  order: 14,
};

function getEventsStorageKey(userId: string): string {
  return `${EVENTS_KEY_PREFIX}${userId}`;
}

function getSnapshotStorageKey(userId: string): string {
  return `${SNAPSHOT_KEY_PREFIX}${userId}`;
}

function toValidIso(occurredAt?: string): string {
  if (!occurredAt) {
    return new Date().toISOString();
  }
  const parsed = Date.parse(occurredAt);
  if (Number.isNaN(parsed)) {
    return new Date().toISOString();
  }
  return new Date(parsed).toISOString();
}

function sanitizeCategory(value?: string | null): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : undefined;
}

function buildDefaultEventKey(input: {
  eventType: PersonalizationEventType;
  entityType: PersonalizationEntityType;
  entityId: string;
  spotId?: string | null;
  occurredAt: string;
}): string {
  return [
    "foryou",
    input.eventType,
    input.entityType,
    input.entityId,
    input.spotId || "none",
    input.occurredAt,
  ].join(":");
}

async function readEvents(
  userId: string,
): Promise<PersonalizationEventRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(getEventsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PersonalizationEventRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    logger.error("[Personalization] Failed to read events:", error);
    return [];
  }
}

async function writeEvents(
  userId: string,
  events: PersonalizationEventRecord[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      getEventsStorageKey(userId),
      JSON.stringify(events.slice(0, MAX_EVENTS_PER_USER)),
    );
  } catch (error) {
    logger.error("[Personalization] Failed to write events:", error);
  }
}

function applyExponentialDecay(
  baseWeight: number,
  occurredAtIso: string,
): number {
  const ageMs = Math.max(0, Date.now() - Date.parse(occurredAtIso));
  const ageDays = ageMs / (24 * 60 * 60 * 1000);
  const decayFactor = Math.exp((-Math.log(2) * ageDays) / HALF_LIFE_DAYS);
  return baseWeight * decayFactor;
}

function buildSnapshot(
  events: PersonalizationEventRecord[],
): PersonalizationSnapshot {
  const menuItemScores: Record<string, number> = {};
  const spotScores: Record<string, number> = {};
  const categoryScores: Record<string, number> = {};

  for (const event of events) {
    const weight = EVENT_WEIGHTS[event.eventType] || 0;
    if (weight <= 0) continue;
    const decayedWeight = applyExponentialDecay(weight, event.occurredAt);
    if (decayedWeight <= 0.0001) continue;

    if (event.entityType === "menu_item") {
      menuItemScores[event.entityId] =
        (menuItemScores[event.entityId] || 0) + decayedWeight;
    } else if (event.entityType === "dining_spot") {
      spotScores[event.entityId] =
        (spotScores[event.entityId] || 0) + decayedWeight;
    }

    if (event.spotId) {
      spotScores[event.spotId] =
        (spotScores[event.spotId] || 0) + decayedWeight * 0.8;
    }

    if (event.category) {
      categoryScores[event.category] =
        (categoryScores[event.category] || 0) + decayedWeight * 0.7;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    menuItemScores,
    spotScores,
    categoryScores,
  };
}

async function writeSnapshotCache(
  userId: string,
  snapshot: PersonalizationSnapshot,
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      getSnapshotStorageKey(userId),
      JSON.stringify({ snapshot, cachedAt: Date.now() }),
    );
  } catch (error) {
    logger.error("[Personalization] Failed to cache snapshot:", error);
  }
}

async function readSnapshotCache(
  userId: string,
): Promise<PersonalizationSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(getSnapshotStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      snapshot?: PersonalizationSnapshot;
      cachedAt?: number;
    };
    if (!parsed?.snapshot || !parsed.cachedAt) return null;
    if (Date.now() - parsed.cachedAt > SNAPSHOT_CACHE_TTL_MS) return null;
    return parsed.snapshot;
  } catch (error) {
    logger.error("[Personalization] Failed reading snapshot cache:", error);
    return null;
  }
}

async function upsertEventsToRemote(
  userId: string,
  events: PersonalizationEventRecord[],
): Promise<boolean> {
  if (!events.length || !isOnline()) return false;

  const payload: TablesInsert<"recommendation_events">[] = events.map(
    (event) => ({
      user_id: userId,
      event_key: event.eventKey,
      event_type: event.eventType,
      entity_type: event.entityType,
      entity_id: event.entityId,
      spot_id: event.spotId || null,
      category: event.category || null,
      metadata: (event.metadata || {}) as Json,
      occurred_at: event.occurredAt,
    }),
  );

  const { error } = await supabase
    .from("recommendation_events")
    .upsert(payload, {
      onConflict: "user_id,event_key",
      ignoreDuplicates: true,
    });

  if (!error) return true;

  // Missing table is expected before migration rollout.
  if (
    error.code === "42P01" ||
    error.message?.includes("recommendation_events")
  ) {
    return false;
  }

  logger.warn("[Personalization] Failed syncing events:", error);
  return false;
}

export async function flushPendingPersonalizationEvents(
  userId?: string | null,
): Promise<void> {
  if (!userId || !isOnline()) return;
  const events = await readEvents(userId);
  if (!events.length) return;

  const pending = events.filter((event) => !event.syncedAt).slice(0, 250);
  if (!pending.length) return;

  const success = await upsertEventsToRemote(userId, pending);
  if (!success) return;

  const syncedAt = new Date().toISOString();
  const pendingKeys = new Set(pending.map((event) => event.eventKey));
  const updated = events.map((event) =>
    pendingKeys.has(event.eventKey)
      ? {
          ...event,
          syncedAt,
          syncAttempts: (event.syncAttempts || 0) + 1,
        }
      : event,
  );

  await writeEvents(userId, updated);
}

export async function trackPersonalizationEvent(
  input: TrackPersonalizationEventInput,
): Promise<void> {
  const userId = input.userId || undefined;
  const entityId = input.entityId || undefined;
  if (!userId || !entityId) return;

  const occurredAt = toValidIso(input.occurredAt);
  const eventKey =
    input.eventKey ||
    buildDefaultEventKey({
      eventType: input.eventType,
      entityType: input.entityType,
      entityId,
      spotId: input.spotId,
      occurredAt,
    });

  const existing = await readEvents(userId);
  if (existing.some((event) => event.eventKey === eventKey)) {
    return;
  }

  const nextEvents: PersonalizationEventRecord[] = [
    {
      eventKey,
      eventType: input.eventType,
      entityType: input.entityType,
      entityId,
      spotId: input.spotId || undefined,
      category: sanitizeCategory(input.category),
      metadata: input.metadata || {},
      occurredAt,
      syncAttempts: 0,
    },
    ...existing,
  ].slice(0, MAX_EVENTS_PER_USER);

  await writeEvents(userId, nextEvents);
  await writeSnapshotCache(userId, buildSnapshot(nextEvents));

  if (isOnline()) {
    void flushPendingPersonalizationEvents(userId);
  }
}

export async function getPersonalizationSnapshot(
  userId?: string | null,
): Promise<PersonalizationSnapshot> {
  const empty: PersonalizationSnapshot = {
    generatedAt: new Date().toISOString(),
    menuItemScores: {},
    spotScores: {},
    categoryScores: {},
  };

  if (!userId) return empty;

  const cached = await readSnapshotCache(userId);
  if (cached) {
    if (isOnline()) {
      void flushPendingPersonalizationEvents(userId);
    }
    return cached;
  }

  const events = await readEvents(userId);
  if (!events.length) {
    return empty;
  }

  const snapshot = buildSnapshot(events);
  await writeSnapshotCache(userId, snapshot);

  if (isOnline()) {
    void flushPendingPersonalizationEvents(userId);
  }

  return snapshot;
}
