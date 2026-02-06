import { LocationPickerButton } from "@/components/features/submission/LocationPickerButton";
import { ThemedInput, ThemedText } from "@/components/ui/ThemedComponents";
import { SpotSubmissionFormData } from "@/lib/validations";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  Control,
  Controller,
  FieldErrors,
  UseFormSetValue,
  UseFormWatch,
} from "react-hook-form";
import { StyleSheet, View } from "react-native";

interface LocationFormProps {
  control: Control<SpotSubmissionFormData>;
  errors: FieldErrors<SpotSubmissionFormData>;
  isSaving: boolean;
  setValue: UseFormSetValue<SpotSubmissionFormData>;
  watch: UseFormWatch<SpotSubmissionFormData>;
}

export function LocationForm({
  control,
  errors,
  isSaving,
  setValue,
  watch,
}: LocationFormProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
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
  row: { flexDirection: "row", gap: 12 },
  halfWidth: { flex: 1 },
});
