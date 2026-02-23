import {
  type RealtimeHealthState,
  type RealtimePayload,
} from "@/services/realtimeSync";
import { create } from "zustand";

export type RealtimeDomain = "orders" | "sales" | "menu" | "admin";

type DomainSnapshot = {
  health: RealtimeHealthState;
  eventVersion: number;
  lastEventKey: string | null;
  lastEventTimestamp: number;
};

type DomainStateRecord = Record<RealtimeDomain, DomainSnapshot>;

interface RealtimeDomainStoreState {
  domains: DomainStateRecord;
  setHealth: (domain: RealtimeDomain, health: RealtimeHealthState) => void;
  publishEvent: (domain: RealtimeDomain, payload: RealtimePayload) => boolean;
  resetDomain: (domain: RealtimeDomain) => void;
}

const DOMAIN_EVENT_CACHE_TTL_MS = 5 * 60 * 1000;

const createDefaultDomainSnapshot = (): DomainSnapshot => ({
  health: "idle",
  eventVersion: 0,
  lastEventKey: null,
  lastEventTimestamp: 0,
});

const domainEventDedupCache: Record<RealtimeDomain, Map<string, number>> = {
  orders: new Map<string, number>(),
  sales: new Map<string, number>(),
  menu: new Map<string, number>(),
  admin: new Map<string, number>(),
};

const defaultDomains: DomainStateRecord = {
  orders: createDefaultDomainSnapshot(),
  sales: createDefaultDomainSnapshot(),
  menu: createDefaultDomainSnapshot(),
  admin: createDefaultDomainSnapshot(),
};

function buildFallbackEventKey(payload: RealtimePayload): string {
  const rowCandidate = (payload.new || payload.old || {}) as Record<string, unknown>;
  const rowId = rowCandidate.id ? String(rowCandidate.id) : "unknown";
  const timestamp = payload.eventTimestamp || Date.now();
  return `${payload.table}:${payload.eventType}:${rowId}:${timestamp}`;
}

function cleanupDedupCache(cache: Map<string, number>, now: number) {
  for (const [key, ts] of cache.entries()) {
    if (now - ts > DOMAIN_EVENT_CACHE_TTL_MS) {
      cache.delete(key);
    }
  }
}

export const useRealtimeDomainStore = create<RealtimeDomainStoreState>((set) => ({
  domains: defaultDomains,
  setHealth: (domain, health) => {
    set((state) => {
      const current = state.domains[domain];
      if (current.health === health) {
        return state;
      }

      return {
        domains: {
          ...state.domains,
          [domain]: {
            ...current,
            health,
          },
        },
      };
    });
  },
  publishEvent: (domain, payload) => {
    const eventKey = payload.eventKey || buildFallbackEventKey(payload);
    const eventTimestamp = payload.eventTimestamp || Date.now();
    const domainCache = domainEventDedupCache[domain];
    const now = Date.now();

    cleanupDedupCache(domainCache, now);

    const seenAt = domainCache.get(eventKey);
    if (typeof seenAt === "number" && Math.abs(eventTimestamp - seenAt) < 2_000) {
      return false;
    }

    domainCache.set(eventKey, eventTimestamp);

    set((state) => ({
      domains: {
        ...state.domains,
        [domain]: {
          ...state.domains[domain],
          eventVersion: state.domains[domain].eventVersion + 1,
          lastEventKey: eventKey,
          lastEventTimestamp: eventTimestamp,
        },
      },
    }));

    return true;
  },
  resetDomain: (domain) => {
    domainEventDedupCache[domain].clear();
    set((state) => ({
      domains: {
        ...state.domains,
        [domain]: createDefaultDomainSnapshot(),
      },
    }));
  },
}));

export const useDomainRealtimeSnapshot = (domain: RealtimeDomain) =>
  useRealtimeDomainStore((state) => state.domains[domain]);

export const useDomainRealtimeHealth = (domain: RealtimeDomain) =>
  useRealtimeDomainStore((state) => state.domains[domain].health);
