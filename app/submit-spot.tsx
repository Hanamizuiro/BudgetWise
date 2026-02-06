import { BasicInfoForm } from "@/components/features/submit-spot/BasicInfoForm";
import { ContactHoursForm } from "@/components/features/submit-spot/ContactHoursForm";
import { EmptySubmissionsState } from "@/components/features/submit-spot/EmptySubmissionsState";
import { FormActions } from "@/components/features/submit-spot/FormActions";
import { FormHeader } from "@/components/features/submit-spot/FormHeader";
import { ImageUploadSection } from "@/components/features/submit-spot/ImageUploadSection";
import { LocationForm } from "@/components/features/submit-spot/LocationForm";
import { RegistrationWelcome } from "@/components/features/submit-spot/RegistrationWelcome";
import { SubmissionsList } from "@/components/features/submit-spot/SubmissionsList";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { useToast } from "@/components/ui/Toast";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import {
  SpotSubmissionFormData,
  spotSubmissionSchema,
} from "@/lib/validations";
import {
  getOwnerStatus,
  getUserSubmissions,
  registerAsOwner,
  RestaurantOwner,
  SpotSubmission,
  submitDiningSpot,
} from "@/services/spotSubmissionService";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Step = "check" | "register" | "form" | "submissions";

export default function SubmitSpotScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const colors = theme.colors;
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();

  const [currentStep, setCurrentStep] = useState<Step>("check");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [owner, setOwner] = useState<RestaurantOwner | null>(null);
  const [submissions, setSubmissions] = useState<SpotSubmission[]>([]);

  // Registration form - simplified for students

  // Spot submission form with react-hook-form
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<SpotSubmissionFormData>({
    resolver: zodResolver(spotSubmissionSchema),
    defaultValues: {
      name: "",
      description: "",
      address: "",
      latitude: "",
      longitude: "",
      foodCategory: "",
      phone: "",
      website: "",
      hours: "",
    },
  });

  const [localImageUri, setLocalImageUri] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;

    try {
      const ownerStatus = await getOwnerStatus(user.id);
      setOwner(ownerStatus);

      if (ownerStatus && ownerStatus.verification_status === "approved") {
        const userSubmissions = await getUserSubmissions(ownerStatus.id);
        setSubmissions(userSubmissions);
        setCurrentStep("submissions");
      } else {
        setCurrentStep("register");
      }
    } catch (error) {
      logger.error("[SubmitSpot] Error loading data:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadData();
  };

  const pickImage = async () => {
    try issionId: string,
  ): Promise<string | null> => {
    if (!localImageUri) return null;

    try {
      const response = await fetch(localImageUri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();

      const fileName = `submissions/${submissionId}/${Date.now()}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from("dining-spot-images")
        .upload(fileName, arrayBuffer, {
          contentType: "image/jpeg",
          upsert: true,
        });

      if (uploadError) {
        logger.error("[SubmitSpot] Upload error:", uploadError);
        return null;
      }

      const { data: urlData } = supabase.storage
        .from("dining-spot-images")
        .getPublicUrl(fileName);

      return urlData.publicUrl;
    } catch (error) {
      logger.error("[SubmitSpot] Error uploading image:", error);
      return null;
    }
  };

  const removeImage = () => {
    setLocalImageUri(null);
  };

  const handleRegister = async () => {
    if (!user) return;

    setIsSaving(true);
    const result = await registerAsOwner({
      business_name: "Student Submission",
      owner_name: user.email?.split("@")[0] || "User",
      phone: "N/A",
      email: user.email || "N/A",
      user_id: user.id,
    });
    setIsSaving(false);

    if (result.success) {
      haptics.success();
      // Go directly to the form without showing a modal
      await loadData();
    } else {
      haptics.error();
      showAlert({
        title: "Registration Failed",
        message:
          result.error ||
          "We couldn't complete your registration. Please check your connection and try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const handleSubmitSpot = async (data: SpotSubmissionFormData) => {
    if (!data.latitude || !data.longitude) {
      haptics.warning();
      showAlert({
        title: "Location Required",
        message: "Please use the map pin to set your location coordinates.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const lat = parseFloat(data.latitude);
    const lng = parseFloat(data.longitude);
    if (isNaN(lat) || isNaN(lng)) {
      ha  "The latitude and longitude values don't look right. Use the map pin or enter valid coordinates.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    if (!owner) return;

    setIsSaving(true);

    // Upload image if selected
    let imageUrl: string | null = null;
    if (localImageUri) {
      // Generate a temporary ID for the upload path
      const tempId = `temp_${Date.now()}`;
      imageUrl = await uploadImageToStorage(tempId);
    }

    const submissionData = {
      owner_id: owner.id,
      name: data.name,
      description: data.description || null,
      address: data.address,
      latitude: lat,
      longitude: lng,
      price_range: 2, // Default price range (auto-set)
      food_category: data.foodCategory || null,
      phone: data.phone || null,
      website: data.website || null,
      foodpanda_url: null,
      hours: data.hours || null,
      image_url: imageUrl,
      logo_image: null,
    };

    const result = await submitDiningSpot(submissionData);
    setIsSaving(false);

    if (result.success) {
      haptics.success();

      // Immediately add the new submission to local state
      // This ensures the user sees their submission right away
      const newSubmission: SpotSubmission = {
        id: result.submissionId || `temp_${Date.now()}`,
        ...submissionData,
        submission_status: "pending",
        admin_notes: null,
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        dining_spot_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      setSubmissions([newSubmission, ...submissions]);

      // Reset form
      reset();
      setLocalImageUri(null);

      // Switch to submissions view
      setCurrentStep("submissions");

      showAlert({
        title: "Submitted! 🎉",
        message:
          "Your spot has been submitted for review. We'll notify you once an admin approves it.",
        buttons: [{ text: "OK" }],
      });
    } else {
      haptics.error();
      showAlert({
        title: "Submission Failed",
        message:
          result.error ||
          "We couldn't submit your spot. Please check your connection and try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {AlertComponent}

      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
                  { backgroundColor: colors.primary + "10" },
                ]}
              >
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Ionicons name="storefront" size={40} color="white" />
                </View>
              </View>
              <ThemedText variant="h4" weight="bold" style={styles.statusTitle}>
                Share Your Store
              </ThemedText>
              <ThemedText
                variant="body"
                color="secondary"
                style={styles.statusMessage}
              >
                Help fellow students discover amazing food spots around campus!
                Register to start sharing your eatery.
              </ThemedText>

              <View style={styles.featureList}>
                <View style={styles.featureItem}>
             RegistrationWelcome
              onRegister={handleRegister}
              isSaving={isSaving}
            /    styles.stepsCard,
                      { backgroundColor: colors.surface },
                    ]}
                  >
                    <ThemedText
                      variant="body"
                      weight="bold"
                      style={styles.stepsTitle}
                    >
                      How it works
                    </ThemedText>
                    <View style={styles.stepItem}>
                      <View
                        style={[
                          styles.stepNumber,
                          { backgroundColor: colors.primary },
                        ]}
                      >
                        <Text style={styles.stepNumberText}>1</Text>
                      </View>
                      <View style={styles.stepContent}>
                        <ThemedText variant="body" weight="semiBold">
                          Fill out the form
                        </ThemedText>
                        <ThemedText variant="small" color="secondary">
                          Provide your eatery details and location
                        </ThemedText>
                      </View>
                    </View>
                    <View
                      style={[
                        styles.stepDivider,
                        { backgroundColor: colors.border },
                      ]}
                    />
                    <View style={styles.stepItem}>
                      <View
                        style={[
                          styles.stepNumber,
                          { backgroundColor: colors.primary },
                        ]}
                      >
                        <Text style={styles.stepNumberText}>2</Text>
                      </View>
                      <View style={styles.stepContent}>
                        <ThemedText variant="body" weight="semiBold">
                          Admin review
                        </ThemedText>
                        <ThemedText variant="small" color="secondary">
                          Our team verifies your submission
                        </ThemedText>
                      </View>
                    </View>
                    <View
                      style={[
                        styles.stepDivider,
                        { backgroundColor: colors.border },
                      ]}
                    />
                    <View style={styles.stepItem}>
                      <View
                        style={[
                          styles.stepNumber,
                          { backgroundColor: colors.primary },
                        ]}
                      >
                        <Text style={styles.stepNumberText}>3</Text>
                      </View>
                      <View style={styles.stepContent}>
                        <ThemedText variant="body" weight="semiBold">
                          Go live!
                        </ThemedText>
                        <ThemedText variant="small" color="secondary">
                          Your eatery appears on the map
                        </ThemedText>
                      </View>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.emptyCard,
                      { backgroundColor: colors.surface },
                    ]}
                  >
                    <View
                 EmptySubmissionsState
                  onSubmitNew={() => setCurrentStep("form")}
                />
              ) : (
                <SubmissionsList submissions={submissions}  control={control}
                  name="address"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      label="Address *"
                      placeholder="Complete address of your store"
                      value={value}
                      onChangeText={onChange}
                      multiline
                      numberOfLines={2}
                      editable={!isSaving}
                      error={errors.address?.message}
                    />
                  )}
                />

                <View style={styles.row}>
                  <View style={styles.halfWidth}>
                    <Controller
                      control={control}
                      name="latitude"
                      render={({ field: { onChange, value } }) => (
                        <ThemedInput
                          label="Latitude *"
                          placeholder="14.8578"
                          value={value}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                          editable={!isSaving}
                          error={errors.latitude?.message}
                        />
                      )}
                    />
                  </View>
                  <View style={styles.halfWidth}>
                    <Controller
                      control={control}
                      name="longitude"
                      render={({ field: { onChange, value } }) => (
                        <ThemedInput
                          label="Longitude *"
                          placeholder="120.8136"
                          value={value}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                          editable={!isSaving}
                          error={errors.longitude?.message}
                        />
                      )}
                    />
                  </View>
                </View>

                <LocationPickerButton
                  onLocationPicked={(lat, lng) => {
                    setValue("latitude", lat);
                    setValue("longitude", lng);
                  }}
                  currentLatitude={watch("latitude")}
                  currentLongitude={watch("longitude")}
                  disabled={isSaving}
                />
              </View>

              {/* Contact Section */}
              <View style={[styles.formSection, { marginTop: 24 }]}>
                <View style={styles.sectionHeader}>
                  <View
                    style={[
                      styles.sectionIcon,
                      { backgroundColor: colors.warningBackground },
                    ]}
                  >
                    <Ionicons name="call" size={18} color={colors.warning} />
                  </View>
                  <ThemedText variant="body" weight="bold">
                    Contact & Hours
                  </ThemedText>
                </View>

                <Controller
                  control={control}
                  name="phone"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      label="Phone Number"
                      placeholder="e.g., 0917-123-4567"
                      value={value}
                      onChangeText={onChange}
                      keyboardType="phone-pad"
                      editable={!isSaving}
                      error={errors.phone?.message}
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="website"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      label="Website (Optional)"
                      placeholder="https://yourstore.com"
                      value={value}
                      onChangeText={onChange}
                      keyboardType="url"
                      autoCapitalize="none"
                      editable={!isSaving}
                      error={errors.website?.message}
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="hours"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      label="Operating Hours"
                      placeholder="e.g., Mon-Sat 7AM-8PM, Sun Closed"
                      value={value}
                      onChangeText={onChange}
                      editable={!isSaving}
                      error={errors.hours?.message}
                    />
                  )}
                />
              </View>

              {/* Image Section */}
              <View style={[styles.formSection, { marginTop: 24 }]}>
                <View style={styles.sectionHeader}>
                  <View
                    style={[
                      styles.sectionIcon,
                      { backgroundColor: colors.backgroundSecondary },
                    ]}
                  >
                    <Ionicons
                      name="image"
                      size={18}
                      color={colors.textSecondary}
                    />
                  </View>
                  <ThemedText variant="body" weight="bold">
                    Store Image
                  </ThemedText>
                </View>

                {/* Image Preview */}
                {localImageUri && (
                  <View style={styles.imagePreviewContainer}>
                    <Image
                      source={{ uri: localImageUri }}
                      style={styles.imagePreview}
                      resizeMode="cover"
                    />
                    <SimplePressable
                      style={styles.removeImageButton}
                      onPress={removeImage}
                    >
                      <Ionicons
                        name="close-circle"
                        size={28}
                        color={colors.error}
                      />
                    </SimplePressable>
                  </View>
                )}

                {/* Upload Button */}
                <SimplePressable
                  style={[
                    styles.uploadButton,
                    { backgroundColor: colors.primary },
                  ]}
                  onPress={pickImage}
                  disabled={isUploadingImage || isSaving}
                >
                  {isUploadingImage ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.textInverse}
                    />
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

              <View
                style={[
                  styles.submitInfo,
                  { backgroundColor: colors.primary + "10" },
                ]}
              >
                <Ionicons
                  name="shield-checkmark"
                  size={20}
                  color={colors.primary}
                />
                <ThemedText
                  variant="small"
                  color="secondary"
                  style={styles.submitInfoText}
                >
                  Your submission will be reviewed by our admin team within
                  24-48 hours.
                </ThemedText>
              </View>

              {/* Queue Status Indicator */}
              <SubmissionQueueStatus />

              <ThemedButton
                variant="primary"
                onPress={() => {
                  // Log form errors for debugging
                  if (Object.keys(errors).length > 0) {
                    logger.warn("[SubmitSpot] Form validation errors:", errors);
                    const firstError = Object.values(errors)[0];
                    showToast({
                      message:
                        firstError?.message ||
                        "Please fill in all required fields",
                      type: "error",
                    });
                    return;
                  }
                  handleSubmit(handleSubmitSpot)();
                }}
                disabled={isSaving}
                loading={isSaving}
                style={styles.submitButton}
              >
                Submit for Approval
              </ThemedButton>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}FormHeader onBack={() => setCurrentStep("submissions")} />

              <BasicInfoForm
                control={control}
                errors={errors}
                isSaving={isSaving}
              />

              <LocationForm
                control={control}
                errors={errors}
                isSaving={isSaving}
                setValue={setValue}
                watch={watch}
              />

              <ContactHoursForm
                control={control}
                errors={errors}
                isSaving={isSaving}
              />

              <ImageUploadSection
                localImageUri={localImageUri}
                setLocalImageUri={setLocalImageUri}
                isSaving={isSaving}
              />

              <FormActions
                onSubmit={() => {
                  if (Object.keys(errors).length > 0) {
                    logger.warn("[SubmitSpot] Form validation errors:", errors);
                    const firstError = Object.values(errors)[0];
                    showToast({
                      message:
                        firstError?.message ||
                        "Please fill in all required fields",
                      type: "error",
                    });
                    return;
                  }
                  handleSubmit(handleSubmitSpot)();
                }}
                isSaving={isSaving}
              /