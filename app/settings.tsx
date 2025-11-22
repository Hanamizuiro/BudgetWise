import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts/ThemeContext';
import { deleteUserAccount, getCurrentUser, reauthenticateWithPassword } from '@/services/authService';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    Modal,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SettingsScreen() {
    const { theme, toggleTheme, isDark } = useTheme();
    const router = useRouter();
    const colors = theme.colors;
    const { showAlert, AlertComponent } = useCustomAlert();

    // Password confirmation modal state
    const [deleteModalVisible, setDeleteModalVisible] = useState(false);
    const [password, setPassword] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);

    const handleChangePassword = () => {
        // Navigate to reset password within auth flow with change mode
        router.push('/(auth)/reset-password?mode=change' as any);
    };

    const handleHelpSupport = () => {
        showAlert({
            title: 'Help & Support',
            message: 'Need help? Here are some resources:\n\n• Contact: Vinci Perez',
            buttons: [{ text: 'OK' }]
        });
    };

    const handleAbout = () => {
        showAlert({
            title: 'About BudgetWise',
            message: 'Version 1.0.0\n\nBudgetWise helps you discover and explore the best dining spots within your budget.\n\n© 2025\nAll rights reserved.',
            buttons: [{ text: 'OK' }]
        });
    };

    const handlePrivacyPolicy = () => {
        showAlert({
            title: 'Privacy Policy',
            message: 'Your privacy is important to us. We collect and use your data to provide a better experience.\n\nData we collect:\n• Email address\n• Profile information\n• Location data (when using map)\n• Reviews and ratings\n\nWe never share your personal data with third parties.',
            buttons: [{ text: 'OK' }]
        });
    };

    const handleTermsOfService = () => {
        showAlert({
            title: 'Terms of Service',
            message: 'By using BudgetWise, you agree to:\n\n• Use the app responsibly\n• Provide accurate information\n• Respect other users\n• Not post offensive content\n\nWe reserve the right to remove content that violates these terms.',
            buttons: [{ text: 'OK' }]
        });
    };

    const handleDeleteAccount = () => {
        showAlert({
            title: 'Delete Account',
            message: 'Are you sure you want to delete your account? This action cannot be undone.\n\nAll your data including:\n• Profile information\n• Reviews and ratings\n• Favorites\n\nwill be permanently deleted.',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Continue',
                    style: 'destructive',
                    onPress: () => {
                        setDeleteModalVisible(true);
                    },
                },
            ]
        });
    };

    const handleConfirmDelete = async () => {
        if (!password.trim()) {
            showAlert({
                title: 'Error',
                message: 'Please enter your password to confirm deletion.',
                buttons: [{ text: 'OK' }]
            });
            return;
        }

        setIsDeleting(true);

        try {
            // Get current user
            const user = await getCurrentUser();
            if (!user || !user.email) {
                showAlert({
                    title: 'Error',
                    message: 'Unable to verify user. Please try again.',
                    buttons: [{ text: 'OK' }]
                });
                setIsDeleting(false);
                return;
            }

            // Reauthenticate with password
            const { success } = await reauthenticateWithPassword(user.email, password);

            if (!success) {
                showAlert({
                    title: 'Incorrect Password',
                    message: 'The password you entered is incorrect. Please try again.',
                    buttons: [{ text: 'OK' }]
                });
                setIsDeleting(false);
                setPassword('');
                return;
            }

            // Delete account
            const { error: deleteError } = await deleteUserAccount(user.id);

            if (deleteError) {
                showAlert({
                    title: 'Error',
                    message: 'Failed to delete account. Please try again later.',
                    buttons: [{ text: 'OK' }]
                });
                setIsDeleting(false);
                return;
            }

            // Success - close modal and redirect to login
            setDeleteModalVisible(false);
            setPassword('');
            setIsDeleting(false);

            showAlert({
                title: 'Account Deleted',
                message: 'Your account has been permanently deleted.',
                buttons: [
                    {
                        text: 'OK',
                        onPress: () => {
                            router.replace('/(auth)/login');
                        },
                    },
                ]
            });
        } catch (err) {
            logger.error('[Settings] Error deleting account:', err);
            showAlert({
                title: 'Error',
                message: 'An unexpected error occurred. Please try again.',
                buttons: [{ text: 'OK' }]
            });
            setIsDeleting(false);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            {AlertComponent}
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={styles.backButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <ThemedText variant="h3" weight="bold">Settings</ThemedText>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* Appearance Section */}
                <View style={styles.section}>
                    <ThemedText variant="small" weight="semiBold" color="secondary" style={styles.sectionTitle}>
                        APPEARANCE
                    </ThemedText>
                    <View style={[styles.card, { backgroundColor: colors.surface }, theme.shadows.sm]}>
                        <View style={styles.settingRow}>
                            <View style={styles.settingLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: '#E3F2FD' }]}>
                                    <Ionicons name={isDark ? 'moon' : 'sunny'} size={20} color="#2196F3" />
                                </View>
                                <View style={styles.settingContent}>
                                    <ThemedText variant="body" weight="medium">Dark Mode</ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        {isDark ? 'Enabled' : 'Disabled'}
                                    </ThemedText>
                                </View>
                            </View>
                            <Switch
                                value={isDark}
                                onValueChange={toggleTheme}
                                trackColor={{ false: colors.border, true: colors.primary }}
                                thumbColor="#fff"
                            />
                        </View>
                    </View>
                </View>

                {/* Security Section */}
                <View style={styles.section}>
                    <ThemedText variant="small" weight="semiBold" color="secondary" style={styles.sectionTitle}>
                        SECURITY
                    </ThemedText>
                    <View style={[styles.card, { backgroundColor: colors.surface }, theme.shadows.sm]}>
                        <TouchableOpacity style={styles.settingRow} onPress={handleChangePassword}>
                            <View style={styles.settingLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: '#FFF3E0' }]}>
                                    <Ionicons name="lock-closed-outline" size={20} color="#FF9800" />
                                </View>
                                <View style={styles.settingContent}>
                                    <ThemedText variant="body" weight="medium">Change Password</ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        Update your account password
                                    </ThemedText>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Support Section */}
                <View style={styles.section}>
                    <ThemedText variant="small" weight="semiBold" color="secondary" style={styles.sectionTitle}>
                        SUPPORT
                    </ThemedText>
                    <View style={[styles.card, { backgroundColor: colors.surface }, theme.shadows.sm]}>
                        <TouchableOpacity style={styles.settingRow} onPress={handleHelpSupport}>
                            <View style={styles.settingLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: '#F3E5F5' }]}>
                                    <Ionicons name="help-circle-outline" size={20} color="#9C27B0" />
                                </View>
                                <View style={styles.settingContent}>
                                    <ThemedText variant="body" weight="medium">Help & Support</ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        Get help and contact us
                                    </ThemedText>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>

                        <View style={[styles.divider, { backgroundColor: colors.border }]} />

                        <TouchableOpacity style={styles.settingRow} onPress={handleAbout}>
                            <View style={styles.settingLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: '#E8F5E9' }]}>
                                    <Ionicons name="information-circle-outline" size={20} color="#4CAF50" />
                                </View>
                                <View style={styles.settingContent}>
                                    <ThemedText variant="body" weight="medium">About</ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        Version and app information
                                    </ThemedText>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Legal Section */}
                <View style={styles.section}>
                    <ThemedText variant="small" weight="semiBold" color="secondary" style={styles.sectionTitle}>
                        LEGAL
                    </ThemedText>
                    <View style={[styles.card, { backgroundColor: colors.surface }, theme.shadows.sm]}>
                        <TouchableOpacity style={styles.settingRow} onPress={handlePrivacyPolicy}>
                            <View style={styles.settingLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: '#E0F2F1' }]}>
                                    <Ionicons name="shield-checkmark-outline" size={20} color="#009688" />
                                </View>
                                <View style={styles.settingContent}>
                                    <ThemedText variant="body" weight="medium">Privacy Policy</ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        How we handle your data
                                    </ThemedText>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>

                        <View style={[styles.divider, { backgroundColor: colors.border }]} />

                        <TouchableOpacity style={styles.settingRow} onPress={handleTermsOfService}>
                            <View style={styles.settingLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: '#FFF8E1' }]}>
                                    <Ionicons name="document-text-outline" size={20} color="#FBC02D" />
                                </View>
                                <View style={styles.settingContent}>
                                    <ThemedText variant="body" weight="medium">Terms of Service</ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        App usage guidelines
                                    </ThemedText>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Danger Zone Section */}
                <View style={styles.section}>
                    <ThemedText variant="small" weight="semiBold" color="secondary" style={styles.sectionTitle}>
                        DANGER ZONE
                    </ThemedText>
                    <View style={[styles.card, { backgroundColor: colors.surface }, theme.shadows.sm]}>
                        <TouchableOpacity style={styles.settingRow} onPress={handleDeleteAccount}>
                            <View style={styles.settingLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: '#FFEBEE' }]}>
                                    <Ionicons name="trash-outline" size={20} color="#D32F2F" />
                                </View>
                                <View style={styles.settingContent}>
                                    <ThemedText variant="body" weight="medium" style={{ color: '#D32F2F' }}>
                                        Delete Account
                                    </ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        Permanently delete your account
                                    </ThemedText>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* App Info Footer */}
                <View style={styles.footer}>
                    <ThemedText variant="small" color="secondary" style={styles.footerText}>
                        BudgetWise v1.0.0
                    </ThemedText>
                    <ThemedText variant="small" color="secondary" style={styles.footerText}>
                        Alpha Version
                    </ThemedText>
                    <ThemedText variant="small" color="secondary" style={styles.footerText}>
                        © 2025 All rights reserved
                    </ThemedText>
                </View>
            </ScrollView>

            {/* Password Confirmation Modal */}
            <Modal
                visible={deleteModalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setDeleteModalVisible(false)}
            >
                <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <ThemedText variant="h3" weight="bold">Confirm Deletion</ThemedText>
                        <TouchableOpacity
                            onPress={() => {
                                setDeleteModalVisible(false);
                                setPassword('');
                            }}
                            disabled={isDeleting}
                        >
                            <Ionicons name="close" size={28} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.modalContent}>
                        <View style={[styles.warningBox, { backgroundColor: '#FFEBEE' }]}>
                            <Ionicons name="warning" size={32} color="#D32F2F" />
                            <Text style={[styles.warningTitle, { color: '#D32F2F' }]}>
                                This action is permanent!
                            </Text>
                            <ThemedText variant="small" color="secondary" style={styles.warningText}>
                                To confirm account deletion, please enter your password below.
                            </ThemedText>
                        </View>

                        <View style={styles.inputGroup}>
                            <ThemedText variant="body" weight="medium" style={styles.inputLabel}>
                                Enter your password
                            </ThemedText>
                            <TextInput
                                style={[
                                    styles.passwordInput,
                                    {
                                        backgroundColor: colors.surface,
                                        color: colors.text,
                                        borderColor: colors.border,
                                    },
                                ]}
                                value={password}
                                onChangeText={setPassword}
                                placeholder="Password"
                                placeholderTextColor={colors.textSecondary}
                                secureTextEntry
                                autoCapitalize="none"
                                autoCorrect={false}
                                editable={!isDeleting}
                            />
                        </View>

                        <TouchableOpacity
                            style={[
                                styles.deleteButton,
                                { backgroundColor: isDeleting ? '#BDBDBD' : '#D32F2F' },
                            ]}
                            onPress={handleConfirmDelete}
                            disabled={isDeleting}
                        >
                            <Text style={styles.deleteButtonText}>
                                {isDeleting ? 'Deleting Account...' : 'Delete My Account'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.cancelButton, { borderColor: colors.border }]}
                            onPress={() => {
                                setDeleteModalVisible(false);
                                setPassword('');
                            }}
                            disabled={isDeleting}
                        >
                            <ThemedText variant="body" weight="medium" color="secondary">
                                Cancel
                            </ThemedText>
                        </TouchableOpacity>
                    </View>
                </SafeAreaView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    backButton: {
        padding: 4,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        marginBottom: 8,
        marginLeft: 4,
    },
    card: {
        borderRadius: 16,
        overflow: 'hidden',
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
    },
    settingLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    iconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    settingContent: {
        marginLeft: 12,
        flex: 1,
    },
    divider: {
        height: 1,
        marginLeft: 68,
    },
    footer: {
        alignItems: 'center',
        paddingVertical: 24,
        gap: 4,
    },
    footerText: {
        textAlign: 'center',
    },
    // Modal styles
    modalContainer: {
        flex: 1,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    modalContent: {
        flex: 1,
        padding: 20,
    },
    warningBox: {
        padding: 20,
        borderRadius: 12,
        alignItems: 'center',
        marginBottom: 32,
    },
    warningTitle: {
        marginTop: 12,
        marginBottom: 8,
        textAlign: 'center',
        fontSize: 16,
        fontWeight: '600',
    },
    warningText: {
        textAlign: 'center',
    },
    inputGroup: {
        marginBottom: 24,
    },
    inputLabel: {
        marginBottom: 8,
    },
    passwordInput: {
        height: 52,
        borderRadius: 12,
        paddingHorizontal: 16,
        fontSize: 16,
        borderWidth: 1,
    },
    deleteButton: {
        height: 52,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    deleteButtonText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
    },
    cancelButton: {
        height: 52,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
    },
});
