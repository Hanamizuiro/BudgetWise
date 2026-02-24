import { logger } from "@/utils/logger";

export type OwnerInlineOrderAlert = {
  count: number;
  orderIds: string[];
  focusOrderId?: string;
  message: string;
  timestamp: number;
};

type OwnerInlineOrderAlertListener = (alert: OwnerInlineOrderAlert) => void;

const inlineOrderAlertListeners = new Set<OwnerInlineOrderAlertListener>();

export function emitOwnerInlineOrderAlert(alert: OwnerInlineOrderAlert): void {
  inlineOrderAlertListeners.forEach((listener) => {
    try {
      listener(alert);
    } catch (error) {
      logger.warn("[OwnerLiveAlertService] Inline alert listener failed:", error);
    }
  });
}

export function subscribeToOwnerInlineOrderAlerts(
  listener: OwnerInlineOrderAlertListener,
): () => void {
  inlineOrderAlertListeners.add(listener);
  return () => {
    inlineOrderAlertListeners.delete(listener);
  };
}

