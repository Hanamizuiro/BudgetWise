import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedInput, ThemedText } from "@/components/ui/ThemedComponents";
import { SupportTicketFormData, supportTicketSchema } from "@/lib/validations";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import React from "react";
import { Controller, useForm } from "react-hook-form";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface HelpSupportModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: SupportTicketFormData) => Promise<void>;
}

export default function HelpSupportModal({
  visible,
  onClose,
  onSubmit,
}: HelpSupportModalProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SupportTicketFormData>({
    resolver: zodResolver(supportTicketSchema),
    defaultValues: { type: "question", subject: "", message: "" },
  });

  const supportType = watch("type");

  const handleClose = () => {
    reset();
    onClose();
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
              Help & Support
            </ThemedText>
            <SimplePressable onPress={handleClose}>
              <Ionicons name="close" size={28} color={colors.text} />
            </SimplePressable>
          </View>

          <ScrollView
            style={styles.modalContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.infoBox, { backgroundColor: colors.primary }]}>
              <Ionicons name="mail" size={32} color="#FFFFFF" />
              <Text style={[styles.infoTitle, { color: "#FFFFFF" }]}>
                Contact Us
              </Text>
              <ThemedText
                variant="small"
                color="inverse"
                style={styles.warningText}
              >
                Report a bug, send feedback, or ask a question.
              </ThemedText>
            </View>

            {/* Support Type Selection */}
            <View style={styles.inputGroup}>
              <ThemedText
                variant="body"
                weight="medium"
                style={styles.inputLabel}
              >
                What can we help you with?
              </ThemedText>
              <View style={styles.supportTypeContainer}>
                <SimplePressable
                  style={[
                    styles.supportTypeButton,
                    {
                      backgroundColor:
                        supportType === "bug" ? colors.error : colors.surface,
                      borderColor:
                        supportType === "bug" ? colors.error : colors.border,
                    },
                  ]}
                  onPress={() => setValue("type", "bug")}
                >
                  <Ionicons
                    name="bug"
                    size={20}
                    color={
                      supportType === "bug" ? colors.textInverse : colors.text
                    }
                  />
                  <Text
                    style={[
                      styles.supportTypeText,
                      {
                        color:
                          supportType === "bug"
                            ? colors.textInverse
                            : colors.text,
                      },
                    ]}
                  >
                    Bug
                  </Text>
                </SimplePressable>

                <SimplePressable
                  style={[
                    styles.supportTypeButton,
                    {
                      backgroundColor:
                        supportType === "feedback"
                          ? colors.primary
                          : colors.surface,
                      borderColor:
                        supportType === "feedback"
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                  onPress={() => setValue("type", "feedback")}
                >
                  <Ionicons
                    name="chatbubble"
                    size={20}
                    color={
                      supportType === "feedback"
                        ? colors.textInverse
                        : colors.text
                    }
                  />
                  <Text
                    style={[
                      styles.supportTypeText,
                      {
                        color:
                          supportType === "feedback"
                            ? colors.textInverse
                            : colors.text,
                      },
                    ]}
                  >
                    Feedback
                  </Text>
                </SimplePressable>

                <SimplePressable
                  style={[
                    styles.supportTypeButton,
                    {
                      backgroundColor:
                        supportType === "question"
                          ? colors.success
                          : colors.surface,
                      borderColor:
                        supportType === "question"
                          ? colors.success
                          : colors.border,
                    },
                  ]}
                  onPress={() => setValue("type", "question")}
                >
                  <Ionicons
                    name="help-circle"
                    size={20}
                    color={
                      supportType === "question"
                        ? colors.textInverse
                        : colors.text
                    }
                  />
                  <Text
                    style={[
                      styles.supportTypeText,
                      {
                        color:
                          supportType === "question"
                            ? colors.textInverse
                            : colors.text,
                      },
                    ]}
                  >
                    Question
                  </Text>
                </SimplePressable>
              </View>
            </View>

            {/* Subject */}
            <View style={styles.inputGroup}>
              <ThemedText
                variant="body"
                weight="medium"
                style={styles.inputLabel}
              >
                Subject (optional)
              </ThemedText>
              <Controller
                control={control}
                name="subject"
                render={({ field: { onChange, value } }) => (
                  <ThemedInput
                    value={value}
                    onChangeText={onChange}
                    placeholder="Brief description of your issue"
                    autoCapitalize="sentences"
                    autoCorrect={true}
                    error={errors.subject?.message}
                  />
                )}
              />
            </View>

            {/* Message */}
            <View style={styles.inputGroup}>
              <ThemedText
                variant="body"
                weight="medium"
                style={styles.inputLabel}
              >
                Message *
              </ThemedText>
              <Controller
                control={control}
                name="message"
                render={({ field: { onChange, value } }) => (
                  <ThemedInput
                    value={value}
                    onChangeText={onChange}
                    placeholder={
                      supportType === "bug"
                        ? "Please describe the bug and steps to reproduce it..."
                        : supportType === "feedback"
                          ? "Share your thoughts or suggestions..."
                          : "What would you like to know?"
                    }
                    multiline
                    numberOfLines={5}
                    style={{ minHeight: 120, textAlignVertical: "top" }}
                    error={errors.message?.message}
                  />
                )}
              />
            </View>

            <SimplePressable
              style={[styles.sendButton, { backgroundColor: colors.primary }]}
              onPress={handleSubmit(onSubmit)}
            >
              <Ionicons
                name="send"
                size={18}
                color={colors.textInverse}
                style={{ marginRight: 8 }}
              />
              <Text style={styles.buttonText}>Send</Text>
            </SimplePressable>

            <SimplePressable
              style={[
                styles.cancelButton,
                { borderColor: colors.border, marginBottom: 40 },
              ]}
              onPress={handleClose}
            >
              <ThemedText variant="body" weight="medium" color="secondary">
                Cancel
              </ThemedText>
            </SimplePressable>
          </ScrollView>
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
  supportTypeContainer: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  supportTypeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  supportTypeText: {
    fontSize: 13,
    fontWeight: "500",
  },
  sendButton: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    flexDirection: "row",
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
