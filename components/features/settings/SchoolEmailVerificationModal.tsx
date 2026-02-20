import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedInput, ThemedText } from "@/components/ui/ThemedComponents";
import {
  schoolEmailSchema,
  schoolVerificationCodeSchema,
} from "@/lib/validations";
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

interface SchoolEmailVerificationModalProps {
  visible: boolean;
  currentEmail?: string | null;
  isBusy: boolean;
  canEditEmail: boolean;
  showCodeStep: boolean;
  onClose: () => void;
  onSendCode: (email: string) => Promise<void>;
  onVerifyCode: (code: string) => Promise<void>;
}

type SchoolEmailFormData = {
  schoolEmail: string;
};

type VerificationCodeFormData = {
  code: string;
};

export default function SchoolEmailVerificationModal({
  visible,
  currentEmail,
  isBusy,
  canEditEmail,
  showCodeStep,
  onClose,
  onSendCode,
  onVerifyCode,
}: SchoolEmailVerificationModalProps) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const disabledButtonBg = theme.isDark ? colors.surfaceVariant : "#BDBDBD";
  const verifyButtonBg = theme.isDark ? colors.primaryDark : "#2E7D32";

  const {
    control: emailControl,
    handleSubmit: handleEmailSubmit,
    reset: resetEmailForm,
    formState: { errors: emailErrors },
  } = useForm<SchoolEmailFormData>({
    resolver: zodResolver(schoolEmailSchema),
    defaultValues: { schoolEmail: currentEmail || "" },
  });

  const {
    control: codeControl,
    handleSubmit: handleCodeSubmit,
    reset: resetCodeForm,
    formState: { errors: codeErrors },
  } = useForm<VerificationCodeFormData>({
    resolver: zodResolver(schoolVerificationCodeSchema),
    defaultValues: { code: "" },
  });

  React.useEffect(() => {
    if (visible) {
      resetEmailForm({ schoolEmail: currentEmail || "" });
      resetCodeForm({ code: "" });
    }
  }, [currentEmail, visible, resetCodeForm, resetEmailForm]);

  const handleClose = () => {
    if (!isBusy) onClose();
  };

  const submitEmail = async (data: SchoolEmailFormData) => {
    await onSendCode(data.schoolEmail);
  };

  const submitCode = async (data: VerificationCodeFormData) => {
    await onVerifyCode(data.code);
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
          style={[
            styles.modalContainer,
            { backgroundColor: colors.background },
          ]}
        >
          <View
            style={[styles.modalHeader, { borderBottomColor: colors.border }]}
          >
            <ThemedText variant="h3" weight="bold">
              Verify School Email
            </ThemedText>
            <SimplePressable onPress={handleClose} disabled={isBusy}>
              <Ionicons name="close" size={28} color={colors.text} />
            </SimplePressable>
          </View>

          <View style={styles.modalContent}>
            <View style={[styles.infoBox, { backgroundColor: colors.primary }]}>
              <Ionicons
                name="school-outline"
                size={30}
                color={colors.textInverse}
              />
              <Text
                style={[styles.infoTitle, { color: colors.textInverse }]}
              >
                BulSU Verification Required
              </Text>
              <ThemedText
                variant="small"
                color="inverse"
                style={styles.infoText}
              >
                Use your @ms.bulsu.edu.ph email to unlock secure pickup
                ordering.
              </ThemedText>
            </View>

            {Boolean(canEditEmail) && (
              <View style={styles.inputGroup}>
                <ThemedText
                  variant="body"
                  weight="medium"
                  style={styles.inputLabel}
                >
                  School Email
                </ThemedText>
                <Controller
                  control={emailControl}
                  name="schoolEmail"
                  render={({ field: { onChange, value } }) => (
                    <ThemedInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="id@ms.bulsu.edu.ph"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      editable={!isBusy}
                      error={emailErrors.schoolEmail?.message}
                    />
                  )}
                />
              </View>
            )}

            {!canEditEmail ? (
              <View style={styles.lockedEmailContainer}>
                <ThemedText variant="small" color="secondary">
                  Linked school email
                </ThemedText>
                <ThemedText variant="body" weight="semiBold">
                  {currentEmail ?? "Not linked"}
                </ThemedText>
              </View>
            ) : null}

            <SimplePressable
              style={[
                styles.primaryButton,
                { backgroundColor: isBusy ? disabledButtonBg : colors.primary },
              ]}
              onPress={handleEmailSubmit(submitEmail)}
              disabled={isBusy}
            >
              <Text
                style={[styles.buttonText, { color: colors.textInverse }]}
              >
                {isBusy
                  ? "Sending..."
                  : showCodeStep
                    ? "Resend Code"
                    : "Send Code"}
              </Text>
            </SimplePressable>

            {Boolean(showCodeStep) ? (
              <>
                <View style={styles.inputGroup}>
                  <ThemedText
                    variant="body"
                    weight="medium"
                    style={styles.inputLabel}
                  >
                    Verification Code
                  </ThemedText>
                  <Controller
                    control={codeControl}
                    name="code"
                    render={({ field: { onChange, value } }) => (
                      <ThemedInput
                        value={value}
                        onChangeText={(text) =>
                          onChange(text.replace(/[^0-9]/g, "").slice(0, 6))
                        }
                        placeholder="Enter 6-digit code"
                        keyboardType="numeric"
                        editable={!isBusy}
                        maxLength={6}
                        style={{
                          letterSpacing: 4,
                          textAlign: "center",
                          fontSize: 18,
                        }}
                        error={codeErrors.code?.message}
                      />
                    )}
                  />
                </View>

                <SimplePressable
                  style={[
                    styles.verifyButton,
                    { backgroundColor: isBusy ? disabledButtonBg : verifyButtonBg },
                  ]}
                  onPress={handleCodeSubmit(submitCode)}
                  disabled={isBusy}
                >
                  <Text
                    style={[styles.buttonText, { color: colors.textInverse }]}
                  >
                    {isBusy ? "Verifying..." : "Verify Code"}
                  </Text>
                </SimplePressable>
              </>
            ) : null}

            <SimplePressable
              style={[styles.cancelButton, { borderColor: colors.border }]}
              onPress={handleClose}
              disabled={isBusy}
            >
              <ThemedText variant="body" weight="medium" color="secondary">
                Close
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
    marginBottom: 24,
  },
  infoTitle: {
    marginTop: 10,
    marginBottom: 8,
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  infoText: {
    textAlign: "center",
  },
  inputGroup: {
    marginBottom: 8,
  },
  inputLabel: {
    marginBottom: 8,
  },
  lockedEmailContainer: {
    marginBottom: 20,
    gap: 4,
  },
  primaryButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  verifyButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  cancelButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    marginTop: 4,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
