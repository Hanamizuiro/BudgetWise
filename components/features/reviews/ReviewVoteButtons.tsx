/**
 * Review Vote Buttons Component
 *
 * Allows users to vote reviews as helpful or unhelpful
 */

import { useCustomAlert } from "@/components/ui/CustomAlert";
import { useAuth } from "@/contexts/AuthContext";
import { removeVote, voteOnReview } from "@/services/reviewsService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface ReviewVoteButtonsProps {
  reviewId: string;
  helpfulCount: number;
  unhelpfulCount: number;
  userVote?: "helpful" | "unhelpful" | null;
  isOwnReview?: boolean;
  onVoteChanged?: (
    newHelpful: number,
    newUnhelpful: number,
    newVote: "helpful" | "unhelpful" | null,
  ) => void;
}

function ReviewVoteButtons({
  reviewId,
  helpfulCount: initialHelpful,
  unhelpfulCount: initialUnhelpful,
  userVote: initialVote,
  isOwnReview = false,
  onVoteChanged,
}: ReviewVoteButtonsProps) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [helpfulCount, setHelpfulCount] = useState(initialHelpful);
  const [unhelpfulCount, setUnhelpfulCount] = useState(initialUnhelpful);
  const [userVote, setUserVote] = useState(initialVote);
  const [isVoting, setIsVoting] = useState(false);

  const handleVote = useCallback(
    async (voteType: "helpful" | "unhelpful") => {
      if (!user) {
        showAlert({
          title: "Sign In Required",
          message: "Please sign in to vote on reviews.",
          buttons: [{ text: "OK" }],
        });
        return;
      }

      if (isOwnReview) {
        showAlert({
          title: "Cannot Vote",
          message: "You cannot vote on your own review.",
          buttons: [{ text: "OK" }],
        });
        return;
      }

      if (isVoting) return;

      // Calculate new values for optimistic update
      let newHelpful = helpfulCount;
      let newUnhelpful = unhelpfulCount;
      let newVote: "helpful" | "unhelpful" | null = null;
      const previousVote = userVote;
      const previousHelpful = helpfulCount;
      const previousUnhelpful = unhelpfulCount;

      if (userVote === voteType) {
        // Removing vote
        if (voteType === "helpful") {
          newHelpful = Math.max(0, helpfulCount - 1);
        } else {
          newUnhelpful = Math.max(0, unhelpfulCount - 1);
        }
        newVote = null;
      } else {
        // Adding or changing vote
        if (userVote === "helpful") {
          newHelpful = Math.max(0, helpfulCount - 1);
        } else if (userVote === "unhelpful") {
          newUnhelpful = Math.max(0, unhelpfulCount - 1);
        }
        if (voteType === "helpful") {
          newHelpful++;
        } else {
          newUnhelpful++;
        }
        newVote = voteType;
      }

      // Optimistic update - update UI immediately
      setHelpfulCount(newHelpful);
      setUnhelpfulCount(newUnhelpful);
      setUserVote(newVote);
      onVoteChanged?.(newHelpful, newUnhelpful, newVote);
      haptics.light();

      // Now perform the actual API call
      setIsVoting(true);
      try {
        let result;
        if (previousVote === voteType) {
          result = await removeVote(reviewId);
        } else {
          result = await voteOnReview(reviewId, voteType);
        }

        if (!result.success) {
          // Revert on failure
          setHelpfulCount(previousHelpful);
          setUnhelpfulCount(previousUnhelpful);
          setUserVote(previousVote);
          onVoteChanged?.(
            previousHelpful,
            previousUnhelpful,
            previousVote ?? null,
          );
          haptics.error();
          showAlert({
            title: "Vote Failed",
            message:
              result.error || "Could not record your vote. Please try again.",
            buttons: [{ text: "OK" }],
          });
        }
      } catch (error) {
        // Revert on error
        logger.error("[ReviewVoteButtons] Vote error:", error);
        setHelpfulCount(previousHelpful);
        setUnhelpfulCount(previousUnhelpful);
        setUserVote(previousVote);
        onVoteChanged?.(
          previousHelpful,
          previousUnhelpful,
          previousVote ?? null,
        );
        haptics.error();
        showAlert({
          title: "Vote Failed",
          message: "Could not record your vote. Please try again.",
          buttons: [{ text: "OK" }],
        });
      } finally {
        setIsVoting(false);
      }
    },
    [
      user,
      isOwnReview,
      isVoting,
      userVote,
      helpfulCount,
      unhelpfulCount,
      reviewId,
      showAlert,
      onVoteChanged,
    ],
  );

  return (
    <>
      {AlertComponent}
      <View style={styles.container}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          Was this helpful?
        </Text>

        <View style={styles.buttonsRow}>
          {/* Helpful Button */}
          <TouchableOpacity
            style={[
              styles.voteButton,
              userVote === "helpful" && {
                backgroundColor: theme.colors.success + "20",
              },
            ]}
            onPress={() => handleVote("helpful")}
            disabled={isVoting || isOwnReview}
            activeOpacity={0.7}
          >
            <Ionicons
              name={userVote === "helpful" ? "thumbs-up" : "thumbs-up-outline"}
              size={16}
              color={
                userVote === "helpful"
                  ? theme.colors.success
                  : theme.colors.textSecondary
              }
            />
            <Text
              style={[
                styles.voteCount,
                {
                  color:
                    userVote === "helpful"
                      ? theme.colors.success
                      : theme.colors.textSecondary,
                },
              ]}
            >
              {helpfulCount}
            </Text>
          </TouchableOpacity>

          {/* Unhelpful Button */}
          <TouchableOpacity
            style={[
              styles.voteButton,
              userVote === "unhelpful" && {
                backgroundColor: theme.colors.error + "20",
              },
            ]}
            onPress={() => handleVote("unhelpful")}
            disabled={isVoting || isOwnReview}
            activeOpacity={0.7}
          >
            <Ionicons
              name={
                userVote === "unhelpful" ? "thumbs-down" : "thumbs-down-outline"
              }
              size={16}
              color={
                userVote === "unhelpful"
                  ? theme.colors.error
                  : theme.colors.textSecondary
              }
            />
            <Text
              style={[
                styles.voteCount,
                {
                  color:
                    userVote === "unhelpful"
                      ? theme.colors.error
                      : theme.colors.textSecondary,
                },
              ]}
            >
              {unhelpfulCount}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.1)",
  },
  label: {
    fontSize: 12,
  },
  buttonsRow: {
    flexDirection: "row",
    gap: 12,
  },
  voteButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 4,
  },
  voteCount: {
    fontSize: 13,
    fontWeight: "500",
  },
});

export default memo(ReviewVoteButtons);
