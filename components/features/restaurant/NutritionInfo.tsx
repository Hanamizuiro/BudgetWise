/**
 * NutritionInfo Component
 * Displays nutritional information for menu items
 * Shows calories, macros (protein, carbs, fat) with visual indicators
 * 
 * Features:
 * - Compact view (just calories)
 * - Expanded view (full macro breakdown)
 * - Source indicator (API, Manual, Estimated)
 * - Serving size display
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { MenuItem } from '@/services/menuService';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
    LayoutAnimation,
    Platform,
    StyleSheet,
    Text,
        UIManager,
    View,
} from 'react-native';
import { SimplePressable } from "@/components/ui/ThemedPressable";

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface NutritionInfoProps {
    item: MenuItem;
    variant?: 'compact' | 'full' | 'expandable';
    showSourceBadge?: boolean;
}

interface MacroBarProps {
    label: string;
    value: number;
    unit: string;
    color: string;
    maxValue: number;
}

const MacroBar: React.FC<MacroBarProps> = ({ label, value, unit, color, maxValue }) => {
    const { theme } = useTheme();
    const percentage = Math.min((value / maxValue) * 100, 100);
    
    return (
        <View style={styles.macroItem}>
            <View style={styles.macroHeader}>
                <Text style={[styles.macroLabel, { color: theme.colors.textSecondary }]}>
                    {label}
                </Text>
                <Text style={[styles.macroValue, { color: theme.colors.text }]}>
                    {value}{unit}
                </Text>
            </View>
            <View style={[styles.macroBarBackground, { backgroundColor: theme.colors.border }]}>
                <View 
                    style={[
                        styles.macroBarFill, 
                        { backgroundColor: color, width: `${percentage}%` }
                    ]} 
                />
            </View>
        </View>
    );
};

export default function NutritionInfo({ 
    item, 
    variant = 'expandable',
    showSourceBadge = true,
}: NutritionInfoProps) {
    const { theme } = useTheme();
    const [isExpanded, setIsExpanded] = useState(false);
    
    // Check if nutrition data is available
    const hasNutrition = item.calories !== null && item.calories !== undefined;
    
    if (!hasNutrition) {
        return null;
    }
    
    const toggleExpand = () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setIsExpanded(!isExpanded);
    };
    
    // Source badge color
    const getSourceColor = () => {
        switch (item.nutrition_source) {
            case 'api': return '#4CAF50';      // Green for API
            case 'manual': return '#2196F3';   // Blue for manual
            case 'estimated': return '#FF9800'; // Orange for estimated
            default: return theme.colors.textSecondary;
        }
    };
    
    const getSourceLabel = () => {
        switch (item.nutrition_source) {
            case 'api': return 'Verified';
            case 'manual': return 'Owner Input';
            case 'estimated': return 'Estimated';
            default: return '';
        }
    };
    
    // Compact view - just calories
    if (variant === 'compact') {
        return (
            <View style={[styles.compactContainer, { backgroundColor: theme.colors.surface }]}>
                <Ionicons name="flame" size={14} color="#FF5722" />
                <Text style={[styles.compactCalories, { color: theme.colors.text }]}>
                    {item.calories} cal
                </Text>
                {showSourceBadge && item.nutrition_source === 'estimated' && (
                    <View style={[styles.estimatedDot, { backgroundColor: '#FF9800' }]} />
                )}
            </View>
        );
    }
    
    // Full view - all macros
    if (variant === 'full') {
        return (
            <View style={[styles.fullContainer, { backgroundColor: theme.colors.surface }]}>
                <View style={styles.fullHeader}>
                    <Text style={[styles.fullTitle, { color: theme.colors.text }]}>
                        Nutrition Facts
                    </Text>
                    {showSourceBadge && item.nutrition_source && (
                        <View style={[styles.sourceBadge, { backgroundColor: getSourceColor() }]}>
                            <Text style={styles.sourceBadgeText}>{getSourceLabel()}</Text>
                        </View>
                    )}
                </View>
                
                {/* Serving Size */}
                {(item.serving_size || item.serving_size_g) && (
                    <Text style={[styles.servingSize, { color: theme.colors.textSecondary }]}>
                        Serving: {item.serving_size || `${item.serving_size_g}g`}
                    </Text>
                )}
                
                {/* Calories - Large */}
                <View style={styles.caloriesSection}>
                    <Ionicons name="flame" size={24} color="#FF5722" />
                    <Text style={[styles.caloriesValue, { color: theme.colors.text }]}>
                        {item.calories}
                    </Text>
                    <Text style={[styles.caloriesLabel, { color: theme.colors.textSecondary }]}>
                        calories
                    </Text>
                </View>
                
                {/* Macro Bars */}
                <View style={styles.macrosContainer}>
                    {item.protein_g !== null && (
                        <MacroBar 
                            label="Protein" 
                            value={item.protein_g} 
                            unit="g" 
                            color="#E91E63" 
                            maxValue={50} 
                        />
                    )}
                    {item.carbs_g !== null && (
                        <MacroBar 
                            label="Carbs" 
                            value={item.carbs_g} 
                            unit="g" 
                            color="#FF9800" 
                            maxValue={100} 
                        />
                    )}
                    {item.fat_g !== null && (
                        <MacroBar 
                            label="Fat" 
                            value={item.fat_g} 
                            unit="g" 
                            color="#9C27B0" 
                            maxValue={50} 
                        />
                    )}
                    {item.fiber_g !== null && item.fiber_g > 0 && (
                        <MacroBar 
                            label="Fiber" 
                            value={item.fiber_g} 
                            unit="g" 
                            color="#4CAF50" 
                            maxValue={25} 
                        />
                    )}
                </View>
                
                {/* Additional Info */}
                {(item.sugar_g !== null || item.sodium_mg !== null) && (
                    <View style={styles.additionalInfo}>
                        {item.sugar_g !== null && (
                            <View style={styles.additionalItem}>
                                <Text style={[styles.additionalLabel, { color: theme.colors.textSecondary }]}>
                                    Sugar
                                </Text>
                                <Text style={[styles.additionalValue, { color: theme.colors.text }]}>
                                    {item.sugar_g}g
                                </Text>
                            </View>
                        )}
                        {item.sodium_mg !== null && (
                            <View style={styles.additionalItem}>
                                <Text style={[styles.additionalLabel, { color: theme.colors.textSecondary }]}>
                                    Sodium
                                </Text>
                                <Text style={[styles.additionalValue, { color: theme.colors.text }]}>
                                    {item.sodium_mg}mg
                                </Text>
                            </View>
                        )}
                        {item.cholesterol_mg !== null && item.cholesterol_mg > 0 && (
                            <View style={styles.additionalItem}>
                                <Text style={[styles.additionalLabel, { color: theme.colors.textSecondary }]}>
                                    Cholesterol
                                </Text>
                                <Text style={[styles.additionalValue, { color: theme.colors.text }]}>
                                    {item.cholesterol_mg}mg
                                </Text>
                            </View>
                        )}
                    </View>
                )}
            </View>
        );
    }
    
    // Expandable view (default)
    return (
        <View style={[styles.expandableContainer, { borderColor: theme.colors.border }]}>
            <SimplePressable 
                style={styles.expandableHeader}
                onPress={toggleExpand}
                >
                <View style={styles.expandableLeft}>
                    <Ionicons name="flame" size={16} color="#FF5722" />
                    <Text style={[styles.expandableCalories, { color: theme.colors.text }]}>
                        {item.calories} cal
                    </Text>
                    {showSourceBadge && item.nutrition_source === 'estimated' && (
                        <Text style={[styles.estimatedText, { color: '#FF9800' }]}>
                            (est.)
                        </Text>
                    )}
                </View>
                <View style={styles.expandableRight}>
                    {/* Quick macro preview */}
                    {item.protein_g !== null && (
                        <Text style={[styles.quickMacro, { color: theme.colors.textSecondary }]}>
                            P: {item.protein_g}g
                        </Text>
                    )}
                    <Ionicons 
                        name={isExpanded ? 'chevron-up' : 'chevron-down'} 
                        size={16} 
                        color={theme.colors.textSecondary} 
                    />
                </View>
            </SimplePressable>
            
            {isExpanded && (
                <View style={[styles.expandedContent, { borderTopColor: theme.colors.border }]}>
                    {/* Serving Size */}
                    {(item.serving_size || item.serving_size_g) && (
                        <Text style={[styles.expandedServing, { color: theme.colors.textSecondary }]}>
                            Per serving: {item.serving_size || `${item.serving_size_g}g`}
                        </Text>
                    )}
                    
                    {/* Macro Grid */}
                    <View style={styles.macroGrid}>
                        {item.protein_g !== null && (
                            <View style={[styles.macroGridItem, { backgroundColor: '#E91E6320' }]}>
                                <Text style={[styles.macroGridValue, { color: '#E91E63' }]}>
                                    {item.protein_g}g
                                </Text>
                                <Text style={[styles.macroGridLabel, { color: theme.colors.textSecondary }]}>
                                    Protein
                                </Text>
                            </View>
                        )}
                        {item.carbs_g !== null && (
                            <View style={[styles.macroGridItem, { backgroundColor: '#FF980020' }]}>
                                <Text style={[styles.macroGridValue, { color: '#FF9800' }]}>
                                    {item.carbs_g}g
                                </Text>
                                <Text style={[styles.macroGridLabel, { color: theme.colors.textSecondary }]}>
                                    Carbs
                                </Text>
                            </View>
                        )}
                        {item.fat_g !== null && (
                            <View style={[styles.macroGridItem, { backgroundColor: '#9C27B020' }]}>
                                <Text style={[styles.macroGridValue, { color: '#9C27B0' }]}>
                                    {item.fat_g}g
                                </Text>
                                <Text style={[styles.macroGridLabel, { color: theme.colors.textSecondary }]}>
                                    Fat
                                </Text>
                            </View>
                        )}
                        {item.fiber_g !== null && item.fiber_g > 0 && (
                            <View style={[styles.macroGridItem, { backgroundColor: '#4CAF5020' }]}>
                                <Text style={[styles.macroGridValue, { color: '#4CAF50' }]}>
                                    {item.fiber_g}g
                                </Text>
                                <Text style={[styles.macroGridLabel, { color: theme.colors.textSecondary }]}>
                                    Fiber
                                </Text>
                            </View>
                        )}
                    </View>
                    
                    {/* Source Badge */}
                    {showSourceBadge && item.nutrition_source && (
                        <View style={styles.sourceRow}>
                            <View style={[styles.sourceIndicator, { backgroundColor: getSourceColor() }]} />
                            <Text style={[styles.sourceText, { color: theme.colors.textSecondary }]}>
                                {getSourceLabel()}
                            </Text>
                        </View>
                    )}
                </View>
            )}
        </View>
    );
}

// ============================================================================
// Inline Nutrition Display (for menu cards)
// ============================================================================

interface InlineNutritionProps {
    calories: number | null;
    nutritionSource?: 'api' | 'manual' | 'estimated' | null;
}

export function InlineNutrition({ calories, nutritionSource }: InlineNutritionProps) {
    const { theme } = useTheme();
    
    if (!calories) return null;
    
    return (
        <View style={styles.inlineContainer}>
            <Ionicons name="flame-outline" size={12} color="#FF5722" />
            <Text style={[styles.inlineCalories, { color: theme.colors.textSecondary }]}>
                {calories} cal
            </Text>
            {nutritionSource === 'estimated' && (
                <Text style={[styles.inlineEstimated, { color: '#FF9800' }]}>*</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    // Compact variant
    compactContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    compactCalories: {
        fontSize: 12,
        fontWeight: '600',
    },
    estimatedDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    
    // Full variant
    fullContainer: {
        padding: 16,
        borderRadius: 12,
    },
    fullHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    fullTitle: {
        fontSize: 16,
        fontWeight: '700',
    },
    sourceBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    sourceBadgeText: {
        color: 'white',
        fontSize: 10,
        fontWeight: '600',
    },
    servingSize: {
        fontSize: 12,
        marginBottom: 12,
    },
    caloriesSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    caloriesValue: {
        fontSize: 32,
        fontWeight: '700',
    },
    caloriesLabel: {
        fontSize: 14,
    },
    macrosContainer: {
        gap: 12,
    },
    macroItem: {
        gap: 4,
    },
    macroHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    macroLabel: {
        fontSize: 12,
    },
    macroValue: {
        fontSize: 12,
        fontWeight: '600',
    },
    macroBarBackground: {
        height: 6,
        borderRadius: 3,
        overflow: 'hidden',
    },
    macroBarFill: {
        height: '100%',
        borderRadius: 3,
    },
    additionalInfo: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        marginTop: 16,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#E0E0E0',
    },
    additionalItem: {
        alignItems: 'center',
    },
    additionalLabel: {
        fontSize: 10,
    },
    additionalValue: {
        fontSize: 14,
        fontWeight: '600',
    },
    
    // Expandable variant
    expandableContainer: {
        borderWidth: 1,
        borderRadius: 8,
        overflow: 'hidden',
    },
    expandableHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    expandableLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    expandableCalories: {
        fontSize: 14,
        fontWeight: '600',
    },
    estimatedText: {
        fontSize: 11,
    },
    expandableRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    quickMacro: {
        fontSize: 11,
    },
    expandedContent: {
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderTopWidth: 1,
    },
    expandedServing: {
        fontSize: 11,
        marginBottom: 12,
    },
    macroGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    macroGridItem: {
        flex: 1,
        minWidth: 70,
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    macroGridValue: {
        fontSize: 16,
        fontWeight: '700',
    },
    macroGridLabel: {
        fontSize: 10,
        marginTop: 2,
    },
    sourceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 12,
    },
    sourceIndicator: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    sourceText: {
        fontSize: 11,
    },
    
    // Inline variant
    inlineContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    inlineCalories: {
        fontSize: 11,
    },
    inlineEstimated: {
        fontSize: 10,
        fontWeight: '600',
    },
});

