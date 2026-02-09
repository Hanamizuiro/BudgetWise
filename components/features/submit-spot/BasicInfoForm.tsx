import { ThemedInput, ThemedText } from "@/components/ui/ThemedComponents";
import { SpotSubmissionFormData } from "@/lib/validations";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Control, Controller, FieldErrors } from "react-hook-form";
import { StyleSheet, View } from "react-native";

interface BasicInfoFormProps {
  control: Control<SpotSubmissionFormData>;
  errors: FieldErrors<SpotSubmissionFormData>;
  isSaving: boolean;
}

export function BasicInfoForm({
  control,
  errors,
  isSaving,
}: BasicInfoFormProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <View style={styles.formSection}>
      <View style={styles.sectionHeader}>
        <View
          style={[
            styles.sectionIcon,
            { backgroundColor: colors.successBackground },
          ]}
        >
          <Ionicons name="storefront" size={18} color={colors.success} />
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
            label="Food Category *"
            placeholder="e.g., Filipino, Chinese, Japanese, Street Food"
            value={value}
            onChangeText={onChange}
            editable={!isSaving}
            error={errors.foodCategory?.message}
          />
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
});
