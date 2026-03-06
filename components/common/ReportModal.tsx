/**
 * Report Modal Component
 *
 * Modal for users to report inappropriate content (reviews, restaurants, etc.)
 * Industry Standard: Instagram, Twitter, Google Maps report flow
 *
 * Features:
 * - Category selection
 * - Optional description
 * - Rate limiting feedback
 * - Success/error states
 */

import {
  getReportCategoriesForType,
  REPORT_CATEGORIES,
  ReportCategory,
  ReportTargetType,
  submitReport,
} from "@/services/reportService";
import { buttonA11yProps, textInputA11yProps } from "@/utils/accessibility";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetName?: string;
  metadata?: Record<string, unknown>;
  allowedCategories?: ReportCategory[];
  titleOverride?: string;
  promptOverride?: string;
  submitButtonLabel?: string;
  successTitle?: string;
  successMessage?: string;
  onSubmitted?: () => void;
}

type ModalState = "select" | "submitting" | "success" | "error";

/**
 * Report Modal Component
 *
 * @example
 * ```tsx
 * <ReportModal
 *   visible={showReportModal}
 *   onClose={() => setShowReportModal(false)}
 *   targetType="review"
 *   targetId={review.id}
 *   targetName="Review by John"
 * />
 * ```
 */
export const ReportModal: React.FC<ReportModalProps> = ({
  visible,
  onClose,
  targetType,
  targetId,
  targetName,
  metadata,
  allowedCategories,
  titleOverride,
  promptOverride,
  submitButtonLabel,
  successTitle,
  successMessage,
  onSubmitted,
}) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [selectedCategory, setSelectedCategory] =
    useState<ReportCategory | null>(null);
  const [description, setDescription] = useState("");
  const [modalState, setModalState] = useState<ModalState>("select");
  const [errorMessage, setErrorMessage] = useState("");

  const categories =
    allowedCategories && allowedCategories.length > 0
      ? allowedCategories
      : getReportCategoriesForType(targetType);

  const handleCategorySelect = async (category: ReportCategory) => {
    await haptics.light();
    setSelectedCategory(category);
  };

  const handleSubmit = async () => {
    if (!selectedCategory) return;

    await haptics.medium();
    setModalState("submitting");

    const result = await submitReport(
      targetType,
      targetId,
      selectedCategory,
      description,
      { metadata },
    );

    if (result.success) {
      await haptics.success();
      onSubmitted?.();
      setModalState("success");
    } else {
      await haptics.error();
      setErrorMessage(result.error || "Failed to submit report");
      setModalState("error");
    }
  };

  const handleClose = () => {
    // Reset state
    setSelectedCategory(null);
    setDescription("");
    setModalState("select");
    setErrorMessage("");
    onClose();
  };

  const getTargetTypeLabel = () => {
    switch (targetType) {
      case "review":
        return "Review";
      case "restaurant":
        return "Restaurant";
      case "user":
        return "User";
      case "menu_item":
        return "Menu Item";
      default:
        return "Content";
    }
  };

  const renderSelectState = () => (
    <>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <SimplePressable onPress={handleClose} style={styles.closeButton}>
          <Ionicons name="close" size={24} color={theme.colors.text} />
        </SimplePressable>
        <Text style={[styles.title, { color: theme.colors.text }]}>
          {titleOverride || `Report ${getTargetTypeLabel()}`}
        </Text>
        <View style={styles.closeButton} />
      </View>

      {targetName && (
        <Text
          style={[styles.targetName, { color: theme.colors.textSecondary }]}
        >
          {targetName}
        </Text>
      )}

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
          {promptOverride || "Why are you reporting this?"}
        </Text>

        {categories.map((category) => {
          const config = REPORT_CATEGORIES[category];
          const isSelected = selectedCategory === category;

          return (
            <SimplePressable
              key={category}
              style={[
                styles.categoryOption,
                {
                  backgroundColor: isSelected
                    ? theme.colors.primary
                    : theme.colors.surface,
                  borderColor: isSelected
                    ? theme.colors.primary
                    : theme.colors.border,
                },
              ]}
              onPress={() => handleCategorySelect(category)}
              {...buttonA11yProps(config.label, config.description)}
            >
              <View style={styles.categoryContent}>
                <Text
                  style={[
                    styles.categoryLabel,
                    { color: isSelected ? "#FFFFFF" : theme.colors.text },
                  ]}
                >
                  {config.label}
                </Text>
                <Text
                  style={[
                    styles.categoryDescription,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {config.description}
                </Text>
              </View>
              {isSelected && (
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={theme.colors.primary}
                />
              )}
            </SimplePressable>
          );
        })}

        {selectedCategory && (
          <View style={styles.descriptionSection}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Additional details (optional)
            </Text>
            <TextInput
              style={[
                styles.descriptionInput,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                },
              ]}
              placeholder="Provide more context about this report..."
              placeholderTextColor={theme.colors.textSecondary}
              multiline
              numberOfLines={4}
              maxLength={500}
              value={description}
              onChangeText={setDescription}
              {...textInputA11yProps(
                "Additional report details",
                "Optional context to help moderators review this report",
              )}
            />
            <Text
              style={[styles.charCount, { color: theme.colors.textSecondary }]}
            >
              {description.length}/500
            </Text>
          </View>
        )}
      </ScrollView>

      {selectedCategory && (
        <View style={[styles.footer, { borderTopColor: theme.colors.border }]}>
          <SimplePressable
            style={[
              styles.submitButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handleSubmit}
            {...buttonA11yProps(
              "Submit report",
              "Sends this report for moderation review",
            )}
          >
            <Text style={styles.submitButtonText}>
              {submitButtonLabel || "Submit Report"}
            </Text>
          </SimplePressable>
        </View>
      )}
    </>
  );

  const renderSubmittingState = () => (
    <View style={styles.centerContent}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
      <Text style={[styles.stateText, { color: theme.colors.text }]}>
        Submitting report...
      </Text>
    </View>
  );

  const renderSuccessState = () => (
    <View style={styles.centerContent}>
      <View style={[styles.iconCircle, { backgroundColor: "#4CAF50" }]}>
        <Ionicons name="checkmark" size={48} color="#FFFFFF" />
      </View>
      <Text style={[styles.stateTitle, { color: theme.colors.text }]}>
        {successTitle || "Report Submitted"}
      </Text>
      <Text style={[styles.stateText, { color: theme.colors.textSecondary }]}>
        {successMessage ||
          "Thank you for helping keep our community safe. Our team will review this report."}
      </Text>
      <SimplePressable
        style={[styles.doneButton, { backgroundColor: theme.colors.primary }]}
        onPress={handleClose}
        {...buttonA11yProps("Done", "Close report dialog")}
      >
        <Text style={styles.doneButtonText}>Done</Text>
      </SimplePressable>
    </View>
  );

  const renderErrorState = () => (
    <View style={styles.centerContent}>
      <View style={[styles.iconCircle, { backgroundColor: "#F44336" }]}>
        <Ionicons name="close" size={48} color="#FFFFFF" />
      </View>
      <Text style={[styles.stateTitle, { color: theme.colors.text }]}>
        Unable to Submit
      </Text>
      <Text style={[styles.stateText, { color: theme.colors.textSecondary }]}>
        {errorMessage}
      </Text>
      <View style={styles.errorButtons}>
        <SimplePressable
          style={[styles.retryButton, { borderColor: theme.colors.primary }]}
          onPress={() => setModalState("select")}
          {...buttonA11yProps("Try again", "Return to report options")}
        >
          <Text
            style={[styles.retryButtonText, { color: theme.colors.primary }]}
          >
            Try Again
          </Text>
        </SimplePressable>
        <SimplePressable
          style={[styles.doneButton, { backgroundColor: theme.colors.primary }]}
          onPress={handleClose}
          {...buttonA11yProps("Close", "Dismiss report dialog")}
        >
          <Text style={styles.doneButtonText}>Close</Text>
        </SimplePressable>
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
      accessibilityViewIsModal
    >
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        importantForAccessibility="yes"
      >
        {modalState === "select" && renderSelectState()}
        {modalState === "submitting" && renderSubmittingState()}
        {modalState === "success" && renderSuccessState()}
        {modalState === "error" && renderErrorState()}
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
  },
  targetName: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 12,
    marginTop: 8,
  },
  categoryOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  categoryContent: {
    flex: 1,
    marginRight: 12,
  },
  categoryLabel: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 4,
  },
  categoryDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  descriptionSection: {
    marginTop: 16,
  },
  descriptionInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    minHeight: 100,
    textAlignVertical: "top",
    fontSize: 15,
  },
  charCount: {
    fontSize: 12,
    textAlign: "right",
    marginTop: 4,
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
  },
  submitButton: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },

  // Center content states
  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  stateTitle: {
    fontSize: 22,
    fontWeight: "700",
    marginBottom: 12,
  },
  stateText: {
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  doneButton: {
    paddingHorizontal: 48,
    paddingVertical: 14,
    borderRadius: 24,
  },
  doneButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  errorButtons: {
    flexDirection: "row",
    gap: 12,
  },
  retryButton: {
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 24,
    borderWidth: 2,
  },
  retryButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});

export default ReportModal;
