/**
 * ScreenLayout Component
 * A reusable screen wrapper with consistent padding, safe areas, and theme support
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import {
    KeyboardAvoidingView,
    Platform,
    RefreshControl,
    ScrollView,
    StyleProp,
    View,
    ViewStyle,
} from "react-native";
import { Edge, SafeAreaView } from "react-native-safe-area-context";

interface ScreenLayoutProps {
  children: React.ReactNode;
  /** Whether content should be scrollable */
  scrollable?: boolean;
  /** Container style */
  style?: StyleProp<ViewStyle>;
  /** Content container style (for ScrollView) */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Safe area edges to respect */
  edges?: Edge[];
  /** Enable pull-to-refresh */
  refreshing?: boolean;
  /** Pull-to-refresh callback */
  onRefresh?: () => void;
  /** Enable keyboard avoiding behavior */
  keyboardAvoiding?: boolean;
  /** Remove horizontal padding */
  noPadding?: boolean;
  /** Center content vertically */
  centered?: boolean;
}

export function ScreenLayout({
  children,
  scrollable = false,
  style,
  contentContainerStyle,
  edges = ["top"],
  refreshing,
  onRefresh,
  keyboardAvoiding = false,
  noPadding = false,
  centered = false,
}: ScreenLayoutProps) {
  const { theme } = useTheme();

  const baseStyle: ViewStyle = {
    flex: 1,
    backgroundColor: theme.colors.background,
  };

  const contentStyle: ViewStyle = {
    ...(noPadding ? {} : { paddingHorizontal: theme.spacing.base }),
    paddingBottom: theme.spacing.base,
    ...(centered
      ? { flex: 1, justifyContent: "center", alignItems: "center" }
      : {}),
  };

  const renderContent = () => {
    if (scrollable) {
      return (
        <ScrollView
          contentContainerStyle={[contentStyle, contentContainerStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing || false}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      );
    }

    return (
      <View style={[{ flex: 1 }, contentStyle, contentContainerStyle]}>
        {children}
      </View>
    );
  };

  const content = (
    <SafeAreaView style={[baseStyle, style]} edges={edges}>
      {renderContent()}
    </SafeAreaView>
  );

  if (keyboardAvoiding) {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {content}
      </KeyboardAvoidingView>
    );
  }

  return content;
}

export default ScreenLayout;
