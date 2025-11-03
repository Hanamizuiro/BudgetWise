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
    maneuverType?: string; // e.g., 'turn left', 'turn right', 'straight', etc.
    nextInstruction?: string; // Preview of next turn
    currentSpeed?: number; // Speed in m/s
}

export default function NavigationPanel({
    currentInstruction = 'Follow the route',
    distanceToNext = 0,
    distanceToDestination = 0,
    estimatedTime = 0,
    onEndNavigation,
    maneuverType,
    nextInstruction,
    currentSpeed = 0,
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

    const formatSpeed = (metersPerSecond: number) => {
        const kmh = (metersPerSecond * 3.6).toFixed(0);
        return `${kmh} km/h`;
    };

    // Get appropriate icon based on maneuver type
    const getManeuverIcon = (): keyof typeof Ionicons.glyphMap => {
        if (!maneuverType) return 'navigate';
        
        const type = maneuverType.toLowerCase();
        if (type.includes('left')) return 'arrow-back';
        if (type.includes('right')) return 'arrow-forward';
        if (type.includes('straight') || type.includes('continue')) return 'arrow-up';
        if (type.includes('arrive') || type.includes('destination')) return 'flag';
        if (type.includes('depart')) return 'play';
        if (type.includes('roundabout')) return 'repeat';
        if (type.includes('u-turn') || type.includes('uturn')) return 'return-up-back';
        
        return 'navigate';
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.surface, ...theme.shadows.lg }]}>
            {/* Main Navigation Instructions */}
            <View style={styles.instructionRow}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.primary }]}>
                    <Ionicons name={getManeuverIcon()} size={28} color="#FFFFFF" />
                </View>
                <View style={styles.instructionText}>
                    <Text style={[styles.instruction, { color: theme.colors.text }]} numberOfLines={2}>
                        {currentInstruction}
                    </Text>
                    {distanceToNext > 0 && (
                        <Text style={[styles.distanceNext, { color: theme.colors.primary }]}>
                            {formatDistance(distanceToNext)}
                        </Text>
                    )}
                </View>
            </View>

            {/* Next Turn Preview (if available) */}
            {nextInstruction && (
                <View style={[styles.nextTurnContainer, { backgroundColor: theme.colors.background }]}>
                    <Ionicons name="information-circle-outline" size={16} color={theme.colors.textSecondary} />
                    <Text style={[styles.nextTurnText, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                        Then {nextInstruction}
                    </Text>
                </View>
            )}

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
                {currentSpeed > 0 && (
                    <View style={styles.infoItem}>
                        <Ionicons name="speedometer" size={16} color={theme.colors.primary} />
                        <Text style={[styles.infoText, { color: theme.colors.textSecondary }]}>
                            {formatSpeed(currentSpeed)}
                        </Text>
                    </View>
                )}
                <TouchableOpacity 
                    style={[styles.endButton, { backgroundColor: theme.colors.error }]}
                    onPress={onEndNavigation}
                >
                    <Ionicons name="close-circle" size={20} color="#FFFFFF" />
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 60,
        left: 16,
        right: 16,
        borderRadius: 20,
        padding: 20,
    },
    instructionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    iconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
        elevation: 4,
    },
    instructionText: {
        flex: 1,
    },
    instruction: {
        fontSize: 20,
        fontWeight: '700',
        marginBottom: 6,
        lineHeight: 26,
    },
    distanceNext: {
        fontSize: 18,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    nextTurnContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
        padding: 12,
        borderRadius: 12,
    },
    nextTurnText: {
        fontSize: 13,
        fontWeight: '500',
        flex: 1,
    },
    tripInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 16,
        paddingTop: 16,
        borderTopWidth: 1,
        gap: 12,
    },
    infoItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    infoText: {
        fontSize: 14,
        fontWeight: '600',
    },
    endButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
        elevation: 4,
    },
});
