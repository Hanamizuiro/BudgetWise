import { SubmissionQueueStatus } from "@/components/features/offline/OfflineIndicator";
import { ThemedButton, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

interface FormActionsProps {
  onSubmit: () => void;
  isSaving: boolean;
}

export function FormActions({ onSubmit, isSaving }: FormActionsProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <>
      <View
        style={[
          styles.submitInfo,
          { backgroundColor: colors.primary + "10" },
        ]}
      >
        <Ionicons name="shield-checkmark" size={20} color={colors.primary} />
        <ThemedText
          variant="small"
          color="secondary"
          style={styles.submitInfoText}
        >
          Your submission will be reviewed by our admin team within 24-48
          hours.
        </ThemedText>
      </View>

      <SubmissionQueueStatus />

      <ThemedButton
        variant="primary"
        onPress={onSubmit}
        disabled={isSaving}
        loading={isSaving}
        style={styles.submitButton}
      >
        Submit for Approval
      </ThemedButton>
    </>
  );
}

const styles = StyleSheet.create({
  submitInfo: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    marginTop: 24,
    gap: 10,
  },
  submitInfoText: { flex: 1, lineHeight: 18 },
  submitButton: { marginTop: 16 },
});
