import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { compressImage } from "@/utils/imageCompression";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import React, { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

interface ImageUploadSectionProps {
  localImageUri: string | null;
  setLocalImageUri: (uri: string | null) => void;
  isSaving: boolean;
}

export function ImageUploadSection({
  localImageUri,
  setLocalImageUri,
  isSaving,
}: ImageUploadSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { showToast } = useToast();
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const pickImage = async () => {
    try {
      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        showToast({
          message: "Allow photo access in settings to add images",
          type: "error",
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setIsUploadingImage(true);
        try {
          const compressedUri = await compressImage(result.assets[0].uri, {
            maxWidth: 1200,
            maxHeight: 800,
            quality: 0.8,
          });
          setLocalImageUri(compressedUri);
          showToast({ message: "Image selected", type: "success" });
        } catch (error) {
          logger.error("[ImageUpload] Error compressing image:", error);
          setLocalImageUri(result.assets[0].uri);
        } finally {
          setIsUploadingImage(false);
        }
      }
    } catch (error) {
      logger.error("[ImageUpload] Error picking image:", error);
      setIsUploadingImage(false);
      showToast({
        message: "Couldn't load that image. Please try another one.",
        type: "error",
      });
    }
  };

  const removeImage = () => {
    setLocalImageUri(null);
  };

  return (
    <View style={[styles.formSection, { marginTop: 24 }]}>
      <View style={styles.sectionHeader}>
        <View
          style={[
            styles.sectionIcon,
            { backgroundColor: colors.backgroundSecondary },
          ]}
        >
          <Ionicons name="image" size={18} color={colors.textSecondary} />
        </View>
        <ThemedText variant="body" weight="bold">
          Store Image
        </ThemedText>
      </View>

      {localImageUri ? (
        <View style={styles.imagePreviewContainer}>
          <Image
            source={{ uri: localImageUri }}
            style={styles.imagePreview}
            contentFit="cover"
          />
          <SimplePressable
            style={styles.removeImageButton}
            onPress={removeImage}
            hitSlop={10}
          >
            <Ionicons name="close" size={16} color={colors.textInverse} />
          </SimplePressable>
        </View>
      ) : null}

      <SimplePressable
        style={[
          styles.uploadButton,
          { backgroundColor: colors.primary },
        ]}
        onPress={pickImage}
        disabled={isUploadingImage || isSaving}
      >
        {isUploadingImage ? (
          <ActivityIndicator size="small" color={colors.textInverse} />
        ) : (
          <>
            <Ionicons
              name="cloud-upload"
              size={20}
              color={colors.textInverse}
            />
            <Text
              style={[
                styles.uploadButtonText,
                { color: colors.textInverse },
              ]}
            >
              {localImageUri ? "Change Image" : "Upload Image"}
            </Text>
          </>
        )}
      </SimplePressable>
      <ThemedText
        variant="small"
        color="secondary"
        style={{ textAlign: "center", marginTop: 8 }}
      >
        Add a photo of your store to attract more customers
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  formSection: { marginBottom: 8 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 10,
  },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  imagePreviewContainer: {
    position: "relative",
    marginBottom: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
  imagePreview: {
    width: "100%",
    height: 200,
    borderRadius: 12,
  },
  removeImageButton: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(220, 38, 38, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.75)",
  },
  uploadButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  uploadButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
