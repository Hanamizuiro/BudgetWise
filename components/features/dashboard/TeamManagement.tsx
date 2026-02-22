/**
 * Team Management Component
 * Simple collaborator system - owner can invite helpers with equal access
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  Collaborator,
  generateInviteCode,
  getCollaborators,
  removeCollaborator,
} from "@/services/collaboratorService";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";

interface TeamManagementProps {
  diningSpotId: string;
  currentUserId: string;
  isOwner: boolean;
  onUpdate?: () => void;
}

export const TeamManagement: React.FC<TeamManagementProps> = ({
  diningSpotId,
  currentUserId,
  isOwner,
  onUpdate,
}) => {
  const { theme } = useTheme();
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);
  const [latestInviteCode, setLatestInviteCode] = useState<string | null>(null);

  const realtimeSubscriptions = useMemo(
    () =>
      diningSpotId
        ? [
            {
              table: "restaurant_collaborators",
              channelName: "restaurant_collaborators_changes",
              filter: `dining_spot_id=eq.${diningSpotId}`,
            },
          ]
        : [],
    [diningSpotId],
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const collabData = await getCollaborators(diningSpotId);
      setCollaborators(collabData);
    } finally {
      setIsLoading(false);
    }
  }, [diningSpotId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: realtimeSubscriptions,
    onRefresh: loadData,
    enabled: realtimeSubscriptions.length > 0,
    debounceMs: 300,
  });

  const handleCreateInvite = async () => {
    setIsCreatingInvite(true);
    haptics.light();

    const result = await generateInviteCode(diningSpotId);

    setIsCreatingInvite(false);

    if (result.success && result.invite_code) {
      setLatestInviteCode(result.invite_code);

      Alert.alert(
        "Invite Code Ready! ",
        `Share this code with your team member:\n\n${result.invite_code}\n\nThey can join by going to Settings → Join Store and entering this code.`,
        [
          {
            text: "Share Code",
            onPress: async () => {
              await Share.share({
                message: `You're invited to help manage my store on BudgetWise!\n\nUse this invite code: ${result.invite_code}\n\nHow to join:\n1. Open BudgetWise app\n2. Go to Settings\n3. Tap "Join Store"\n4. Enter the code above`,
                title: "Store Invite Code",
              });
            },
          },
          { text: "Done", style: "cancel" },
        ]
      );
      loadData();
    } else {
      Alert.alert(
        "Couldn't Create Invite",
        result.error ||
          "Something went wrong while creating the invite code. Please try again."
      );
    }
  };

  const handleRemoveCollaborator = async (collab: Collaborator) => {
    const helperName =
      collab.user_name || collab.user_email || "this team member";
    Alert.alert(
      "Remove Team Member?",
      `${helperName} will no longer be able to access or manage this store. They can be re-invited later if needed.`,
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            haptics.warning();
            const result = await removeCollaborator(collab.id, diningSpotId);
            if (result.success) {
              loadData();
              onUpdate?.();
            } else {
              Alert.alert(
                "Couldn't Remove",
                result.error ||
                  "Something went wrong. Please check your connection and try again."
              );
            }
          },
        },
      ]
    );
  };

  // Suppress unused variable warning
  void currentUserId;

  if (isLoading) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.surface }]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.colors.text }]}>
          Team Members
        </Text>
        {isOwner && (
          <Pressable
            style={[
              styles.inviteButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handleCreateInvite}
            disabled={isCreatingInvite}
            accessibilityRole="button"
            accessibilityLabel="Invite team member"
          >
            {isCreatingInvite ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="person-add" size={18} color="#FFFFFF" />
                <Text style={styles.inviteButtonText}>Invite</Text>
              </>
            )}
          </Pressable>
        )}
      </View>

      {/* Latest Invite Code Display */}
      {latestInviteCode && (
        <View
          style={[
            styles.inviteCodeBox,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.inviteCodeLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              Latest Invite Code
            </Text>
            <Text style={[styles.inviteCode, { color: theme.colors.text }]}>
              {latestInviteCode}
            </Text>
          </View>
          <Pressable
            onPress={async () => {
              await Share.share({
                message: `Join my store on BudgetWise!\n\nUse this invite code: ${latestInviteCode}`,
                title: "Store Invite Code",
              });
            }}
            accessibilityLabel="Share invite code"
          >
            <Ionicons
              name="share-outline"
              size={24}
              color={theme.colors.primary}
            />
          </Pressable>
        </View>
      )}

      {/* Team Members List */}
      <ScrollView style={styles.list}>
        {/* Owner Row */}
        <View
          style={[
            styles.memberCard,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={styles.memberInfo}>
            <View style={[styles.roleIcon, { backgroundColor: "#FFF9C4" }]}>
              <Ionicons name="star" size={20} color="#FFD700" />
            </View>
            <View style={styles.memberDetails}>
              <Text style={[styles.memberName, { color: theme.colors.text }]}>
                You (Owner)
              </Text>
              <Text
                style={[
                  styles.memberRole,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Full access
              </Text>
            </View>
          </View>
        </View>

        {/* Collaborators */}
        {collaborators.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons
              name="people-outline"
              size={48}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.emptyText, { color: theme.colors.textSecondary }]}
            >
              No team members yet.{"\n"}Invite someone to help manage your
              store.
            </Text>
          </View>
        ) : (
          collaborators.map((collab) => (
            <View
              key={collab.id}
              style={[
                styles.memberCard,
                { backgroundColor: theme.colors.background },
              ]}
            >
              <View style={styles.memberInfo}>
                <View style={[styles.roleIcon, { backgroundColor: "#E3F2FD" }]}>
                  <Ionicons
                    name="person"
                    size={20}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={styles.memberDetails}>
                  <Text
                    style={[styles.memberName, { color: theme.colors.text }]}
                  >
                    {collab.user_name || collab.user_email || "Collaborator"}
                  </Text>
                  <Text
                    style={[
                      styles.memberRole,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Helper • Joined{" "}
                    {collab.accepted_at
                      ? new Date(collab.accepted_at).toLocaleDateString()
                      : ""}
                  </Text>
                </View>
              </View>

              {isOwner && (
                <View style={styles.memberActions}>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() => handleRemoveCollaborator(collab)}
                    accessibilityLabel="Remove team member"
                  >
                    <Ionicons name="close-circle" size={24} color="#F44336" />
                  </Pressable>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
  },
  inviteButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  inviteButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 14,
  },
  inviteCodeBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  inviteCodeLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  inviteCode: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 2,
    fontFamily: "monospace",
  },
  list: {
    flex: 1,
  },
  memberCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
  memberInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  roleIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  memberDetails: {
    flex: 1,
  },
  memberName: {
    fontSize: 15,
    fontWeight: "500",
  },
  memberRole: {
    fontSize: 13,
    marginTop: 2,
  },
  memberActions: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    padding: 8,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 32,
  },
  emptyText: {
    marginTop: 12,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
});

export default TeamManagement;
