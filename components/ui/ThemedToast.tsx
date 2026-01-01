// ThemedToast - Non-blocking notification component
// Inspired by shadcn/ui toast with smooth animations

import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
    FadeIn,
    FadeOut,
    SlideInUp,
    SlideOutUp,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ============================================================================
// Toast Types
// ============================================================================

export type ToastVariant = 'default' | 'success' | 'error' | 'warning' | 'info';

export interface ToastConfig {
    id: string;
    title: string;
    description?: string;
    variant?: ToastVariant;
    duration?: number;
    action?: {
        label: string;
        onPress: () => void;
    };
    onDismiss?: () => void;
}

interface ToastContextType {
    toast: (config: Omit<ToastConfig, 'id'>) => string;
    dismiss: (id: string) => void;
    dismissAll: () => void;
}

// ============================================================================
// Toast Context
// ============================================================================

const ToastContext = createContext<ToastContextType | null>(null);

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
}

// ============================================================================
// Individual Toast Component
// ============================================================================

interface ToastItemProps {
    toast: ToastConfig;
    onDismiss: (id: string) => void;
}

function ToastItem({ toast, onDismiss }: ToastItemProps) {
    const { theme } = useTheme();
    const progress = useSharedValue(1);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const variantConfig = {
        default: {
            icon: 'information-circle' as const,
            iconColor: theme.colors.text,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
        },
        success: {
            icon: 'checkmark-circle' as const,
            iconColor: theme.colors.success,
            backgroundColor: theme.isDark ? '#1B3D1B' : '#E8F5E9',
            borderColor: theme.colors.success,
        },
        error: {
            icon: 'close-circle' as const,
            iconColor: theme.colors.error,
            backgroundColor: theme.isDark ? '#3D1B1B' : '#FFEBEE',
            borderColor: theme.colors.error,
        },
        warning: {
            icon: 'warning' as const,
            iconColor: theme.colors.warning,
            backgroundColor: theme.isDark ? '#3D2C1A' : '#FFF3E0',
            borderColor: theme.colors.warning,
        },
        info: {
            icon: 'information-circle' as const,
            iconColor: theme.colors.info,
            backgroundColor: theme.isDark ? '#1A2D3D' : '#E3F2FD',
            borderColor: theme.colors.info,
        },
    };

    const config = variantConfig[toast.variant || 'default'];
    const duration = toast.duration ?? 4000;

    const handleDismiss = useCallback(() => {
        toast.onDismiss?.();
        onDismiss(toast.id);
    }, [toast, onDismiss]);

    useEffect(() => {
        if (duration > 0) {
            // Use withTiming instead of withSpring - withSpring doesn't support duration parameter
            progress.value = withTiming(0, { duration });
            
            timerRef.current = setTimeout(() => {
                handleDismiss();
            }, duration);
        }

        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
            }
        };
    }, [duration, handleDismiss, progress]);

    const progressStyle = useAnimatedStyle(() => ({
        width: `${progress.value * 100}%`,
    }));

    return (
        <Animated.View
            entering={SlideInUp.springify().damping(20).stiffness(90)}
            exiting={SlideOutUp.springify().damping(20).stiffness(90)}
            style={[
                styles.toastContainer,
                {
                    backgroundColor: config.backgroundColor,
                    borderColor: config.borderColor,
                    ...theme.shadows.lg,
                },
            ]}
        >
            {/* Icon */}
            <View style={styles.iconContainer}>
                <Ionicons name={config.icon} size={22} color={config.iconColor} />
            </View>

            {/* Content */}
            <View style={styles.contentContainer}>
                <Text
                    style={[
                        styles.title,
                        { color: theme.colors.text, fontFamily: theme.typography.fontFamily.semiBold },
                    ]}
                    numberOfLines={1}
                >
                    {toast.title}
                </Text>
                {toast.description && (
                    <Text
                        style={[
                            styles.description,
                            { color: theme.colors.textSecondary, fontFamily: theme.typography.fontFamily.regular },
                        ]}
                        numberOfLines={2}
                    >
                        {toast.description}
                    </Text>
                )}
            </View>

            {/* Action Button */}
            {toast.action && (
                <TouchableOpacity
                    onPress={toast.action.onPress}
                    style={[styles.actionButton, { borderColor: theme.colors.border }]}
                    activeOpacity={0.7}
                >
                    <Text
                        style={[
                            styles.actionText,
                            { color: theme.colors.primary, fontFamily: theme.typography.fontFamily.semiBold },
                        ]}
                    >
                        {toast.action.label}
                    </Text>
                </TouchableOpacity>
            )}

            {/* Dismiss Button */}
            <TouchableOpacity
                onPress={handleDismiss}
                style={styles.dismissButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
                <Ionicons name="close" size={18} color={theme.colors.textSecondary} />
            </TouchableOpacity>

            {/* Progress Bar */}
            {duration > 0 && (
                <View style={[styles.progressTrack, { backgroundColor: theme.colors.border }]}>
                    <Animated.View
                        style={[
                            styles.progressBar,
                            { backgroundColor: config.iconColor },
                            progressStyle,
                        ]}
                    />
                </View>
            )}
        </Animated.View>
    );
}

// ============================================================================
// Toast Provider
// ============================================================================

interface ToastProviderProps {
    children: React.ReactNode;
}

export function ToastProvider({ children }: ToastProviderProps) {
    const [toasts, setToasts] = useState<ToastConfig[]>([]);
    const insets = useSafeAreaInsets();

    const toast = useCallback((config: Omit<ToastConfig, 'id'>) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
        const newToast: ToastConfig = { ...config, id };
        
        setToasts((prev) => [...prev, newToast]);
        return id;
    }, []);

    const dismiss = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const dismissAll = useCallback(() => {
        setToasts([]);
    }, []);

    return (
        <ToastContext.Provider value={{ toast, dismiss, dismissAll }}>
            {children}
            
            {/* Toast Container */}
            <View style={[styles.toastWrapper, { top: insets.top + 8 }]} pointerEvents="box-none">
                {toasts.map((t) => (
                    <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
                ))}
            </View>
        </ToastContext.Provider>
    );
}

// ============================================================================
// Standalone Toast Component (for direct use without provider)
// ============================================================================

interface ThemedToastProps {
    visible: boolean;
    title: string;
    description?: string;
    variant?: ToastVariant;
    onDismiss: () => void;
    action?: {
        label: string;
        onPress: () => void;
    };
}

export function ThemedToast({
    visible,
    title,
    description,
    variant = 'default',
    onDismiss,
    action,
}: ThemedToastProps) {
    const { theme } = useTheme();
    const insets = useSafeAreaInsets();

    if (!visible) return null;

    const variantConfig = {
        default: {
            icon: 'information-circle' as const,
            iconColor: theme.colors.text,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
        },
        success: {
            icon: 'checkmark-circle' as const,
            iconColor: theme.colors.success,
            backgroundColor: theme.isDark ? '#1B3D1B' : '#E8F5E9',
            borderColor: theme.colors.success,
        },
        error: {
            icon: 'close-circle' as const,
            iconColor: theme.colors.error,
            backgroundColor: theme.isDark ? '#3D1B1B' : '#FFEBEE',
            borderColor: theme.colors.error,
        },
        warning: {
            icon: 'warning' as const,
            iconColor: theme.colors.warning,
            backgroundColor: theme.isDark ? '#3D2C1A' : '#FFF3E0',
            borderColor: theme.colors.warning,
        },
        info: {
            icon: 'information-circle' as const,
            iconColor: theme.colors.info,
            backgroundColor: theme.isDark ? '#1A2D3D' : '#E3F2FD',
            borderColor: theme.colors.info,
        },
    };

    const config = variantConfig[variant];

    return (
        <View style={[styles.standaloneWrapper, { top: insets.top + 8 }]} pointerEvents="box-none">
            <Animated.View
                entering={FadeIn.duration(200).springify()}
                exiting={FadeOut.duration(150)}
                style={[
                    styles.toastContainer,
                    {
                        backgroundColor: config.backgroundColor,
                        borderColor: config.borderColor,
                        ...theme.shadows.lg,
                    },
                ]}
            >
                <View style={styles.iconContainer}>
                    <Ionicons name={config.icon} size={22} color={config.iconColor} />
                </View>
                <View style={styles.contentContainer}>
                    <Text
                        style={[
                            styles.title,
                            { color: theme.colors.text, fontFamily: theme.typography.fontFamily.semiBold },
                        ]}
                        numberOfLines={1}
                    >
                        {title}
                    </Text>
                    {description && (
                        <Text
                            style={[
                                styles.description,
                                { color: theme.colors.textSecondary, fontFamily: theme.typography.fontFamily.regular },
                            ]}
                            numberOfLines={2}
                        >
                            {description}
                        </Text>
                    )}
                </View>
                {action && (
                    <TouchableOpacity
                        onPress={action.onPress}
                        style={[styles.actionButton, { borderColor: theme.colors.border }]}
                        activeOpacity={0.7}
                    >
                        <Text
                            style={[
                                styles.actionText,
                                { color: theme.colors.primary, fontFamily: theme.typography.fontFamily.semiBold },
                            ]}
                        >
                            {action.label}
                        </Text>
                    </TouchableOpacity>
                )}
                <TouchableOpacity
                    onPress={onDismiss}
                    style={styles.dismissButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="close" size={18} color={theme.colors.textSecondary} />
                </TouchableOpacity>
            </Animated.View>
        </View>
    );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
    toastWrapper: {
        position: 'absolute',
        left: 16,
        right: 16,
        zIndex: 9999,
        gap: 8,
    },
    standaloneWrapper: {
        position: 'absolute',
        left: 16,
        right: 16,
        zIndex: 9999,
    },
    toastContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 12,
        borderWidth: 1,
        minHeight: 56,
        overflow: 'hidden',
    },
    iconContainer: {
        marginRight: 12,
    },
    contentContainer: {
        flex: 1,
        marginRight: 8,
    },
    title: {
        fontSize: 14,
        lineHeight: 20,
    },
    description: {
        fontSize: 13,
        lineHeight: 18,
        marginTop: 2,
    },
    actionButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        marginRight: 8,
    },
    actionText: {
        fontSize: 13,
    },
    dismissButton: {
        padding: 4,
    },
    progressTrack: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 3,
    },
    progressBar: {
        height: '100%',
        borderRadius: 2,
    },
});

export default ThemedToast;
