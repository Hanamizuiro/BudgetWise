import { EmptyState } from "@/components/common/EmptyState";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { AnimatedCard } from "@/components/ui/motion";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import {
  AdminRole,
  checkIsAdmin,
  getAdminUser,
  getAllUsersWithAdminStatus,
  promoteUserToAdmin,
  removeAdminPrivileges,
  updateAdminRole,
  UserWithAdminStatus,
} from "@/services/adminService";
import { useRealtimeTableVersion } from "@/stores/realtimeStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

export default function ManageAdminsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();

  const adminUsersRealtimeVersion =
    useRealtimeTableVersion("users_profiles") +
    useRealtimeTableVersion("admin_users");

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [users, setUsers] = useState<UserWithAdminStatus[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserWithAdminStatus[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [canManageAdmins, setCanManageAdmins] = useState(false);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserWithAdminStatus | null>(
    null,
  );
  const [selectedRole, setSelectedRole] = useState<AdminRole>("super_admin");
  const [actionLoading, setActionLoading] = useState(false);
  const styles = useMemo(() => createStyles(theme), [theme]);

  const loadUsers = useCallback(async () => {
    try {
      const data = await getAllUsersWithAdminStatus();
      setUsers(data);
      setFilteredUsers(data);
    } catch (error) {
      showAlert({
        title: "Error",
        message:
          error instanceof Error
            ? error.message
            : "Failed to load users. Please try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [showAlert]);

  const checkAccess = useCallback(async () => {
    if (!user) {
      showAlert({
        title: "Access Denied",
        message: "Please log in to access admin management",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      setIsLoading(false);
      return;
    }

    const isAdmin = await checkIsAdmin(user.id);
    if (!isAdmin) {
      showAlert({
        title: "Access Denied",
        message: "You do not have admin privileges",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      setIsLoading(false);
      return;
    }

    // Check if user can manage admins (super_admin only)
    const adminUser = await getAdminUser(user.id);
    setCanManageAdmins(
      adminUser?.role === "super_admin" ||
        adminUser?.permissions?.can_manage_admins === true,
    );

    await loadUsers();
    setIsLoading(false);
  }, [user, router, loadUsers, showAlert]);

  useEffect(() => {
    checkAccess();
  }, [checkAccess]);

  useFocusEffect(
    useCallback(() => {
      checkAccess();
    }, [checkAccess]),
  );

  // Reload list when user/admin tables change.
  useEffect(() => {
    if (adminUsersRealtimeVersion === 0) return;
    logger.log("[ManageAdmins] Real-time event detected, reloading users...");
    loadUsers();
  }, [adminUsersRealtimeVersion, loadUsers]);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredUsers(users);
    } else {
      const query = searchQuery.toLowerCase();
      setFilteredUsers(
        users.filter(
          (u) =>
            u.full_name?.toLowerCase().includes(query) ||
            u.email?.toLowerCase().includes(query),
        ),
      );
    }
  }, [searchQuery, users]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadUsers();
  };

  const openPromoteModal = (userItem: UserWithAdminStatus) => {
    setSelectedUser(userItem);
    setSelectedRole("super_admin");
    setModalVisible(true);
  };

  const handlePromote = async () => {
    if (!selectedUser) return;

    setActionLoading(true);
    const result = await promoteUserToAdmin(selectedUser.id, selectedRole);
    setActionLoading(false);

    if (result.success) {
      showAlert({
        title: "Success",
        message: `${selectedUser.full_name || selectedUser.email} has been promoted to ${selectedRole}`,
        buttons: [{ text: "OK" }],
      });
      setModalVisible(false);
      loadUsers();
    } else {
      showAlert({
        title: "Error",
        message: result.error || "Failed to promote user",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const handleUpdateRole = async () => {
    if (!selectedUser) return;

    setActionLoading(true);
    const result = await updateAdminRole(selectedUser.id, selectedRole);
    setActionLoading(false);

    if (result.success) {
      showAlert({
        title: "Success",
        message: `${selectedUser.full_name || selectedUser.email}'s role updated to ${selectedRole}`,
        buttons: [{ text: "OK" }],
      });
      setModalVisible(false);
      loadUsers();
    } else {
      showAlert({
        title: "Error",
        message: result.error || "Failed to update role",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const handleRemoveAdmin = (userItem: UserWithAdminStatus) => {
    showAlert({
      title: "Remove Admin",
      message: `Are you sure you want to remove admin privileges from ${userItem.full_name || userItem.email}?`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            const result = await removeAdminPrivileges(userItem.id);
            if (result.success) {
              showAlert({
                title: "Success",
                message: "Admin privileges removed",
                buttons: [{ text: "OK" }],
              });
              loadUsers();
            } else {
              showAlert({
                title: "Error",
                message: result.error || "Failed to remove admin privileges",
                buttons: [{ text: "OK" }],
              });
            }
          },
        },
      ],
    });
  };

  const getRoleColor = (role?: AdminRole) => {
    // Only super_admin role exists now
    return role === "super_admin"
      ? theme.colors.purple
      : theme.colors.textSecondary;
  };

  const renderUserItem = ({
    item,
    index,
  }: {
    item: UserWithAdminStatus;
    index: number;
  }) => {
    const isCurrentUser = item.id === user?.id;

    return (
      <AnimatedCard
        delayIndex={index % 8}
        style={[
          styles.userCard,
          { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
        ]}
      >
        <View style={styles.userInfo}>
          <View style={styles.avatarContainer}>
            <View
              style={[
                styles.avatar,
                {
                  backgroundColor: item.is_admin
                    ? getRoleColor(item.admin_role)
                    : theme.colors.border,
                },
              ]}
            >
              <Ionicons
                name={item.is_admin ? "shield-checkmark" : "person"}
                size={24}
                color={theme.colors.textInverse}
              />
            </View>
          </View>
          <View style={styles.userDetails}>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.userName}
            >
              {`${item.full_name || "No Name"}${isCurrentUser ? " (You)" : ""}`}
            </ThemedText>
            <ThemedText
              variant="caption"
              color="secondary"
              style={styles.userEmail}
            >
              {item.email || "No Email"}
            </ThemedText>
            {item.is_admin ? (
              <View style={styles.roleContainer}>
                <View
                  style={[
                    styles.roleBadge,
                    { backgroundColor: getRoleColor(item.admin_role) + "20" },
                  ]}
                >
                  <ThemedText
                    variant="small"
                    weight="bold"
                    style={[
                      styles.roleText,
                      { color: getRoleColor(item.admin_role) },
                    ]}
                  >
                    {item.admin_role?.replace("_", " ").toUpperCase()}
                  </ThemedText>
                </View>
              </View>
            ) : null}
          </View>
        </View>

        {/* Action buttons - only show if user can manage admins and it's not themselves */}
        {canManageAdmins && !isCurrentUser ? (
          <View style={styles.actions}>
            {item.is_admin ? (
              <>
                <SimplePressable
                  style={[
                    styles.actionButton,
                    { backgroundColor: theme.colors.infoBackground },
                  ]}
                  onPress={() => openPromoteModal(item)}
                >
                  <Ionicons
                    name="create-outline"
                    size={18}
                    color={theme.colors.info}
                  />
                </SimplePressable>
                <SimplePressable
                  style={[
                    styles.actionButton,
                    { backgroundColor: theme.colors.errorBackground },
                  ]}
                  onPress={() => handleRemoveAdmin(item)}
                >
                  <Ionicons
                    name="close-circle-outline"
                    size={18}
                    color={theme.colors.error}
                  />
                </SimplePressable>
              </>
            ) : (
              <SimplePressable
                style={[
                  styles.promoteButton,
                  { backgroundColor: theme.colors.successBackground },
                ]}
                onPress={() => openPromoteModal(item)}
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={18}
                  color={theme.colors.success}
                />
                <ThemedText
                  variant="caption"
                  weight="semiBold"
                  style={[
                    styles.promoteButtonText,
                    { color: theme.colors.success },
                  ]}
                >
                  Make Admin
                </ThemedText>
              </SimplePressable>
            )}
          </View>
        ) : null}
      </AnimatedCard>
    );
  };

  if (isLoading) {
    return (
      <ScreenLayout
        noPadding
        style={{ backgroundColor: theme.colors.background }}
      >
        {AlertComponent}
        <AdminListSkeleton />
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      {AlertComponent}

      <PageHeader
        title="Manage Admins"
        subtitle={`${users.filter((u) => u.is_admin).length} admins • ${users.length} total users`}
        align="center"
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Ionicons
            name="search"
            size={20}
            color={theme.colors.textSecondary}
          />
          <TextInput
            style={[styles.searchInput, { color: theme.colors.text }]}
            placeholder="Search by name or email..."
            placeholderTextColor={theme.colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <SimplePressable onPress={() => setSearchQuery("")}>
              <Ionicons
                name="close-circle"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          )}
        </View>
      </View>

      {/* User List */}
      <FlashList
        data={filteredUsers}
        keyExtractor={(item) => item.id}
        renderItem={renderUserItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            variant="empty"
            icon="people-outline"
            title="No users found"
            description="Try a different name or email filter."
            compact
          />
        }
        {...FLASHLIST_CONFIG}
      />

      {/* Role Selection Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <ThemedText
              variant="title"
              weight="bold"
              align="center"
              style={styles.modalTitle}
            >
              {selectedUser?.is_admin ? "Update Admin Role" : "Make Admin"}
            </ThemedText>
            <ThemedText
              variant="caption"
              color="secondary"
              align="center"
              style={styles.modalSubtitle}
            >
              {selectedUser?.full_name || selectedUser?.email}
            </ThemedText>

            <View style={styles.roleOptions}>
              <View
                style={[
                  styles.roleOption,
                  {
                    backgroundColor: getRoleColor("super_admin") + "20",
                    borderColor: getRoleColor("super_admin"),
                  },
                ]}
              >
                <View style={styles.roleOptionContent}>
                  <Ionicons
                    name="shield"
                    size={24}
                    color={getRoleColor("super_admin")}
                  />
                  <View style={styles.roleOptionText}>
                    <ThemedText
                      variant="body"
                      weight="semiBold"
                      style={styles.roleOptionTitle}
                    >
                      Super Admin
                    </ThemedText>
                    <ThemedText
                      variant="small"
                      color="secondary"
                      style={styles.roleOptionDescription}
                    >
                      Full access to all features and admin management
                    </ThemedText>
                  </View>
                </View>
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={getRoleColor("super_admin")}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <SimplePressable
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setModalVisible(false)}
              >
                <ThemedText
                  variant="body"
                  weight="semiBold"
                  style={styles.cancelButtonText}
                >
                  Cancel
                </ThemedText>
              </SimplePressable>
              <SimplePressable
                style={[
                  styles.modalButton,
                  styles.confirmButton,
                  { backgroundColor: theme.colors.primary },
                ]}
                onPress={
                  selectedUser?.is_admin ? handleUpdateRole : handlePromote
                }
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.textInverse}
                  />
                ) : (
                  <ThemedText
                    variant="body"
                    weight="semiBold"
                    style={[
                      styles.confirmButtonText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    {selectedUser?.is_admin ? "Update Role" : "Make Admin"}
                  </ThemedText>
                )}
              </SimplePressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenLayout>
  );
}

const createStyles = (_theme: { colors: Record<string, string> }) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    loadingText: {
      marginTop: DesignTokens.spacing.base,
      fontSize: DesignTokens.typography.fontSize.base,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingBottom: 16,
      borderBottomWidth: 1,
    },
    backButton: {
      padding: 8,
    },
    headerContent: {
      flex: 1,
      alignItems: "center",
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: "bold",
    },
    searchContainer: {
      padding: DesignTokens.spacing.base,
    },
    searchBar: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: DesignTokens.spacing.base,
      paddingVertical: DesignTokens.spacing.md,
      borderRadius: DesignTokens.radius.md,
      borderWidth: 1,
      gap: DesignTokens.spacing.md,
    },
    searchInput: {
      flex: 1,
      fontSize: DesignTokens.typography.fontSize.base,
    },
    listContent: {
      padding: DesignTokens.spacing.base,
      paddingTop: 0,
    },
    userCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: DesignTokens.spacing.base,
      borderRadius: DesignTokens.radius.md,
      marginBottom: DesignTokens.spacing.md,
      minHeight: DesignTokens.density.comfyCardMinHeight,
    },
    userInfo: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    avatarContainer: {
      marginRight: DesignTokens.spacing.md,
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: "center",
      justifyContent: "center",
    },
    userDetails: {
      flex: 1,
    },
    userName: {
      fontSize: DesignTokens.typography.fontSize.base,
      fontWeight: "600",
    },
    userEmail: {
      fontSize: DesignTokens.typography.fontSize.sm,
      marginTop: 2,
    },
    roleContainer: {
      flexDirection: "row",
      marginTop: DesignTokens.spacing.xs + 2,
    },
    roleBadge: {
      paddingHorizontal: DesignTokens.spacing.sm,
      paddingVertical: DesignTokens.spacing.xs,
      borderRadius: DesignTokens.radius.xs + 2,
    },
    roleText: {
      fontSize: DesignTokens.typography.fontSize.xs,
      fontWeight: "bold",
    },
    actions: {
      flexDirection: "row",
      gap: DesignTokens.spacing.sm,
    },
    actionButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    promoteButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: DesignTokens.spacing.md,
      paddingVertical: DesignTokens.spacing.sm,
      borderRadius: DesignTokens.radius.sm,
      gap: DesignTokens.spacing.xs + 2,
    },
    promoteButtonText: {
      fontSize: DesignTokens.typography.fontSize.sm,
      fontWeight: "600",
    },
    emptyContainer: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: DesignTokens.spacing["4xl"],
    },
    emptyText: {
      fontSize: DesignTokens.typography.fontSize.base,
      marginTop: DesignTokens.spacing.base,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: DesignTokens.spacing.lg,
    },
    modalContent: {
      width: "100%",
      maxWidth: 400,
      borderRadius: DesignTokens.radius.lg,
      padding: DesignTokens.spacing.xl,
    },
    modalTitle: {
      fontSize: DesignTokens.typography.fontSize.xl,
      fontWeight: "bold",
      textAlign: "center",
    },
    modalSubtitle: {
      fontSize: DesignTokens.typography.fontSize.sm,
      textAlign: "center",
      marginTop: 4,
      marginBottom: DesignTokens.spacing.xl,
    },
    roleOptions: {
      gap: DesignTokens.spacing.md,
    },
    roleOption: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: DesignTokens.spacing.base,
      borderRadius: DesignTokens.radius.md,
      borderWidth: 2,
    },
    roleOptionContent: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
      gap: DesignTokens.spacing.md,
    },
    roleOptionText: {
      flex: 1,
    },
    roleOptionTitle: {
      fontSize: DesignTokens.typography.fontSize.base,
      fontWeight: "600",
    },
    roleOptionDescription: {
      fontSize: DesignTokens.typography.fontSize.xs,
      marginTop: 2,
    },
    modalActions: {
      flexDirection: "row",
      gap: DesignTokens.spacing.md,
      marginTop: DesignTokens.spacing.xl,
    },
    modalButton: {
      flex: 1,
      paddingVertical: DesignTokens.spacing.md + 2,
      borderRadius: DesignTokens.radius.md - 2,
      alignItems: "center",
      justifyContent: "center",
    },
    cancelButton: {},
    cancelButtonText: {
      fontSize: DesignTokens.typography.fontSize.base,
      fontWeight: "600",
    },
    confirmButton: {
      minHeight: 48,
    },
    confirmButtonText: {
      fontSize: DesignTokens.typography.fontSize.base,
      fontWeight: "600",
    },
  });
