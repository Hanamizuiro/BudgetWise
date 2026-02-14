import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedInput, ThemedText } from "@/components/ui/ThemedComponents";
import { InviteCodeFormData, inviteCodeSchema } from "@/lib/validations";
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

interface JoinStoreModalProps {
  visible: boolean;
  isJoining: boolean;
  onClose: () => void;
  onSubmit: (data: InviteCodeFormData) => Promise<void>;
}

export default function JoinStoreModal({
  visible,
  isJoining,
  onClose,
  onSubmit,
}: JoinStoreModalProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteCodeFormData>({
    resolver: zodResolver(inviteCodeSchema),
    defaultValues: { code: "" },
  });

  const handleClose = () => {
    if (!isJoining) {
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
              Join a Store
            </ThemedText>
            <SimplePressable onPress={handleClose} disabled={isJoining}>
              <Ionicons name="close" size={28} color={colors.text} />
            </SimplePressable>
          </View>

          <View style={styles.modalContent}>
            <View style={[styles.infoBox, { backgroundColor: colors.primary }]}>
              <Ionicons name="information-circle" size={32} color="#FFFFFF" />
              <Text style={[styles.infoTitle, { color: "#FFFFFF" }]}>
                Collaborate on a Store
              </Text>
              <ThemedText
                variant="small"
                color="inverse"
                style={styles.warningText}
              >
                Enter the 8-character invite code shared by the store owner to
                start collaborating.
              </ThemedText>
            </View>

            <View style={styles.inputGroup}>
              <ThemedText
                variant="body"
                weight="medium"
                style={styles.inputLabel}
              >
                Invite Code
              </ThemedText>
              <Controller
                control={control}
                name="code"
                render={({ field: { onChange, value } }) => (
                  <ThemedInput
                    value={value}
                    onChangeText={(text) =>
                      onChange(text.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                    }
                    placeholder="Enter 8-character code"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={8}
                    editable={!isJoining}
                    style={{
                      letterSpacing: 4,
                      textAlign: "center",
                      fontSize: 18,
                    }}
                    error={errors.code?.message}
                  />
                )}
              />
            </View>

            <SimplePressable
              style={[
                styles.joinButton,
                { backgroundColor: isJoining ? "#BDBDBD" : colors.primary },
              ]}
              onPress={handleSubmit(onSubmit)}
              disabled={isJoining}
            >
              <Text style={styles.buttonText}>
                {isJoining ? "Joining..." : "Join Store"}
              </Text>
            </SimplePressable>

            <SimplePressable
              style={[styles.cancelButton, { borderColor: colors.border }]}
              onPress={handleClose}
              disabled={isJoining}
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
  infoBox: {
    padding: 20,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 32,
  },
  infoTitle: {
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
  joinButton: {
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
