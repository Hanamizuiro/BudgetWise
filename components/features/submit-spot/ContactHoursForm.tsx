import { ThemedInput, ThemedText } from "@/components/ui/ThemedComponents";
import { SpotSubmissionFormData } from "@/lib/validations";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Control, Controller, FieldErrors } from "react-hook-form";
import { StyleSheet, Switch, View } from "react-native";

interface ContactHoursFormProps {
  control: Control<SpotSubmissionFormData>;
  errors: FieldErrors<SpotSubmissionFormData>;
  isSaving: boolean;
}

export function ContactHoursForm({
  control,
  errors,
  isSaving,
}: ContactHoursFormProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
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

      <Controller
        control={control}
        name="accepts_gcash"
        render={({ field: { onChange, value } }) => (
          <View style={styles.toggleRow}>
            <View>
              <ThemedText variant="body" weight="bold">
                Accepts GCash
              </ThemedText>
              <ThemedText
                variant="caption"
                style={{ marginTop: 4, color: colors.textSecondary }}
              >
                Show GCash payment badge
              </ThemedText>
            </View>
            <Switch
              value={value || false}
              onValueChange={onChange}
              disabled={isSaving}
              trackColor={{
                false: colors.border,
                true: colors.primary,
              }}
            />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
});
