import { useAuth } from '@/contexts/AuthContext';
import { createReview, Review, updateReview } from '@/services/reviewsService';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

interface ReviewFormProps {
    visible: boolean;
    restaurantId: string;
    restaurantName: string;
    existingReview?: Review | null;
    onClose: () => void;
    onSuccess: () => void;
}

export default function ReviewForm({
    visible,
    restaurantId,
    restaurantName,
    existingReview,
    onClose,
    onSuccess,
}: ReviewFormProps) {
    const { user } = useAuth();
    const [rating, setRating] = useState(existingReview?.rating || 0);
    const [title, setTitle] = useState(existingReview?.title || '');
    const [comment, setComment] = useState(existingReview?.comment || '');
    const [visitDate, setVisitDate] = useState(existingReview?.visit_date || '');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async () => {
        if (rating === 0) {
            Alert.alert('Rating Required', 'Please select a star rating');
            return;
        }

        if (!user) {
            Alert.alert('Sign In Required', 'Please sign in to submit a review');
            return;
        }

        setIsSubmitting(true);

        try {
            if (existingReview) {
                // Update existing review
                await updateReview(existingReview.id, {
                    rating,
                    title: title.trim() || undefined,
                    comment: comment.trim() || undefined,
                    visit_date: visitDate || undefined,
                });

                Alert.alert('Success', 'Review updated successfully!');
            } else {
                // Submit new review
                const result = await createReview(
                    restaurantId,
                    rating,
                    title.trim() || undefined,
                    comment.trim() || undefined,
                    visitDate || undefined
                );

                if (!result.success) {
                    throw new Error(result.error || 'Failed to create review');
                }

                Alert.alert('Success', 'Review submitted successfully!');
            }

            onSuccess();
            handleClose();
        } catch (error: any) {
            console.error('Error submitting review:', error);
            Alert.alert('Error', error.message || 'Failed to submit review. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleClose = () => {
        setRating(existingReview?.rating || 0);
        setTitle(existingReview?.title || '');
        setComment(existingReview?.comment || '');
        setVisitDate(existingReview?.visit_date || '');
        onClose();
    };

    const renderStars = () => {
        return (
            <View style={styles.starsContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity
                        key={star}
                        onPress={() => setRating(star)}
                        hitSlop={{ top: 10, bottom: 10, left: 5, right: 5 }}
                    >
                        <Ionicons
                            name={star <= rating ? 'star' : 'star-outline'}
                            size={40}
                            color={star <= rating ? '#FFC107' : '#E0E0E0'}
                        />
                    </TouchableOpacity>
                ))}
            </View>
        );
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={handleClose}
        >
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.header}>
                    <TouchableOpacity onPress={handleClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Ionicons name="close" size={28} color="#212121" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>
                        {existingReview ? 'Edit Review' : 'Write a Review'}
                    </Text>
                    <View style={{ width: 28 }} />
                </View>

                <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
                    <Text style={styles.restaurantName}>{restaurantName}</Text>

                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Your Rating</Text>
                        {renderStars()}
                        {rating > 0 && (
                            <Text style={styles.ratingLabel}>
                                {rating === 1 && 'Poor'}
                                {rating === 2 && 'Fair'}
                                {rating === 3 && 'Good'}
                                {rating === 4 && 'Very Good'}
                                {rating === 5 && 'Excellent'}
                            </Text>
                        )}
                    </View>

                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Review Title (Optional)</Text>
                        <TextInput
                            style={[styles.textInput, styles.titleInput]}
                            placeholder="Sum up your experience..."
                            placeholderTextColor="#BDBDBD"
                            value={title}
                            onChangeText={setTitle}
                            maxLength={100}
                        />
                    </View>

                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Your Review (Optional)</Text>
                        <TextInput
                            style={styles.textInput}
                            placeholder="Share your experience with this place..."
                            placeholderTextColor="#BDBDBD"
                            value={comment}
                            onChangeText={setComment}
                            multiline
                            numberOfLines={6}
                            maxLength={500}
                            textAlignVertical="top"
                        />
                        <Text style={styles.characterCount}>{comment.length}/500</Text>
                    </View>

                    <View style={styles.section}>
                        <View style={styles.photoSection}>
                            <Ionicons name="images-outline" size={24} color="#BDBDBD" />
                            <Text style={styles.photoSectionText}>
                                Photo uploads coming soon!
                            </Text>
                        </View>
                    </View>
                </ScrollView>

                <View style={styles.footer}>
                    <TouchableOpacity
                        style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
                        onPress={handleSubmit}
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <Text style={styles.submitButtonText}>
                                {existingReview ? 'Update Review' : 'Submit Review'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: 'white',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#E0E0E0',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#212121',
    },
    content: {
        flex: 1,
    },
    contentContainer: {
        paddingHorizontal: 20,
        paddingVertical: 24,
    },
    restaurantName: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#212121',
        marginBottom: 32,
        textAlign: 'center',
    },
    section: {
        marginBottom: 32,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#424242',
        marginBottom: 16,
    },
    starsContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 12,
    },
    ratingLabel: {
        fontSize: 16,
        fontWeight: '600',
        color: '#4CAF50',
        textAlign: 'center',
    },
    textInput: {
        borderWidth: 1,
        borderColor: '#E0E0E0',
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        color: '#212121',
        minHeight: 120,
        backgroundColor: '#FAFAFA',
    },
    titleInput: {
        minHeight: 44,
    },
    characterCount: {
        fontSize: 12,
        color: '#757575',
        textAlign: 'right',
        marginTop: 8,
    },
    photoSection: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 32,
        borderWidth: 2,
        borderColor: '#E0E0E0',
        borderRadius: 12,
        borderStyle: 'dashed',
        gap: 12,
    },
    photoSectionText: {
        fontSize: 14,
        color: '#BDBDBD',
        fontStyle: 'italic',
    },
    footer: {
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderTopWidth: 1,
        borderTopColor: '#E0E0E0',
    },
    submitButton: {
        backgroundColor: '#4CAF50',
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    submitButtonDisabled: {
        backgroundColor: '#A5D6A7',
    },
    submitButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: '600',
    },
});
