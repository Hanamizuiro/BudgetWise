import { ThemedButton, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

interface RegistrationWelcomeProps {
  onRegister: () => void;
  isSaving: boolean;
}

export function RegistrationWelcome({
  onRegister,
  isSaving,
}: RegistrationWelcomeProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View
        style={[
          styles.heroSection,
          { backgroundColor: colors.primary + "10" },
        ]}
      >
        <View
          style={[styles.iconCircle, { backgroundColor: colors.primary }]}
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
        onPress={onRegister}
        disabled={isSaving}
        loading={isSaving}
        style={styles.submitButton}
      >
        Get Started
      </ThemedButton>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 24, marginBottom: 20 },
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
});
