import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts/ThemeContext';

interface SmartFoodDescriptionProps {
    description: string | null;
    allergens?: string[] | null;
    maxLines?: number;
}

export const SmartFoodDescription: React.FC<SmartFoodDescriptionProps> = ({
    description,
    allergens,
    maxLines = 3,
}) => {
    const { theme } = useTheme();
    const [isExpanded, setIsExpanded] = useState(false);
    const [shouldShowReadMore, setShouldShowReadMore] = useState(false);

    if (!description) {
        return null;
    }

    // Highlight allergens in description
    const highlightAllergens = (text: string): React.ReactNode[] => {
        if (!allergens || allergens.length === 0) {
            return [text];
        }

        const allergenPattern = new RegExp(
            `\\b(${allergens.map(a => a.replace(/_/g, ' ')).join('|')})\\b`,
            'gi'
        );

        const parts = text.split(allergenPattern);
        
        return parts.map((part, index) => {
            const isAllergen = allergens.some(
                allergen => allergen.toLowerCase().replace(/_/g, ' ') === part.toLowerCase()
            );

            if (isAllergen) {
                return (
                    <Text
                        key={index}
                        style={[
                            styles.highlightedText,
                            { 
                                backgroundColor: '#FFF3E0',
                                color: '#E65100',
                            },
                        ]}
                    >
                        {part}
                    </Text>
                );
            }
            return <Text key={index}>{part}</Text>;
        });
    };

    const handleTextLayout = (e: any) => {
        if (!isExpanded && e.nativeEvent.lines.length > maxLines) {
            setShouldShowReadMore(true);
        }
    };

    return (
        <View style={styles.container}>
            <ThemedText
                variant="body"
                color="secondary"
                style={styles.description}
                numberOfLines={isExpanded ? undefined : maxLines}
            >
                {highlightAllergens(description)}
            </ThemedText>

            {shouldShowReadMore && (
                <Pressable
                    onPress={() => setIsExpanded(!isExpanded)}
                    style={styles.readMoreButton}
                >
                    <Text style={[styles.readMoreText, { color: theme.colors.primary }]}>
                        {isExpanded ? 'Show less' : 'Read more'}
                    </Text>
                </Pressable>
            )}

            {allergens && allergens.length > 0 && isExpanded && (
                <View style={[styles.allergenNote, { backgroundColor: theme.colors.warningBackground, borderColor: theme.colors.warning }]}>
                    <Text style={[styles.allergenNoteText, { color: theme.colors.warning }]}>
                        💡 Highlighted text indicates potential allergens
                    </Text>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginTop: 4,
    },
    description: {
        lineHeight: 20,
    },
    highlightedText: {
        fontWeight: '600',
        paddingHorizontal: 2,
        borderRadius: 2,
    },
    readMoreButton: {
        marginTop: 4,
        alignSelf: 'flex-start',
    },
    readMoreText: {
        fontSize: 13,
        fontWeight: '600',
    },
    allergenNote: {
        marginTop: 8,
        padding: 8,
        borderRadius: 6,
        borderWidth: 1,
    },
    allergenNoteText: {
        fontSize: 11,
        fontWeight: '500',
    },
});
