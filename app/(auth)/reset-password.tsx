import { ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts/ThemeContext';
import { updatePassword } from '@/services/authService';
import { supabase } from '@/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ResetPasswordScreen() {
    const { theme } = useTheme();
    const router = useRouter();
    const colors = theme.colors;

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const validatePassword = (password: string): string | null => {
        if (password.length < 6) {
            return 'Password must be at least 6 characters long';
        }
        return null;
    };

    const handleResetPassword = async () => {
        console.log('[ResetPassword] Starting password update...');
        
        // Validation
        if (!newPassword || !confirmPassword) {
            Alert.alert('Error', 'Please fill in all fields');
            return;
        }

        const passwordError = validatePassword(newPassword);
        if (passwordError) {
            Alert.alert('Invalid Password', passwordError);
            return;
        }

        if (newPassword !== confirmPassword) {
            Alert.alert('Error', 'Passwords do not match');
            return;
        }

        setIsLoading(true);

        try {
            console.log('[ResetPassword] Calling updatePassword...');
            const { error } = await updatePassword(newPassword);
            console.log('[ResetPassword] updatePassword result:', { hasError: !!error, error });

            if (error) {
                console.error('[ResetPassword] Error updating password:', error);
                Alert.alert('Error', error.message || 'Failed to update password');
            } else {
                console.log('[ResetPassword] Password updated successfully');
                Alert.alert(
                    'Success',
                    'Your password has been updated successfully! Please sign in with your new password.',
                    [
                        {
                            text: 'OK',
                            onPress: async () => {
                                console.log('[ResetPassword] Signing out and navigating to login');
                                // Sign out to clear the recovery session, then redirect to login
                                await supabase.auth.signOut();
                                router.replace('/(auth)/login' as any);
                            },
                        },
                    ]
                );
            }
        } catch (error: any) {
            console.error('[ResetPassword] Unexpected error:', error);
            Alert.alert('Error', error?.message || 'An unexpected error occurred. Please try again.');
        } finally {
            console.log('[ResetPassword] Setting loading to false');
            setIsLoading(false);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <KeyboardAvoidingView
                style={styles.keyboardView}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={[styles.iconContainer, { backgroundColor: colors.primary }]}>
                            <Ionicons name="lock-closed" size={32} color="#fff" />
                        </View>
                        <ThemedText variant="h2" weight="bold" style={styles.title}>
                            Reset Password
                        </ThemedText>
                        <ThemedText variant="body" color="secondary" style={styles.subtitle}>
                            Enter your new password below
                        </ThemedText>
                    </View>

                    {/* Security Badge */}
                    <View style={[styles.securityBadge, { backgroundColor: colors.successBackground }]}>
                        <Ionicons name="shield-checkmark" size={20} color={colors.success} />
                        <ThemedText variant="small" style={{ color: colors.success }}>
                            Your link has been verified. You can now set a new password.
                        </ThemedText>
                    </View>

                    {/* New Password Input */}
                    <View style={styles.inputGroup}>
                        <ThemedText variant="body" weight="medium" style={styles.label}>
                            New Password
                        </ThemedText>
                        <View style={[styles.inputContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                            <Ionicons name="lock-closed-outline" size={20} color={colors.textSecondary} />
                            <TextInput
                                style={[styles.input, { color: colors.text }]}
                                placeholder="Enter new password"
                                placeholderTextColor={colors.textSecondary}
                                value={newPassword}
                                onChangeText={setNewPassword}
                                secureTextEntry={!showNewPassword}
                                autoCapitalize="none"
                                editable={!isLoading}
                            />
                            <TouchableOpacity onPress={() => setShowNewPassword(!showNewPassword)}>
                                <Ionicons
                                    name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                                    size={20}
                                    color={colors.textSecondary}
                                />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Confirm Password Input */}
                    <View style={styles.inputGroup}>
                        <ThemedText variant="body" weight="medium" style={styles.label}>
                            Confirm New Password
                        </ThemedText>
                        <View style={[styles.inputContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                            <Ionicons name="lock-closed-outline" size={20} color={colors.textSecondary} />
                            <TextInput
                                style={[styles.input, { color: colors.text }]}
                                placeholder="Confirm new password"
                                placeholderTextColor={colors.textSecondary}
                                value={confirmPassword}
                                onChangeText={setConfirmPassword}
                                secureTextEntry={!showConfirmPassword}
                                autoCapitalize="none"
                                editable={!isLoading}
                            />
                            <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                                <Ionicons
                                    name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                                    size={20}
                                    color={colors.textSecondary}
                                />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Password Requirements */}
                    <View style={[styles.requirementsBox, { backgroundColor: colors.surfaceVariant }]}>
                        <ThemedText variant="small" color="secondary" weight="medium">
                            Password Requirements:
                        </ThemedText>
                        <View style={styles.requirement}>
                            <Ionicons
                                name={newPassword.length >= 6 ? 'checkmark-circle' : 'ellipse-outline'}
                                size={16}
                                color={newPassword.length >= 6 ? colors.success : colors.textSecondary}
                            />
                            <ThemedText variant="small" color="secondary">
                                At least 6 characters
                            </ThemedText>
                        </View>
                        <View style={styles.requirement}>
                            <Ionicons
                                name={newPassword && confirmPassword && newPassword === confirmPassword ? 'checkmark-circle' : 'ellipse-outline'}
                                size={16}
                                color={newPassword && confirmPassword && newPassword === confirmPassword ? colors.success : colors.textSecondary}
                            />
                            <ThemedText variant="small" color="secondary">
                                Passwords match
                            </ThemedText>
                        </View>
                    </View>

                    {/* Reset Button */}
                    <TouchableOpacity
                        style={[
                            styles.resetButton,
                            { backgroundColor: colors.primary },
                            isLoading && styles.disabledButton,
                        ]}
                        onPress={handleResetPassword}
                        disabled={isLoading}
                    >
                        {isLoading ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <>
                                <Ionicons name="checkmark-circle" size={22} color="#fff" />
                                <ThemedText variant="body" weight="bold" style={styles.resetButtonText}>
                                    Update Password
                                </ThemedText>
                            </>
                        )}
                    </TouchableOpacity>

                    {/* Cancel Button */}
                    <TouchableOpacity
                        style={styles.cancelButton}
                        onPress={() => router.back()}
                        disabled={isLoading}
                    >
                        <ThemedText variant="body" color="secondary">
                            Cancel
                        </ThemedText>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    keyboardView: {
        flex: 1,
    },
    scrollContent: {
        padding: 24,
    },
    header: {
        alignItems: 'center',
        marginBottom: 32,
        marginTop: 20,
    },
    iconContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    title: {
        marginBottom: 8,
        textAlign: 'center',
    },
    subtitle: {
        textAlign: 'center',
    },
    securityBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 12,
        gap: 12,
        marginBottom: 24,
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        marginBottom: 8,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 12,
    },
    input: {
        flex: 1,
        fontSize: 16,
    },
    requirementsBox: {
        padding: 16,
        borderRadius: 12,
        marginBottom: 24,
        gap: 8,
    },
    requirement: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 4,
    },
    resetButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderRadius: 12,
        gap: 8,
        marginBottom: 12,
    },
    resetButtonText: {
        color: '#fff',
    },
    disabledButton: {
        opacity: 0.6,
    },
    cancelButton: {
        alignItems: 'center',
        paddingVertical: 12,
    },
});
