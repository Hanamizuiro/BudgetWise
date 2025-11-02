import { logger } from '@/utils/logger';
import { clearDiningSpotsCache, clearRecommendationsCache } from './offlineCache';
import { supabase } from './supabase';

// ============================================================================
// Admin User Types
// ============================================================================

export type AdminRole = 'super_admin' | 'admin' | 'moderator';

export type AdminUser = {
    id: string;
    user_id: string;
    role: AdminRole;
    permissions: {
        can_approve_owners: boolean;
        can_approve_submissions: boolean;
        can_edit_dining_spots: boolean;
        can_delete_content: boolean;
        can_manage_admins?: boolean;
    };
    created_at: string;
    updated_at: string;
};

export type RestaurantOwner = {
    id: string;
    user_id: string;
    business_name: string;
    owner_name: string;
    phone: string;
    email: string;
    business_permit_url: string | null;
    valid_id_url: string | null;
    verification_status: 'pending' | 'approved' | 'rejected';
    verified_at: string | null;
    verified_by: string | null;
    rejection_reason: string | null;
    created_at: string;
    updated_at: string;
};

export type RestaurantSubmission = {
    id: string;
    owner_id: string;
    name: string;
    description: string | null;
    address: string;
    latitude: number;
    longitude: number;
    price_range: number;
    food_category: string | null;
    image_url: string | null;
    logo_image: string | null;
    phone: string | null;
    website: string | null;
    foodpanda_url: string | null;
    hours: string | null;
    submission_status: 'pending' | 'approved' | 'rejected' | 'changes_requested';
    reviewed_at: string | null;
    reviewed_by: string | null;
    admin_notes: string | null;
    rejection_reason: string | null;
    dining_spot_id: string | null;
    created_at: string;
    updated_at: string;
};

export type DashboardStats = {
    total_dining_spots: number;
    total_users: number;
    total_reviews: number;
    pending_owners: number;
    pending_submissions: number;
    total_owners: number;
    approved_owners: number;
    rejected_owners: number;
    total_submissions: number;
    approved_submissions: number;
    rejected_submissions: number;
};

// ============================================================================
// Admin Check Functions
// ============================================================================

export const checkIsAdmin = async (userId: string): Promise<boolean> => {
    try {
        // Use maybeSingle() instead of single() to avoid errors when no record exists
        const { data, error } = await supabase
            .from('admin_users')
            .select('id')
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            logger.error('[AdminService] Error checking admin status:', error);
            return false;
        }

        // Return true only if data exists
        return data !== null;
    } catch (error) {
        logger.error('[AdminService] Unexpected error checking admin status:', error);
        return false;
    }
};

export const getAdminUser = async (userId: string): Promise<AdminUser | null> => {
    const { data, error } = await supabase
        .from('admin_users')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

    if (error) {
        logger.error('[Admin] Error fetching admin user:', error);
        return null;
    }

    return data;
};

// ============================================================================
// Dashboard Stats
// ============================================================================

export const getDashboardStats = async (): Promise<DashboardStats | null> => {
    try {
        // Get dining spots count
        const { count: spotsCount } = await supabase
            .from('dining_spots')
            .select('*', { count: 'exact', head: true });

        // Get users count from users_profiles table
        const { count: usersCount } = await supabase
            .from('users_profiles')
            .select('*', { count: 'exact', head: true });

        // Get reviews count
        const { count: reviewsCount } = await supabase
            .from('reviews')
            .select('*', { count: 'exact', head: true });

        // Get restaurant owners stats
        const { count: pendingOwners } = await supabase
            .from('restaurant_owners')
            .select('*', { count: 'exact', head: true })
            .eq('verification_status', 'pending');

        const { count: totalOwners } = await supabase
            .from('restaurant_owners')
            .select('*', { count: 'exact', head: true });

        const { count: approvedOwners } = await supabase
            .from('restaurant_owners')
            .select('*', { count: 'exact', head: true })
            .eq('verification_status', 'approved');

        const { count: rejectedOwners } = await supabase
            .from('restaurant_owners')
            .select('*', { count: 'exact', head: true })
            .eq('verification_status', 'rejected');

        // Get submissions stats
        const { count: pendingSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('submission_status', 'pending');

        const { count: totalSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true });

        const { count: approvedSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('submission_status', 'approved');

        const { count: rejectedSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('submission_status', 'rejected');

        return {
            total_dining_spots: spotsCount || 0,
            total_users: usersCount || 0,
            total_reviews: reviewsCount || 0,
            pending_owners: pendingOwners || 0,
            pending_submissions: pendingSubmissions || 0,
            total_owners: totalOwners || 0,
            approved_owners: approvedOwners || 0,
            rejected_owners: rejectedOwners || 0,
            total_submissions: totalSubmissions || 0,
            approved_submissions: approvedSubmissions || 0,
            rejected_submissions: rejectedSubmissions || 0,
        };
    } catch (error) {
        logger.error('[Admin] Error fetching dashboard stats:', error);
        return null;
    }
};

// ============================================================================
// Restaurant Owners Management
// ============================================================================

export const getPendingOwners = async (): Promise<RestaurantOwner[]> => {
    const { data, error } = await supabase
        .from('restaurant_owners')
        .select('*')
        .eq('verification_status', 'pending')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching pending owners:', error);
        return [];
    }

    return data || [];
};

export const getAllOwners = async (): Promise<RestaurantOwner[]> => {
    const { data, error } = await supabase
        .from('restaurant_owners')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching all owners:', error);
        return [];
    }

    return data || [];
};

export const approveRestaurantOwner = async (
    ownerId: string,
    adminUserId: string
): Promise<boolean> => {
    try {
        const { error } = await supabase.rpc('approve_restaurant_owner', {
            owner_uuid: ownerId,
            admin_uuid: adminUserId,
        });

        if (error) {
            logger.error('[Admin] Error approving owner:', error);
            return false;
        }

        return true;
    } catch (error) {
        logger.error('[Admin] Error in approveRestaurantOwner:', error);
        return false;
    }
};

export const rejectRestaurantOwner = async (
    ownerId: string,
    reason: string
): Promise<boolean> => {
    const { error } = await supabase
        .from('restaurant_owners')
        .update({
            verification_status: 'rejected',
            rejection_reason: reason,
            updated_at: new Date().toISOString(),
        })
        .eq('id', ownerId);

    if (error) {
        logger.error('[Admin] Error rejecting owner:', error);
        return false;
    }

    return true;
};

// ============================================================================
// Restaurant Submissions Management
// ============================================================================

export const getPendingSubmissions = async (): Promise<RestaurantSubmission[]> => {
    const { data, error } = await supabase
        .from('restaurant_submissions')
        .select('*')
        .eq('submission_status', 'pending')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching pending submissions:', error);
        return [];
    }

    return data || [];
};

export const getAllSubmissions = async (): Promise<RestaurantSubmission[]> => {
    const { data, error } = await supabase
        .from('restaurant_submissions')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching all submissions:', error);
        return [];
    }

    return data || [];
};

export const approveRestaurantSubmission = async (
    submissionId: string,
    adminUserId: string
): Promise<string | null> => {
    try {
        const { data, error } = await supabase.rpc('approve_restaurant_submission', {
            submission_uuid: submissionId,
            admin_uuid: adminUserId,
        });

        if (error) {
            logger.error('[Admin] Error approving submission:', error);
            return null;
        }

        return data; // Returns the new dining_spot_id
    } catch (error) {
        logger.error('[Admin] Error in approveRestaurantSubmission:', error);
        return null;
    }
};

export const rejectRestaurantSubmission = async (
    submissionId: string,
    reason: string
): Promise<boolean> => {
    const { error } = await supabase
        .from('restaurant_submissions')
        .update({
            submission_status: 'rejected',
            rejection_reason: reason,
            reviewed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq('id', submissionId);

    if (error) {
        logger.error('[Admin] Error rejecting submission:', error);
        return false;
    }

    return true;
};

// ============================================================================
// Dining Spots Management (CRUD)
// ============================================================================

export const createDiningSpot = async (spot: {
    name: string;
    description: string | null;
    address: string;
    latitude: number;
    longitude: number;
    price_range: number;
    food_category: string | null;
    image_url: string | null;
    logo_image: string | null;
    phone: string | null;
    website: string | null;
    foodpanda_url: string | null;
    hours: string | null;
}): Promise<string | null> => {
    const { data, error } = await supabase
        .from('dining_spots')
        .insert(spot)
        .select('id')
        .single();

    if (error) {
        logger.error('[Admin] Error creating dining spot:', error);
        return null;
    }

    // Clear caches to force fresh data on next load
    clearDiningSpotsCache();
    clearRecommendationsCache();

    return data?.id || null;
};

export const updateDiningSpot = async (
    spotId: string,
    updates: Partial<{
        name: string;
        description: string | null;
        address: string;
        latitude: number;
        longitude: number;
        price_range: number;
        food_category: string | null;
        image_url: string | null;
        logo_image: string | null;
        phone: string | null;
        website: string | null;
        foodpanda_url: string | null;
        hours: string | null;
    }>
): Promise<boolean> => {
    const { error } = await supabase
        .from('dining_spots')
        .update({
            ...updates,
            updated_at: new Date().toISOString(),
        })
        .eq('id', spotId);

    if (error) {
        logger.error('[Admin] Error updating dining spot:', error);
        return false;
    }

    // Clear caches to force fresh data on next load
    clearDiningSpotsCache();
    clearRecommendationsCache();

    return true;
};

export const deleteDiningSpot = async (spotId: string): Promise<boolean> => {
    const { error } = await supabase
        .from('dining_spots')
        .delete()
        .eq('id', spotId);

    if (error) {
        logger.error('[Admin] Error deleting dining spot:', error);
        return false;
    }

    // Clear caches to force fresh data on next load
    clearDiningSpotsCache();
    clearRecommendationsCache();

    return true;
};

// ============================================================================
// Audit Log
// ============================================================================

export const getAuditLogs = async (limit: number = 50) => {
    const { data, error } = await supabase
        .from('admin_audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

    if (error) {
        logger.error('[Admin] Error fetching audit logs:', error);
        return [];
    }

    return data || [];
};
