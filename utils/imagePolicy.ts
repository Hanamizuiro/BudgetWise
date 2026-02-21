type CachePolicy = "none" | "disk" | "memory" | "memory-disk";
type DeliveryFormat = "webp" | "jpeg";

export type ImageUsage =
  | "avatar"
  | "thumbnail"
  | "hero"
  | "uploadPreview"
  | "full";

export type UploadImageUsage = "avatar" | "review" | "spot";

export interface ImagePolicy {
  cachePolicy: CachePolicy;
  transition: number;
  priority: "low" | "normal" | "high";
  allowDownscaling: boolean;
}

export interface ImageDeliveryPolicy {
  width?: number;
  height?: number;
  quality: number;
  format: DeliveryFormat;
}

export interface UploadImagePolicy {
  maxWidth: number;
  maxHeight?: number;
  quality: number;
  preferredFormat: DeliveryFormat;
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

const DELIVERY_POLICIES: Record<ImageUsage, ImageDeliveryPolicy> = {
  avatar: {
    width: 320,
    height: 320,
    quality: 72,
    format: "webp",
  },
  thumbnail: {
    width: 420,
    quality: 70,
    format: "webp",
  },
  hero: {
    width: 1400,
    quality: 80,
    format: "webp",
  },
  uploadPreview: {
    width: 720,
    quality: 70,
    format: "webp",
  },
  full: {
    width: 1800,
    quality: 82,
    format: "jpeg",
  },
};

const UPLOAD_POLICIES: Record<UploadImageUsage, UploadImagePolicy> = {
  avatar: {
    maxWidth: 512,
    maxHeight: 512,
    quality: 0.78,
    preferredFormat: "webp",
  },
  review: {
    maxWidth: 1280,
    maxHeight: 1280,
    quality: 0.8,
    preferredFormat: "webp",
  },
  spot: {
    maxWidth: 1400,
    maxHeight: 1000,
    quality: 0.82,
    preferredFormat: "webp",
  },
};

export function getImagePolicy(usage: ImageUsage = "thumbnail"): ImagePolicy {
  return POLICIES[usage];
}

export function getImageDeliveryPolicy(
  usage: ImageUsage = "thumbnail",
): ImageDeliveryPolicy {
  return DELIVERY_POLICIES[usage];
}

export function getUploadImagePolicy(
  usage: UploadImageUsage,
): UploadImagePolicy {
  return UPLOAD_POLICIES[usage];
}
