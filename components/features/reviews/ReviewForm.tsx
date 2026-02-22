import ImageUploadProgress, {
    UploadStatus,
} from "@/components/common/ImageUploadProgress";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { LIMITS } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { areReviewImagesAllowed } from "@/services/appSettings";
import { isOnline } from "@/services/networkDetector";
import {
    createReview,
    Review,
    updateReview,
    updateReviewPhotoUrls,
} from "@/services/reviewsService";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { compressReviewImage } from "@/utils/imageCompression";
import { logger } from "@/utils/logger";
import { validateFieldsNoProfanity } from "@/utils/profanityFilter";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View
} from "react-native";

interface ReviewFormProps {
  visible: boolean;
  restaurantId: string;
  restaurantName: string;
  existingReview?: Review | null;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
  spotType?: "dining" | "campus_service";
}

export default function ReviewForm({
  visible,
  restaurantId,
  restaurantName,
  existingReview,
  onClose,
  onSuccess,
  spotType = "dining",
}: ReviewFormProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();
  const [rating, setRating] = useState(existingReview?.rating || 0);
  const [title, setTitle] = useState(existingReview?.title || "");
  const [comment, setComment] = useState(existingReview?.comment || "");
  const [visitDate, setVisitDate] = useState(existingReview?.visit_date || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [imagesEnabled, setImagesEnabled] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<
    Map<string, { progress: number; status: UploadStatus }>
  >(new Map());

  const MAX_PHOTOS = LIMITS.MAX_IMAGES_PER_REVIEW || 4;

  // Check if image uploads are enabled
  useEffect(() => {
    areReviewImagesAllowed().then(setImagesEnabled);
  }, [visible]);

  // Update form when existingReview changes (switching between new/edit mode)
  useEffect(() => {
    setRating(existingReview?.rating || 0);
    setTitle(existingReview?.title || "");
    setComment(existingReview?.comment || "");
    setVisitDate(existingReview?.visit_date || "");
    setPhotos([]);
  }, [existingReview]);

  const pickImage = async () => {
    if (photos.length >= MAX_PHOTOS) {
      showToast({
        message: `You can add up to ${MAX_PHOTOS} photos per review`,
        type: "warning",
      });
      return;
    }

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
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setIsUploadingPhoto(true);
        const photoUri = result.assets[0].uri;
        try {
          // Compress the image
          const compressedUri = await compressReviewImage(photoUri);
          setPhotos([...photos, compressedUri]);
          // Initialize progress state for this photo
          setUploadProgress((prev) => {
            const newMap = new Map(prev);
            newMap.set(compressedUri, { progress: 0, status: "pending" });
            return newMap;
          });
        } catch (error) {
          logger.error("[ReviewForm] Error compressing image:", error);
          // Use original if compression fails
          setPhotos([...photos, photoUri]);
          setUploadProgress((prev) => {
            const newMap = new Map(prev);
            newMap.set(photoUri, { progress: 0, status: "pending" });
            return newMap;
          });
        } finally {
          setIsUploadingPhoto(false);
        }
      }
    } catch (error) {
      logger.error("[ReviewForm] Error picking image:", error);
      setIsUploadingPhoto(false);
      showToast({
        message: "Couldn't load that image. Please try another one.",
        type: "error",
      });
    }
  };

  const removePhoto = (index: number) => {
    const photoToRemove = photos[index];
    setPhotos(photos.filter((_, i) => i !== index));
    // Also remove from upload progress tracking
    setUploadProgress((prev) => {
      const newMap = new Map(prev);
      newMap.delete(photoToRemove);
      return newMap;
    });
  };

  const uploadPhotosToStorage = async (reviewId: string): Promise<string[]> => {
    const uploadedUrls: string[] = [];

    for (let i = 0; i < photos.length; i++) {
      const photoUri = photos[i];
      try {
        // Update status to uploading
        setUploadProgress((prev) => {
          const newMap = new Map(prev);
          newMap.set(photoUri, { progress: 10, status: "uploading" });
          return newMap;
        });

        // Fetch the image as blob
        const response = await fetch(photoUri);
        
        // Update progress after fetch
        setUploadProgress((prev) => {
          const newMap = new Map(prev);
          newMap.set(photoUri, { progress: 30, status: "uploading" });
          return newMap;
        });

        const blob = await response.blob();
        const arrayBuffer = await new Response(blob).arrayBuffer();

        // Update progress before upload
        setUploadProgress((prev) => {
          const newMap = new Map(prev);
          newMap.set(photoUri, { progress: 50, status: "uploading" });
          return newMap;
        });

        const fileName = `${reviewId}/${Date.now()}_${i}.jpg`;

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("review-photos")
          .upload(fileName, arrayBuffer, {
            contentType: "image/jpeg",
            upsert: false,
          });

        if (uploadError) {
          logger.error("[ReviewForm] Error uploading photo:", uploadError);
          // Update status to error
          setUploadProgress((prev) => {
            const newMap = new Map(prev);
            newMap.set(photoUri, { progress: 0, status: "error" });
            return newMap;
          });
          continue;
        }

        // Update progress after upload
        setUploadProgress((prev) => {
          const newMap = new Map(prev);
          newMap.set(photoUri, { progress: 90, status: "uploading" });
          return newMap;
        });

        const { data: publicUrlData } = supabase.storage
          .from("review-photos")
          .getPublicUrl(uploadData.path);

        uploadedUrls.push(publicUrlData.publicUrl);

        // Update status to success
        setUploadProgress((prev) => {
          const newMap = new Map(prev);
          newMap.set(photoUri, { progress: 100, status: "success" });
          return newMap;
        });
      } catch (error) {
        logger.error("[ReviewForm] Error uploading photo:", error);
        // Update status to error
        setUploadProgress((prev) => {
          const newMap = new Map(prev);
          newMap.set(photoUri, { progress: 0, status: "error" });
          return newMap;
        });
      }
    }

    return uploadedUrls;
  };

  const handleSubmit = async () => {
    if (rating === 0) {
      showToast({
        message: "Tap the stars to rate your experience",
        type: "warning",
      });
      return;
    }

    if (!user) {
      showToast({
        message: "Sign in to share your review with others",
        type: "error",
      });
      return;
    }

    if (!isOnline() && photos.length > 0) {
      showToast({
        message: "Photo uploads require internet. Submit text-only or reconnect.",
        type: "warning",
      });
      return;
    }

    // Check for profanity in title and comment
    const profanityError = validateFieldsNoProfanity({
      "Review title": title,
      "Review comment": comment,
    });

    if (profanityError) {
      showToast({
        message: "Your review contains inappropriate language. Please revise.",
        type: "error",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      if (existingReview) {
        // Update existing review
        const result = await updateReview(existingReview.id, {
          rating,
          title: title.trim() || undefined,
          comment: comment.trim() || undefined,
          visit_date: visitDate || undefined,
        });
        if (!result.success) {
          throw new Error(result.error || "Failed to update review");
        }
        const wasQueuedOffline = !isOnline();

        showToast({
          message: wasQueuedOffline
            ? "Saved offline. Your review update will sync automatically."
            : "Your review has been updated! 🎉",
          type: "success",
        });
      } else {
        // Submit new review
        const result = await createReview(
          restaurantId,
          rating,
          title.trim() || undefined,
          comment.trim() || undefined,
          visitDate || undefined,
          spotType
        );

        if (!result.success) {
          throw new Error(result.error || "Failed to create review");
        }
        const wasQueuedOffline = !isOnline() && !result.reviewId;

        // Upload photos if any
        if (photos.length > 0 && result.reviewId) {
          setIsUploadingPhoto(true);
          try {
            const uploadedUrls = await uploadPhotosToStorage(result.reviewId);
            // Save photo URLs to the review record
            if (uploadedUrls.length > 0) {
              await updateReviewPhotoUrls(result.reviewId, uploadedUrls);
            }
          } catch (photoError) {
            logger.error("[ReviewForm] Error uploading photos:", photoError);
            // Don't fail the whole review for photo upload issues
          } finally {
            setIsUploadingPhoto(false);
          }
        }

        showToast({
          message: wasQueuedOffline
            ? "Saved offline. Your review will sync automatically."
            : "Thanks for your review! It helps others discover great food.",
          type: "success",
        });
      }

      await onSuccess();
      handleClose();
    } catch (error: any) {
      logger.error("[ReviewForm] Error submitting review:", error);
      showToast({
        message: error.message || "Failed to submit review",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setRating(existingReview?.rating || 0);
    setTitle(existingReview?.title || "");
    setComment(existingReview?.comment || "");
    setVisitDate(existingReview?.visit_date || "");
    setPhotos([]);
    setUploadProgress(new Map());
    onClose();
  };

  const renderStars = () => {
    return (
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <SimplePressable
            key={star}
            onPress={() => setRating(star)}
            hitSlop={{ top: 10, bottom: 10, left: 5, right: 5 }}
          >
            <Ionicons
              name={star <= rating ? "star" : "star-outline"}
              size={40}
              color={star <= rating ? "#FFC107" : theme.colors.border}
            />
          </SimplePressable>
        ))}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      {AlertComponent}
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[styles.header, { borderBottomColor: theme.colors.border }]}
        >
          <SimplePressable
            onPress={handleClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={28} color={theme.colors.text} />
          </SimplePressable>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
            {existingReview ? "Edit Review" : "Write a Review"}
          </Text>
          <View style={{ width: 28 }} />
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentContainer}
        >
          <Text style={[styles.restaurantName, { color: theme.colors.text }]}>
            {restaurantName}
          </Text>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Your Rating
            </Text>
            {renderStars()}
            {rating > 0 && (
              <Text
                style={[
                  styles.ratingLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {rating === 1 && "Poor"}
                {rating === 2 && "Fair"}
                {rating === 3 && "Good"}
                {rating === 4 && "Very Good"}
                {rating === 5 && "Excellent"}
              </Text>
            )}
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Review Title (Optional)
            </Text>
            <TextInput
              style={[
                styles.textInput,
                styles.titleInput,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              placeholder="Sum up your experience..."
              placeholderTextColor={theme.colors.textSecondary}
              value={title}
              onChangeText={setTitle}
              maxLength={100}
            />
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Your Review (Optional)
            </Text>
            <TextInput
              style={[
                styles.textInput,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              placeholder="Share your experience with this place..."
              placeholderTextColor={theme.colors.textSecondary}
              value={comment}
              onChangeText={setComment}
              multiline
              numberOfLines={6}
              maxLength={500}
              textAlignVertical="top"
            />
            <Text
              style={[
                styles.characterCount,
                { color: theme.colors.textSecondary },
              ]}
            >
              {comment.length}/500
            </Text>
          </View>

          {/* Photo Upload Section - only show if enabled in settings */}
          {imagesEnabled && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Add Photos (Optional)
              </Text>
              <Text
                style={[styles.photoHint, { color: theme.colors.textSecondary }]}
              >
                Add up to {MAX_PHOTOS} photos of your experience
              </Text>

              <View style={styles.photosContainer}>
                {/* Display selected photos with upload progress */}
                {photos.map((photo, index) => {
                  const progressData = uploadProgress.get(photo);
                  return (
                    <View key={index} style={styles.photoWrapper}>
                      <ImageUploadProgress
                        imageUri={photo}
                        progress={progressData?.progress || 0}
                        status={progressData?.status || "pending"}
                        onCancel={() => removePhoto(index)}
                        onRetry={() => {
                          // Reset status to pending for retry on next submit
                          setUploadProgress((prev) => {
                            const newMap = new Map(prev);
                            newMap.set(photo, { progress: 0, status: "pending" });
                            return newMap;
                          });
                        }}
                        size={80}
                      />
                    </View>
                  );
                })}

                {/* Add photo button */}
                {photos.length < MAX_PHOTOS && (
                  <SimplePressable
                    style={[
                      styles.addPhotoButton,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                      },
                    ]}
                    onPress={pickImage}
                    disabled={isUploadingPhoto}
                  >
                    {isUploadingPhoto ? (
                      <ActivityIndicator
                        size="small"
                        color={theme.colors.primary}
                      />
                    ) : (
                      <>
                        <Ionicons
                          name="camera-outline"
                          size={28}
                          color={theme.colors.primary}
                        />
                        <Text
                          style={[
                            styles.addPhotoText,
                            { color: theme.colors.primary },
                          ]}
                        >
                          Add Photo
                        </Text>
                      </>
                    )}
                  </SimplePressable>
                )}
              </View>
            </View>
          )}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: theme.colors.border }]}>
          <SimplePressable
            style={[
              styles.submitButton,
              { backgroundColor: theme.colors.primary },
              isSubmitting && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={isSubmitting || isUploadingPhoto}
          >
            {isSubmitting ? (
              <ActivityIndicator color={theme.colors.textInverse} />
            ) : (
              <Text
                style={[
                  styles.submitButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                {existingReview ? "Update Review" : "Submit Review"}
              </Text>
            )}
          </SimplePressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "transparent",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "transparent",
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  restaurantName: {
    fontSize: 24,
    fontWeight: "bold",
    color: "transparent",
    marginBottom: 32,
    textAlign: "center",
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "transparent",
    marginBottom: 16,
  },
  starsContainer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
  },
  ratingLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "transparent",
    textAlign: "center",
  },
  textInput: {
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: "transparent",
    minHeight: 120,
    backgroundColor: "transparent",
  },
  titleInput: {
    minHeight: 44,
  },
  characterCount: {
    fontSize: 12,
    color: "transparent",
    textAlign: "right",
    marginTop: 8,
  },
  photosContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  photosScrollContent: {
    gap: 12,
    paddingRight: 12,
  },
  photoPreviewContainer: {
    position: "relative",
  },
  photoPreview: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: "transparent",
  },
  removePhotoButton: {
    position: "absolute",
    top: -8,
    right: -8,
    backgroundColor: "transparent",
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  addPhotoButton: {
    width: 80,
    height: 80,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  photoLimitText: {
    fontSize: 12,
    color: "transparent",
    marginTop: 8,
  },
  photoHint: {
    fontSize: 12,
    marginBottom: 12,
  },
  photoWrapper: {
    position: "relative",
  },
  addPhotoText: {
    fontSize: 12,
    marginTop: 4,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: "transparent",
  },
  submitButton: {
    backgroundColor: "transparent",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: "transparent",
    fontSize: 16,
    fontWeight: "600",
  },
});

