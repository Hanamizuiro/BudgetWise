import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface EmptySubmissionsStateProps {
  onSubmitNew: () => void;
}

export function EmptySubmissionsState({
  onSubmitNew,
}: EmptySubmissionsStateProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <>
      <SimplePressable
        style={[
          styles.newSpotButton,
          { backgroundColor: colors.primary },
        ]}
        onPress={onSubmitNew}
      >
        <View style={styles.newSpotButtonIcon}>
          <Ionicons
            name="add"
            size={28}
            color={colors.textInverse}
          />
        </View>
        <View style={styles.newSpotButtonContent}>
          <Text
            style={[
              styles.newSpotButtonText,
              { color: colors.textInverse },
            ]}
          >
            Submit Your Eatery
          </Text>
          <Text style={styles.newSpotButtonSubtext}>
            Add your store to the app
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={24}
          color={colors.textInverse}
        />
      </SimplePressable>

      <View
        style={[styles.stepsCard, { backgroundColor: colors.surface }]}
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
            <Text
              style={[
                styles.stepNumberText,
                { color: colors.textInverse },
              ]}
            >
              1
            </Text>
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
            <Text
              style={[
                styles.stepNumberText,
                { color: colors.textInverse },
              ]}
            >
              2
            </Text>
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
            <Text
              style={[
                styles.stepNumberText,
                { color: colors.textInverse },
              ]}
            >
              3
            </Text>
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
        style={[styles.emptyCard, { backgroundColor: colors.surface }]}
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
          Click the button above to submit your eatery and start reaching
          students!
        </ThemedText>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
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
  newSpotButtonText: { color: "transparent", fontSize: 17, fontWeight: "700" },
  newSpotButtonSubtext: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 13,
    marginTop: 2,
  },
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
  stepNumberText: { color: "transparent", fontSize: 14, fontWeight: "700" },
  stepContent: { flex: 1, paddingTop: 2 },
  stepDivider: {
    width: 2,
    height: 20,
    marginLeft: 13,
    marginVertical: 4,
  },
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
});
