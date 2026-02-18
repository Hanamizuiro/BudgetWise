type CachePolicy = "none" | "disk" | "memory" | "memory-disk";

export type ImageUsage =
  | "avatar"
  | "thumbnail"
  | "hero"
  | "uploadPreview"
  | "full";

export interface ImagePolicy {
  cachePolicy: CachePolicy;
  transition: number;
  priority: "low" | "normal" | "high";
  allowDownscaling: boolean;
}

const POLICIES: Record<ImageUsage, ImagePolicy> = {
  avatar: {
    cachePolicy: "memory-disk",
    transition: 120,
    priority: "high",
    allowDownscaling: true,
  },
  thumbnail: {
    cachePolicy: "memory-disk",
    transition: 120,
    priority: "normal",
    allowDownscaling: true,
  },
  hero: {
    cachePolicy: "disk",
    transition: 220,
    priority: "high",
    allowDownscaling: false,
  },
  uploadPreview: {
    cachePolicy: "memory-disk",
    transition: 80,
    priority: "high",
    allowDownscaling: true,
  },
  full: {
    cachePolicy: "disk",
    transition: 200,
    priority: "normal",
    allowDownscaling: false,
  },
};

export function getImagePolicy(usage: ImageUsage = "thumbnail"): ImagePolicy {
  return POLICIES[usage];
}
