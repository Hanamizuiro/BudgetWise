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
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  SpotSubmissionFormData,
  spotSubmissionSchema,
} from "@/lib/validations";
import { type RealtimePayload } from "@/services/realtimeSync";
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
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Control, SubmitHandler, useForm } from "react-hook-form";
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
  const _router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();

  const [currentStep, setCurrentStep] = useState<Step>("check");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [owner, setOwner] = useState<RestaurantOwner | null>(null);
  const [submissions, setSubmissions] = useState<SpotSubmission[]>([]);
  const isRealtimeLoadInProgressRef = useRef(false);
  const hasPendingRealtimeLoadRef = useRef(false);

  // Registration form - simplified for students

  // Spot submission form with react-hook-form
  const {
    control: formControl,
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
      accepts_gcash: false,
    },
  });

  const control = formControl as unknown as Control<SpotSubmissionFormData>;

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

  const refreshFromRealtime = useCallback(async () => {
    if (isRealtimeLoadInProgressRef.current) {
      hasPendingRealtimeLoadRef.current = true;
      return;
    }

    do {
      hasPendingRealtimeLoadRef.current = false;
      isRealtimeLoadInProgressRef.current = true;
      await loadData();
      isRealtimeLoadInProgressRef.current = false;
    } while (hasPendingRealtimeLoadRef.current);
  }, [loadData]);

  const realtimeSubscriptions = useMemo(() => {
    if (!user?.id) {
      return [];
    }

    const subscriptions: { table: string; filter: string }[] = [
      { table: "restaurant_owners", filter: `user_id=eq.${user.id}` },
    ];

    if (owner?.id) {
      subscriptions.push({
        table: "restaurant_submissions",
        filter: `owner_id=eq.${owner.id}`,
      });
    }

    return subscriptions;
  }, [owner?.id, user?.id]);

  const shouldRefreshFromRealtime = useCallback(
    (payload: RealtimePayload) => {
      if (!user?.id) return false;

      if (payload.table === "restaurant_owners") {
        const row = (payload.new || payload.old) as {
          user_id?: string | null;
        } | null;
        return row?.user_id === user.id;
      }

      if (payload.table === "restaurant_submissions") {
        const row = (payload.new || payload.old) as {
          owner_id?: string | null;
        } | null;
        if (!row?.owner_id) return false;
        if (owner?.id) return row.owner_id === owner.id;
        return true;
      }

      return true;
    },
    [owner?.id, user?.id],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: realtimeSubscriptions.length > 0,
    debounceMs: 280,
    subscriptions: realtimeSubscriptions,
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      void refreshFromRealtime();
    },
  });

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadData();
  };

  const uploadImageToStorage = async (
    submissionId: string,
  ): Promise<string | null> => {
    if (!localImageUri) return null;

    const response = await fetch(localImageUri);
    const blob = await response.blob();
    const arrayBuffer = await new Response(blob).arrayBuffer();

    const fileExt =
      localImageUri.split(".").pop()?.toLowerCase() === "webp" ? "webp" : "jpg";
    const contentType = fileExt === "webp" ? "image/webp" : "image/jpeg";
    const fileName = `submissions/${submissionId}/${Date.now()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("restaurant-images")
      .upload(fileName, arrayBuffer, {
        contentType,
        upsert: true,
      });

    if (uploadError) {
      logger.error("[SubmitSpot] Upload error:", uploadError);
      throw new Error(uploadError.message || "Image upload failed");
    }

    const { data: urlData } = supabase.storage
      .from("restaurant-images")
      .getPublicUrl(fileName);

    if (!urlData?.publicUrl) {
      throw new Error("Failed to get uploaded image URL");
    }

    return urlData.publicUrl;
  };

  const _removeImage = () => {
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

  const handleSubmitSpot: SubmitHandler<SpotSubmissionFormData> = async (
    data,
  ) => {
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
        title: "Invalid Coordinates",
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
      try {
        imageUrl = await uploadImageToStorage(tempId);
      } catch (uploadError) {
        logger.error("[SubmitSpot] Image upload failed:", uploadError);
        setIsSaving(false);
        haptics.error();
        showAlert({
          title: "Image Upload Failed",
          message:
            "Could not upload your image. Please try again before submitting.",
          buttons: [{ text: "OK" }],
        });
        return;
      }
    }

    const submissionData = {
      owner_id: owner.id,
      name: data.name,
      description: data.description || null,
      address: data.address,
      latitude: lat,
      longitude: lng,
      food_category: data.foodCategory || null,
      phone: data.phone || null,
      website: data.website || null,
      foodpanda_url: null,
      hours: data.hours || null,
      image_url: imageUrl,
      logo_image: null,
      accepts_gcash: data.accepts_gcash || false,
      price_range: 1,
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

      <PageHeader title="Pop-up Stall Application" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
              progressBackgroundColor={colors.surface}
            />
          }
        >
          {currentStep === "register" && (
            <RegistrationWelcome
              onRegister={handleRegister}
              isSaving={isSaving}
            />
          )}

          {currentStep === "submissions" && (
            <>
              {submissions.length === 0 ? (
                <EmptySubmissionsState
                  onSubmitNew={() => setCurrentStep("form")}
                />
              ) : (
                <SubmissionsList
                  submissions={submissions}
                  onSubmitNew={() => setCurrentStep("form")}
                />
              )}
            </>
          )}

          {currentStep === "form" && (
            <View style={styles.formContainer}>
              <FormHeader onBack={() => setCurrentStep("submissions")} />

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
                  handleSubmit(handleSubmitSpot as any)();
                }}
                isSaving={isSaving}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContent: {
    flexGrow: 1,
    padding: 16,
  },
  formContainer: {
    flex: 1,
    gap: 16,
  },
  addButton: {
    position: "absolute",
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
});
