import { ThemedCard, ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface MapSettingsSectionProps {
  currentMapStyle: "streets" | "satellite" | "satellite-streets" | "light" | "dark";
  onMapStyleChange: (style: "streets" | "satellite" | "satellite-streets" | "light" | "dark") => void;
  onOpenOfflineMaps: () => void;
}

export default function MapSettingsSection({
  currentMapStyle,
  onMapStyleChange,
  onOpenOfflineMaps,
}: MapSettingsSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  const mapStyles = [
    { key: "streets" as const, label: "Streets", icon: "map-outline" },
    { key: "satellite" as const, label: "Satellite", icon: "globe-outline" },
    { key: "satellite-streets" as const, label: "Hybrid", icon: "layers-outline" },
    { key: "light" as const, label: "Light", icon: "sunny-outline" },
    { key: "dark" as const, label: "Dark", icon: "moon-outline" },
  ];

  return (
    <Animated.View entering={FadeInDown.delay(125).springify()} style={styles.section}>
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        MAP SETTINGS
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        {/* Offline Maps */}
        <SimplePressable style={styles.settingRow} onPress={onOpenOfflineMaps}>
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.primary + "15" },
              ]}
            >
              <Ionicons
                name="cloud-download-outline"
                size={20}
                color={colors.primary}
              />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Offline Maps
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Download maps for offline use
              </ThemedText>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>

        {/* Map Style Selector */}
        <View
          style={[
            styles.settingRow,
            { flexDirection: "column", alignItems: "flex-start" },
          ]}
        >
          <View style={styles.settingLeft}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.primary + "15" },
              ]}
            >
              <Ionicons name="map-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Map Style
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Choose your preferred map appearance
              </ThemedText>
            </View>
          </View>

          {/* Style Options */}
          <View style={styles.mapStyleOptions}>
            {mapStyles.map((style) => (
              <SimplePressable
                key={style.key}
                style={[
                  styles.mapStyleOption,
                  currentMapStyle === style.key && {
                    backgroundColor: colors.primary + "20",
                    borderColor: colors.primary,
                  },
                ]}
                onPress={() => onMapStyleChange(style.key)}
              >
                <Ionicons
                  name={style.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={
                    currentMapStyle === style.key
                      ? colors.primary
                      : colors.textSecondary
                  }
                />
                <ThemedText
                  variant="small"
                  weight={currentMapStyle === style.key ? "semiBold" : "regular"}
                  color={currentMapStyle === style.key ? "primary" : "secondary"}
                >
                  {style.label}
                </ThemedText>
              </SimplePressable>
            ))}
          </View>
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
  mapStyleOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    width: "100%",
    // Removed paddingLeft to allow full width
  },
  mapStyleOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "transparent",
    flexGrow: 1, // Allow items to grow to fill space nicely
    justifyContent: "center", // Center content within the button
  },
});
