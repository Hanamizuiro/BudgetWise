import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { EULA_FOOTER, EULA_INTRO, EULA_SECTIONS } from "@/constants/eulaData";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function PrivacyTermsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ source?: string }>();
  
  const isFromRegistration = params.source === "registration";
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

  const toggleSection = (sectionId: string) => {
    setExpandedSections((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(sectionId)) {
        newSet.delete(sectionId);
      } else {
        newSet.add(sectionId);
      }
      return newSet;
    });
  };

  const handleAgree = () => {
    router.back();
    // Use setTimeout to ensure navigation completes before setting param
    setTimeout(() => {
      router.setParams({ agreed: "true" });
    }, 100);
  };

  const getCategoryTitle = (category: string) => {
    switch (category) {
      case "privacy":
        return "SECTION A: PRIVACY POLICY";
      case "terms":
        return "SECTION B: TERMS OF SERVICE";
      case "contact":
        return "CONTACT & SUPPORT";
      default:
        return "";
    }
  };

  let currentCategory = "";

  return (
    <ScreenLayout edges={["top"]} noPadding>
      {/* Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: theme.colors.border },
        ]}
      >
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
        </SimplePressable>
        <View style={styles.headerContent}>
          <ThemedText variant="h2">Privacy & Terms</ThemedText>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: isFromRegistration ? 100 : 24 },
        ]}
      >
        {/* Introduction */}
        <View style={styles.introSection}>
          <Text style={[styles.introText, { color: theme.colors.text }]}>
            {EULA_INTRO}
          </Text>
        </View>

        {/* Sections */}
        {EULA_SECTIONS.map((section, index) => {
          const showCategoryHeader = section.category !== currentCategory;
          currentCategory = section.category;
          const isExpanded = expandedSections.has(section.id);

          return (
            <View key={section.id}>
              {/* Category Header */}
              {showCategoryHeader && (
                <View style={[styles.categoryHeader, { borderBottomColor: theme.colors.border }]}>
                  <Text
                    style={[
                      styles.categoryTitle,
                      { color: theme.colors.primary },
                    ]}
                  >
                    {getCategoryTitle(section.category)}
                  </Text>
                </View>
              )}

              {/* Accordion Item */}
              <SimplePressable
                style={[
                  styles.accordionHeader,
                  {
                    backgroundColor: theme.colors.surface,
                    borderBottomColor: theme.colors.border,
                  },
                ]}
                onPress={() => toggleSection(section.id)}
              >
                <View style={styles.accordionTitleRow}>
                  <Ionicons
                    name={isExpanded ? "chevron-down" : "chevron-forward"}
                    size={20}
                    color={theme.colors.primary}
                    style={styles.chevronIcon}
                  />
                  <Text
                    style={[styles.accordionTitle, { color: theme.colors.text }]}
                  >
                    {index + 1}. {section.title}
                  </Text>
                </View>
              </SimplePressable>

              {/* Accordion Content */}
              {isExpanded && (
                <View
                  style={[
                    styles.accordionContent,
                    {
                      backgroundColor: theme.colors.background,
                      borderBottomColor: theme.colors.border,
                    },
                  ]}
                >
                  {section.content.map((line, lineIndex) => (
                    <Text
                      key={lineIndex}
                      style={[
                        styles.contentText,
                        { color: theme.colors.text },
                        line === "" && styles.emptyLine,
                      ]}
                    >
                      {line}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          );
        })}

        {/* Footer */}
        <View style={styles.footerSection}>
          <Text
            style={[
              styles.footerText,
              { color: theme.colors.textSecondary },
            ]}
          >
            {EULA_FOOTER}
          </Text>
        </View>
      </ScrollView>

      {/* Agreement Button (Registration Flow Only) */}
      {isFromRegistration && (
        <View
          style={[
            styles.agreementFooter,
            {
              backgroundColor: theme.colors.background,
              borderTopColor: theme.colors.border,
              paddingBottom: insets.bottom || 16,
            },
          ]}
        >
          <SimplePressable
            style={[
              styles.agreementButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handleAgree}
          >
            <Text
              style={[
                styles.agreementButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              I Understand and Agree
            </Text>
          </SimplePressable>
        </View>
      )}
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 8,
    marginLeft: -8,
  },
  headerContent: {
    flex: 1,
    alignItems: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 16,
  },
  introSection: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  introText: {
    fontSize: 15,
    lineHeight: 22,
  },
  categoryHeader: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 2,
    marginBottom: 8,
  },
  categoryTitle: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  accordionHeader: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
  },
  accordionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  chevronIcon: {
    marginRight: 12,
  },
  accordionTitle: {
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
  },
  accordionContent: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    paddingLeft: 52, // Indent to align with title text
    borderBottomWidth: 1,
  },
  contentText: {
    fontSize: 14,
    lineHeight: 21,
  },
  emptyLine: {
    height: 8,
  },
  footerSection: {
    paddingHorizontal: 20,
    paddingTop: 32,
    paddingBottom: 24,
    alignItems: "center",
  },
  footerText: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  agreementFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  agreementButton: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  agreementButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
