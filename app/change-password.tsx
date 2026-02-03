import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { changePasswordSchema, type ChangePasswordFormData } from '@/lib/validations';
import { reauthenticateWithPassword, updatePassword } from '@/services/authService';
import { haptics } from '@/utils/haptics';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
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

export default function ChangePasswordScreen() {
    const { theme } = useTheme();
    const router = useRouter();
    const { user } = useAuth();
    const { showAlert, AlertComponent } = useCustomAlert();
    const colors = theme.colors;

    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    // React Hook Form with Zod validation
    const {
        control,
        handleSubmit,
        formState: { errors },
    } = useForm<ChangePasswordFormData>({
        resolver: zodResolver(changePasswordSchema),
        defaultValues: {
            currentPassword: '',
            newPassword: '',
            confirmPassword: '',
        },
    });

    const onSubmit = async (data: ChangePasswordFormData) => {
        if (data.currentPassword === data.newPassword) {
            showAlert({
                title: 'Same Password',
                message: 'Your new password must be different from your current password.',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        setIsLoading(true);

        try {
            // First, re-authenticate user with current password
            logger.log('[ChangePassword] Re-authenticating user...');
            
            if (!user?.email) {
                showAlert({
                    title: 'Error',
                    message: 'Unable to verify your identity. Please try logging in again.',
                    buttons: [{ text: 'OK' }],
                });
                setIsLoading(false);
                return;
            }
            
            const reauth = await reauthenticateWithPassword(user.email, data.currentPassword);

            if (reauth.error || !reauth.success) {
                logger.error('[ChangePassword] Re-authentication failed:', reauth.error);
                showAlert({
                    title: 'Authentication Failed',
                    message: 'Current password is incorrect. Please try again.',
                    buttons: [{ text: 'OK' }],
                });
                setIsLoading(false);
                return;
            }

            // Now update the password
            logger.log('[ChangePassword] Updating password...');
            const result = await updatePassword(data.newPassword);

            if (result.error) {
                logger.error('[ChangePassword] Password update failed:', result.error);
                showAlert({
                    title: 'Password Update Failed',
                    message: result.error?.message || 'Could not update password. Please try again.',
                    buttons: [{ text: 'OK' }],
                });
            } else {
                logger.log('[ChangePassword] Password updated successfully');
                haptics.success();
                showAlert({
                    title: 'Password Changed',
                    message: 'Your password has been successfully changed.',
                    buttons: [
                        {
                            text: 'OK',
                            onPress: () => router.back(),
                        },
                    ],
                });
            }
        } catch (error) {
            logger.error('[ChangePassword] Unexpected error:', error);
            showAlert({
                title: 'Error',
                message: 'An unexpected error occurred. Please try again.',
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
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.flex}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Header */}
                    <View style={[styles.header, { borderBottomColor: colors.border }]}>
                        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                            <Ionicons name="arrow-back" size={24} color={colors.text} />
                        </TouchableOpacity>
                        <ThemedText variant="h3" weight="bold">
                            Change Password
                        </ThemedText>
                        <View style={styles.backButton} />
                    </View>

                    <View style={styles.content}>
                        <View style={[styles.infoCard, { backgroundColor: colors.primary }]}>
                            <Ionicons name="information-circle" size={24} color="#FFFFFF" />
                            <ThemedText variant="small" style={[styles.infoText, { color: "#FFFFFF" }]}>
                                For your security, please enter your current password and choose a strong new password.
                            </ThemedText>
                        </View>

                        {/* Current Password */}
                        <View style={styles.inputGroup}>
                            <ThemedText variant="body" weight="medium" style={styles.label}>
                                Current Password
                            </ThemedText>
                            <Controller
                                control={control}
                                name="currentPassword"
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <View>
                                        <View style={[
                                            styles.inputContainer, 
                                            { backgroundColor: colors.surface, borderColor: errors.currentPassword ? colors.error : colors.border }
                                        ]}>
                                            <TextInput
                                                style={[styles.input, { color: colors.text }]}
                                                placeholder="Enter current password"
                                                placeholderTextColor={colors.textSecondary}
                                                value={value}
                                                onChangeText={onChange}
                                                onBlur={onBlur}
                                                secureTextEntry={!showCurrentPassword}
                                                autoCapitalize="none"
                                                editable={!isLoading}
                                            />
                                            <TouchableOpacity
                                                onPress={() => setShowCurrentPassword(!showCurrentPassword)}
                                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                            >
                                                <Ionicons
                                                    name={showCurrentPassword ? 'eye-off' : 'eye'}
                                                    size={20}
                                                    color={colors.textSecondary}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                        {errors.currentPassword && (
                                            <ThemedText variant="small" style={{ color: colors.error, marginTop: 4 }}>
                                                {errors.currentPassword.message}
                                            </ThemedText>
                                        )}
                                    </View>
                                )}
                            />
                        </View>

                        {/* New Password */}
                        <View style={styles.inputGroup}>
                            <ThemedText variant="body" weight="medium" style={styles.label}>
                                New Password
                            </ThemedText>
                            <Controller
                                control={control}
                                name="newPassword"
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <View>
                                        <View style={[
                                            styles.inputContainer, 
                                            { backgroundColor: colors.surface, borderColor: errors.newPassword ? colors.error : colors.border }
                                        ]}>
                                            <TextInput
                                                style={[styles.input, { color: colors.text }]}
                                                placeholder="Enter new password"
                                                placeholderTextColor={colors.textSecondary}
                                                value={value}
                                                onChangeText={onChange}
                                                onBlur={onBlur}
                                                secureTextEntry={!showNewPassword}
                                                autoCapitalize="none"
                                                editable={!isLoading}
                                            />
                                            <TouchableOpacity
                                                onPress={() => setShowNewPassword(!showNewPassword)}
                                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                            >
                                                <Ionicons
                                                    name={showNewPassword ? 'eye-off' : 'eye'}
                                                    size={20}
                                                    color={colors.textSecondary}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                        {errors.newPassword && (
                                            <ThemedText variant="small" style={{ color: colors.error, marginTop: 4 }}>
                                                {errors.newPassword.message}
                                            </ThemedText>
                                        )}
                                    </View>
                                )}
                            />
                        </View>

                        {/* Confirm Password */}
                        <View style={styles.inputGroup}>
                            <ThemedText variant="body" weight="medium" style={styles.label}>
                                Confirm New Password
                            </ThemedText>
                            <Controller
                                control={control}
                                name="confirmPassword"
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <View>
                                        <View style={[
                                            styles.inputContainer, 
                                            { backgroundColor: colors.surface, borderColor: errors.confirmPassword ? colors.error : colors.border }
                                        ]}>
                                            <TextInput
                                                style={[styles.input, { color: colors.text }]}
                                                placeholder="Re-enter new password"
                                                placeholderTextColor={colors.textSecondary}
                                                value={value}
                                                onChangeText={onChange}
                                                onBlur={onBlur}
                                                secureTextEntry={!showConfirmPassword}
                                                autoCapitalize="none"
                                                editable={!isLoading}
                                            />
                                            <TouchableOpacity
                                                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                            >
                                                <Ionicons
                                                    name={showConfirmPassword ? 'eye-off' : 'eye'}
                                                    size={20}
                                                    color={colors.textSecondary}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                        {errors.confirmPassword && (
                                            <ThemedText variant="small" style={{ color: colors.error, marginTop: 4 }}>
                                                {errors.confirmPassword.message}
                                            </ThemedText>
                                        )}
                                    </View>
                                )}
                            />
                        </View>

                        {/* Password Requirements */}
                        <View style={[styles.requirementsCard, { backgroundColor: colors.surface }]}>
                            <ThemedText variant="small" weight="medium" style={styles.requirementsTitle}>
                                Password Requirements:
                            </ThemedText>
                            <View style={styles.requirement}>
                                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                                <ThemedText variant="small" color="secondary">
                                    At least 8 characters
                                </ThemedText>
                            </View>
                            <View style={styles.requirement}>
                                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                                <ThemedText variant="small" color="secondary">
                                    Contains at least one letter
                                </ThemedText>
                            </View>
                            <View style={styles.requirement}>
                                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                                <ThemedText variant="small" color="secondary">
                                    Contains at least one number
                                </ThemedText>
                            </View>
                        </View>

                        {/* Change Password Button */}
                        <TouchableOpacity
                            style={[
                                styles.changeButton,
                                { backgroundColor: colors.primary },
                                isLoading && styles.disabledButton,
                            ]}
                            onPress={handleSubmit(onSubmit)}
                            disabled={isLoading}
                        >
                            {isLoading ? (
                                <ActivityIndicator color="white" />
                            ) : (
                                <>
                                    <Ionicons name="lock-closed" size={20} color="white" />
                                    <ThemedText variant="body" weight="semiBold" style={styles.changeButtonText}>
                                        Change Password
                                    </ThemedText>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    flex: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 16,
        borderBottomWidth: 1,
    },
    backButton: {
        padding: 8,
    },
    content: {
        padding: 20,
    },
    infoCard: {
        flexDirection: 'row',
        padding: 16,
        borderRadius: 12,
        marginBottom: 24,
        gap: 12,
    },
    infoText: {
        flex: 1,
        lineHeight: 20,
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
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    input: {
        flex: 1,
        fontSize: 16,
        paddingVertical: 0,
    },
    requirementsCard: {
        padding: 16,
        borderRadius: 12,
        marginBottom: 24,
    },
    requirementsTitle: {
        marginBottom: 12,
    },
    requirement: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    changeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderRadius: 12,
        gap: 8,
    },
    changeButtonText: {
        color: 'white',
    },
    disabledButton: {
        opacity: 0.6,
    },
});
