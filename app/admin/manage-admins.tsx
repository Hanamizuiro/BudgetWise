import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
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
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ManageAdminsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const insets = useSafeAreaInsets();
  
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

  const renderUserItem = ({ item }: { item: UserWithAdminStatus }) => {
    const isCurrentUser = item.id === user?.id;

    return (
      <View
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
            <Text style={[styles.userName, { color: theme.colors.text }]}>
              {item.full_name || "No Name"}
              {isCurrentUser && " (You)"}
            </Text>
            <Text
              style={[styles.userEmail, { color: theme.colors.textSecondary }]}
            >
              {item.email || "No Email"}
            </Text>
            {item.is_admin && (
              <View style={styles.roleContainer}>
                <View
                  style={[
                    styles.roleBadge,
                    { backgroundColor: getRoleColor(item.admin_role) + "20" },
                  ]}
                >
                  <Text
                    style={[
                      styles.roleText,
                      { color: getRoleColor(item.admin_role) },
                    ]}
                  >
                    {item.admin_role?.replace("_", " ").toUpperCase()}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Action buttons - only show if user can manage admins and it's not themselves */}
        {canManageAdmins && !isCurrentUser && (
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
                <Text
                  style={[
                    styles.promoteButtonText,
                    { color: theme.colors.success },
                  ]}
                >
                  Make Admin
                </Text>
              </SimplePressable>
            )}
          </View>
        )}
      </View>
    );
  };

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={[styles.loadingText, { color: theme.colors.text }]}>
          Loading users...
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {AlertComponent}

      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
            paddingTop: insets.top + 16,
          },
        ]}
      >
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
        </SimplePressable>
        <View style={styles.headerContent}>
          <ThemedText variant="h2" style={styles.headerTitle}>
            Manage Admins
          </ThemedText>
          <ThemedText
            variant="caption"
            style={{ color: theme.colors.textSecondary }}
          >
            {users.filter((u) => u.is_admin).length} admins • {users.length}{" "}
            total users
          </ThemedText>
        </View>
        <View style={{ width: 40 }} />
      </View>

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
          <View style={styles.emptyContainer}>
            <Ionicons
              name="people-outline"
              size={64}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.emptyText, { color: theme.colors.textSecondary }]}
            >
              No users found
            </Text>
          </View>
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
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              {selectedUser?.is_admin ? "Update Admin Role" : "Make Admin"}
            </Text>
            <Text
              style={[
                styles.modalSubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              {selectedUser?.full_name || selectedUser?.email}
            </Text>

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
                    <Text
                      style={[
                        styles.roleOptionTitle,
                        { color: theme.colors.text },
                      ]}
                    >
                      Super Admin
                    </Text>
                    <Text
                      style={[
                        styles.roleOptionDescription,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Full access to all features and admin management
                    </Text>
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
                <Text style={styles.cancelButtonText}>Cancel</Text>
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
                  <Text
                    style={[
                      styles.confirmButtonText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    {selectedUser?.is_admin ? "Update Role" : "Make Admin"}
                  </Text>
                )}
              </SimplePressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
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
    padding: 16,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  listContent: {
    padding: 16,
    paddingTop: 0,
  },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  avatarContainer: {
    marginRight: 12,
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
    fontSize: 16,
    fontWeight: "600",
  },
  userEmail: {
    fontSize: 13,
    marginTop: 2,
  },
  roleContainer: {
    flexDirection: "row",
    marginTop: 6,
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  roleText: {
    fontSize: 11,
    fontWeight: "bold",
  },
  actions: {
    flexDirection: "row",
    gap: 8,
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  promoteButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
  },
  emptyText: {
    fontSize: 16,
    marginTop: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 16,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    textAlign: "center",
  },
  modalSubtitle: {
    fontSize: 14,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 24,
  },
  roleOptions: {
    gap: 12,
  },
  roleOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
  },
  roleOptionContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 12,
  },
  roleOptionText: {
    flex: 1,
  },
  roleOptionTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  roleOptionDescription: {
    fontSize: 12,
    marginTop: 2,
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 24,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButton: {},
  cancelButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  confirmButton: {
    minHeight: 48,
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
