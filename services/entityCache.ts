import { getItem, setItem } from "@/services/mmkvStorage";
import { logger } from "@/utils/logger";

type GenericEntity = { id: string; [key: string]: unknown };

type NormalizedMenuSnapshot = {
  categoryIds: string[];
  categoriesById: Record<string, GenericEntity>;
  itemIds: string[];
  itemsById: Record<string, GenericEntity>;
  updatedAt: string;
};

type NormalizedEntityCache = {
  version: 1;
  updatedAt: string;
  storesById: Record<string, GenericEntity>;
  menusByRestaurantId: Record<string, NormalizedMenuSnapshot>;
  favoritesByUserId: Record<
    string,
    {
      ids: string[];
      byId: Record<string, GenericEntity>;
      updatedAt: string;
    }
  >;
  myOrdersByUserId: Record<
    string,
    {
      ids: string[];
      byId: Record<string, GenericEntity>;
      updatedAt: string;
    }
  >;
  ownerOrdersBySpotId: Record<
    string,
    {
      ids: string[];
      byId: Record<string, GenericEntity>;
      updatedAt: string;
    }
  >;
};

const ENTITY_CACHE_KEY = "normalized_entity_cache_v1";

const emptyCache = (): NormalizedEntityCache => ({
  version: 1,
  updatedAt: new Date(0).toISOString(),
  storesById: {},
  menusByRestaurantId: {},
  favoritesByUserId: {},
  myOrdersByUserId: {},
  ownerOrdersBySpotId: {},
});

function readCache(): NormalizedEntityCache {
  const cached = getItem<NormalizedEntityCache>(ENTITY_CACHE_KEY);
  if (!cached || cached.version !== 1) {
    return emptyCache();
  }
  return cached;
}

function writeCache(next: NormalizedEntityCache): void {
  setItem(ENTITY_CACHE_KEY, {
    ...next,
    updatedAt: new Date().toISOString(),
  });
}

function upsertById<T extends { id: string }>(
  existing: Record<string, T>,
  rows: T[],
): Record<string, T> {
  if (!rows.length) {
    return existing;
  }
  const next = { ...existing };
  rows.forEach((row) => {
    next[row.id] = row;
  });
  return next;
}

export function upsertNormalizedStores<T extends { id: string }>(stores: T[]): void {
  if (!stores.length) return;
  try {
    const cache = readCache();
    cache.storesById = upsertById(cache.storesById, stores);
    writeCache(cache);
  } catch (error) {
    logger.error("[EntityCache] Failed upserting stores:", error);
  }
}

export function getNormalizedStores<T extends { id: string } = GenericEntity>(): T[] {
  try {
    const cache = readCache();
    return Object.values(cache.storesById) as T[];
  } catch {
    return [];
  }
}

export function upsertNormalizedMenu(
  restaurantId: string,
  categories: { id: string }[],
  items: { id: string }[],
): void {
  if (!restaurantId) return;
  try {
    const cache = readCache();
    const categoriesById = categories.reduce<Record<string, GenericEntity>>(
      (acc, category) => {
        acc[category.id] = category as GenericEntity;
        return acc;
      },
      {},
    );
    const itemsById = items.reduce<Record<string, GenericEntity>>(
      (acc, item) => {
        acc[item.id] = item as GenericEntity;
        return acc;
      },
      {},
    );
    cache.menusByRestaurantId[restaurantId] = {
      categoryIds: categories.map((category) => category.id),
      categoriesById,
      itemIds: items.map((item) => item.id),
      itemsById,
      updatedAt: new Date().toISOString(),
    };
    writeCache(cache);
  } catch (error) {
    logger.error("[EntityCache] Failed upserting menu:", error);
  }
}

export function getNormalizedMenu<
  TCategory extends { id: string } = GenericEntity,
  TItem extends { id: string } = GenericEntity,
>(restaurantId: string): {
  categories: TCategory[];
  items: TItem[];
} | null {
  if (!restaurantId) return null;
  try {
    const snapshot = readCache().menusByRestaurantId[restaurantId];
    if (!snapshot) return null;
    return {
      categories: snapshot.categoryIds
        .map((id) => snapshot.categoriesById[id])
        .filter(Boolean) as TCategory[],
      items: snapshot.itemIds
        .map((id) => snapshot.itemsById[id])
        .filter(Boolean) as TItem[],
    };
  } catch {
    return null;
  }
}

export function upsertNormalizedFavorites(
  userId: string,
  favorites: { id: string }[],
): void {
  if (!userId) return;
  try {
    const cache = readCache();
    cache.favoritesByUserId[userId] = {
      ids: favorites.map((favorite) => favorite.id),
      byId: favorites.reduce<Record<string, GenericEntity>>((acc, favorite) => {
        acc[favorite.id] = favorite as GenericEntity;
        return acc;
      }, {}),
      updatedAt: new Date().toISOString(),
    };
    writeCache(cache);
  } catch (error) {
    logger.error("[EntityCache] Failed upserting favorites:", error);
  }
}

export function getNormalizedFavorites<T extends { id: string } = GenericEntity>(
  userId: string,
): T[] {
  if (!userId) return [];
  try {
    const snapshot = readCache().favoritesByUserId[userId];
    if (!snapshot) return [];
    return snapshot.ids.map((id) => snapshot.byId[id]).filter(Boolean) as T[];
  } catch {
    return [];
  }
}

export function upsertNormalizedMyOrders(
  userId: string,
  orders: { id: string }[],
): void {
  if (!userId) return;
  try {
    const cache = readCache();
    cache.myOrdersByUserId[userId] = {
      ids: orders.map((order) => order.id),
      byId: orders.reduce<Record<string, GenericEntity>>((acc, order) => {
        acc[order.id] = order as GenericEntity;
        return acc;
      }, {}),
      updatedAt: new Date().toISOString(),
    };
    writeCache(cache);
  } catch (error) {
    logger.error("[EntityCache] Failed upserting my orders:", error);
  }
}

export function getNormalizedMyOrders<T extends { id: string } = GenericEntity>(
  userId: string,
): T[] {
  if (!userId) return [];
  try {
    const snapshot = readCache().myOrdersByUserId[userId];
    if (!snapshot) return [];
    return snapshot.ids.map((id) => snapshot.byId[id]).filter(Boolean) as T[];
  } catch {
    return [];
  }
}

export function upsertNormalizedOwnerOrders(
  diningSpotId: string,
  orders: { id: string }[],
): void {
  if (!diningSpotId) return;
  try {
    const cache = readCache();
    cache.ownerOrdersBySpotId[diningSpotId] = {
      ids: orders.map((order) => order.id),
      byId: orders.reduce<Record<string, GenericEntity>>((acc, order) => {
        acc[order.id] = order as GenericEntity;
        return acc;
      }, {}),
      updatedAt: new Date().toISOString(),
    };
    writeCache(cache);
  } catch (error) {
    logger.error("[EntityCache] Failed upserting owner orders:", error);
  }
}

export function getNormalizedOwnerOrders<
  T extends { id: string } = GenericEntity,
>(diningSpotId: string): T[] {
  if (!diningSpotId) return [];
  try {
    const snapshot = readCache().ownerOrdersBySpotId[diningSpotId];
    if (!snapshot) return [];
    return snapshot.ids.map((id) => snapshot.byId[id]).filter(Boolean) as T[];
  } catch {
    return [];
  }
}

export function getNormalizedEntityCacheStats(): {
  stores: number;
  menus: number;
  favoritesBuckets: number;
  myOrderBuckets: number;
  ownerOrderBuckets: number;
  updatedAt: string;
} {
  try {
    const cache = readCache();
    return {
      stores: Object.keys(cache.storesById).length,
      menus: Object.keys(cache.menusByRestaurantId).length,
      favoritesBuckets: Object.keys(cache.favoritesByUserId).length,
      myOrderBuckets: Object.keys(cache.myOrdersByUserId).length,
      ownerOrderBuckets: Object.keys(cache.ownerOrdersBySpotId).length,
      updatedAt: cache.updatedAt,
    };
  } catch {
    return {
      stores: 0,
      menus: 0,
      favoritesBuckets: 0,
      myOrderBuckets: 0,
      ownerOrderBuckets: 0,
      updatedAt: new Date(0).toISOString(),
    };
  }
}
