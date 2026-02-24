import { supabase } from "@/services/supabase";
import { logger } from "@/utils/logger";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type PresenceMeta = {
  userId?: string;
  userName?: string;
  onlineAt?: number;
};

type TypingEventPayload = {
  eventId?: string;
  userId?: string;
  userName?: string;
  targetId?: string | null;
  isTyping?: boolean;
  at?: number;
};

type TypingEntry = {
  userId: string;
  userName: string;
  targetId: string | null;
  expiresAt: number;
};

type UseRealtimePresenceTypingOptions = {
  roomId: string | null;
  userId: string | null | undefined;
  userName?: string | null;
  typingExpireMs?: number;
};

type TypingByTarget = Record<string, string[]>;

const DEFAULT_TYPING_EXPIRE_MS = 2600;
const TYPING_SEND_THROTTLE_MS = 700;
const RECENT_EVENT_TTL_MS = 60_000;

function getDisplayName(
  userName: string | null | undefined,
  userId: string,
): string {
  if (userName && userName.trim().length > 0) return userName.trim();
  return `User ${userId.slice(0, 6)}`;
}

function normalizeTimestamp(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export function useRealtimePresenceTyping({
  roomId,
  userId,
  userName,
  typingExpireMs = DEFAULT_TYPING_EXPIRE_MS,
}: UseRealtimePresenceTypingOptions) {
  const [onlineUsers, setOnlineUsers] = useState<Array<{ id: string; name: string }>>([]);
  const [typingByTarget, setTypingByTarget] = useState<TypingByTarget>({});
  const [isConnected, setIsConnected] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const typingEntriesRef = useRef<Map<string, TypingEntry>>(new Map());
  const recentEventsRef = useRef<Map<string, number>>(new Map());
  const lastTypingSentAtRef = useRef<Map<string, number>>(new Map());

  const cleanupDerivedTypingState = useCallback(() => {
    const now = Date.now();
    let changed = false;

    for (const [key, value] of typingEntriesRef.current.entries()) {
      if (value.expiresAt <= now) {
        typingEntriesRef.current.delete(key);
        changed = true;
      }
    }

    for (const [eventKey, seenAt] of recentEventsRef.current.entries()) {
      if (now - seenAt > RECENT_EVENT_TTL_MS) {
        recentEventsRef.current.delete(eventKey);
      }
    }

    if (!changed) return;

    const nextByTarget: TypingByTarget = {};
    for (const entry of typingEntriesRef.current.values()) {
      const key = entry.targetId || "__global__";
      const list = nextByTarget[key] ?? [];
      if (!list.includes(entry.userName)) {
        list.push(entry.userName);
      }
      nextByTarget[key] = list;
    }
    setTypingByTarget(nextByTarget);
  }, []);

  const syncPresenceState = useCallback(() => {
    const channel = channelRef.current;
    if (!channel) return;

    const state = channel.presenceState<PresenceMeta>();
    const next: Array<{ id: string; name: string }> = [];
    const seen = new Set<string>();

    for (const metas of Object.values(state)) {
      const meta = Array.isArray(metas) ? metas[0] : undefined;
      if (!meta?.userId) continue;
      if (meta.userId === userId) continue;
      if (seen.has(meta.userId)) continue;
      seen.add(meta.userId);
      next.push({
        id: meta.userId,
        name: getDisplayName(meta.userName, meta.userId),
      });
    }

    next.sort((a, b) => a.name.localeCompare(b.name));
    setOnlineUsers(next);
  }, [userId]);

  useEffect(() => {
    if (!roomId || !userId) {
      setIsConnected(false);
      setOnlineUsers([]);
      setTypingByTarget({});
      return;
    }

    const channelName = `live_presence_typing:${roomId}`;
    const channel = supabase.channel(channelName, {
      config: {
        presence: { key: userId },
        broadcast: { self: false, ack: false },
      },
    });

    channelRef.current = channel;
    setIsConnected(false);

    channel
      .on("presence", { event: "sync" }, () => {
        syncPresenceState();
      })
      .on("presence", { event: "join" }, () => {
        syncPresenceState();
      })
      .on("presence", { event: "leave" }, () => {
        syncPresenceState();
      })
      .on("broadcast", { event: "typing" }, (event) => {
        const payload = (event.payload || {}) as TypingEventPayload;
        if (!payload.userId || payload.userId === userId) return;

        const at = normalizeTimestamp(payload.at);
        const eventId =
          payload.eventId ||
          `${payload.userId}:${payload.targetId || "__global__"}:${payload.isTyping ? "1" : "0"}:${at}`;
        const eventSeenAt = recentEventsRef.current.get(eventId);
        if (eventSeenAt && Date.now() - eventSeenAt < 1500) return;
        recentEventsRef.current.set(eventId, Date.now());

        const key = `${payload.userId}:${payload.targetId || "__global__"}`;
        if (payload.isTyping) {
          typingEntriesRef.current.set(key, {
            userId: payload.userId,
            userName: getDisplayName(payload.userName, payload.userId),
            targetId:
              typeof payload.targetId === "string" && payload.targetId.length > 0
                ? payload.targetId
                : null,
            expiresAt: Date.now() + typingExpireMs,
          });
        } else {
          typingEntriesRef.current.delete(key);
        }

        const nextByTarget: TypingByTarget = {};
        for (const entry of typingEntriesRef.current.values()) {
          const targetKey = entry.targetId || "__global__";
          const list = nextByTarget[targetKey] ?? [];
          if (!list.includes(entry.userName)) {
            list.push(entry.userName);
          }
          nextByTarget[targetKey] = list;
        }
        setTypingByTarget(nextByTarget);
      });

    channel.subscribe(async (status, error) => {
      if (status === "SUBSCRIBED") {
        setIsConnected(true);
        try {
          await channel.track({
            userId,
            userName: getDisplayName(userName, userId),
            onlineAt: Date.now(),
          });
        } catch (trackError) {
          logger.warn("[RealtimePresenceTyping] Failed to track presence:", trackError);
        }
        return;
      }

      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setIsConnected(false);
        if (error?.message) {
          logger.warn("[RealtimePresenceTyping] Channel status:", status, error.message);
        }
      }
    });

    const interval = setInterval(() => {
      cleanupDerivedTypingState();
    }, 700);

    return () => {
      clearInterval(interval);
      setIsConnected(false);
      setOnlineUsers([]);
      setTypingByTarget({});
      typingEntriesRef.current.clear();
      recentEventsRef.current.clear();
      lastTypingSentAtRef.current.clear();

      const active = channelRef.current;
      channelRef.current = null;
      if (active) {
        void active.untrack();
        void supabase.removeChannel(active);
      }
    };
  }, [cleanupDerivedTypingState, roomId, syncPresenceState, typingExpireMs, userId, userName]);

  const sendTyping = useCallback(
    (payload: { targetId?: string | null; isTyping: boolean }) => {
      const channel = channelRef.current;
      if (!channel || !userId) return;

      const targetKey = payload.targetId || "__global__";
      const throttleKey = `${targetKey}:${payload.isTyping ? "typing" : "idle"}`;
      const now = Date.now();
      const lastSentAt = lastTypingSentAtRef.current.get(throttleKey) || 0;
      if (payload.isTyping && now - lastSentAt < TYPING_SEND_THROTTLE_MS) {
        return;
      }
      lastTypingSentAtRef.current.set(throttleKey, now);

      const typingPayload: TypingEventPayload = {
        eventId: `${userId}:${targetKey}:${payload.isTyping ? "1" : "0"}:${now}`,
        userId,
        userName: getDisplayName(userName, userId),
        targetId:
          typeof payload.targetId === "string" && payload.targetId.length > 0
            ? payload.targetId
            : null,
        isTyping: payload.isTyping,
        at: now,
      };

      void channel.send({
        type: "broadcast",
        event: "typing",
        payload: typingPayload,
      });
    },
    [userId, userName],
  );

  const onlineCount = onlineUsers.length;
  const typingNamesGlobal = useMemo(
    () => typingByTarget.__global__ || [],
    [typingByTarget],
  );

  return {
    isConnected,
    onlineUsers,
    onlineCount,
    typingByTarget,
    typingNamesGlobal,
    sendTyping,
  };
}

export default useRealtimePresenceTyping;
