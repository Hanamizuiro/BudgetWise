import * as Location from 'expo-location';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { haptics } from '@/utils/haptics';
import { logger } from '@/utils/logger';

interface LocationPickerButtonProps {
    onLocationPicked: (latitude: string, longitude: string) => void;
    currentLatitude?: string;
    currentLongitude?: string;
    disabled?: boolean;
}

export const LocationPickerButton: React.FC<LocationPickerButtonProps> = ({
    onLocationPicked,
    currentLatitude,
    currentLongitude,
    disabled = false,
}) => {
    const { theme } = useTheme();
    const [isGettingLocation, setIsGettingLocation] = useState(false);
    const [locationError, setLocationError] = useState<string | null>(null);

    const getCurrentLocation = async () => {
        setLocationError(null);
        setIsGettingLocation(true);
        haptics.light();

        try {
            // Request location permissions
            logger.log('[LocationPicker] Requesting location permissions...');
            const { status } = await Location.requestForegroundPermissionsAsync();

            if (status !== 'granted') {
                logger.warn('[LocationPicker] Location permission denied');
                setLocationError('Location permission denied. Please enable location access in settings.');
                haptics.error();
                return;
            }

            // Get current position with high accuracy
            logger.log('[LocationPicker] Getting current position...');
            const location = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Highest,
            });

            const lat = location.coords.latitude.toFixed(6);
            const lng = location.coords.longitude.toFixed(6);

            logger.log('[LocationPicker] Location obtained:', { lat, lng });

            // Success haptic feedback
            haptics.success();

            // Pass coordinates to parent
            onLocationPicked(lat, lng);
        } catch (error) {
            logger.error('[LocationPicker] Error getting location:', error);
            setLocationError('Failed to get location. Please try again or enter manually.');
            haptics.error();
        } finally {
            setIsGettingLocation(false);
        }
    };

    const hasCoordinates = currentLatitude && currentLongitude;

    return (
        <View style={styles.container}>
            <TouchableOpacity
                style={[
                    styles.button,
                    {
                        backgroundColor: disabled ? theme.colors.border : theme.colors.primary,
                        opacity: disabled ? 0.5 : 1,
                    },
                ]}
                onPress={getCurrentLocation}
                disabled={disabled || isGettingLocation}
                activeOpacity={0.7}
            >
                {isGettingLocation ? (
                    <>
                        <ActivityIndicator color={theme.colors.textInverse} size="small" />
                        <Text style={[styles.buttonText, { color: theme.colors.textInverse }]}>Getting Location...</Text>
                    </>
                ) : (
                    <>
                        <Ionicons name="location" size={20} color={theme.colors.textInverse} />
                        <Text style={[styles.buttonText, { color: theme.colors.textInverse }]}>Use Current Location</Text>
                    </>
                )}
            </TouchableOpacity>

            {/* Display picked coordinates */}
            {hasCoordinates && (
                <View style={[styles.coordinatesDisplay, { backgroundColor: theme.colors.surface, borderColor: theme.colors.success }]}>
                    <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
                    <View style={styles.coordinatesText}>
                        <ThemedText variant="small" weight="medium">
                            Location Set
                        </ThemedText>
                        <ThemedText variant="small" color="secondary">
                            {currentLatitude}, {currentLongitude}
                        </ThemedText>
                    </View>
                </View>
            )}

            {/* Error message */}
            {locationError && (
                <View style={[styles.errorContainer, { backgroundColor: '#FFEBEE' }]}>
                    <Ionicons name="alert-circle" size={16} color="#D32F2F" />
                    <Text style={styles.errorText}>{locationError}</Text>
                </View>
            )}

            {/* Helper text */}
            {!hasCoordinates && !locationError && (
                <View style={styles.helperContainer}>
                    <Ionicons name="information-circle-outline" size={16} color={theme.colors.textSecondary} />
                    <ThemedText variant="small" color="secondary" style={styles.helperText}>
                        Tap the button to automatically get your current location, or enter coordinates manually below.
                    </ThemedText>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginBottom: 16,
    },
    button: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        paddingHorizontal: 20,
        borderRadius: 12,
        gap: 8,
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    buttonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: '600',
    },
    coordinatesDisplay: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        padding: 12,
        borderRadius: 8,
        gap: 10,
        borderWidth: 1,
        // borderColor set dynamically
    },
    coordinatesText: {
        flex: 1,
    },
    errorContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        padding: 12,
        borderRadius: 8,
        gap: 8,
        borderWidth: 1,
        // borderColor and color set dynamically
    },
    errorText: {
        flex: 1,
        fontSize: 13,
        // color set dynamically
        lineHeight: 18,
    },
    helperContainer: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginTop: 8,
        gap: 6,
    },
    helperText: {
        flex: 1,
        lineHeight: 18,
    },
});
