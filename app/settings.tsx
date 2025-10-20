import { ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
    Alert,
    Linking,
    ScrollView,
    StyleSheet,
    Switch,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SettingsScreen() {
    const { theme, toggleTheme, isDark } = useTheme();
    const router = useRouter();
    const colors = theme.colors;

    const handleChangePassword = () => {
        router.push('/reset-password' as any);
    };

    const handleHelpSupport = () => {
        Alert.alert(
            'Help & Support',
            'Need help? Here are some resources:\n\n' +
            '• Contact: Vinci Perez\n' +
            '• Email: vincilouisperez@gmail.com\n' +
            '• GitHub: github.com/Hanamizuiro',
            [
                {
                    text: 'Email Developer',
                    onPress: () => Linking.openURL('mailto:vincilouisperez@gmail.com'),
                },
                {
                    text: 'Visit GitHub',
                    onPress: () => Linking.openURL('https://github.com/Hanamizuiro'),
                },
                { text: 'Close', style: 'cancel' },
            ]
        );
    };

    const handleAbout = () => {
        Alert.alert(
            'About BudgetWise',
            'Version 1.0.0\n\n' +
            'BudgetWise helps you discover and explore the best dining spots within your budget.\n\n' +
            '© 2025 Vinci Perez\n' +
            'All rights reserved.',
            [{ text: 'OK' }]
        );
    };

    const handlePrivacyPolicy = () => {
        Alert.alert(
            'Privacy Policy',
            'Your privacy is important to us. We collect and use your data to provide a better experience.\n\n' +
            'Data we collect:\n' +
            '• Email address\n' +
            '• Profile information\n' +
            '• Location data (when using map)\n' +
            '• Reviews and ratings\n\n' +
            'We never share your personal data with third parties.',
            [{ text: 'OK' }]
        );
    };

    const handleTermsOfService = () => {
        Alert.alert(
            'Terms of Service',
            'By using BudgetWise, you agree to:\n\n' +
            '• Use the app responsibly\n' +
            '• Provide accurate information\n' +
            '• Respect other users\n' +
            '• Not post offensive content\n\n' +
            'We reserve the right to remove content that violates these terms.',
            [{ text: 'OK' }]
        );
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            'Delete Account',
            'Are you sure you want to delete your account? This action cannot be undone.\n\n' +
            'All your data including:\n' +
            '• Profile information\n' +
            '• Reviews and ratings\n' +
            '• Favorites\n' +
            'will be permanently deleted.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete Account',
                    style: 'destructive',
                    onPress: () => {
                        Alert.alert(
                            'Feature Coming Soon',
                            'Account deletion will be available in a future update. For now, please contact support to delete your account.',
                            [{ text: 'OK' }]
                        );
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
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
                        Made with ❤️ by Vinci Perez
                    </ThemedText>
                    <ThemedText variant="small" color="secondary" style={styles.footerText}>
                        © 2025 All rights reserved
                    </ThemedText>
                </View>
            </ScrollView>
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
});
