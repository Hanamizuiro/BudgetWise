// ThemedTabs - Animated tab component with indicator
// Inspired by shadcn/ui tabs with smooth sliding indicator

import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
    LayoutChangeEvent,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    ViewStyle,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

// ============================================================================
// Types
// ============================================================================

export interface TabItem {
    value: string;
    label: string;
    icon?: keyof typeof Ionicons.glyphMap;
    badge?: number | string;
    disabled?: boolean;
}

interface ThemedTabsProps {
    tabs: TabItem[];
    value: string;
    onValueChange: (value: string) => void;
    variant?: 'default' | 'pills' | 'underline';
    size?: 'small' | 'medium' | 'large';
    fullWidth?: boolean;
    scrollable?: boolean;
    style?: ViewStyle;
}

interface ThemedTabContentProps {
    value: string;
    activeValue: string;
    children: React.ReactNode;
}

// ============================================================================
// Tab Layouts (for measuring tab positions)
// ============================================================================

interface TabLayout {
    x: number;
    width: number;
}

// ============================================================================
// ThemedTabs Component
// ============================================================================

export function ThemedTabs({
    tabs,
    value,
    onValueChange,
    variant = 'default',
    size = 'medium',
    fullWidth = false,
    scrollable = false,
    style,
}: ThemedTabsProps) {
    const { theme } = useTheme();
    const [tabLayouts, setTabLayouts] = useState<Map<string, TabLayout>>(new Map());
    
    // Animated values for indicator
    const indicatorX = useSharedValue(0);
    const indicatorWidth = useSharedValue(0);

    // Size configurations
    const sizeConfig = {
        small: { height: 36, fontSize: 13, iconSize: 16, padding: 12 },
        medium: { height: 44, fontSize: 14, iconSize: 18, padding: 16 },
        large: { height: 52, fontSize: 16, iconSize: 20, padding: 20 },
    };

    const config = sizeConfig[size];

    // Update indicator position when value changes
    useEffect(() => {
        const layout = tabLayouts.get(value);
        if (layout) {
            indicatorX.value = withSpring(layout.x, {
                damping: 20,
                stiffness: 150,
            });
            indicatorWidth.value = withSpring(layout.width, {
                damping: 20,
                stiffness: 150,
            });
        }
    }, [value, tabLayouts, indicatorX, indicatorWidth]);

    const handleTabLayout = (tabValue: string, event: LayoutChangeEvent) => {
        const { x, width } = event.nativeEvent.layout;
        setTabLayouts((prev) => {
            const newMap = new Map(prev);
            newMap.set(tabValue, { x, width });
            return newMap;
        });
    };

    // Animated indicator style
    const indicatorStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: indicatorX.value }],
        width: indicatorWidth.value,
    }));

    // Variant styles
    const getContainerStyle = (): ViewStyle => {
        switch (variant) {
            case 'pills':
                return {
                    backgroundColor: theme.colors.backgroundSecondary,
                    borderRadius: theme.borderRadius.lg,
                    padding: 4,
                };
            case 'underline':
                return {
                    borderBottomWidth: 1,
                    borderBottomColor: theme.colors.border,
                };
            default:
                return {
                    backgroundColor: theme.colors.surface,
                    borderRadius: theme.borderRadius.lg,
                    padding: 4,
                    ...theme.shadows.sm,
                };
        }
    };

    const getIndicatorStyle = (): ViewStyle => {
        switch (variant) {
            case 'pills':
                return {
                    backgroundColor: theme.colors.primary,
                    borderRadius: theme.borderRadius.md,
                    height: '100%',
                };
            case 'underline':
                return {
                    backgroundColor: theme.colors.primary,
                    height: 3,
                    borderRadius: 1.5,
                    bottom: 0,
                };
            default:
                return {
                    backgroundColor: theme.colors.surface,
                    borderRadius: theme.borderRadius.md,
                    height: '100%',
                    ...theme.shadows.md,
                };
        }
    };

    const getTabTextColor = (isActive: boolean, isDisabled: boolean) => {
        if (isDisabled) return theme.colors.textDisabled;
        if (isActive) {
            return variant === 'pills' ? '#FFFFFF' : theme.colors.primary;
        }
        return theme.colors.textSecondary;
    };

    const renderTab = (tab: TabItem) => {
        const isActive = value === tab.value;
        const textColor = getTabTextColor(isActive, !!tab.disabled);

        return (
            <TouchableOpacity
                key={tab.value}
                onPress={() => !tab.disabled && onValueChange(tab.value)}
                onLayout={(e) => handleTabLayout(tab.value, e)}
                disabled={tab.disabled}
                style={[
                    styles.tab,
                    {
                        height: config.height - 8,
                        paddingHorizontal: config.padding,
                        flex: fullWidth ? 1 : undefined,
                    },
                ]}
                activeOpacity={0.7}
            >
                {tab.icon && (
                    <Ionicons
                        name={tab.icon}
                        size={config.iconSize}
                        color={textColor}
                        style={styles.tabIcon}
                    />
                )}
                <Text
                    style={[
                        styles.tabLabel,
                        {
                            fontSize: config.fontSize,
                            color: textColor,
                            fontFamily: isActive
                                ? theme.typography.fontFamily.semiBold
                                : theme.typography.fontFamily.medium,
                        },
                    ]}
                >
                    {tab.label}
                </Text>
                {tab.badge !== undefined && (
                    <View
                        style={[
                            styles.badge,
                            {
                                backgroundColor: isActive
                                    ? variant === 'pills'
                                        ? 'rgba(255,255,255,0.3)'
                                        : theme.colors.primaryPale
                                    : theme.colors.backgroundSecondary,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.badgeText,
                                {
                                    color: isActive
                                        ? variant === 'pills'
                                            ? '#FFFFFF'
                                            : theme.colors.primary
                                        : theme.colors.textSecondary,
                                    fontFamily: theme.typography.fontFamily.semiBold,
                                },
                            ]}
                        >
                            {tab.badge}
                        </Text>
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    const TabsContent = (
        <View
            style={[
                styles.container,
                getContainerStyle(),
                { height: config.height },
                style,
            ]}
        >
            {/* Animated Indicator */}
            {tabLayouts.size > 0 && (
                <Animated.View
                    style={[
                        styles.indicator,
                        getIndicatorStyle(),
                        indicatorStyle,
                    ]}
                />
            )}

            {/* Tabs */}
            {tabs.map(renderTab)}
        </View>
    );

    if (scrollable) {
        return (
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContainer}
            >
                {TabsContent}
            </ScrollView>
        );
    }

    return TabsContent;
}

// ============================================================================
// ThemedTabContent Component
// ============================================================================

export function ThemedTabContent({
    value,
    activeValue,
    children,
}: ThemedTabContentProps) {
    if (value !== activeValue) return null;

    return (
        <Animated.View style={styles.tabContent}>
            {children}
        </Animated.View>
    );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
    scrollContainer: {
        paddingHorizontal: 4,
    },
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        position: 'relative',
    },
    indicator: {
        position: 'absolute',
        zIndex: 0,
    },
    tab: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1,
    },
    tabIcon: {
        marginRight: 6,
    },
    tabLabel: {
        textAlign: 'center',
    },
    badge: {
        marginLeft: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 10,
        minWidth: 20,
        alignItems: 'center',
    },
    badgeText: {
        fontSize: 11,
    },
    tabContent: {
        flex: 1,
    },
});

export default ThemedTabs;
