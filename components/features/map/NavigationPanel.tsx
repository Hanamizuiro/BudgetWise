import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface NavigationPanelProps {
    currentInstruction?: string;
    distanceToNext?: number;
    distanceToDestination?: number;
    estimatedTime?: number;
    onEndNavigation: () => void;
    maneuverType?: string; // e.g., 'turn', 'depart', 'arrive', etc.
    maneuverModifier?: string; // e.g., 'left', 'right', 'straight', etc.
    nextInstruction?: string; // Preview of next turn
    currentSpeed?: number; // Speed in m/s
}

function NavigationPanel({
    currentInstruction = 'Follow the route',
    distanceToNext = 0,
    distanceToDestination = 0,
    estimatedTime = 0,
    onEndNavigation,
    maneuverType,
    maneuverModifier,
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

    // Generate clean instruction text from maneuver type and modifier
    const displayInstruction = useMemo(() => {
        // Only fall back to currentInstruction if we have neither type nor modifier
        if (!maneuverType && !maneuverModifier) return currentInstruction;
        
        const type = (maneuverType || '').toLowerCase();
        const modifier = (maneuverModifier || '').toLowerCase();
        
        // Arrival
        if (type.includes('arrive')) {
            return 'Arrive at your destination';
        }
        
        // Departure
        if (type.includes('depart')) {
            if (modifier.includes('left')) return 'Start by turning left';
            if (modifier.includes('right')) return 'Start by turning right';
            return 'Head straight';
        }
        
        // Turns
        if (type.includes('turn')) {
            if (modifier.includes('sharp') && modifier.includes('left')) return 'Sharp left turn';
            if (modifier.includes('sharp') && modifier.includes('right')) return 'Sharp right turn';
            if (modifier.includes('slight') && modifier.includes('left')) return 'Slight left';
            if (modifier.includes('slight') && modifier.includes('right')) return 'Slight right';
            if (modifier.includes('left')) return 'Turn left';
            if (modifier.includes('right')) return 'Turn right';
            // If we have turn but no clear modifier, check if it's straight
            if (modifier.includes('straight')) return 'Continue straight';
        }
        
        // New / Notification (Mapbox sometimes uses "new name")
        if (type.includes('new name')) {
            if (modifier.includes('straight')) return 'Continue straight';
            if (modifier.includes('left')) return 'Continue left';
            if (modifier.includes('right')) return 'Continue right';
        }
        
        // Merge
        if (type.includes('merge')) {
            if (modifier.includes('left')) return 'Merge left';
            if (modifier.includes('right')) return 'Merge right';
            return 'Merge';
        }
        
        // Fork
        if (type.includes('fork')) {
            if (modifier.includes('left')) return 'Keep left at the fork';
            if (modifier.includes('right')) return 'Keep right at the fork';
            return 'Continue at fork';
        }
        
        // Roundabout
        if (type.includes('roundabout')) {
            return 'Enter roundabout';
        }
        
        // Continue / Straight (check modifier first for more specific direction)
        if (modifier.includes('straight') || type.includes('continue')) {
            return 'Continue straight';
        }
        
        // U-turn
        if (modifier.includes('uturn') || type.includes('uturn')) {
            return 'Make a U-turn';
        }
        
        // If we have a modifier but couldn't match above, use it directly
        if (modifier) {
            if (modifier.includes('left')) return 'Turn left';
            if (modifier.includes('right')) return 'Turn right';
            if (modifier.includes('straight')) return 'Continue straight';
        }
        
        // Last resort: use original instruction but clean up compass directions
        const cleanedInstruction = currentInstruction
            .replace(/\b(head|turn|walk)\s+(east|west|north|south)\b/gi, (match, action, direction) => {
                // We have a maneuver but couldn't map it - at least remove compass words
                return `${action} ahead`;
            });
        
        return cleanedInstruction;
    }, [maneuverType, maneuverModifier, currentInstruction]);

    // Memoize icon calculation to prevent flicker
    const maneuverIcon = useMemo((): keyof typeof Ionicons.glyphMap => {
        if (!maneuverModifier && !maneuverType) return 'navigate';
        
        const modifier = (maneuverModifier || '').toLowerCase();
        const type = (maneuverType || '').toLowerCase();
        
        if (modifier.includes('left')) return 'arrow-back';
        if (modifier.includes('right')) return 'arrow-forward';
        if (modifier.includes('straight') || type.includes('continue')) return 'arrow-up';
        if (type.includes('arrive')) return 'flag';
        if (type.includes('depart')) return 'play';
        if (type.includes('roundabout')) return 'repeat';
        if (modifier.includes('uturn') || type.includes('uturn')) return 'return-up-back';
        
        return 'navigate';
    }, [maneuverType, maneuverModifier]);

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.surface, ...theme.shadows.lg }]}>
            {/* Main Navigation Instructions */}
            <View style={styles.instructionRow}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.primary }]}>
                    <Ionicons name={maneuverIcon} size={28} color="#FFFFFF" />
                </View>
                <View style={styles.instructionText}>
                    <Text style={[styles.instruction, { color: theme.colors.text }]} numberOfLines={2}>
                        {displayInstruction}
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

export default React.memo(NavigationPanel);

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
