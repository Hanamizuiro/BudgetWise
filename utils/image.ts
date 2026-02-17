/**
 * Appends a deterministic version query param so image cache refreshes when
 * the backing record changes (e.g., same URL but new uploaded content).
 */
export const getVersionedImageUrl = (
  url: string | null | undefined,
  version: string | number | null | undefined,
): string | null => {
  if (!url || typeof url !== "string") return null;

  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!version) return trimmed;

  const separator = trimmed.includes("?") ? "&" : "?";
  return `${trimmed}${separator}bwv=${encodeURIComponent(String(version))}`;
};

