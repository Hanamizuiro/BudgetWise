import { queryClient, queryKeys } from "@/lib/queryClient";
import { getAllForYouSections } from "@/services/menuRecommendationsService";
import {
  getMyPickupOrders,
  type MyPickupOrder,
} from "@/services/pickupOrderService";
import { getProfile } from "@/services/profileService";
import { logger } from "@/utils/logger";

const PRECACHE_THROTTLE_MS = 60 * 1000;

const inflightPrecacheByUser = new Map<string, Promise<void>>();
const lastPrecacheAtByUser = new Map<string, number>();

function isActivePickupOrder(order: MyPickupOrder): boolean {
  return (
    order.status === "pending" ||
    order.status === "accepted" ||
    order.status === "ready"
  );
}

export async function precacheCriticalScreens(userId: string): Promise<void> {
  if (!userId) return;

  const now = Date.now();
  const lastRunAt = lastPrecacheAtByUser.get(userId) ?? 0;
  if (now - lastRunAt < PRECACHE_THROTTLE_MS) {
    return;
  }

  const inflight = inflightPrecacheByUser.get(userId);
  if (inflight) {
    return inflight;
  }

  const run = (async () => {
    try {
      await Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: queryKeys.recommendations.forYou(userId),
          queryFn: () => getAllForYouSections(userId),
          staleTime: 60 * 1000,
        }),
        queryClient.prefetchQuery({
          queryKey: queryKeys.user.profile(userId),
          queryFn: async () => {
            const { data } = await getProfile(userId);
            return data;
          },
          staleTime: 5 * 60 * 1000,
        }),
        queryClient.prefetchQuery({
          queryKey: queryKeys.pickupOrders.active(userId),
          queryFn: async () => {
            const orders = await getMyPickupOrders("all", 120);
            return orders.filter(isActivePickupOrder);
          },
          staleTime: 30 * 1000,
        }),
      ]);

      lastPrecacheAtByUser.set(userId, Date.now());
      logger.log("[LaunchPrecache] Critical screens warmed", { userId });
    } catch (error) {
      logger.error("[LaunchPrecache] Failed warming critical screens:", error);
    }
  })();

  inflightPrecacheByUser.set(userId, run);
  try {
    await run;
  } finally {
    inflightPrecacheByUser.delete(userId);
  }
}
