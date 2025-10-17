import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface NavigationPanelProps {
    currentInstruction?: string;
    distanceToNext?: number;
    distanceToDestination?: number;
    estimatedTime?: number;
    onEndNavigation: () => void;
}

export default function NavigationPanel({
    currentInstruction = 'Follow the route',
    distanceToNext = 0,
    distanceToDestination = 0,
    estimatedTime = 0,
    onEndNavigation,
}: NavigationPanelProps) {
    const { theme } = useTheme();

    const formatDistance = (meters: number) => {
        if (meters < 1000) {
            return `${Math.round(meters)} m`;
        }
        return `${(meters / 1000).toFixed(1)} km`;
    };

    const formatTime = (seconds: number) => {
        const mins = Math.round(seconds / 60);
        if (mins < 60) {
            return `${mins} min`;
        }
        const hours = Math.floor(mins / 60);
        const remainingMins = mins % 60;
        return `${hours}h ${remainingMins}m`;
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.surface, ...theme.shadows.lg }]}>
            {/* Navigation Instructions */}
            <View style={styles.instructionRow}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.primary }]}>
                    <Ionicons name="navigate" size={24} color="#FFFFFF" />
                </View>
                <View style={styles.instructionText}>
                    <Text style={[styles.instruction, { color: theme.colors.text }]}>
                        {currentInstruction}
                    </Text>
                    {distanceToNext > 0 && (
                        <Text style={[styles.distance, { color: theme.colors.textSecondary }]}>
                            in {formatDistance(distanceToNext)}
                        </Text>
                    )}
                </View>
            </View>

            {/* Trip Info */}
            <View style={[styles.tripInfo, { borderTopColor: theme.colors.border }]}>
                <View style={styles.infoItem}>
                    <Ionicons name="location" size={16} color={theme.colors.primary} />
                    <Text style={[styles.infoText, { color: theme.colors.textSecondary }]}>
                        {formatDistance(distanceToDestination)}
                    </Text>
                </View>
                <View style={styles.infoItem}>
                    <Ionicons name="time" size={16} color={theme.colors.primary} />
                    <Text style={[styles.infoText, { color: theme.colors.textSecondary }]}>
                        {formatTime(estimatedTime)}
                    </Text>
                </View>
                <TouchableOpacity 
                    style={[styles.endButton, { backgroundColor: theme.colors.error }]}
                    onPress={onEndNavigation}
                >
                    <Ionicons name="close-circle" size={20} color="#FFFFFF" />
                    <Text style={styles.endText}>End</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 120,
        left: 16,
        right: 16,
        borderRadius: 16,
        padding: 16,
    },
    instructionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    iconCircle: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    instructionText: {
        flex: 1,
    },
    instruction: {
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 4,
    },
    distance: {
        fontSize: 14,
    },
    tripInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 16,
        paddingTop: 16,
        borderTopWidth: 1,
    },
    infoItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    infoText: {
        fontSize: 14,
        fontWeight: '500',
    },
    endButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
    },
    endText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#FFFFFF',
    },
});
