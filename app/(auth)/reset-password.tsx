import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { updatePassword } from '@/services/authService';
import { supabase } from '@/services/supabase';
import { logger } from '@/utils/logger';
import { safeReplace } from '@/utils/router';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    ActivityIndicator,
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
    const { showAlert, AlertComponent } = useCustomAlert();
    const { mode } = useLocalSearchParams<{ mode?: string }>();
    const isChangeMode = mode === 'change';
    const isRecoveryMode = !isChangeMode;
    const colors = theme.colors;

    const [currentPassword, setCurrentPassword] = useState('');
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const validatePassword = (password: string): string | null => {
        if (password.length < 8) {
            return 'Password must be at least 8 characters long';
        }
        // Add more security: check for at least one letter and one number
        const hasLetter = /[a-zA-Z]/.test(password);
        const hasNumber = /\d/.test(password);
        if (!hasLetter || !hasNumber) {
            return 'Password must contain at least one letter and one number';
        }
        return null;
    };

    const handleResetPassword = async () => {
        const trimmedCurrentPassword = currentPassword.trim();
        const trimmedNewPassword = newPassword.trim();
        const trimmedConfirmPassword = confirmPassword.trim();

        // Validation
    if (isChangeMode && !trimmedCurrentPassword) {
            showAlert({
                title: 'Current Password Required',
                message: 'Please enter your current password.',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        if (!trimmedNewPassword || !trimmedConfirmPassword) {
            showAlert({
                title: 'Error',
                message: 'Please fill in all fields',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        const passwordError = validatePassword(trimmedNewPassword);
        if (passwordError) {
            showAlert({
                title: 'Invalid Password',
                message: passwordError,
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        if (trimmedNewPassword !== trimmedConfirmPassword) {
            showAlert({
                title: 'Error',
                message: 'Passwords do not match',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        setIsLoading(true);

        try {
            // First, check if we have a valid session
            const { data: { session }, error: sessionError } = await supabase.auth.getSession();
            
            if (sessionError || !session) {
                showAlert({
                    title: 'Session Expired',
                    message: 'Your password reset link has expired or is invalid. Please request a new password reset link.',
                    buttons: [
                        {
                            text: 'OK',
                            onPress: () => safeReplace('/(auth)/login'),
                        },
                    ],
                });
                return;
            }

            if (isChangeMode) {
                const userEmail = session.user?.email;
                if (!userEmail) {
                    showAlert({
                        title: 'Error',
                        message: 'Unable to verify your account. Please sign in again.',
                        buttons: [{ text: 'OK' }],
                    });
                    return;
                }

                const { error: reauthError } = await supabase.auth.signInWithPassword({
                    email: userEmail,
                    password: trimmedCurrentPassword,
                });

                if (reauthError) {
                    showAlert({
                        title: 'Incorrect Password',
                        message: 'Your current password is incorrect. Please try again.',
                        buttons: [{ text: 'OK' }],
                    });
                    return;
                }
            }

            const { error } = await updatePassword(trimmedNewPassword);

            if (error) {
                logger.error('[ResetPassword] Error updating password:', error);
                showAlert({
                    title: 'Error',
                    message: error.message || 'Failed to update password',
                    buttons: [{ text: 'OK' }],
                });
            } else {
                await supabase.auth.signOut({ scope: 'local' });
                showAlert({
                    title: 'Success',
                    message: 'Your password has been updated successfully! Please sign in with your new password.',
                    buttons: [
                        {
                            text: 'OK',
                            onPress: () => {
                                router.replace('/(auth)/login' as any);
                            },
                        },
                    ],
                });
            }
        } catch (error: any) {
            logger.error('[ResetPassword] Unexpected error:', error);
            showAlert({
                title: 'Error',
                message: error?.message || 'An unexpected error occurred. Please try again.',
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            {AlertComponent}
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
                            {isRecoveryMode
                                ? 'Your reset link is active. Choose a new password below.'
                                : 'For security, confirm your current password before setting a new one.'}
                        </ThemedText>
                    </View>

                    {/* Current Password Input (only when not in recovery mode) */}
                    {isChangeMode && (
                        <View style={styles.inputGroup}>
                            <ThemedText variant="body" weight="medium" style={styles.label}>
                                Current Password
                            </ThemedText>
                            <View style={[styles.inputContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                <Ionicons name="lock-closed-outline" size={20} color={colors.textSecondary} />
                                <TextInput
                                    style={[styles.input, { color: colors.text }]}
                                    placeholder="Enter current password"
                                    placeholderTextColor={colors.textSecondary}
                                    value={currentPassword}
                                    onChangeText={setCurrentPassword}
                                    secureTextEntry={!showCurrentPassword}
                                    autoCapitalize="none"
                                    editable={!isLoading}
                                />
                                <TouchableOpacity onPress={() => setShowCurrentPassword(!showCurrentPassword)}>
                                    <Ionicons
                                        name={showCurrentPassword ? 'eye-off-outline' : 'eye-outline'}
                                        size={20}
                                        color={colors.textSecondary}
                                    />
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}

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
                                name={newPassword.length >= 8 ? 'checkmark-circle' : 'ellipse-outline'}
                                size={16}
                                color={newPassword.length >= 8 ? colors.success : colors.textSecondary}
                            />
                            <ThemedText variant="small" color="secondary">
                                At least 8 characters
                            </ThemedText>
                        </View>
                        <View style={styles.requirement}>
                            <Ionicons
                                name={/[a-zA-Z]/.test(newPassword) && /\d/.test(newPassword) ? 'checkmark-circle' : 'ellipse-outline'}
                                size={16}
                                color={/[a-zA-Z]/.test(newPassword) && /\d/.test(newPassword) ? colors.success : colors.textSecondary}
                            />
                            <ThemedText variant="small" color="secondary">
                                Contains letters and numbers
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
