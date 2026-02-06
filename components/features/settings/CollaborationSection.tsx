import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedCard, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

interface Collaboration {
  id: string;
  name: string;
  owner_name: string;
}

interface CollaborationSectionProps {
  collaborations: Collaboration[];
  onJoinStore: () => void;
  onLeaveCollaboration: (collab: Collaboration) => void;
}

export default function CollaborationSection({
  collaborations,
  onJoinStore,
  onLeaveCollaboration,
}: CollaborationSectionProps) {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <Animated.View entering={FadeInDown.delay(275).springify()} style={styles.section}>
      <ThemedText
        variant="small"
        weight="semiBold"
        color="secondary"
        style={styles.sectionTitle}
      >
        COLLABORATION
      </ThemedText>
      <ThemedCard variant="default" style={styles.card}>
        <SimplePressable style={styles.settingRow} onPress={onJoinStore}>
          <View style={styles.settingLeft}>
            <View
              style={[styles.iconCircle, { backgroundColor: colors.primary }]}
            >
              <Ionicons name="person-add-outline" size={20} color="#FFFFFF" />
            </View>
            <View style={styles.settingContent}>
              <ThemedText variant="body" weight="medium">
                Join a Store
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Enter invite code to collaborate
              </ThemedText>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>

        {collaborations.length > 0 && (
          <>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.collaborationsHeader}>
              <ThemedText variant="small" color="secondary">
                Stores you&apos;re helping:
              </ThemedText>
            </View>
            {collaborations.map((collab, index) => (
              <React.Fragment key={collab.id}>
                {index > 0 && (
                  <View
                    style={[styles.divider, { backgroundColor: colors.border }]}
                  />
                )}
                <View style={styles.settingRow}>
                  <View style={styles.settingLeft}>
                    <View
                      style={[
                        styles.iconCircle,
                        { backgroundColor: colors.successBackground },
                      ]}
                    >
                      <Ionicons
                        name="storefront-outline"
                        size={20}
                        color={colors.success}
                      />
                    </View>
                    <View style={styles.settingContent}>
                      <ThemedText variant="body" weight="medium">
                        {collab.name}
                      </ThemedText>
                      <ThemedText variant="small" color="secondary">
                        Owner: {collab.owner_name}
                      </ThemedText>
                    </View>
                  </View>
                  <SimplePressable
                    onPress={() => onLeaveCollaboration(collab)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="exit-outline" size={20} color={colors.error} />
                  </SimplePressable>
                </View>
              </React.Fragment>
            ))}
          </>
        )}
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
    marginLeft: 68,
  },
  collaborationsHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
});
