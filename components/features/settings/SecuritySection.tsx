import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  ThemedCard,
  ThemedSwitch,
  ThemedText,
} from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface SecuritySectionProps {
  onChangePassword: () => void;
  schoolVerificationStatus:
    | "verified_linked"
    | "verified_auth"
    | "pending"
    | "not_linked";
  onSchoolEmailPress: () => void;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  biometricBusy?: boolean;
  biometricName: string;
  onBiometricToggle: (value: boolean) => void;
}

export default function SecuritySection({
  onChangePassword,
  schoolVerificationStatus,
  onSchoolEmailPress,
  biometricAvailable,
  biometricEnabled,
  biometricBusy = false,
  biometricName,
  onBiometricToggle,
}: SecuritySectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const statusConfig = {
    verified_linked: {
      label: "Verified",
      color: colors.success,
      bg: colors.successBackground,
    },
    verified_auth: {
      label: "Account Email",
      color: colors.info,
      bg: colors.infoBackground,
    },
    pending: {
      label: "Pending",
      color: colors.warning,
      bg: colors.warningBackground,
    },
    not_linked: {
      label: "Not Linked",
      color: colors.textSecondary,
      bg: colors.backgroundSecondary,
    },
  } as const;
  const status = statusConfig[schoolVerificationStatus];

  return (
    <Animated.View
      entering={FadeInDown.delay(200).springify()}
      style={styles.section}
    >
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        SECURITY
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        <SimplePressable style={styles.settingRow} onPress={onChangePassword}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.warningBackground },
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={colors.warning}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Change Password
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Update your account password
              </ThemedText>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <SimplePressable style={styles.settingRow} onPress={onSchoolEmailPress}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.infoBackground },
              ]}
            >
              <Ionicons name="school-outline" size={20} color={colors.info} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                School Email Verification
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Required for secure pickup ordering
              </ThemedText>
            </View>
          </View>
          <View style={styles.statusAndChevron}>
            <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
              <ThemedText
                variant="small"
                weight="semiBold"
                style={{ color: status.color }}
              >
                {status.label}
              </ThemedText>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={colors.textSecondary}
            />
          </View>
        </SimplePressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.successBackground },
              ]}
            >
              <Ionicons
                name={
                  biometricName.includes("Face")
                    ? "scan-outline"
                    : "finger-print-outline"
                }
                size={20}
                color={colors.success}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Biometric Login
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                {biometricAvailable
                  ? `Use ${biometricName} to unlock saved sign-in`
                  : "Biometrics are not available on this device yet"}
              </ThemedText>
            </View>
          </View>
          <ThemedSwitch
            value={biometricEnabled}
            onValueChange={onBiometricToggle}
            disabled={biometricBusy || !biometricAvailable}
          />
        </View>
      </ThemedCard>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 16,
    overflow: "hidden",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  settingContent: {
    marginLeft: 12,
    flex: 1,
  },
  divider: {
    height: 1,
    marginHorizontal: 16,
  },
  statusAndChevron: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
