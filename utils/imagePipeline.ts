import * as ImageManipulator from "expo-image-manipulator";
import {
  getImageDeliveryPolicy,
  getUploadImagePolicy,
  ImageUsage,
  UploadImageUsage,
} from "@/utils/imagePolicy";
import { logger } from "@/utils/logger";

type OptimizedUploadImage = {
  uri: string;
  extension: "webp" | "jpg";
  mimeType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
};

function isRemoteHttpImage(uri: string): boolean {
  return /^https?:\/\//i.test(uri);
}

function isSupabaseStoragePublicUrl(uri: string): boolean {
  return (
    uri.includes(".supabase.co/storage/v1/object/public/") ||
    uri.includes("/storage/v1/object/public/")
  );
}

export function buildOptimizedImageUrl(
  sourceUri: string,
  usage: ImageUsage = "thumbnail",
): string {
  if (!isRemoteHttpImage(sourceUri)) {
    return sourceUri;
  }

  if (!isSupabaseStoragePublicUrl(sourceUri)) {
    return sourceUri;
  }

  try {
    const delivery = getImageDeliveryPolicy(usage);
    const url = new URL(sourceUri);

    if (delivery.width) {
      url.searchParams.set("width", String(delivery.width));
    }
    if (delivery.height) {
      url.searchParams.set("height", String(delivery.height));
    }
    url.searchParams.set("quality", String(delivery.quality));
    url.searchParams.set("format", delivery.format);

    return url.toString();
  } catch {
    return sourceUri;
  }
}

export async function optimizeImageForUpload(
  imageUri: string,
  usage: UploadImageUsage,
): Promise<OptimizedUploadImage> {
  const uploadPolicy = getUploadImagePolicy(usage);
  const supportsWebp =
    typeof ImageManipulator.SaveFormat.WEBP !== "undefined";
  const useWebp = uploadPolicy.preferredFormat === "webp" && supportsWebp;

  try {
    const result = await ImageManipulator.manipulateAsync(
      imageUri,
      [
        {
          resize: {
            width: uploadPolicy.maxWidth,
            height: uploadPolicy.maxHeight,
          },
        },
      ],
      {
        compress: uploadPolicy.quality,
        format: useWebp
          ? ImageManipulator.SaveFormat.WEBP
          : ImageManipulator.SaveFormat.JPEG,
      },
    );

    return {
      uri: result.uri,
      extension: useWebp ? "webp" : "jpg",
      mimeType: useWebp ? "image/webp" : "image/jpeg",
      width: result.width,
      height: result.height,
    };
  } catch (error) {
    logger.error("[ImagePipeline] Upload optimization failed:", error);
    throw error;
  }
}

