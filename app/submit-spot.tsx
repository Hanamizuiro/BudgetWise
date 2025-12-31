import { LocationPickerButton } from '@/components/features/submission/LocationPickerButton';
import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedButton, ThemedInput, ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
    getOwnerStatus,
    getUserSubmissions,
    registerAsOwner,
    RestaurantOwner,
    SpotSubmission,
    submitDiningSpot
} from '@/services/spotSubmissionService';
import { haptics } from '@/utils/haptics';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Step = 'check' | 'register' | 'form' | 'submissions';

export default function SubmitSpotScreen() {
    const { user } = useAuth();
    const { theme } = useTheme();
    const colors = theme.colors;
    const router = useRouter();
    const { showAlert, AlertComponent } = useCustomAlert();

    const [currentStep, setCurrentStep] = useState<Step>('check');
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [owner, setOwner] = useState<RestaurantOwner | null>(null);
    const [submissions, setSubmissions] = useState<SpotSubmission[]>([]);

    // Registration form - simplified for students

    // Spot submission form
    const [spotName, setSpotName] = useState('');
    const [description, setDescription] = useState('');
    const [address, setAddress] = useState('');
    const [latitude, setLatitude] = useState('');
    const [longitude, setLongitude] = useState('');
    const [foodCategory, setFoodCategory] = useState('');
    const [spotPhone, setSpotPhone] = useState('');
    const [website, setWebsite] = useState('');
    const [hours, setHours] = useState('');

    const loadData = useCallback(async () => {
        if (!user) return;

        try {
            const ownerStatus = await getOwnerStatus(user.id);
            setOwner(ownerStatus);

            if (ownerStatus && ownerStatus.verification_status === 'approved') {
                const userSubmissions = await getUserSubmissions(ownerStatus.id);
                setSubmissions(userSubmissions);
                setCurrentStep('submissions');
            } else {
                setCurrentStep('register');
            }
        } catch (error) {
            logger.error('[SubmitSpot] Error loading data:', error);
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleRefresh = () => {
        setIsRefreshing(true);
        loadData();
    };

    const handleRegister = async () => {
        if (!user) return;

        setIsSaving(true);
        const result = await registerAsOwner({
            business_name: 'Student Submission',
            owner_name: user.email?.split('@')[0] || 'User',
            phone: 'N/A',
            email: user.email || 'N/A',
            user_id: user.id,
        });
        setIsSaving(false);

        if (result.success) {
            haptics.success();
            showAlert({
                title: 'Registration Successful',
                message: 'You can now submit dining spots!',
                buttons: [
                    {
                        text: 'OK',
                        onPress: () => {
                            loadData();
                        },
                    },
                ],
            });
        } else {
            haptics.error();
            showAlert({
                title: 'Registration Failed',
                message: result.error || 'Failed to register. Please try again.',
                buttons: [{ text: 'OK' }],
            });
        }
    };

    const handleSubmitSpot = async () => {
        if (!spotName || !address || !latitude || !longitude) {
            haptics.warning();
            showAlert({
                title: 'Missing Information',
                message: 'Please fill in all required fields (name, address, coordinates)',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        const lat = parseFloat(latitude);
        const lng = parseFloat(longitude);
        if (isNaN(lat) || isNaN(lng)) {
            haptics.warning();
            showAlert({
                title: 'Invalid Coordinates',
                message: 'Please enter valid latitude and longitude values',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        if (!owner) return;

        setIsSaving(true);
        const result = await submitDiningSpot({
            owner_id: owner.id,
            name: spotName,
            description: description || null,
            address,
            latitude: lat,
            longitude: lng,
            price_range: 2,  // Default price range (auto-set)
            food_category: foodCategory || null,
            phone: spotPhone || null,
            website: website || null,
            foodpanda_url: null,
            hours: hours || null,
            image_url: null,
            logo_image: null,
        });
        setIsSaving(false);

        if (result.success) {
            haptics.success();
            showAlert({
                title: 'Submission Successful',
                message: 'Your dining spot has been submitted for admin approval. You will be notified once it\'s reviewed.',
                buttons: [
                    {
                        text: 'OK',
                        onPress: () => {
                            // Reset form
                            setSpotName('');
                            setDescription('');
                            setAddress('');
                            setLatitude('');
                            setLongitude('');
                            setFoodCategory('');
                            setSpotPhone('');
                            setWebsite('');
                            setHours('');
                            loadData();
                        },
                    },
                ],
            });
        } else {
            haptics.error();
            showAlert({
                title: 'Submission Failed',
                message: result.error || 'Failed to submit. Please try again.',
                buttons: [{ text: 'OK' }],
            });
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'approved':
                return '#4CAF50';
            case 'rejected':
                return '#F44336';
            case 'changes_requested':
                return '#FF9800';
            default:
                return '#2196F3';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'approved':
                return 'checkmark-circle';
            case 'rejected':
                return 'close-circle';
            case 'changes_requested':
                return 'alert-circle';
            default:
                return 'time';
        }
    };

    if (isLoading) {
        return (
            <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            {AlertComponent}
            
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <ThemedText variant="h3" weight="bold">Submit Dining Spot</ThemedText>
                <View style={styles.backButton} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.flex}
            >
                <ScrollView
                    style={styles.content}
                    refreshControl={
                        <RefreshControl
                            refreshing={isRefreshing}
                            onRefresh={handleRefresh}
                            tintColor={colors.primary}
                        />
                    }
                >
                    {currentStep === 'register' && (
                        <View style={[styles.card, { backgroundColor: colors.surface }]}>
                            <View style={styles.statusHeader}>
                                <Ionicons name="rocket-outline" size={64} color={colors.primary} />
                            </View>
                            <ThemedText variant="h4" weight="bold" style={styles.statusTitle}>
                                Start Sharing Spots
                            </ThemedText>
                            <ThemedText variant="body" color="secondary" style={styles.statusMessage}>
                                Help fellow students discover great dining spots around campus! Click below to get started.
                            </ThemedText>

                            <ThemedButton
                                variant="primary"
                                onPress={handleRegister}
                                disabled={isSaving}
                                loading={isSaving}
                                style={styles.submitButton}
                            >
                                Get Started
                            </ThemedButton>
                        </View>
                    )}

                    {currentStep === 'submissions' && owner && (
                        <>
                            {submissions.length === 0 ? (
                                <>
                                    <TouchableOpacity
                                        style={[styles.newSpotButton, { backgroundColor: colors.primary }]}
                                        onPress={() => setCurrentStep('form')}
                                    >
                                        <Ionicons name="add-circle-outline" size={24} color="white" />
                                        <Text style={styles.newSpotButtonText}>Submit Your Dining Spot</Text>
                                    </TouchableOpacity>

                                    <View style={[styles.infoCard, { backgroundColor: colors.surface }]}>
                                        <Ionicons name="information-circle-outline" size={24} color={colors.primary} />
                                        <ThemedText variant="body" color="secondary" style={styles.infoText}>
                                            You can submit one dining spot to help fellow students discover great places to eat. Submissions require admin approval.
                                        </ThemedText>
                                    </View>

                                    <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
                                        <Ionicons name="restaurant-outline" size={64} color={colors.textSecondary} />
                                        <ThemedText variant="body" color="secondary" style={styles.emptyText}>
                                            No submission yet. Click the button above to submit your dining spot!
                                        </ThemedText>
                                    </View>
                                </>
                            ) : (
                                <>
                                    <ThemedText variant="h4" weight="bold" style={styles.listTitle}>
                                        Your Submission
                                    </ThemedText>

                                    {submissions.map((submission) => (
                                        <View key={submission.id} style={[styles.submissionCard, { backgroundColor: colors.surface }]}>
                                            <View style={styles.submissionHeader}>
                                                <View style={styles.submissionInfo}>
                                                    <ThemedText variant="body" weight="bold">{submission.name}</ThemedText>
                                                    <ThemedText variant="small" color="secondary">{submission.address}</ThemedText>
                                                </View>
                                                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(submission.submission_status) + '20' }]}>
                                                    <Ionicons
                                                        name={getStatusIcon(submission.submission_status) as any}
                                                        size={16}
                                                        color={getStatusColor(submission.submission_status)}
                                                    />
                                                    <Text style={[styles.statusText, { color: getStatusColor(submission.submission_status) }]}>
                                                        {submission.submission_status.replace('_', ' ').toUpperCase()}
                                                    </Text>
                                                </View>
                                            </View>
                                            {submission.admin_notes && (
                                                <View style={[styles.notesContainer, { backgroundColor: colors.backgroundSecondary }]}>
                                                    <ThemedText variant="small" color="secondary">
                                                        <ThemedText weight="semiBold">Admin Notes: </ThemedText>
                                                        {submission.admin_notes}
                                                    </ThemedText>
                                                </View>
                                            )}
                                            {submission.rejection_reason && (
                                                <View style={[styles.notesContainer, { backgroundColor: '#FFEBEE' }]}>
                                                    <ThemedText variant="small" style={{ color: '#D32F2F' }}>
                                                        <ThemedText weight="semiBold">Rejection Reason: </ThemedText>
                                                        {submission.rejection_reason}
                                                    </ThemedText>
                                                </View>
                                            )}
                                            <View style={styles.submissionFooter}>
                                                <ThemedText variant="small" color="secondary">
                                                    Submitted {new Date(submission.created_at).toLocaleDateString()}
                                                </ThemedText>
                                            </View>
                                        </View>
                                    ))}

                                    <View style={[styles.infoCard, { backgroundColor: colors.surface, marginTop: 4 }]}>
                                        <Ionicons name="lock-closed-outline" size={24} color={colors.textSecondary} />
                                        <ThemedText variant="body" color="secondary" style={styles.infoText}>
                                            You can only submit one dining spot. Thank you for contributing!
                                        </ThemedText>
                                    </View>
                                </>
                            )}
                        </>
                    )}

                    {currentStep === 'form' && (
                        <View style={[styles.card, { backgroundColor: colors.surface }]}>
                            <View style={styles.formHeader}>
                                <TouchableOpacity onPress={() => setCurrentStep('submissions')}>
                                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                                </TouchableOpacity>
                                <ThemedText variant="h4" weight="bold">New Dining Spot</ThemedText>
                                <View style={{ width: 24 }} />
                            </View>

                            <ThemedInput
                                label="Restaurant/Spot Name *"
                                placeholder="Enter name"
                                value={spotName}
                                onChangeText={setSpotName}
                                editable={!isSaving}
                            />

                            <ThemedInput
                                label="Description"
                                placeholder="Brief description"
                                value={description}
                                onChangeText={setDescription}
                                multiline
                                numberOfLines={3}
                                editable={!isSaving}
                            />

                            <ThemedInput
                                label="Address *"
                                placeholder="Complete address"
                                value={address}
                                onChangeText={setAddress}
                                multiline
                                numberOfLines={2}
                                editable={!isSaving}
                            />

                            <View style={styles.row}>
                                <View style={styles.halfWidth}>
                                    <ThemedInput
                                        label="Latitude *"
                                        placeholder="14.8578"
                                        value={latitude}
                                        onChangeText={setLatitude}
                                        keyboardType="decimal-pad"
                                        editable={!isSaving}
                                    />
                                </View>
                                <View style={styles.halfWidth}>
                                    <ThemedInput
                                        label="Longitude *"
                                        placeholder="120.8136"
                                        value={longitude}
                                        onChangeText={setLongitude}
                                        keyboardType="decimal-pad"
                                        editable={!isSaving}
                                    />
                                </View>
                            </View>

                            <LocationPickerButton
                                onLocationPicked={(lat, lng) => {
                                    setLatitude(lat);
                                    setLongitude(lng);
                                }}
                                currentLatitude={latitude}
                                currentLongitude={longitude}
                                disabled={isSaving}
                            />

                            <ThemedInput
                                label="Food Category"
                                placeholder="e.g., Filipino, Chinese, Japanese"
                                value={foodCategory}
                                onChangeText={setFoodCategory}
                                editable={!isSaving}
                            />

                            <ThemedInput
                                label="Phone Number"
                                placeholder="Contact number"
                                value={spotPhone}
                                onChangeText={setSpotPhone}
                                keyboardType="phone-pad"
                                editable={!isSaving}
                            />

                            <ThemedInput
                                label="Website"
                                placeholder="https://yourrestaurant.com"
                                value={website}
                                onChangeText={setWebsite}
                                keyboardType="url"
                                autoCapitalize="none"
                                editable={!isSaving}
                            />

                            <ThemedInput
                                label="Operating Hours"
                                placeholder="e.g., Mon-Fri 8AM-5PM"
                                value={hours}
                                onChangeText={setHours}
                                editable={!isSaving}
                            />

                            <ThemedButton
                                variant="primary"
                                onPress={handleSubmitSpot}
                                disabled={isSaving}
                                loading={isSaving}
                                style={styles.submitButton}
                            >
                                Submit for Approval
                            </ThemedButton>
                        </View>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    flex: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1 },
    backButton: { padding: 4, width: 32 },
    content: { flex: 1, padding: 20 },
    card: { borderRadius: 16, padding: 20, marginBottom: 20 },
    statusHeader: { alignItems: 'center', marginBottom: 16 },
    statusTitle: { textAlign: 'center', marginBottom: 8 },
    statusMessage: { textAlign: 'center', lineHeight: 22, marginBottom: 16 },
    sectionTitle: { marginBottom: 8 },
    sectionDescription: { marginBottom: 20, lineHeight: 22 },
    submitButton: { marginTop: 20 },
    newSpotButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 16, borderRadius: 12, marginBottom: 20, gap: 8 },
    newSpotButtonText: { color: 'white', fontSize: 16, fontWeight: '600' },
    listTitle: { marginBottom: 16 },
    emptyCard: { borderRadius: 16, padding: 40, alignItems: 'center', marginBottom: 20 },
    emptyText: { textAlign: 'center', marginTop: 16, lineHeight: 22 },
    infoCard: { flexDirection: 'row', borderRadius: 12, padding: 16, marginBottom: 16, gap: 12, alignItems: 'flex-start' },
    infoText: { flex: 1, lineHeight: 20 },
    submissionCard: { borderRadius: 12, padding: 16, marginBottom: 12 },
    submissionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
    submissionInfo: { flex: 1, marginRight: 12 },
    statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, gap: 4 },
    statusText: { fontSize: 10, fontWeight: '600' },
    notesContainer: { padding: 12, borderRadius: 8, marginBottom: 8 },
    submissionFooter: { borderTopWidth: 1, borderTopColor: '#E0E0E0', paddingTop: 8, marginTop: 8 },
    formHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
    row: { flexDirection: 'row', gap: 12 },
    halfWidth: { flex: 1 },
});
