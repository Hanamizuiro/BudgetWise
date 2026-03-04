import OptimizedImage from "@/components/common/OptimizedImage";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import React, { useMemo, useState } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
        View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface DiscussionPost {
  id: string;
  title: string;
  content: string;
  author: {
    name: string;
    avatar?: string;
  };
  category: string;
  replies: number;
  likes: number;
  timestamp: string;
}

// Mock data for demonstration
const MOCK_POSTS: DiscussionPost[] = [
  {
    id: "1",
    title: "Best budget-friendly restaurants near BSU?",
    content: "Looking for recommendations for places under ₱200...",
    author: { name: "Maria Santos" },
    category: "Recommendations",
    replies: 12,
    likes: 24,
    timestamp: "2 hours ago",
  },
  {
    id: "2",
    title: "New cafe opened on Main Street!",
    content: "Just discovered this amazing new cafe with great coffee...",
    author: { name: "Juan Dela Cruz" },
    category: "News",
    replies: 5,
    likes: 18,
    timestamp: "5 hours ago",
  },
  {
    id: "3",
    title: "Tips for eating healthy on a student budget",
    content: "Share your favorite healthy and affordable meal spots...",
    author: { name: "Sarah Chen" },
    category: "Tips",
    replies: 23,
    likes: 45,
    timestamp: "1 day ago",
  },
];

const CATEGORIES = [
  "All",
  "Recommendations",
  "Reviews",
  "Tips",
  "News",
  "Questions",
];

export default function DiscussionScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(
    () => createStyles(theme, insets.top, insets.bottom),
    [insets.bottom, insets.top, theme],
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [posts] = useState<DiscussionPost[]>(MOCK_POSTS);

  // Note: Refresh disabled until backend is implemented
  // The "Coming Soon" overlay currently covers this screen

  const renderPost = ({ item }: { item: DiscussionPost }) => (
    <SimplePressable
      style={[
        styles.postCard,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
      >
      <View style={styles.postHeader}>
        <View style={styles.authorInfo}>
          {item.author.avatar ? (
            <OptimizedImage
              source={item.author.avatar}
              style={styles.avatar}
              contentFit="cover"
              fallbackIcon="person"
            />
          ) : (
            <View
              style={[
                styles.avatarPlaceholder,
                { backgroundColor: theme.colors.background },
              ]}
            >
              <Ionicons
                name="person"
                size={20}
                color={theme.colors.textSecondary}
              />
            </View>
          )}
          <View style={styles.authorDetails}>
            <Text style={[styles.authorName, { color: theme.colors.text }]}>
              {item.author.name}
            </Text>
            <Text
              style={[styles.timestamp, { color: theme.colors.textSecondary }]}
            >
              {item.timestamp}
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.categoryBadge,
            {
              backgroundColor: theme.colors.surface,
              borderWidth: 1,
              borderColor: theme.colors.primary,
            },
          ]}
        >
          <Text style={[styles.categoryText, { color: theme.colors.primary }]}>
            {item.category}
          </Text>
        </View>
      </View>

      <Text style={[styles.postTitle, { color: theme.colors.text }]}>
        {item.title}
      </Text>
      <Text
        style={[styles.postContent, { color: theme.colors.textSecondary }]}
        numberOfLines={2}
      >
        {item.content}
      </Text>

      <View style={styles.postFooter}>
        <View style={styles.stat}>
          <Ionicons
            name="chatbubble-outline"
            size={18}
            color={theme.colors.textSecondary}
          />
          <Text
            style={[styles.statText, { color: theme.colors.textSecondary }]}
          >
            {item.replies}
          </Text>
        </View>
        <View style={styles.stat}>
          <Ionicons
            name="heart-outline"
            size={18}
            color={theme.colors.textSecondary}
          />
          <Text
            style={[styles.statText, { color: theme.colors.textSecondary }]}
          >
            {item.likes}
          </Text>
        </View>
      </View>
    </SimplePressable>
  );

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Community
        </Text>
        <SimplePressable style={styles.newPostButton}>
          <Ionicons name="add-circle" size={32} color={theme.colors.primary} />
        </SimplePressable>
      </View>

      {/* Search Bar */}
      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <Ionicons
          name="search"
          size={20}
          color={theme.colors.textSecondary}
          style={styles.searchIcon}
        />
        <TextInput
          style={[styles.searchInput, { color: theme.colors.text }]}
          placeholder="Search discussions..."
          placeholderTextColor={theme.colors.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {/* Category Filter */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoriesContainer}
        contentContainerStyle={styles.categoriesContent}
      >
        {CATEGORIES.map((category) => {
          const isSelected = selectedCategory === category;
          return (
            <SimplePressable
              key={category}
              style={[
                styles.categoryChip,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
                isSelected && {
                  backgroundColor: theme.colors.primary,
                  borderColor: theme.colors.primary,
                },
              ]}
              onPress={() => setSelectedCategory(category)}
              >
              <Text
                style={[
                  styles.categoryChipText,
                  { color: theme.colors.text },
                  isSelected && { color: theme.colors.textInverse },
                ]}
              >
                {category}
              </Text>
            </SimplePressable>
          );
        })}
      </ScrollView>

      {/* Posts List - RefreshControl disabled until backend is implemented */}
      <FlashList
        data={posts}
        renderItem={renderPost}
        keyExtractor={(item) => item.id}
        estimatedItemSize={200}
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons
              name="chatbubbles-outline"
              size={64}
              color={theme.colors.border}
            />
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
              No discussions yet
            </Text>
            <Text
              style={[styles.emptyText, { color: theme.colors.textSecondary }]}
            >
              Be the first to start a conversation!
            </Text>
          </View>
        }
        {...FLASHLIST_CONFIG}
      />

      {/* Coming Soon Overlay */}
      <View style={styles.comingSoonOverlay}>
        <View style={styles.comingSoonCard}>
          <Ionicons
            name="hammer-outline"
            size={48}
            color={theme.colors.success}
          />
          <Text style={styles.comingSoonTitle}>Coming Soon!</Text>
          <Text style={styles.comingSoonText}>
            We&apos;re building an amazing community discussion feature.
          </Text>
          <Text style={styles.comingSoonSubtext}>
            Share food experiences, tips, and connect with fellow food lovers.
          </Text>
        </View>
      </View>
    </View>
  );
}

const createStyles = (
  theme: { colors: Record<string, string> },
  topInset: number,
  bottomInset: number,
) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingTop: Math.max(topInset + 12, 52),
      paddingBottom: 16,
      backgroundColor: theme.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    headerTitle: {
      fontSize: 28,
      fontWeight: "bold",
      color: theme.colors.text,
    },
    newPostButton: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.colors.surface,
      marginHorizontal: 20,
      marginTop: 16,
      marginBottom: 12,
      paddingHorizontal: 16,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    searchIcon: {
      marginRight: 8,
    },
    searchInput: {
      flex: 1,
      paddingVertical: 12,
      fontSize: 16,
      color: theme.colors.text,
    },
    categoriesContainer: {
      marginBottom: 16,
    },
    categoriesContent: {
      paddingHorizontal: 20,
      gap: 8,
    },
    categoryChip: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      marginRight: 8,
    },
    categoryChipActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
    },
    categoryChipText: {
      fontSize: 14,
      fontWeight: "500",
      color: theme.colors.textSecondary,
    },
    categoryChipTextActive: {
      color: theme.colors.textInverse,
      fontWeight: "600",
    },
    listContainer: {
      paddingHorizontal: 20,
      paddingBottom: 96 + Math.max(bottomInset, 0),
    },
    postCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: 12,
      padding: 16,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    postHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      marginBottom: 12,
    },
    authorInfo: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
    },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: 18,
    },
    avatarPlaceholder: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.backgroundSecondary,
      alignItems: "center",
      justifyContent: "center",
    },
    authorDetails: {
      flex: 1,
    },
    authorName: {
      fontSize: 14,
      fontWeight: "600",
      color: theme.colors.text,
    },
    timestamp: {
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
    categoryBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
      backgroundColor: theme.colors.successBackground,
    },
    categoryText: {
      fontSize: 11,
      fontWeight: "600",
      color: theme.colors.success,
    },
    postTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: theme.colors.text,
      marginBottom: 8,
    },
    postContent: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      lineHeight: 20,
      marginBottom: 12,
    },
    postFooter: {
      flexDirection: "row",
      alignItems: "center",
      gap: 20,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.backgroundSecondary,
    },
    stat: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    statText: {
      fontSize: 14,
      color: theme.colors.textSecondary,
    },
    emptyContainer: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 80,
    },
    emptyTitle: {
      fontSize: 20,
      fontWeight: "600",
      color: theme.colors.text,
      marginTop: 16,
      marginBottom: 8,
    },
    emptyText: {
      fontSize: 16,
      color: theme.colors.textSecondary,
    },
    comingSoonOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.colors.background,
      justifyContent: "center",
      alignItems: "center",
      padding: 40,
    },
    comingSoonCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: 20,
      padding: 32,
      alignItems: "center",
      shadowColor: theme.colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 8,
      maxWidth: 400,
    },
    comingSoonTitle: {
      fontSize: 24,
      fontWeight: "bold",
      color: theme.colors.text,
      marginTop: 16,
      marginBottom: 12,
    },
    comingSoonText: {
      fontSize: 16,
      color: theme.colors.textSecondary,
      textAlign: "center",
      lineHeight: 24,
      marginBottom: 8,
    },
    comingSoonSubtext: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      textAlign: "center",
      lineHeight: 20,
    },
  });

