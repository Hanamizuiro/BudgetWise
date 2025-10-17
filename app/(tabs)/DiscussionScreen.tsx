import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
    FlatList,
    Image,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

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
        id: '1',
        title: 'Best budget-friendly restaurants near BSU?',
        content: 'Looking for recommendations for places under ₱200...',
        author: { name: 'Maria Santos' },
        category: 'Recommendations',
        replies: 12,
        likes: 24,
        timestamp: '2 hours ago',
    },
    {
        id: '2',
        title: 'New cafe opened on Main Street!',
        content: 'Just discovered this amazing new cafe with great coffee...',
        author: { name: 'Juan Dela Cruz' },
        category: 'News',
        replies: 5,
        likes: 18,
        timestamp: '5 hours ago',
    },
    {
        id: '3',
        title: 'Tips for eating healthy on a student budget',
        content: 'Share your favorite healthy and affordable meal spots...',
        author: { name: 'Sarah Chen' },
        category: 'Tips',
        replies: 23,
        likes: 45,
        timestamp: '1 day ago',
    },
];

const CATEGORIES = ['All', 'Recommendations', 'Reviews', 'Tips', 'News', 'Questions'];

export default function DiscussionScreen() {
    const { theme } = useTheme();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [refreshing, setRefreshing] = useState(false);
    const [posts] = useState<DiscussionPost[]>(MOCK_POSTS);

    const handleRefresh = () => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 1000);
    };

    const renderPost = ({ item }: { item: DiscussionPost }) => (
        <TouchableOpacity style={[styles.postCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} activeOpacity={0.7}>
            <View style={styles.postHeader}>
                <View style={styles.authorInfo}>
                    {item.author.avatar ? (
                        <Image source={{ uri: item.author.avatar }} style={styles.avatar} />
                    ) : (
                        <View style={[styles.avatarPlaceholder, { backgroundColor: theme.colors.background }]}>
                            <Ionicons name="person" size={20} color={theme.colors.textSecondary} />
                        </View>
                    )}
                    <View style={styles.authorDetails}>
                        <Text style={[styles.authorName, { color: theme.colors.text }]}>{item.author.name}</Text>
                        <Text style={[styles.timestamp, { color: theme.colors.textSecondary }]}>{item.timestamp}</Text>
                    </View>
                </View>
                <View style={[styles.categoryBadge, { backgroundColor: theme.colors.primaryLight }]}>
                    <Text style={[styles.categoryText, { color: theme.colors.primary }]}>{item.category}</Text>
                </View>
            </View>

            <Text style={[styles.postTitle, { color: theme.colors.text }]}>{item.title}</Text>
            <Text style={[styles.postContent, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                {item.content}
            </Text>

            <View style={styles.postFooter}>
                <View style={styles.stat}>
                    <Ionicons name="chatbubble-outline" size={18} color={theme.colors.textSecondary} />
                    <Text style={[styles.statText, { color: theme.colors.textSecondary }]}>{item.replies}</Text>
                </View>
                <View style={styles.stat}>
                    <Ionicons name="heart-outline" size={18} color={theme.colors.textSecondary} />
                    <Text style={[styles.statText, { color: theme.colors.textSecondary }]}>{item.likes}</Text>
                </View>
            </View>
        </TouchableOpacity>
    );

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Community</Text>
                <TouchableOpacity style={styles.newPostButton}>
                    <Ionicons name="add-circle" size={32} color={theme.colors.primary} />
                </TouchableOpacity>
            </View>

            {/* Search Bar */}
            <View style={[styles.searchContainer, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Ionicons name="search" size={20} color={theme.colors.textSecondary} style={styles.searchIcon} />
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
                        <TouchableOpacity
                            key={category}
                            style={[
                                styles.categoryChip,
                                { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                                isSelected && { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
                            ]}
                            onPress={() => setSelectedCategory(category)}
                            activeOpacity={0.7}
                        >
                            <Text
                                style={[
                                    styles.categoryChipText,
                                    { color: theme.colors.text },
                                    isSelected && { color: '#FFFFFF' },
                                ]}
                            >
                                {category}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>

            {/* Posts List */}
            <FlatList
                data={posts}
                renderItem={renderPost}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContainer}
                refreshControl={
                    <RefreshControl 
                        refreshing={refreshing} 
                        onRefresh={handleRefresh}
                        colors={[theme.colors.primary]}
                        tintColor={theme.colors.primary}
                    />
                }
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Ionicons name="chatbubbles-outline" size={64} color={theme.colors.border} />
                        <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No discussions yet</Text>
                        <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>Be the first to start a conversation!</Text>
                    </View>
                }
            />

            {/* Coming Soon Overlay */}
            <View style={styles.comingSoonOverlay}>
                <View style={styles.comingSoonCard}>
                    <Ionicons name="hammer-outline" size={48} color="#4CAF50" />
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

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F5F5F5',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 16,
        backgroundColor: 'white',
        borderBottomWidth: 1,
        borderBottomColor: '#E0E0E0',
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#212121',
    },
    newPostButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        marginHorizontal: 20,
        marginTop: 16,
        marginBottom: 12,
        paddingHorizontal: 16,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#E0E0E0',
    },
    searchIcon: {
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        paddingVertical: 12,
        fontSize: 16,
        color: '#212121',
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
        backgroundColor: 'white',
        borderWidth: 1,
        borderColor: '#E0E0E0',
        marginRight: 8,
    },
    categoryChipActive: {
        backgroundColor: '#4CAF50',
        borderColor: '#4CAF50',
    },
    categoryChipText: {
        fontSize: 14,
        fontWeight: '500',
        color: '#757575',
    },
    categoryChipTextActive: {
        color: 'white',
        fontWeight: '600',
    },
    listContainer: {
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    postCard: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E0E0E0',
    },
    postHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    authorInfo: {
        flexDirection: 'row',
        alignItems: 'center',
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
        backgroundColor: '#F5F5F5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    authorDetails: {
        flex: 1,
    },
    authorName: {
        fontSize: 14,
        fontWeight: '600',
        color: '#212121',
    },
    timestamp: {
        fontSize: 12,
        color: '#757575',
    },
    categoryBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
        backgroundColor: '#E8F5E9',
    },
    categoryText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#2E7D32',
    },
    postTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#212121',
        marginBottom: 8,
    },
    postContent: {
        fontSize: 14,
        color: '#757575',
        lineHeight: 20,
        marginBottom: 12,
    },
    postFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F5F5F5',
    },
    stat: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    statText: {
        fontSize: 14,
        color: '#757575',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 80,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: '#424242',
        marginTop: 16,
        marginBottom: 8,
    },
    emptyText: {
        fontSize: 16,
        color: '#757575',
    },
    comingSoonOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    comingSoonCard: {
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 32,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
        maxWidth: 400,
    },
    comingSoonTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#212121',
        marginTop: 16,
        marginBottom: 12,
    },
    comingSoonText: {
        fontSize: 16,
        color: '#424242',
        textAlign: 'center',
        lineHeight: 24,
        marginBottom: 8,
    },
    comingSoonSubtext: {
        fontSize: 14,
        color: '#757575',
        textAlign: 'center',
        lineHeight: 20,
    },
});
