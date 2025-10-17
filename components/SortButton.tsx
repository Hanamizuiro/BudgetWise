import { SortOption } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface SortButtonProps {
    currentSort: SortOption;
    onSortChange: (sort: SortOption) => void;
}

export default function SortButton({ currentSort, onSortChange }: SortButtonProps) {
    const [modalVisible, setModalVisible] = useState(false);

    const sortOptions: { value: SortOption; label: string; icon: string }[] = [
        { value: 'none', label: 'Default', icon: 'list-outline' },
        { value: 'closest', label: 'Closest', icon: 'navigate-outline' },
        { value: 'highest-rated', label: 'Highest Rated', icon: 'star-outline' },
    ];

    const currentOption = sortOptions.find(opt => opt.value === currentSort) || sortOptions[0];

    const handleSelect = (value: SortOption) => {
        onSortChange(value);
        setModalVisible(false);
    };

    return (
        <>
            <TouchableOpacity
                style={styles.sortButton}
                onPress={() => setModalVisible(true)}
                activeOpacity={0.8}
            >
                <Ionicons name={currentOption.icon as any} size={20} color="#4CAF50" />
                <Text style={styles.sortButtonText}>{currentOption.label}</Text>
                <Ionicons name="chevron-down" size={16} color="#757575" />
            </TouchableOpacity>

            <Modal
                visible={modalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setModalVisible(false)}
                >
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Sort By</Text>
                            <TouchableOpacity
                                onPress={() => setModalVisible(false)}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Ionicons name="close" size={24} color="#757575" />
                            </TouchableOpacity>
                        </View>
                        
                        {sortOptions.map((option) => (
                            <TouchableOpacity
                                key={option.value}
                                style={[
                                    styles.optionItem,
                                    currentSort === option.value && styles.optionItemSelected
                                ]}
                                onPress={() => handleSelect(option.value)}
                                activeOpacity={0.7}
                            >
                                <View style={styles.optionLeft}>
                                    <Ionicons
                                        name={option.icon as any}
                                        size={24}
                                        color={currentSort === option.value ? '#4CAF50' : '#757575'}
                                    />
                                    <Text style={[
                                        styles.optionText,
                                        currentSort === option.value && styles.optionTextSelected
                                    ]}>
                                        {option.label}
                                    </Text>
                                </View>
                                {currentSort === option.value && (
                                    <Ionicons name="checkmark" size={24} color="#4CAF50" />
                                )}
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    sortButton: {
        position: 'absolute',
        top: 60,
        right: 16,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
        gap: 6,
    },
    sortButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#212121',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: 'white',
        borderRadius: 16,
        width: '100%',
        maxWidth: 400,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 10,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#E0E0E0',
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#212121',
    },
    optionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        paddingHorizontal: 12,
        borderRadius: 12,
        marginBottom: 8,
    },
    optionItemSelected: {
        backgroundColor: '#E8F5E9',
    },
    optionLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    optionText: {
        fontSize: 16,
        color: '#212121',
    },
    optionTextSelected: {
        fontWeight: '600',
        color: '#4CAF50',
    },
});
