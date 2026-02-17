import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import {
  getMyLatestVisitFeedback,
  submitVisitFeedback,
} from "@/services/visitFeedbackService";
import { SpotType } from "@/types";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type Step = 1 | 2 | 3;

interface VisitedSurveyModalProps {
  visible: boolean;
  onClose: () => void;
  diningSpotId: string;
  spotName: string;
  spotType: SpotType;
  onSubmitted?: () => void;
}

const currentDateISO = new Date().toISOString().slice(0, 10);

function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return false;
  return date.toISOString().slice(0, 10) === value;
}

export default function VisitedSurveyModal({
  visible,
  onClose,
  diningSpotId,
  spotName,
  spotType,
  onSubmitted,
}: VisitedSurveyModalProps) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const visitedAccent = theme.colors.success || theme.colors.primary;
  const visitedSoftBackground =
    theme.colors.successBackground || `${visitedAccent}1F`;
  const visitedOnAccent = theme.isDark ? "#052E16" : "#FFFFFF";

  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);

  const [enjoyed, setEnjoyed] = useState<boolean | null>(null);
  const [visitDate, setVisitDate] = useState<string>(currentDateISO);
  const [overallRating, setOverallRating] = useState<number | null>(null);
  const [valueRating, setValueRating] = useState<number | null>(null);
  const [serviceRating, setServiceRating] = useState<number | null>(null);
  const [wouldRecommend, setWouldRecommend] = useState<boolean | null>(null);
  const [bestPart, setBestPart] = useState("");
  const [comment, setComment] = useState("");

  const isCampusService = spotType === "campus_service";

  useEffect(() => {
    const loadExisting = async () => {
      if (!visible || !user || !diningSpotId) return;
      setLoadingExisting(true);
      const existing = await getMyLatestVisitFeedback(user.id, diningSpotId);
      if (existing) {
        setEnjoyed(existing.enjoyed);
        setVisitDate(existing.visit_date);
        setOverallRating(existing.overall_rating);
        setValueRating(existing.value_rating);
        setServiceRating(existing.service_rating);
        setWouldRecommend(existing.would_recommend);
        setBestPart(existing.best_part || "");
        setComment(existing.comment || "");
      } else {
        setEnjoyed(null);
        setVisitDate(currentDateISO);
        setOverallRating(null);
        setValueRating(null);
        setServiceRating(null);
        setWouldRecommend(null);
        setBestPart("");
        setComment("");
      }
      setStep(1);
      setLoadingExisting(false);
    };
    loadExisting();
  }, [visible, user, diningSpotId]);

  const progressWidth = useMemo(() => {
    if (step === 1) return "33%";
    if (step === 2) return "67%";
    return "100%";
  }, [step]);

  const canProceedStep1 = enjoyed !== null && isValidISODate(visitDate);
  const canSubmit =
    overallRating !== null &&
    valueRating !== null &&
    serviceRating !== null &&
    wouldRecommend !== null;

  const handleSubmit = async () => {
    if (!user || !canSubmit || enjoyed === null) return;
    setSubmitting(true);
    const result = await submitVisitFeedback({
      userId: user.id,
      diningSpotId,
      spotType,
      enjoyed,
      visitDate,
      overallRating,
      valueRating,
      serviceRating,
      wouldRecommend,
      bestPart,
      comment,
    });
    setSubmitting(false);

    if (result.success) {
      haptics.success();
      setStep(3);
      onSubmitted?.();
    } else {
      haptics.error();
      logger.error("[VisitedSurveyModal] Submit failed:", result.error);
    }
  };

  const renderYesNo = (
    value: boolean | null,
    onChange: (v: boolean) => void,
  ) => (
    <View style={styles.choiceRow}>
      <SimplePressable
        style={[
          styles.choiceButton,
          { borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
          value === true && {
            borderColor: visitedAccent,
            backgroundColor: visitedSoftBackground,
          },
        ]}
        onPress={() => onChange(true)}
      >
        <Text style={[styles.choiceText, { color: theme.colors.text }]}>Yes</Text>
      </SimplePressable>
      <SimplePressable
        style={[
          styles.choiceButton,
          { borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
          value === false && {
            borderColor: visitedAccent,
            backgroundColor: visitedSoftBackground,
          },
        ]}
        onPress={() => onChange(false)}
      >
        <Text style={[styles.choiceText, { color: theme.colors.text }]}>No</Text>
      </SimplePressable>
    </View>
  );

  const renderRating = (
    title: string,
    value: number | null,
    onChange: (v: number) => void,
  ) => (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{title}</Text>
      <View style={styles.ratingRow}>
        {[1, 2, 3, 4, 5].map((r) => (
          <SimplePressable
            key={r}
            style={[
              styles.ratingButton,
              { borderColor: theme.colors.border, backgroundColor: theme.colors.background },
              value === r && {
                borderColor: visitedAccent,
                backgroundColor: visitedSoftBackground,
              },
            ]}
            onPress={() => onChange(r)}
          >
            <Text style={[styles.ratingText, { color: theme.colors.text }]}>{r}</Text>
          </SimplePressable>
        ))}
      </View>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <View style={styles.topRow}>
          <View style={[styles.progressTrack, { backgroundColor: theme.colors.border }]}>
            <View
              style={[
                styles.progressFill,
                { width: progressWidth, backgroundColor: visitedAccent },
              ]}
            />
          </View>
          <SimplePressable onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={26} color={theme.colors.text} />
          </SimplePressable>
        </View>

        {loadingExisting ? (
          <View style={styles.centered}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {step !== 3 && (
              <Text style={[styles.title, { color: theme.colors.text }]}>
                Share your visit at {spotName}
              </Text>
            )}

            {step === 1 && (
              <>
                <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                  <Text style={[styles.cardTitle, { color: theme.colors.text }]}>
                    Did you enjoy your experience?
                  </Text>
                  {renderYesNo(enjoyed, setEnjoyed)}
                </View>

                <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                  <Text style={[styles.cardTitle, { color: theme.colors.text }]}>Date of visit</Text>
                  <TextInput
                    value={visitDate}
                    onChangeText={setVisitDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={theme.colors.textSecondary}
                    keyboardType="numbers-and-punctuation"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: isValidISODate(visitDate)
                          ? theme.colors.border
                          : theme.colors.error,
                        color: theme.colors.text,
                      },
                    ]}
                  />
                  {!isValidISODate(visitDate) && (
                    <Text style={[styles.errorText, { color: theme.colors.error }]}>
                      Enter a valid date format: YYYY-MM-DD
                    </Text>
                  )}
                </View>

                <SimplePressable
                  style={[
                    styles.primaryButton,
                    {
                      backgroundColor: canProceedStep1
                        ? visitedAccent
                        : theme.colors.border,
                    },
                  ]}
                  disabled={!canProceedStep1}
                  onPress={() => setStep(2)}
                >
                  <Text style={[styles.primaryButtonText, { color: visitedOnAccent }]}>
                    Next
                  </Text>
                </SimplePressable>
              </>
            )}

            {step === 2 && (
              <>
                {renderRating(
                  isCampusService ? "Overall service quality" : "Overall food quality",
                  overallRating,
                  setOverallRating,
                )}
                {renderRating("Value for money", valueRating, setValueRating)}
                {renderRating("Staff / service", serviceRating, setServiceRating)}

                <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                  <Text style={[styles.cardTitle, { color: theme.colors.text }]}>
                    Would you recommend this place?
                  </Text>
                  {renderYesNo(wouldRecommend, setWouldRecommend)}
                </View>

                <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                  <Text style={[styles.cardTitle, { color: theme.colors.text }]}>Best part (optional)</Text>
                  <TextInput
                    value={bestPart}
                    onChangeText={setBestPart}
                    placeholder={isCampusService ? "Fast service, affordable..." : "Taste, price, ambiance..."}
                    placeholderTextColor={theme.colors.textSecondary}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.border,
                        color: theme.colors.text,
                      },
                    ]}
                  />
                </View>

                <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                  <Text style={[styles.cardTitle, { color: theme.colors.text }]}>Additional comment (optional)</Text>
                  <TextInput
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Anything else?"
                    placeholderTextColor={theme.colors.textSecondary}
                    multiline
                    numberOfLines={4}
                    style={[
                      styles.input,
                      styles.inputMultiline,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.border,
                        color: theme.colors.text,
                      },
                    ]}
                  />
                </View>

                <View style={styles.buttonRow}>
                  <SimplePressable
                    style={[styles.secondaryButton, { borderColor: visitedAccent }]}
                    onPress={() => setStep(1)}
                  >
                    <Text style={[styles.secondaryButtonText, { color: visitedAccent }]}>
                      Back
                    </Text>
                  </SimplePressable>
                  <SimplePressable
                    style={[
                      styles.primaryButton,
                      {
                        flex: 1,
                        backgroundColor: canSubmit
                          ? visitedAccent
                          : theme.colors.border,
                      },
                    ]}
                    disabled={!canSubmit || submitting}
                    onPress={handleSubmit}
                  >
                    {submitting ? (
                      <ActivityIndicator color={visitedOnAccent} />
                    ) : (
                      <Text style={[styles.primaryButtonText, { color: visitedOnAccent }]}>
                        Submit
                      </Text>
                    )}
                  </SimplePressable>
                </View>
              </>
            )}

            {step === 3 && (
              <View style={styles.doneWrap}>
                <Text style={[styles.doneTitle, { color: theme.colors.text }]}>All done!</Text>
                <Text style={[styles.doneSubtitle, { color: theme.colors.textSecondary }]}>
                  Thanks for sharing your feedback.
                </Text>
                <SimplePressable
                  style={[styles.primaryButton, { backgroundColor: visitedAccent }]}
                  onPress={onClose}
                >
                  <Text style={[styles.primaryButtonText, { color: visitedOnAccent }]}>
                    Close
                  </Text>
                </SimplePressable>
              </View>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topRow: { paddingTop: 18, paddingHorizontal: 16, flexDirection: "row", alignItems: "center" },
  progressTrack: { flex: 1, height: 4, borderRadius: 999, overflow: "hidden" },
  progressFill: { height: "100%" },
  closeBtn: { marginLeft: 12, padding: 6 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  content: { padding: 18, paddingBottom: 40 },
  title: { fontSize: 36, fontWeight: "700", marginBottom: 16, lineHeight: 44 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 14 },
  cardTitle: { fontSize: 23, fontWeight: "600", marginBottom: 12 },
  choiceRow: { flexDirection: "row", gap: 10 },
  choiceButton: { flex: 1, borderWidth: 1, borderRadius: 12, alignItems: "center", paddingVertical: 14 },
  choiceText: { fontSize: 18, fontWeight: "500" },
  ratingRow: { flexDirection: "row", gap: 8 },
  ratingButton: { width: 52, height: 52, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  ratingText: { fontSize: 22, fontWeight: "600" },
  input: { borderWidth: 1, borderRadius: 12, fontSize: 16, paddingHorizontal: 12, paddingVertical: 10 },
  errorText: { marginTop: 8, fontSize: 13, fontWeight: "500" },
  inputMultiline: { minHeight: 90, textAlignVertical: "top" },
  primaryButton: { height: 56, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 8 },
  primaryButtonText: { fontSize: 18, fontWeight: "700" },
  secondaryButton: { height: 56, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  secondaryButtonText: { fontSize: 16, fontWeight: "600" },
  buttonRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  doneWrap: { paddingTop: 32, minHeight: 420 },
  doneTitle: { fontSize: 52, fontWeight: "800", marginBottom: 10 },
  doneSubtitle: { fontSize: 24, lineHeight: 30, marginBottom: 24 },
});
