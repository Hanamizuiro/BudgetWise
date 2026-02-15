import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { SpotSubmission } from "@/services/spotSubmissionService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface SubmissionsListProps {
  submissions: SpotSubmission[];
  onSubmitNew: () => void;
}

export function SubmissionsList({
  submissions,
  onSubmitNew,
}: SubmissionsListProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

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

  // Check if the latest submission (first in list) is rejected
  const latestSubmission = submissions[0];
  const canResubmit = latestSubmission?.submission_status === "rejected";

  return (
    <>
      <ThemedText variant="h4" weight="bold" style={styles.listTitle}>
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
                    getStatusColor(submission.submission_status) + "20",
                },
              ]}
            >
              <Ionicons
                name={getStatusIcon(submission.submission_status) as keyof typeof Ionicons.glyphMap}
                size={16}
                color={getStatusColor(submission.submission_status)}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color: getStatusColor(submission.submission_status),
                  },
                ]}
              >
                {submission.submission_status
                  .replace("_", " ")
                  .toUpperCase()}
              </Text>
            </View>
          </View>
          {submission.admin_notes ? (
            <View
              style={[
                styles.notesContainer,
                { backgroundColor: colors.backgroundSecondary },
              ]}
            >
              <ThemedText variant="small" color="secondary">
                <ThemedText weight="semiBold">Admin Notes: </ThemedText>
                {submission.admin_notes}
              </ThemedText>
            </View>
          ) : null}
          {submission.rejection_reason ? (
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
          ) : null}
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

      {canResubmit ? (
        <SimplePressable
          style={[styles.resubmitButton, { backgroundColor: colors.primary }]}
          onPress={onSubmitNew}
        >
          <Ionicons
            name="add-circle-outline"
            size={20}
            color={colors.textInverse}
          />
          <Text style={[styles.resubmitButtonText, { color: colors.textInverse }]}>
            Submit New Application
          </Text>
        </SimplePressable>
      ) : (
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
            You can only submit one eatery. Thank you for contributing!
          </ThemedText>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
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
  infoCard: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    gap: 12,
    alignItems: "flex-start",
  },
  infoText: { flex: 1, lineHeight: 20 },
  resubmitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 12,
    marginTop: 8,
    gap: 8,
  },
  resubmitButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
