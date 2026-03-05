import { ThemedText } from "@/components/ui/ThemedComponents";
import { MenuItem } from "@/services/menuService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AllergenBadges } from "./AllergenBadges";

interface NutritionalInfoModalProps {
  item: MenuItem | null;
  isVisible: boolean;
  onClose: () => void;
}

export const NutritionalInfoModal: React.FC<NutritionalInfoModalProps> = ({
  item,
  isVisible,
  onClose,
}) => {
  const { theme } = useTheme();

  if (!item) return null;

  const hasNutritionalInfo = !!(
    item.calories ||
    item.protein_g ||
    item.carbs_g ||
    item.fat_g ||
    (item.allergens && item.allergens.length > 0) ||
    (item.dietary_tags && item.dietary_tags.length > 0)
  );
  const hasMacros = !!(item.protein_g || item.carbs_g || item.fat_g);

  // Calculate macro percentages for the visual bar
  const totalMacroGrams =
    (item.protein_g || 0) + (item.carbs_g || 0) + (item.fat_g || 0);
  const proteinPercent =
    totalMacroGrams > 0 ? ((item.protein_g || 0) / totalMacroGrams) * 100 : 0;
  const carbsPercent =
    totalMacroGrams > 0 ? ((item.carbs_g || 0) / totalMacroGrams) * 100 : 0;
  const fatPercent =
    totalMacroGrams > 0 ? ((item.fat_g || 0) / totalMacroGrams) * 100 : 0;

  // Get source label
  const getSourceLabel = () => {
    switch (item.nutrition_source) {
      case "api":
        return "Estimated via API";
      case "manual":
        return "Manually entered";
      case "estimated":
        return "Estimated";
      default:
        return null;
    }
  };

  const sourceLabel = getSourceLabel();

  return (
    <Modal
      visible={isVisible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.surface }]}
      >
        {/* Header */}
        <View
          style={[styles.header, { borderBottomColor: theme.colors.border }]}
        >
          <View style={styles.headerContent}>
            <ThemedText variant="h3" weight="bold" style={styles.headerTitle}>
              {item.name}
            </ThemedText>
          </View>
          <Pressable
            onPress={onClose}
            style={[
              styles.closeButton,
              { backgroundColor: theme.colors.backgroundSecondary },
            ]}
          >
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Description */}
          {item.description ? (
            <View
              style={[
                styles.section,
                styles.descriptionSection,
                { backgroundColor: theme.colors.backgroundSecondary },
              ]}
            >
              <ThemedText variant="body" style={styles.description}>
                {item.description}
              </ThemedText>
            </View>
          ) : null}

          {/* Calories */}
          {item.calories !== null &&
            item.calories !== undefined &&
            item.calories > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="flame" size={20} color="#FF6B35" />
                  <ThemedText variant="h4" weight="semiBold">
                    Calories
                  </ThemedText>
                </View>
                <View style={styles.calorieCard}>
                  <Text style={styles.calorieNumber}>
                    {Math.round(item.calories)}
                  </Text>
                  <Text style={styles.calorieLabel}>calories</Text>
                </View>
              </View>
            )}

          {/* Macronutrients */}
          {hasMacros ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="pie-chart"
                  size={20}
                  color={theme.colors.info}
                />
                <ThemedText variant="h4" weight="semiBold">
                  Macronutrients
                </ThemedText>
              </View>

              {/* Macro Distribution Bar */}
              <View style={styles.macroBar}>
                {proteinPercent > 0 && (
                  <View
                    style={[
                      styles.macroBarSegment,
                      styles.proteinBar,
                      { flex: proteinPercent },
                    ]}
                  />
                )}
                {carbsPercent > 0 && (
                  <View
                    style={[
                      styles.macroBarSegment,
                      styles.carbsBar,
                      { flex: carbsPercent },
                    ]}
                  />
                )}
                {fatPercent > 0 && (
                  <View
                    style={[
                      styles.macroBarSegment,
                      styles.fatBar,
                      { flex: fatPercent },
                    ]}
                  />
                )}
              </View>

              {/* Macro Cards */}
              <View style={styles.macroCardsContainer}>
                {item.protein_g !== null && item.protein_g !== undefined && (
                  <View style={[styles.macroCard, styles.proteinCard]}>
                    <Text style={[styles.macroValue, styles.proteinText]}>
                      {item.protein_g.toFixed(1)}g
                    </Text>
                    <Text style={styles.macroLabel}>Protein</Text>
                    <Text style={styles.macroPercent}>
                      {Math.round(proteinPercent)}%
                    </Text>
                  </View>
                )}
                {item.carbs_g !== null && item.carbs_g !== undefined && (
                  <View style={[styles.macroCard, styles.carbsCard]}>
                    <Text style={[styles.macroValue, styles.carbsText]}>
                      {item.carbs_g.toFixed(1)}g
                    </Text>
                    <Text style={styles.macroLabel}>Carbs</Text>
                    <Text style={styles.macroPercent}>
                      {Math.round(carbsPercent)}%
                    </Text>
                  </View>
                )}
                {item.fat_g !== null && item.fat_g !== undefined && (
                  <View style={[styles.macroCard, styles.fatCard]}>
                    <Text style={[styles.macroValue, styles.fatText]}>
                      {item.fat_g.toFixed(1)}g
                    </Text>
                    <Text style={styles.macroLabel}>Fat</Text>
                    <Text style={styles.macroPercent}>
                      {Math.round(fatPercent)}%
                    </Text>
                  </View>
                )}
              </View>
            </View>
          ) : null}

          {/* Additional Nutrients */}
          {(item.fiber_g !== null ||
            item.sugar_g !== null ||
            item.sodium_mg !== null ||
            item.saturated_fat_g !== null ||
            item.cholesterol_mg !== null) && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="nutrition" size={20} color="#9C27B0" />
                <ThemedText variant="h4" weight="semiBold">
                  Additional Nutrients
                </ThemedText>
              </View>
              <View
                style={[
                  styles.nutrientsList,
                  { backgroundColor: theme.colors.backgroundSecondary },
                ]}
              >
                {item.fiber_g !== null && item.fiber_g !== undefined && (
                  <View style={styles.nutrientRow}>
                    <Text
                      style={[
                        styles.nutrientName,
                        { color: theme.colors.text },
                      ]}
                    >
                      Fiber
                    </Text>
                    <Text
                      style={[
                        styles.nutrientValue,
                        { color: theme.colors.text },
                      ]}
                    >
                      {item.fiber_g.toFixed(1)}g
                    </Text>
                  </View>
                )}
                {item.sugar_g !== null && item.sugar_g !== undefined && (
                  <View style={styles.nutrientRow}>
                    <Text
                      style={[
                        styles.nutrientName,
                        { color: theme.colors.text },
                      ]}
                    >
                      Sugar
                    </Text>
                    <Text
                      style={[
                        styles.nutrientValue,
                        { color: theme.colors.text },
                      ]}
                    >
                      {item.sugar_g.toFixed(1)}g
                    </Text>
                  </View>
                )}
                {item.saturated_fat_g !== null &&
                  item.saturated_fat_g !== undefined && (
                    <View style={styles.nutrientRow}>
                      <Text
                        style={[
                          styles.nutrientName,
                          { color: theme.colors.text },
                        ]}
                      >
                        Saturated Fat
                      </Text>
                      <Text
                        style={[
                          styles.nutrientValue,
                          { color: theme.colors.text },
                        ]}
                      >
                        {item.saturated_fat_g.toFixed(1)}g
                      </Text>
                    </View>
                  )}
                {item.cholesterol_mg !== null &&
                  item.cholesterol_mg !== undefined && (
                    <View style={styles.nutrientRow}>
                      <Text
                        style={[
                          styles.nutrientName,
                          { color: theme.colors.text },
                        ]}
                      >
                        Cholesterol
                      </Text>
                      <Text
                        style={[
                          styles.nutrientValue,
                          { color: theme.colors.text },
                        ]}
                      >
                        {item.cholesterol_mg.toFixed(0)}mg
                      </Text>
                    </View>
                  )}
                {item.sodium_mg !== null && item.sodium_mg !== undefined && (
                  <View style={[styles.nutrientRow, styles.lastNutrientRow]}>
                    <Text
                      style={[
                        styles.nutrientName,
                        { color: theme.colors.text },
                      ]}
                    >
                      Sodium
                    </Text>
                    <Text
                      style={[
                        styles.nutrientValue,
                        { color: theme.colors.text },
                      ]}
                    >
                      {item.sodium_mg.toFixed(0)}mg
                    </Text>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* Nutrition Source Badge */}
          {sourceLabel ? (
            <View style={styles.sourceBadgeContainer}>
              <View
                style={[
                  styles.sourceBadge,
                  { backgroundColor: theme.colors.backgroundSecondary },
                ]}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={14}
                  color={theme.colors.textSecondary}
                />
                <Text
                  style={[
                    styles.sourceText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {sourceLabel}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Allergens */}
          {item.allergens && item.allergens.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="alert-circle"
                  size={20}
                  color={theme.colors.warning}
                />
                <ThemedText variant="h4" weight="semiBold">
                  Allergen Information
                </ThemedText>
              </View>
              <View
                style={[
                  styles.alertBox,
                  {
                    backgroundColor: theme.colors.warningBackground,
                    borderColor: theme.colors.warning,
                  },
                ]}
              >
                <ThemedText
                  variant="body"
                  style={{ color: theme.colors.warning, marginBottom: 8 }}
                >
                  This item contains or may contain:
                </ThemedText>
                <AllergenBadges allergens={item.allergens} />
              </View>
            </View>
          ) : null}

          {/* Dietary Tags */}
          {item.dietary_tags && item.dietary_tags.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="leaf" size={20} color={theme.colors.success} />
                <ThemedText variant="h4" weight="semiBold">
                  Dietary Information
                </ThemedText>
              </View>
              <View style={styles.tagsContainer}>
                {item.dietary_tags.map((tag, index) => (
                  <View
                    key={index}
                    style={[
                      styles.dietaryTag,
                      {
                        backgroundColor: theme.colors.primaryLight,
                        borderColor: theme.colors.primary,
                      },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={theme.colors.primary}
                    />
                    <Text
                      style={[
                        styles.dietaryTagText,
                        { color: theme.colors.primary },
                      ]}
                    >
                      {tag}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* Spice Level */}
          {item.spice_level !== null && item.spice_level > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="flame-outline" size={20} color="#EF5350" />
                <ThemedText variant="h4" weight="semiBold">
                  Spice Level
                </ThemedText>
              </View>
              <View style={styles.spiceLevelContainer}>
                <Text style={styles.spiceEmoji}>
                  {"🌶️".repeat(item.spice_level)}
                </Text>
                <ThemedText variant="body" color="secondary">
                  {item.spice_level} out of 5
                </ThemedText>
              </View>
            </View>
          )}

          {/* No Information Available */}
          {!hasNutritionalInfo && (
            <View style={[styles.section, styles.noInfoSection]}>
              <Ionicons
                name="information-circle-outline"
                size={48}
                color={theme.colors.textTertiary}
              />
              <ThemedText
                variant="body"
                color="secondary"
                style={styles.noInfoText}
              >
                No nutritional information available for this item yet.
              </ThemedText>
            </View>
          )}

          {/* Footer Note */}
          <View
            style={[
              styles.footer,
              { backgroundColor: theme.colors.backgroundSecondary },
            ]}
          >
            <Ionicons
              name="information-circle"
              size={16}
              color={theme.colors.textSecondary}
            />
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.footerText}
            >
              Nutritional information is approximate and may vary based on
              specific ingredients and preparation. Caloric and macronutrient
              estimates are aggregated using data from the{" "}
              <Text
                style={styles.footerLink}
                onPress={() => Linking.openURL("https://www.fnri.dost.gov.ph/")}
              >
                DOST-FNRI Philippine Food Composition Tables
              </Text>{" "}
              and{" "}
              <Text
                style={styles.footerLink}
                onPress={() => Linking.openURL("https://www.mynetdiary.com")}
              >
                MyNetDiary
              </Text>
              .
            </ThemedText>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerContent: {
    flex: 1,
    marginRight: 12,
  },
  headerTitle: {
    marginBottom: 4,
  },
  closeButton: {
    padding: 8,
    borderRadius: 20,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginTop: 20,
  },
  descriptionSection: {
    padding: 12,
    borderRadius: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  description: {
    lineHeight: 22,
  },
  calorieCard: {
    alignItems: "center",
    padding: 20,
    backgroundColor: "#FFF5F5",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#FFCCCB",
  },
  calorieNumber: {
    fontSize: 48,
    fontWeight: "bold",
    color: "#D32F2F",
  },
  calorieLabel: {
    fontSize: 14,
    color: "#757575",
    marginTop: 4,
  },
  servingSizeLabel: {
    fontSize: 12,
    color: "#9E9E9E",
    marginTop: 2,
  },
  macroBar: {
    flexDirection: "row",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 16,
  },
  macroBarSegment: {
    height: "100%",
  },
  proteinBar: {
    backgroundColor: "#4CAF50",
  },
  carbsBar: {
    backgroundColor: "#2196F3",
  },
  fatBar: {
    backgroundColor: "#FF9800",
  },
  macroCardsContainer: {
    flexDirection: "row",
    gap: 10,
  },
  macroCard: {
    flex: 1,
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
  },
  proteinCard: {
    backgroundColor: "#E8F5E9",
    borderColor: "#A5D6A7",
  },
  carbsCard: {
    backgroundColor: "#E3F2FD",
    borderColor: "#90CAF9",
  },
  fatCard: {
    backgroundColor: "#FFF3E0",
    borderColor: "#FFCC80",
  },
  macroValue: {
    fontSize: 20,
    fontWeight: "bold",
  },
  proteinText: {
    color: "#2E7D32",
  },
  carbsText: {
    color: "#1565C0",
  },
  fatText: {
    color: "#EF6C00",
  },
  macroLabel: {
    fontSize: 12,
    color: "#757575",
    marginTop: 2,
  },
  macroPercent: {
    fontSize: 11,
    color: "#9E9E9E",
    marginTop: 2,
  },
  nutrientsList: {
    borderRadius: 12,
    padding: 12,
  },
  nutrientRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.08)",
  },
  lastNutrientRow: {
    borderBottomWidth: 0,
  },
  nutrientName: {
    fontSize: 14,
  },
  nutrientValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  sourceBadgeContainer: {
    alignItems: "center",
    marginTop: 16,
  },
  sourceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  sourceText: {
    fontSize: 12,
  },
  alertBox: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  dietaryTag: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  dietaryTagText: {
    fontSize: 13,
    fontWeight: "600",
  },
  spiceLevelContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    backgroundColor: "#FFEBEE",
    borderRadius: 12,
  },
  spiceEmoji: {
    fontSize: 20,
  },
  noInfoSection: {
    alignItems: "center",
    paddingVertical: 40,
  },
  noInfoText: {
    marginTop: 12,
    textAlign: "center",
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    padding: 16,
    borderRadius: 12,
    marginTop: 20,
    marginBottom: 30,
  },
  footerText: {
    flex: 1,
    lineHeight: 18,
  },
  footerLink: {
    textDecorationLine: "underline",
    color: "#1a73e8",
  },
});
