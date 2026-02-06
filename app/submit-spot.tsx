import { SubmissionQueueStatus } from "@/components/features/offline/OfflineIndicator";
import { LocationPickerButton } from "@/components/features/submission/LocationPickerButton";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import {
  ThemedButton,
  ThemedInput,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { useToast } from "@/components/ui/Toast";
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
import { compressImage } from "@/utils/imageCompression";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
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

  const [isUploadingImage, setIsUploadingImage] = useState(false);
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
          logger.error("[SubmitSpot] Error compressing image:", error);
          setLocalImageUri(result.assets[0].uri);
        } finally {
          setIsUploadingImage(false);
        }
      }
    } catch (error) {
      logger.error("[SubmitSpot] Error picking image:", error);
      setIsUploadingImage(false);
      showToast({
        message: "Couldn't load that image. Please try another one.",
        type: "error",
      });
    }
  };

  const uploadImageToStorage = async (
    submissionId: string,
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
      haptics.warning();
      showAlert({
        title: "Invalid Location",
        message:
          "The latitude and longitude values don't look right. Use the map pin or enter valid coordinates.",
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case "approved":
        return colors.success;
      case "rejected":
        return colors.error;
      case "changes_requested":
        return colors.warning;
      default:
        return colors.info;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "approved":
        return "checkmark-circle";
      case "rejected":
        return "close-circle";
      case "changes_requested":
        return "alert-circle";
      default:
        return "time";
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
        </SimplePressable>
        <ThemedText variant="h3" weight="bold">
          Submit Eatery
        </ThemedText>
        <View style={styles.backButton} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.flex}
      >
        <ScrollView
          style={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
        >
          {currentStep === "register" && (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <View
                style={[
                  styles.heroSection,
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
                  <View
                    style={[
                      styles.featureIcon,
                      { backgroundColor: colors.successBackground },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={colors.success}
                    />
                  </View>
                  <ThemedText variant="small" color="secondary">
                    Quick & easy submission process
                  </ThemedText>
                </View>
                <View style={styles.featureItem}>
                  <View
                    style={[
                      styles.featureIcon,
                      { backgroundColor: colors.infoBackground },
                    ]}
                  >
                    <Ionicons name="people" size={20} color={colors.info} />
                  </View>
                  <ThemedText variant="small" color="secondary">
                    Reach thousands of students
                  </ThemedText>
                </View>
                <View style={styles.featureItem}>
                  <View
                    style={[
                      styles.featureIcon,
                      { backgroundColor: colors.warningBackground },
                    ]}
                  >
                    <Ionicons name="star" size={20} color={colors.warning} />
                  </View>
                  <ThemedText variant="small" color="secondary">
                    Get reviews & build reputation
                  </ThemedText>
                </View>
              </View>

              <ThemedButton
                variant="primary"
                onPress={handleRegister}
                disabled={isSaving}
                loading={isSaving}
                style={styles.submitButton}
              >
                Get Started
              </ThemedButton>
            </View>
          )}

          {currentStep === "submissions" && owner && (
            <>
              {submissions.length === 0 ? (
                <>
                  <SimplePressable
                    style={[
                      styles.newSpotButton,
                      { backgroundColor: colors.primary },
                    ]}
                    onPress={() => setCurrentStep("form")}
                    >
                    <View style={styles.newSpotButtonIcon}>
                      <Ionicons name="add" size={28} color="white" />
                    </View>
                    <View style={styles.newSpotButtonContent}>
                      <Text style={styles.newSpotButtonText}>
                        Submit Your Eatery
                      </Text>
                      <Text style={styles.newSpotButtonSubtext}>
                        Add your store to the app
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={24} color="white" />
                  </SimplePressable>

                  <View
                    style={[
                      styles.stepsCard,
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
                      style={[
                        styles.emptyIconCircle,
                        { backgroundColor: colors.primary + "15" },
                      ]}
                    >
                      <Ionicons
                        name="restaurant-outline"
                        size={48}
                        color={colors.primary}
                      />
                    </View>
                    <ThemedText
                      variant="body"
                      weight="semiBold"
                      style={styles.emptyTitle}
                    >
                      No submission yet
                    </ThemedText>
                    <ThemedText
                      variant="small"
                      color="secondary"
                      style={styles.emptyText}
                    >
                      Click the button above to submit your eatery and start
                      reaching students!
                    </ThemedText>
                  </View>
                </>
              ) : (
                <>
                  <ThemedText
                    variant="h4"
                    weight="bold"
                    style={styles.listTitle}
                  >
                    Your Submission
                  </ThemedText>

                  {submissions.map((submission) => (
                    <View
                      key={submission.id}
                      style={[
                        styles.submissionCard,
                        { backgroundColor: colors.surface },
                      ]}
                    >
                      <View style={styles.submissionHeader}>
                        <View style={styles.submissionInfo}>
                          <ThemedText variant="body" weight="bold">
                            {submission.name}
                          </ThemedText>
                          <ThemedText variant="small" color="secondary">
                            {submission.address}
                          </ThemedText>
                        </View>
                        <View
                          style={[
                            styles.statusBadge,
                            {
                              backgroundColor:
                                getStatusColor(submission.submission_status) +
                                "20",
                            },
                          ]}
                        >
                          <Ionicons
                            name={
                              getStatusIcon(submission.submission_status) as any
                            }
                            size={16}
                            color={getStatusColor(submission.submission_status)}
                          />
                          <Text
                            style={[
                              styles.statusText,
                              {
                                color: getStatusColor(
                                  submission.submission_status,
                                ),
                              },
                            ]}
                          >
                            {submission.submission_status
                              .replace("_", " ")
                              .toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      {submission.admin_notes && (
                        <View
                          style={[
                            styles.notesContainer,
                            { backgroundColor: colors.backgroundSecondary },
                          ]}
                        >
                          <ThemedText variant="small" color="secondary">
                            <ThemedText weight="semiBold">
                              Admin Notes:{" "}
                            </ThemedText>
                            {submission.admin_notes}
                          </ThemedText>
                        </View>
                      )}
                      {submission.rejection_reason && (
                        <View
                          style={[
                            styles.notesContainer,
                            { backgroundColor: colors.errorBackground },
                          ]}
                        >
                          <ThemedText
                            variant="small"
                            style={{ color: colors.error }}
                          >
                            <ThemedText weight="semiBold">
                              Rejection Reason:{" "}
                            </ThemedText>
                            {submission.rejection_reason}
                          </ThemedText>
                        </View>
                      )}
                      <View
                        style={[
                          styles.submissionFooter,
                          { borderTopColor: colors.border },
                        ]}
                      >
                        <ThemedText variant="small" color="secondary">
                          Submitted{" "}
                          {new Date(submission.created_at).toLocaleDateString()}
                        </ThemedText>
                      </View>
                    </View>
                  ))}

                  <View
                    style={[
                      styles.infoCard,
                      { backgroundColor: colors.surface, marginTop: 4 },
                    ]}
                  >
                    <Ionicons
                      name="lock-closed-outline"
                      size={24}
                      color={colors.textSecondary}
                    />
                    <ThemedText
                      variant="body"
                      color="secondary"
                      style={styles.infoText}
                    >
                      You can only submit one eatery. Thank you for
                      contributing!
                    </ThemedText>
                  </View>
                </>
              )}
            </>
          )}

          {currentStep === "form" && (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <View
                style={[
                  styles.formHeader,
                  { borderBottomColor: colors.border },
                ]}
              >
                <SimplePressable
                  onPress={() => setCurrentStep("submissions")}
                  style={styles.formBackButton}
                >
                  <Ionicons name="arrow-back" size={24} color={colors.text} />
                </SimplePressable>
                <ThemedText variant="h4" weight="bold">
                  New Eatery
                </ThemedText>
                <View style={{ width: 40 }} />
              </View>

              {/* Basic Information Section */}
              <View style={styles.formSection}>
                <View style={styles.sectionHeader}>
                  <View
                    style={[
                      styles.sectionIcon,
                      { backgroundColor: colors.successBackground },
                    ]}
                  >
                    <Ionicons
                      name="storefront"
                      size={18}
                      color={colors.success}
                    />
                  </View>
                  <ThemedText variant="body" weight="bold">
                    Basic Information
                  </ThemedText>
                </View>

                <Controller
                  control={control}
                  name="name"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      label="Store/Eatery Name *"
                      placeholder="Enter your store name"
                      value={value}
                      onChangeText={onChange}
                      editable={!isSaving}
                      error={errors.name?.message}
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="description"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      label="Description"
                      placeholder="Tell students about your food..."
                      value={value}
                      onChangeText={onChange}
                      multiline
                      numberOfLines={3}
                      editable={!isSaving}
                      error={errors.description?.message}
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="foodCategory"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      label="Food Category"
                      placeholder="e.g., Filipino, Chinese, Japanese, Street Food"
                      value={value}
                      onChangeText={onChange}
                      editable={!isSaving}
                      error={errors.foodCategory?.message}
                    />
                  )}
                />
              </View>

              {/* Location Section */}
              <View style={[styles.formSection, { marginTop: 24 }]}>
                <View style={styles.sectionHeader}>
                  <View
                    style={[
                      styles.sectionIcon,
                      { backgroundColor: colors.infoBackground },
                    ]}
                  >
                    <Ionicons name="location" size={18} color={colors.info} />
                  </View>
                  <ThemedText variant="body" weight="bold">
                    Location
                  </ThemedText>
                </View>

                <Controller
                  control={control}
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
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  backButton: { padding: 4, width: 32 },
  content: { flex: 1, padding: 20 },
  card: { borderRadius: 20, padding: 24, marginBottom: 20 },

  // Hero Section (Register)
  heroSection: {
    alignItems: "center",
    marginHorizontal: -24,
    marginTop: -24,
    marginBottom: 20,
    paddingVertical: 32,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  statusTitle: { textAlign: "center", marginBottom: 8 },
  statusMessage: {
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 20,
    paddingHorizontal: 8,
  },

  // Feature List
  featureList: { marginBottom: 8 },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 12,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },

  submitButton: { marginTop: 16 },

  // New Spot Button
  newSpotButton: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    gap: 12,
  },
  newSpotButtonIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  newSpotButtonContent: { flex: 1 },
  newSpotButtonText: { color: "white", fontSize: 17, fontWeight: "700" },
  newSpotButtonSubtext: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 13,
    marginTop: 2,
  },

  // Steps Card
  stepsCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  stepsTitle: { marginBottom: 16 },
  stepItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  stepNumberText: { color: "white", fontSize: 14, fontWeight: "700" },
  stepContent: { flex: 1, paddingTop: 2 },
  stepDivider: {
    width: 2,
    height: 20,
    marginLeft: 13,
    marginVertical: 4,
  },

  // Empty State
  emptyCard: {
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    marginBottom: 20,
  },
  emptyIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: { marginBottom: 8 },
  emptyText: { textAlign: "center", lineHeight: 20 },

  // Info Card
  infoCard: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    gap: 12,
    alignItems: "flex-start",
  },
  infoText: { flex: 1, lineHeight: 20 },

  // Submission Card
  listTitle: { marginBottom: 16 },
  submissionCard: { borderRadius: 16, padding: 16, marginBottom: 12 },
  submissionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  submissionInfo: { flex: 1, marginRight: 12 },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  statusText: { fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  notesContainer: { padding: 12, borderRadius: 10, marginBottom: 8 },
  submissionFooter: {
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 8,
  },

  // Form
  formHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  formBackButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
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
  row: { flexDirection: "row", gap: 12 },
  halfWidth: { flex: 1 },

  // Submit Info
  submitInfo: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    marginTop: 24,
    gap: 10,
  },
  submitInfoText: { flex: 1, lineHeight: 18 },

  // Section title (legacy)
  sectionTitle: { marginBottom: 8 },
  sectionDescription: { marginBottom: 20, lineHeight: 22 },

  // Image upload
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
    top: 8,
    right: 8,
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    borderRadius: 14,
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

