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
    maneuverType?: string;
    maneuverModifier?: string;
    nextInstruction?: string;
}

function NavigationPanel({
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
        if (remainingMins === 0) {
            return `${hours} hr`;
        }
        return `${hours} hr ${remainingMins} min`;
    };

    // Calculate estimated arrival time
    const arrivalTime = useMemo(() => {
        const now = new Date();
        const arrival = new Date(now.getTime() + estimatedTime * 1000);
        return arrival.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, [estimatedTime]);

    return (
        <View style={styles.wrapper}>
            <View style={[styles.container, { backgroundColor: theme.colors.surface, ...theme.shadows.lg }]}>
                {/* Close Button */}
                <TouchableOpacity 
                    style={[styles.closeButton, { backgroundColor: theme.colors.textSecondary }]}
                    onPress={onEndNavigation}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="close" size={22} color="#FFFFFF" />
                </TouchableOpacity>

                {/* Center Content - Time and Distance */}
                <View style={styles.centerContent}>
                    <Text style={[styles.timeText, { color: theme.colors.text }]}>
                        {formatTime(estimatedTime)}
                    </Text>
                    <Text style={[styles.detailsText, { color: theme.colors.textSecondary }]}>
                        {formatDistance(distanceToDestination)} • {arrivalTime}
                    </Text>
                </View>

                {/* Spacer for symmetry */}
                <View style={styles.spacer} />
            </View>
        </View>
    );
}

export default React.memo(NavigationPanel);

const styles = StyleSheet.create({
    wrapper: {
        position: 'absolute',
        top: 50,
        left: 0,
        right: 0,
        alignItems: 'center',
        zIndex: 100,
    },
    container: {
        borderRadius: 28,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 12,
        minWidth: 280,
        maxWidth: '90%',
    },
    closeButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    centerContent: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    timeText: {
        fontSize: 22,
        fontWeight: '700',
        letterSpacing: 0.3,
    },
    detailsText: {
        fontSize: 13,
        fontWeight: '500',
        marginTop: 2,
    },
    spacer: {
        width: 40,
    },
});
