import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

interface FormHeaderProps {
  onBack: () => void;
}

export function FormHeader({ onBack }: FormHeaderProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <View
      style={[styles.formHeader, { borderBottomColor: colors.border }]}
    >
      <SimplePressable onPress={onBack} style={styles.formBackButton}>
        <Ionicons name="arrow-back" size={24} color={colors.text} />
      </SimplePressable>
      <ThemedText variant="h4" weight="bold">
        New Eatery
      </ThemedText>
      <View style={{ width: 40 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  formHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  formBackButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
});
