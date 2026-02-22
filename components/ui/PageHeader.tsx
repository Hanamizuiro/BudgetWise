import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { buttonA11yProps } from "@/utils/accessibility";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  showBackButton?: boolean;
  onBackPress?: () => void;
  rightElement?: React.ReactNode;
  containerStyle?: ViewStyle;
  align?: "left" | "center";
}

/**
 * Standardized Page Header Component
 * Enforces consistent padding and typography across all main screens.
 * Replaces ad-hoc header implementations in Settings, Admin, and Detail screens.
 */
export function PageHeader({
  title,
  subtitle,
  showBackButton = true,
  onBackPress,
  rightElement,
  containerStyle,
  align = "left",
}: PageHeaderProps) {
  const { theme } = useTheme();
  const router = useRouter();
  const colors = theme.colors;
  const isCentered = align === "center";

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
        },
        containerStyle,
      ]}
      accessibilityElementsHidden={false}
      importantForAccessibility="yes"
    >
      <View style={styles.leftContainer}>
        {showBackButton ? (
          <SimplePressable
            onPress={() => {
              if (onBackPress) {
                onBackPress();
                return;
              }
              router.back();
            }}
            style={styles.backButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            {...buttonA11yProps("Go back", "Navigates to the previous screen")}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </SimplePressable>
        ) : null}
      </View>

      <View
        style={[
          styles.headerContent,
          isCentered ? styles.headerContentCentered : null,
        ]}
      >
        <ThemedText
          variant="h3"
          weight="bold"
          style={[styles.headerTitle, isCentered ? styles.headerTitleCentered : null]}
          numberOfLines={1}
        >
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText
            variant="caption"
            style={[
              styles.headerSubtitle,
              isCentered ? styles.headerSubtitleCentered : null,
            ]}
            color="secondary"
            numberOfLines={1}
          >
            {subtitle}
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.rightContainer}>
        {rightElement ? rightElement : <View style={{ width: 24 }} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24, // Standardized 24px padding
    paddingVertical: 20, // Standardized 20px padding
    borderBottomWidth: 1,
  },
  leftContainer: {
    width: 40,
    alignItems: "flex-start",
  },
  backButton: {
    padding: 4,
  },
  headerContent: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 2,
  },
  headerContentCentered: {
    alignItems: "center",
  },
  headerTitle: {
    width: "100%",
    textAlign: "left",
  },
  headerTitleCentered: {
    textAlign: "center",
  },
  headerSubtitle: {
    width: "100%",
  },
  headerSubtitleCentered: {
    textAlign: "center",
  },
  rightContainer: {
    width: 40,
    alignItems: "flex-end",
  },
});

export default PageHeader;
