/**
 * Centralized conflict policies for offline-first mutations.
 * Keep feature-level policy decisions in one place for consistency.
 */

export const FEATURE_CONFLICT_RULES = {
  favorites: "last-write-wins",
  reviews: "last-write-wins",
  menu: "server-authoritative",
  sales: "server-authoritative",
  orderStatus: "server-authoritative-terminal",
  orderNotes: "last-write-wins",
} as const;

export type FeatureConflictRule =
  (typeof FEATURE_CONFLICT_RULES)[keyof typeof FEATURE_CONFLICT_RULES];

export const OWNER_PICKUP_CONFLICT_POLICY = "server_wins_terminal" as const;

export const SYNC_OPERATION_CONFLICT_STRATEGIES = {
  CREATE_PICKUP_ORDER: "client-wins",
  CANCEL_PICKUP_ORDER: "client-wins",
  CREATE_REVIEW: "client-wins",
  UPDATE_REVIEW: "latest-wins",
  DELETE_REVIEW: "client-wins",
  ADD_FAVORITE: "latest-wins",
  REMOVE_FAVORITE: "latest-wins",
  CREATE_SERVICE_ITEM: "client-wins",
  UPDATE_SERVICE_ITEM: "latest-wins",
  DELETE_SERVICE_ITEM: "client-wins",
  CREATE_SALE: "latest-wins",
  UPDATE_SALE: "server-wins",
  DELETE_SALE: "server-wins",
  UPDATE_MENU_ITEM: "server-wins",
  UPDATE_RESTAURANT: "server-wins",
  UPLOAD_IMAGE: "merge",
} as const;
