import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from '@expo/vector-icons';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface DiscussionTabProps {
    restaurantId: string;
}

export default function DiscussionTab({ restaurantId }: DiscussionTabProps) {
    const { theme } = useTheme();
    
    return (
        <BottomSheetScrollView 
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.container}
        >
            <View style={styles.comingSoonContainer}>
                <Ionicons name="chatbubbles-outline" size={64} color={theme.colors.textSecondary} />
                <Text style={[styles.comingSoonTitle, { color: theme.colors.text }]}>Community Discussions</Text>
                <Text style={[styles.comingSoonText, { color: theme.colors.textSecondary }]}>
                    Share tips, ask questions, and connect with other diners.
                </Text>
                <Text style={[styles.comingSoonSubtext, { color: theme.colors.textSecondary }]}>Coming Soon!</Text>
            </View>

            <SimplePressable style={[styles.fullDiscussionButton, { borderColor: theme.colors.primary }]}>
                <Ionicons name="arrow-forward-circle-outline" size={20} color={theme.colors.primary} />
                <Text style={[styles.fullDiscussionText, { color: theme.colors.primary }]}>View All Discussions</Text>
            </SimplePressable>
        </BottomSheetScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    comingSoonContainer: {
        alignItems: 'center',
        paddingHorizontal: 40,
    },
    comingSoonTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#212121',
        marginTop: 20,
        marginBottom: 12,
        textAlign: 'center',
    },
    comingSoonText: {
        fontSize: 16,
        color: '#757575',
        textAlign: 'center',
        lineHeight: 24,
        marginBottom: 8,
    },
    comingSoonSubtext: {
        fontSize: 14,
        color: '#BDBDBD',
        fontStyle: 'italic',
    },
    fullDiscussionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 32,
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 24,
        borderWidth: 2,
        borderColor: '#4CAF50',
    },
    fullDiscussionText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#4CAF50',
    },
});

