import { useCustomAlert } from '@/components/ui/CustomAlert';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { createReview, Review, updateReview } from '@/services/reviewsService';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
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
    onSuccess: () => void | Promise<void>;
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
    const { theme } = useTheme();
    const { showAlert, AlertComponent } = useCustomAlert();
    const [rating, setRating] = useState(existingReview?.rating || 0);
    const [title, setTitle] = useState(existingReview?.title || '');
    const [comment, setComment] = useState(existingReview?.comment || '');
    const [visitDate, setVisitDate] = useState(existingReview?.visit_date || '');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Update form when existingReview changes (switching between new/edit mode)
    useEffect(() => {
        setRating(existingReview?.rating || 0);
        setTitle(existingReview?.title || '');
        setComment(existingReview?.comment || '');
        setVisitDate(existingReview?.visit_date || '');
    }, [existingReview]);

    const handleSubmit = async () => {
        if (rating === 0) {
            showAlert({
                title: 'Rating Required',
                message: 'Please select a star rating',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        if (!user) {
            showAlert({
                title: 'Sign In Required',
                message: 'Please sign in to submit a review',
                buttons: [{ text: 'OK' }],
            });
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

                showAlert({
                    title: 'Success',
                    message: 'Review updated successfully!',
                    buttons: [{ text: 'OK' }],
                });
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

                showAlert({
                    title: 'Success',
                    message: 'Review submitted successfully!',
                    buttons: [{ text: 'OK' }],
                });
            }

            await onSuccess();
            handleClose();
        } catch (error: any) {
            logger.error('[ReviewForm] Error submitting review:', error);
            showAlert({
                title: 'Error',
                message: error.message || 'Failed to submit review. Please try again.',
                buttons: [{ text: 'OK' }],
            });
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
                            color={star <= rating ? '#FFC107' : theme.colors.border}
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
            {AlertComponent}
            <KeyboardAvoidingView
                style={[styles.container, { backgroundColor: theme.colors.background }]}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
                    <TouchableOpacity onPress={handleClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Ionicons name="close" size={28} color={theme.colors.text} />
                    </TouchableOpacity>
                    <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
                        {existingReview ? 'Edit Review' : 'Write a Review'}
                    </Text>
                    <View style={{ width: 28 }} />
                </View>

                <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
                    <Text style={[styles.restaurantName, { color: theme.colors.text }]}>{restaurantName}</Text>

                    <View style={styles.section}>
                        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Your Rating</Text>
                        {renderStars()}
                        {rating > 0 && (
                            <Text style={[styles.ratingLabel, { color: theme.colors.textSecondary }]}>
                                {rating === 1 && 'Poor'}
                                {rating === 2 && 'Fair'}
                                {rating === 3 && 'Good'}
                                {rating === 4 && 'Very Good'}
                                {rating === 5 && 'Excellent'}
                            </Text>
                        )}
                    </View>

                    <View style={styles.section}>
                        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Review Title (Optional)</Text>
                        <TextInput
                            style={[styles.textInput, styles.titleInput, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            placeholder="Sum up your experience..."
                            placeholderTextColor={theme.colors.textSecondary}
                            value={title}
                            onChangeText={setTitle}
                            maxLength={100}
                        />
                    </View>

                    <View style={styles.section}>
                        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Your Review (Optional)</Text>
                        <TextInput
                            style={[styles.textInput, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            placeholder="Share your experience with this place..."
                            placeholderTextColor={theme.colors.textSecondary}
                            value={comment}
                            onChangeText={setComment}
                            multiline
                            numberOfLines={6}
                            maxLength={500}
                            textAlignVertical="top"
                        />
                        <Text style={[styles.characterCount, { color: theme.colors.textSecondary }]}>{comment.length}/500</Text>
                    </View>

                    <View style={styles.section}>
                        <View style={[styles.photoSection, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                            <Ionicons name="images-outline" size={24} color={theme.colors.textSecondary} />
                            <Text style={[styles.photoSectionText, { color: theme.colors.textSecondary }]}>
                                Photo uploads coming soon!
                            </Text>
                        </View>
                    </View>
                </ScrollView>

                <View style={[styles.footer, { borderTopColor: theme.colors.border }]}>
                    <TouchableOpacity
                        style={[styles.submitButton, { backgroundColor: theme.colors.primary }, isSubmitting && styles.submitButtonDisabled]}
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
