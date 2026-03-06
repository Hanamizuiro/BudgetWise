import { PageHeader } from "@/components/ui/PageHeader";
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
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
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
  canUnlinkEmail?: boolean;
  onClose: () => void;
  onSendCode: (email: string) => Promise<void>;
  onVerifyCode: (code: string) => Promise<void>;
  onUnlinkEmail: () => Promise<void>;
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
  canUnlinkEmail = false,
  onClose,
  onSendCode,
  onVerifyCode,
  onUnlinkEmail,
}: SchoolEmailVerificationModalProps) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const scrollViewRef = React.useRef<ScrollView>(null);
  const [keyboardHeight, setKeyboardHeight] = React.useState(0);
  const disabledButtonBg = theme.isDark ? colors.surfaceVariant : "#BDBDBD";
  const primaryButtonBg = colors.primary;
  const secondaryActionBg = colors.surface;
  const verificationCardBg = colors.surface;
  const verificationCardBorder = colors.border;
  const verificationAccentBg = `${colors.primary}14`;
  const verificationAccentBorder = `${colors.primary}26`;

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

  React.useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      return;
    }

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSubscription = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSubscription = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [visible]);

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
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={handleClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={[styles.modalRoot, { backgroundColor: colors.background }]}>
        <KeyboardAvoidingView
          style={styles.keyboardRoot}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <SafeAreaView
            style={[
              styles.modalContainer,
              { backgroundColor: colors.background },
            ]}
            edges={["top", "left", "right", "bottom"]}
          >
            <PageHeader
              title="Verify School Email"
              showBackButton={false}
              align="center"
              rightElement={
                <SimplePressable
                  onPress={handleClose}
                  disabled={isBusy}
                  style={styles.closeButton}
                >
                  <Ionicons name="close" size={28} color={colors.text} />
                </SimplePressable>
              }
            />

            <ScrollView
              ref={scrollViewRef}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              bounces={false}
              automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
              contentInset={{
                bottom: keyboardHeight > 0 ? keyboardHeight + 24 : 0,
              }}
              scrollIndicatorInsets={{
                bottom: keyboardHeight > 0 ? keyboardHeight : 0,
              }}
            >
              <View
                style={[
                  styles.infoBox,
                  {
                    backgroundColor: verificationCardBg,
                    borderColor: verificationCardBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.infoBadge,
                    {
                      backgroundColor: verificationAccentBg,
                      borderColor: verificationAccentBorder,
                    },
                  ]}
                >
                  <ThemedText
                    variant="small"
                    weight="semiBold"
                    style={[styles.infoBadgeText, { color: colors.primary }]}
                  >
                    Secure pickup access
                  </ThemedText>
                </View>

                <View
                  style={[
                    styles.infoIconShell,
                    { backgroundColor: verificationAccentBg },
                  ]}
                >
                  <Ionicons name="school-outline" size={28} color={colors.primary} />
                </View>

                <Text style={[styles.infoTitle, { color: colors.text }]}>
                  School Verification
                </Text>
                <ThemedText variant="small" color="secondary" style={styles.infoText}>
                  Link your BulSU email to unlock secure pickup ordering and
                  protected owner handoff.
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

              {Boolean(canUnlinkEmail && currentEmail) ? (
                <SimplePressable
                  style={[
                    styles.unlinkButton,
                    {
                      backgroundColor: colors.errorBackground,
                      borderColor: colors.error + "40",
                    },
                  ]}
                  onPress={onUnlinkEmail}
                  disabled={isBusy}
                >
                  <Ionicons
                    name="unlink-outline"
                    size={18}
                    color={colors.error}
                  />
                  <ThemedText
                    variant="body"
                    weight="semiBold"
                    style={{ color: colors.error }}
                  >
                    Unlink Email
                  </ThemedText>
                </SimplePressable>
              ) : null}

              <SimplePressable
                style={[
                  styles.primaryButton,
                  {
                    backgroundColor: isBusy
                      ? disabledButtonBg
                      : showCodeStep
                        ? secondaryActionBg
                        : primaryButtonBg,
                    borderWidth: showCodeStep ? 1 : 0,
                    borderColor: showCodeStep ? colors.border : "transparent",
                  },
                ]}
                onPress={handleEmailSubmit(submitEmail)}
                disabled={isBusy}
              >
                <Text
                  style={[
                    styles.buttonText,
                    {
                      color:
                        showCodeStep && !isBusy ? colors.text : colors.textInverse,
                    },
                  ]}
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
                          onFocus={() => {
                            requestAnimationFrame(() => {
                              scrollViewRef.current?.scrollToEnd({
                                animated: true,
                              });
                            });
                          }}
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
                      {
                        backgroundColor: isBusy
                          ? disabledButtonBg
                          : primaryButtonBg,
                      },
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
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  keyboardRoot: {
    flex: 1,
  },
  modalContainer: {
    flex: 1,
  },
  closeButton: {
    padding: 4,
  },
  modalContent: {
    padding: 20,
    paddingBottom: 28,
  },
  infoBox: {
    borderWidth: 1,
    padding: 20,
    borderRadius: 20,
    alignItems: "center",
    marginBottom: 24,
  },
  infoBadge: {
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 18,
  },
  infoBadgeText: {
    letterSpacing: 0.2,
  },
  infoIconShell: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  infoTitle: {
    marginBottom: 8,
    textAlign: "center",
    fontSize: 22,
    fontWeight: "700",
  },
  infoText: {
    textAlign: "center",
    lineHeight: 21,
    maxWidth: 300,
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
  unlinkButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  primaryButton: {
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  verifyButton: {
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  cancelButton: {
    height: 52,
    borderRadius: 16,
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
