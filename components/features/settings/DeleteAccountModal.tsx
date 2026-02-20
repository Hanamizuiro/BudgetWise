import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedInput, ThemedText } from "@/components/ui/ThemedComponents";
import { DeleteAccountFormData, deleteAccountSchema } from "@/lib/validations";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import React from "react";
import { Controller, useForm } from "react-hook-form";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface DeleteAccountModalProps {
  visible: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onSubmit: (data: DeleteAccountFormData) => Promise<void>;
}

export default function DeleteAccountModal({
  visible,
  isDeleting,
  onClose,
  onSubmit,
}: DeleteAccountModalProps) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const warningColor = colors.error;
  const warningSoftBg = theme.isDark ? colors.error + "22" : "#FFEBEE";
  const deleteButtonBg = theme.isDark ? colors.error : "#D32F2F";
  const disabledDeleteBg = theme.isDark ? colors.surfaceVariant : "#BDBDBD";

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DeleteAccountFormData>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: "" },
  });

  const handleClose = () => {
    if (!isDeleting) {
      reset();
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <SafeAreaView
          style={[styles.modalContainer, { backgroundColor: colors.background }]}
        >
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <ThemedText variant="h3" weight="bold">
              Confirm Deletion
            </ThemedText>
            <SimplePressable onPress={handleClose} disabled={isDeleting}>
              <Ionicons name="close" size={28} color={colors.text} />
            </SimplePressable>
          </View>

          <View style={styles.modalContent}>
            <View style={[styles.warningBox, { backgroundColor: warningSoftBg }]}>
              <Ionicons name="warning" size={32} color={warningColor} />
              <Text style={[styles.warningTitle, { color: warningColor }]}>
                This action is permanent!
              </Text>
              <ThemedText
                variant="small"
                color="secondary"
                style={styles.warningText}
              >
                To confirm account deletion, please enter your password below.
              </ThemedText>
            </View>

            <View style={styles.inputGroup}>
              <ThemedText
                variant="body"
                weight="medium"
                style={styles.inputLabel}
              >
                Enter your password
              </ThemedText>
              <Controller
                control={control}
                name="password"
                render={({ field: { onChange, value } }) => (
                  <ThemedInput
                    value={value}
                    onChangeText={onChange}
                    placeholder="Password"
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!isDeleting}
                    error={errors.password?.message}
                  />
                )}
              />
            </View>

            <SimplePressable
              style={[
                styles.deleteButton,
                { backgroundColor: isDeleting ? disabledDeleteBg : deleteButtonBg },
              ]}
              onPress={handleSubmit(onSubmit)}
              disabled={isDeleting}
            >
              <Text style={[styles.buttonText, { color: colors.textInverse }]}>
                {isDeleting ? "Deleting Account..." : "Delete My Account"}
              </Text>
            </SimplePressable>

            <SimplePressable
              style={[styles.cancelButton, { borderColor: colors.border }]}
              onPress={handleClose}
              disabled={isDeleting}
            >
              <ThemedText variant="body" weight="medium" color="secondary">
                Cancel
              </ThemedText>
            </SimplePressable>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  warningBox: {
    padding: 20,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 32,
  },
  warningTitle: {
    marginTop: 12,
    marginBottom: 8,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
  },
  warningText: {
    textAlign: "center",
  },
  inputGroup: {
    marginBottom: 24,
  },
  inputLabel: {
    marginBottom: 8,
  },
  deleteButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  buttonText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "600",
  },
  cancelButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
});
