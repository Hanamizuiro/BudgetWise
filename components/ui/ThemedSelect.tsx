// ThemedSelect - Dropdown/Picker component with bottom sheet presentation
// Optimized for mobile UX with smooth animations

import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetBackdrop, BottomSheetFlatList } from '@gorhom/bottom-sheet';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    ViewStyle,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';

// ============================================================================
// Types
// ============================================================================

export interface SelectOption {
    value: string;
    label: string;
    icon?: keyof typeof Ionicons.glyphMap;
    description?: string;
    disabled?: boolean;
}

interface ThemedSelectProps {
    options: SelectOption[];
    value: string | string[];
    onValueChange: (value: string | string[]) => void;
    placeholder?: string;
    label?: string;
    error?: string;
    disabled?: boolean;
    multiple?: boolean;
    searchable?: boolean;
    maxHeight?: number;
    style?: ViewStyle;
}

// ============================================================================
// ThemedSelect Component
// ============================================================================

export function ThemedSelect({
    options,
    value,
    onValueChange,
    placeholder = 'Select an option',
    label,
    error,
    disabled = false,
    multiple = false,
    searchable = false,
    maxHeight = 400,
    style,
}: ThemedSelectProps) {
    const { theme } = useTheme();
    const bottomSheetRef = useRef<BottomSheet>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);

    // Calculate snap points based on options count
    const snapPoints = useMemo(() => {
        const optionHeight = 56;
        const headerHeight = searchable ? 120 : 60;
        const calculatedHeight = Math.min(
            headerHeight + options.length * optionHeight + 40,
            maxHeight
        );
        return [calculatedHeight];
    }, [options.length, searchable, maxHeight]);

    // Filter options based on search
    const filteredOptions = useMemo(() => {
        if (!searchQuery.trim()) return options;
        const query = searchQuery.toLowerCase();
        return options.filter(
            (opt) =>
                opt.label.toLowerCase().includes(query) ||
                opt.description?.toLowerCase().includes(query)
        );
    }, [options, searchQuery]);

    // Get display value
    const displayValue = useMemo(() => {
        if (multiple && Array.isArray(value)) {
            if (value.length === 0) return placeholder;
            const selectedLabels = value
                .map((v) => options.find((opt) => opt.value === v)?.label)
                .filter(Boolean);
            if (selectedLabels.length <= 2) return selectedLabels.join(', ');
            return `${selectedLabels.length} selected`;
        }
        const selected = options.find((opt) => opt.value === value);
        return selected?.label || placeholder;
    }, [value, options, placeholder, multiple]);

    const isSelected = useCallback(
        (optionValue: string) => {
            if (multiple && Array.isArray(value)) {
                return value.includes(optionValue);
            }
            return value === optionValue;
        },
        [value, multiple]
    );

    const handleSelect = useCallback(
        (optionValue: string) => {
            if (multiple && Array.isArray(value)) {
                const newValue = isSelected(optionValue)
                    ? value.filter((v) => v !== optionValue)
                    : [...value, optionValue];
                onValueChange(newValue);
            } else {
                onValueChange(optionValue);
                bottomSheetRef.current?.close();
            }
        },
        [value, multiple, isSelected, onValueChange]
    );

    const openSheet = () => {
        if (!disabled) {
            setIsOpen(true);
            bottomSheetRef.current?.snapToIndex(0);
        }
    };

    const handleSheetChange = useCallback((index: number) => {
        if (index === -1) {
            setIsOpen(false);
            setSearchQuery('');
        }
    }, []);

    const renderBackdrop = useCallback(
        (props: any) => (
            <BottomSheetBackdrop
                {...props}
                disappearsOnIndex={-1}
                appearsOnIndex={0}
                opacity={0.5}
            />
        ),
        []
    );

    const renderOption = useCallback(
        ({ item, index }: { item: SelectOption; index: number }) => {
            const selected = isSelected(item.value);
            return (
                <Animated.View
                    entering={FadeInDown.delay(index * 30).springify()}
                >
                    <TouchableOpacity
                        onPress={() => handleSelect(item.value)}
                        disabled={item.disabled}
                        style={[
                            styles.optionItem,
                            {
                                backgroundColor: selected
                                    ? theme.colors.backgroundSecondary
                                    : 'transparent',
                                opacity: item.disabled ? 0.5 : 1,
                            },
                        ]}
                        activeOpacity={0.7}
                    >
                        {item.icon && (
                            <Ionicons
                                name={item.icon}
                                size={20}
                                color={
                                    selected
                                        ? theme.colors.primary
                                        : theme.colors.textSecondary
                                }
                                style={styles.optionIcon}
                            />
                        )}
                        <View style={styles.optionContent}>
                            <Text
                                style={[
                                    styles.optionLabel,
                                    {
                                        color: selected
                                            ? theme.colors.primary
                                            : theme.colors.text,
                                        fontFamily: selected
                                            ? theme.typography.fontFamily.semiBold
                                            : theme.typography.fontFamily.regular,
                                    },
                                ]}
                            >
                                {item.label}
                            </Text>
                            {item.description && (
                                <Text
                                    style={[
                                        styles.optionDescription,
                                        {
                                            color: theme.colors.textSecondary,
                                            fontFamily: theme.typography.fontFamily.regular,
                                        },
                                    ]}
                                >
                                    {item.description}
                                </Text>
                            )}
                        </View>
                        {selected && (
                            <Animated.View entering={FadeIn.duration(150)}>
                                <Ionicons
                                    name="checkmark-circle"
                                    size={22}
                                    color={theme.colors.primary}
                                />
                            </Animated.View>
                        )}
                    </TouchableOpacity>
                </Animated.View>
            );
        },
        [theme, isSelected, handleSelect]
    );

    return (
        <View style={[styles.container, style]}>
            {/* Label */}
            {label && (
                <Text
                    style={[
                        styles.label,
                        {
                            color: theme.colors.text,
                            fontFamily: theme.typography.fontFamily.medium,
                        },
                    ]}
                >
                    {label}
                </Text>
            )}

            {/* Trigger Button */}
            <TouchableOpacity
                onPress={openSheet}
                disabled={disabled}
                style={[
                    styles.trigger,
                    {
                        backgroundColor: theme.colors.surface,
                        borderColor: error
                            ? theme.colors.error
                            : isOpen
                            ? theme.colors.primary
                            : theme.colors.border,
                        opacity: disabled ? 0.5 : 1,
                        ...theme.shadows.sm,
                    },
                ]}
                activeOpacity={0.7}
            >
                <Text
                    style={[
                        styles.triggerText,
                        {
                            color:
                                displayValue === placeholder
                                    ? theme.colors.textTertiary
                                    : theme.colors.text,
                            fontFamily: theme.typography.fontFamily.regular,
                        },
                    ]}
                    numberOfLines={1}
                >
                    {displayValue}
                </Text>
                <Ionicons
                    name={isOpen ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color={theme.colors.textSecondary}
                />
            </TouchableOpacity>

            {/* Error Message */}
            {error && (
                <Animated.View entering={FadeIn} exiting={FadeOut}>
                    <Text
                        style={[
                            styles.error,
                            {
                                color: theme.colors.error,
                                fontFamily: theme.typography.fontFamily.regular,
                            },
                        ]}
                    >
                        {error}
                    </Text>
                </Animated.View>
            )}

            {/* Bottom Sheet */}
            <BottomSheet
                ref={bottomSheetRef}
                index={-1}
                snapPoints={snapPoints}
                enablePanDownToClose
                onChange={handleSheetChange}
                backdropComponent={renderBackdrop}
                backgroundStyle={{
                    backgroundColor: theme.colors.surface,
                    borderRadius: 20,
                }}
                handleIndicatorStyle={{
                    backgroundColor: theme.colors.border,
                    width: 40,
                }}
            >
                {/* Header */}
                <View
                    style={[
                        styles.sheetHeader,
                        { borderBottomColor: theme.colors.border },
                    ]}
                >
                    <Text
                        style={[
                            styles.sheetTitle,
                            {
                                color: theme.colors.text,
                                fontFamily: theme.typography.fontFamily.semiBold,
                            },
                        ]}
                    >
                        {label || 'Select'}
                    </Text>
                    {multiple && Array.isArray(value) && value.length > 0 && (
                        <TouchableOpacity
                            onPress={() => onValueChange([])}
                            style={styles.clearButton}
                        >
                            <Text
                                style={[
                                    styles.clearText,
                                    {
                                        color: theme.colors.primary,
                                        fontFamily: theme.typography.fontFamily.medium,
                                    },
                                ]}
                            >
                                Clear
                            </Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Search Input */}
                {searchable && (
                    <View style={styles.searchContainer}>
                        <View
                            style={[
                                styles.searchInput,
                                {
                                    backgroundColor: theme.colors.backgroundSecondary,
                                    borderColor: theme.colors.border,
                                },
                            ]}
                        >
                            <Ionicons
                                name="search"
                                size={18}
                                color={theme.colors.textSecondary}
                            />
                            <TextInput
                                placeholder="Search..."
                                placeholderTextColor={theme.colors.textTertiary}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                style={[
                                    styles.searchTextInput,
                                    {
                                        color: theme.colors.text,
                                        fontFamily: theme.typography.fontFamily.regular,
                                    },
                                ]}
                            />
                            {searchQuery.length > 0 && (
                                <TouchableOpacity onPress={() => setSearchQuery('')}>
                                    <Ionicons
                                        name="close-circle"
                                        size={18}
                                        color={theme.colors.textTertiary}
                                    />
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>
                )}

                {/* Options List */}
                <BottomSheetFlatList
                    data={filteredOptions}
                    keyExtractor={(item: SelectOption) => item.value}
                    renderItem={renderOption}
                    contentContainerStyle={styles.optionsList}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons
                                name="search-outline"
                                size={32}
                                color={theme.colors.textTertiary}
                            />
                            <Text
                                style={[
                                    styles.emptyText,
                                    {
                                        color: theme.colors.textSecondary,
                                        fontFamily: theme.typography.fontFamily.regular,
                                    },
                                ]}
                            >
                                No options found
                            </Text>
                        </View>
                    }
                />

                {/* Done Button for Multiple Selection */}
                {multiple && (
                    <View
                        style={[
                            styles.doneButtonContainer,
                            { borderTopColor: theme.colors.border },
                        ]}
                    >
                        <TouchableOpacity
                            onPress={() => bottomSheetRef.current?.close()}
                            style={[
                                styles.doneButton,
                                { backgroundColor: theme.colors.primary },
                            ]}
                            activeOpacity={0.8}
                        >
                            <Text
                                style={[
                                    styles.doneButtonText,
                                    { fontFamily: theme.typography.fontFamily.semiBold },
                                ]}
                            >
                                Done
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}
            </BottomSheet>
        </View>
    );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
    container: {
        marginBottom: 16,
    },
    label: {
        fontSize: 14,
        marginBottom: 8,
    },
    trigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1,
    },
    triggerText: {
        flex: 1,
        fontSize: 15,
        marginRight: 8,
    },
    error: {
        fontSize: 12,
        marginTop: 6,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 12,
        borderBottomWidth: 1,
    },
    sheetTitle: {
        fontSize: 18,
    },
    clearButton: {
        padding: 4,
    },
    clearText: {
        fontSize: 14,
    },
    searchContainer: {
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    searchInput: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        gap: 8,
    },
    searchTextInput: {
        flex: 1,
        fontSize: 15,
        padding: 0,
    },
    optionsList: {
        paddingHorizontal: 8,
        paddingBottom: 16,
    },
    optionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 12,
        marginHorizontal: 8,
        marginVertical: 2,
        borderRadius: 10,
    },
    optionIcon: {
        marginRight: 12,
    },
    optionContent: {
        flex: 1,
    },
    optionLabel: {
        fontSize: 15,
    },
    optionDescription: {
        fontSize: 13,
        marginTop: 2,
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 32,
        gap: 8,
    },
    emptyText: {
        fontSize: 14,
    },
    doneButtonContainer: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: 1,
    },
    doneButton: {
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    doneButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
    },
});

export default ThemedSelect;
