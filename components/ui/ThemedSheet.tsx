// ThemedSheet - Modal bottom sheet component
// Reusable bottom drawer with consistent styling and animations

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, {
    BottomSheetBackdrop,
    BottomSheetScrollView,
    BottomSheetView,
} from '@gorhom/bottom-sheet';
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ============================================================================
// Types
// ============================================================================

export interface ThemedSheetRef {
    open: () => void;
    close: () => void;
    snapTo: (index: number) => void;
}

interface ThemedSheetProps {
    children: React.ReactNode;
    title?: string;
    subtitle?: string;
    snapPoints?: (string | number)[];
    initialIndex?: number;
    enablePanDownToClose?: boolean;
    showHandle?: boolean;
    showHeader?: boolean;
    headerRight?: React.ReactNode;
    scrollable?: boolean;
    onClose?: () => void;
    onChange?: (index: number) => void;
    style?: ViewStyle;
}

// ============================================================================
// ThemedSheet Component
// ============================================================================

export const ThemedSheet = forwardRef<ThemedSheetRef, ThemedSheetProps>(
    (
        {
            children,
            title,
            subtitle,
            snapPoints: customSnapPoints,
            initialIndex = -1,
            enablePanDownToClose = true,
            showHandle = true,
            showHeader = true,
            headerRight,
            scrollable = false,
            onClose,
            onChange,
            style,
        },
        ref
    ) => {
        const { theme } = useTheme();
        const insets = useSafeAreaInsets();
        const bottomSheetRef = useRef<BottomSheet>(null);

        // Default snap points
        const snapPoints = useMemo(
            () => customSnapPoints || ['50%', '90%'],
            [customSnapPoints]
        );

        // Expose methods to parent
        useImperativeHandle(ref, () => ({
            open: () => bottomSheetRef.current?.snapToIndex(0),
            close: () => bottomSheetRef.current?.close(),
            snapTo: (index: number) => bottomSheetRef.current?.snapToIndex(index),
        }));

        const handleSheetChange = useCallback(
            (index: number) => {
                onChange?.(index);
                if (index === -1) {
                    onClose?.();
                }
            },
            [onChange, onClose]
        );

        const renderBackdrop = useCallback(
            (props: any) => (
                <BottomSheetBackdrop
                    {...props}
                    disappearsOnIndex={-1}
                    appearsOnIndex={0}
                    opacity={0.5}
                    pressBehavior="close"
                />
            ),
            []
        );

        const handleClose = useCallback(() => {
            bottomSheetRef.current?.close();
        }, []);

        const ContentWrapper = scrollable ? BottomSheetScrollView : BottomSheetView;

        return (
            <BottomSheet
                ref={bottomSheetRef}
                index={initialIndex}
                snapPoints={snapPoints}
                enablePanDownToClose={enablePanDownToClose}
                onChange={handleSheetChange}
                backdropComponent={renderBackdrop}
                backgroundStyle={{
                    backgroundColor: theme.colors.surface,
                    borderRadius: 24,
                    ...theme.shadows.xl,
                }}
                handleIndicatorStyle={{
                    backgroundColor: showHandle ? theme.colors.border : 'transparent',
                    width: 40,
                    height: 4,
                }}
                handleStyle={{
                    paddingTop: 12,
                    paddingBottom: showHeader ? 0 : 8,
                }}
            >
                {/* Header */}
                {showHeader && (title || headerRight) && (
                    <View
                        style={[
                            styles.header,
                            { borderBottomColor: theme.colors.border },
                        ]}
                    >
                        <View style={styles.headerContent}>
                            <SimplePressable
                                onPress={handleClose}
                                style={styles.closeButton}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Ionicons
                                    name="close"
                                    size={24}
                                    color={theme.colors.textSecondary}
                                />
                            </SimplePressable>
                            <View style={styles.titleContainer}>
                                {title && (
                                    <Text
                                        style={[
                                            styles.title,
                                            {
                                                color: theme.colors.text,
                                                fontFamily:
                                                    theme.typography.fontFamily.semiBold,
                                            },
                                        ]}
                                        numberOfLines={1}
                                    >
                                        {title}
                                    </Text>
                                )}
                                {subtitle && (
                                    <Text
                                        style={[
                                            styles.subtitle,
                                            {
                                                color: theme.colors.textSecondary,
                                                fontFamily:
                                                    theme.typography.fontFamily.regular,
                                            },
                                        ]}
                                        numberOfLines={1}
                                    >
                                        {subtitle}
                                    </Text>
                                )}
                            </View>
                            <View style={styles.headerRight}>
                                {headerRight}
                            </View>
                        </View>
                    </View>
                )}

                {/* Content */}
                <ContentWrapper
                    style={[styles.content, style]}
                    contentContainerStyle={{
                        paddingBottom: insets.bottom + 16,
                    }}
                    showsVerticalScrollIndicator={false}
                >
                    {children}
                </ContentWrapper>
            </BottomSheet>
        );
    }
);

ThemedSheet.displayName = 'ThemedSheet';

// ============================================================================
// Sheet Section Components
// ============================================================================

interface SheetSectionProps {
    children: React.ReactNode;
    title?: string;
    style?: ViewStyle;
}

export function SheetSection({ children, title, style }: SheetSectionProps) {
    const { theme } = useTheme();

    return (
        <View style={[styles.section, style]}>
            {title && (
                <Text
                    style={[
                        styles.sectionTitle,
                        {
                            color: theme.colors.textSecondary,
                            fontFamily: theme.typography.fontFamily.semiBold,
                        },
                    ]}
                >
                    {title}
                </Text>
            )}
            {children}
        </View>
    );
}

interface SheetActionProps {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    description?: string;
    onPress: () => void;
    destructive?: boolean;
    disabled?: boolean;
}

export function SheetAction({
    icon,
    label,
    description,
    onPress,
    destructive = false,
    disabled = false,
}: SheetActionProps) {
    const { theme } = useTheme();

    const iconColor = destructive
        ? theme.colors.error
        : disabled
        ? theme.colors.textDisabled
        : theme.colors.text;

    const textColor = destructive
        ? theme.colors.error
        : disabled
        ? theme.colors.textDisabled
        : theme.colors.text;

    return (
        <SimplePressable
            onPress={onPress}
            disabled={disabled}
            style={[
                styles.action,
                { backgroundColor: theme.colors.backgroundSecondary },
            ]}
            >
            <View
                style={[
                    styles.actionIcon,
                    {
                        backgroundColor: destructive
                            ? theme.colors.errorBackground
                            : theme.colors.surface,
                    },
                ]}
            >
                <Ionicons name={icon} size={20} color={iconColor} />
            </View>
            <View style={styles.actionContent}>
                <Text
                    style={[
                        styles.actionLabel,
                        {
                            color: textColor,
                            fontFamily: theme.typography.fontFamily.medium,
                        },
                    ]}
                >
                    {label}
                </Text>
                {description && (
                    <Text
                        style={[
                            styles.actionDescription,
                            {
                                color: theme.colors.textSecondary,
                                fontFamily: theme.typography.fontFamily.regular,
                            },
                        ]}
                    >
                        {description}
                    </Text>
                )}
            </View>
            <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.colors.textTertiary}
            />
        </SimplePressable>
    );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
    header: {
        paddingHorizontal: 16,
        paddingTop: 4,
        paddingBottom: 16,
        borderBottomWidth: 1,
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    closeButton: {
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    titleContainer: {
        flex: 1,
        alignItems: 'center',
        paddingHorizontal: 8,
    },
    title: {
        fontSize: 17,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 13,
        marginTop: 2,
        textAlign: 'center',
    },
    headerRight: {
        width: 32,
        alignItems: 'flex-end',
    },
    content: {
        flex: 1,
        paddingHorizontal: 16,
        paddingTop: 16,
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 12,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 12,
    },
    action: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 12,
        marginBottom: 8,
    },
    actionIcon: {
        width: 40,
        height: 40,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    actionContent: {
        flex: 1,
    },
    actionLabel: {
        fontSize: 15,
    },
    actionDescription: {
        fontSize: 13,
        marginTop: 2,
    },
});

export default ThemedSheet;

