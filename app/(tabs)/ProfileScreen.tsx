import { ThemedButton, ThemedInput, ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { updateDefaultBudget, updateProfile } from '@/services/profileService';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

export default function ProfileScreen() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const { theme, toggleTheme, isDark } = useTheme();
  const colors = theme.colors;
  
  const [isEditingName, setIsEditingName] = useState(false);
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [budget, setBudget] = useState(profile?.default_budget?.toString() || '500');
  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdateName = async () => {
    if (!user || !fullName.trim()) {
      Alert.alert('Error', 'Please enter a valid name');
      return;
    }

    setIsUpdating(true);
    try {
      const { error } = await updateProfile(user.id, { full_name: fullName.trim() });

      if (error) {
        Alert.alert('Update Failed', error.message);
      } else {
        await refreshProfile();
        setIsEditingName(false);
        Alert.alert('Success', 'Name updated successfully!');
      }
    } catch (err) {
      console.error('Error updating name:', err);
      Alert.alert('Error', 'An unexpected error occurred');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleUpdateBudget = async () => {
    if (!user) return;

    const budgetValue = parseFloat(budget);
    if (isNaN(budgetValue) || budgetValue <= 0) {
      Alert.alert('Error', 'Please enter a valid budget amount');
      return;
    }

    setIsUpdating(true);
    try {
      const { error } = await updateDefaultBudget(user.id, budgetValue);

      if (error) {
        Alert.alert('Update Failed', error.message);
      } else {
        await refreshProfile();
        setIsEditingBudget(false);
        Alert.alert('Success', 'Budget updated successfully!');
      }
    } catch (err) {
      console.error('Error updating budget:', err);
      Alert.alert('Error', 'An unexpected error occurred');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAvatarUpload = async () => {
    try {
      // Request permissions
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'We need camera roll permissions to change your avatar.');
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        // In a real app, you would upload this to Supabase Storage
        // For now, just show a message
        Alert.alert(
          'Avatar Selected', 
          'Avatar upload functionality requires Supabase Storage setup. Image URI: ' + result.assets[0].uri
        );
        // TODO: Implement actual upload to Supabase Storage
        // const avatarUrl = await uploadToSupabase(result.assets[0].uri);
        // await updateProfile(user.id, { avatar_url: avatarUrl });
        // await refreshProfile();
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to select image');
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
        },
      },
    ]);
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.View entering={FadeInDown.duration(500)} style={styles.content}>
        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            <View style={[styles.avatar, theme.shadows.lg]}>
              {profile?.avatar_url ? (
                <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
              ) : (
                <Ionicons name="person" size={56} color="white" />
              )}
            </View>
            <TouchableOpacity
              style={[styles.cameraButton, theme.shadows.sm]}
              onPress={handleAvatarUpload}
            >
              <Ionicons name="camera" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {/* Name Section */}
          <View style={styles.nameSection}>
            {isEditingName ? (
              <View style={styles.editRow}>
                <View style={styles.nameInputContainer}>
                  <ThemedInput
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Enter your name"
                    editable={!isUpdating}
                  />
                </View>
                <TouchableOpacity
                  onPress={handleUpdateName}
                  disabled={isUpdating}
                  style={[styles.iconButton, { backgroundColor: colors.primary }]}
                >
                  {isUpdating ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Ionicons name="checkmark" size={20} color="white" />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setIsEditingName(false);
                    setFullName(profile?.full_name || '');
                  }}
                  disabled={isUpdating}
                  style={[styles.iconButton, { backgroundColor: colors.backgroundSecondary }]}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setIsEditingName(true)}
                style={styles.nameButton}
              >
                <ThemedText variant="h3" weight="bold">
                  {profile?.full_name || 'User'}
                </ThemedText>
                <Ionicons name="pencil" size={20} color={colors.primary} style={styles.pencilIcon} />
              </TouchableOpacity>
            )}
            <ThemedText variant="body" color="secondary" style={styles.email}>
              {user?.email}
            </ThemedText>
          </View>
        </View>

        {/* Account Information Card */}
        <View style={[styles.card, { backgroundColor: colors.surfaceVariant }, theme.shadows.sm]}>
          <ThemedText variant="h4" weight="bold" style={styles.sectionTitle}>
            Account Information
          </ThemedText>

          <View style={[styles.infoRow, { borderBottomColor: colors.border }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.successBackground }]}>
              <Ionicons name="mail-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.infoContent}>
              <ThemedText variant="small" color="secondary">Email Address</ThemedText>
              <ThemedText variant="body" weight="medium">{user?.email}</ThemedText>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={[styles.iconCircle, { backgroundColor: colors.successBackground }]}>
              <Ionicons name="calendar-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.infoContent}>
              <ThemedText variant="small" color="secondary">Member Since</ThemedText>
              <ThemedText variant="body" weight="medium">
                {profile?.created_at
                  ? new Date(profile.created_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })
                  : 'N/A'}
              </ThemedText>
            </View>
          </View>
        </View>

        {/* Settings Card */}
        <View style={[styles.card, { backgroundColor: colors.surfaceVariant }, theme.shadows.sm]}>
          <ThemedText variant="h4" weight="bold" style={styles.sectionTitle}>
            Settings
          </ThemedText>

          <View>
            <ThemedText variant="body" weight="semiBold" style={styles.budgetLabel}>
              Default Budget
            </ThemedText>
            {isEditingBudget ? (
              <View style={styles.editRow}>
                <View style={[styles.budgetInputContainer, { backgroundColor: colors.background, borderColor: colors.primary }]}>
                  <ThemedText variant="body" weight="semiBold" style={styles.currencySymbol}>₱</ThemedText>
                  <ThemedInput
                    value={budget}
                    onChangeText={setBudget}
                    keyboardType="numeric"
                    placeholder="Enter budget"
                    editable={!isUpdating}
                    style={styles.budgetInput}
                  />
                </View>
                <TouchableOpacity
                  onPress={handleUpdateBudget}
                  disabled={isUpdating}
                  style={[styles.iconButton, { backgroundColor: colors.primary }]}
                >
                  {isUpdating ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Ionicons name="checkmark" size={20} color="white" />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setIsEditingBudget(false);
                    setBudget(profile?.default_budget?.toString() || '500');
                  }}
                  disabled={isUpdating}
                  style={[styles.iconButton, { backgroundColor: colors.backgroundSecondary }]}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setIsEditingBudget(true)}
                style={[styles.budgetButton, { backgroundColor: colors.background, borderColor: colors.border }]}
              >
                <View style={styles.budgetButtonContent}>
                  <Ionicons name="cash-outline" size={20} color={colors.primary} />
                  <ThemedText variant="body" weight="semiBold" style={styles.budgetText}>
                    ₱{profile?.default_budget?.toFixed(2) || '500.00'}
                  </ThemedText>
                </View>
                <Ionicons name="pencil" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
            <ThemedText variant="small" color="secondary" style={styles.budgetHint}>
              Used to filter dining spots by your budget preference
            </ThemedText>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsSection}>
          <TouchableOpacity 
            style={[styles.actionButton, { backgroundColor: colors.surfaceVariant }]}
            onPress={toggleTheme}
          >
            <View style={styles.actionButtonContent}>
              <View style={[styles.iconCircle, { backgroundColor: isDark ? '#FFF3E0' : '#424242' }]}>
                <Ionicons 
                  name={isDark ? 'sunny' : 'moon'} 
                  size={22} 
                  color={isDark ? '#FF9800' : '#FFF'} 
                />
              </View>
              <ThemedText variant="body" weight="semiBold" style={styles.actionButtonText}>
                {isDark ? 'Light Mode' : 'Dark Mode'}
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.surfaceVariant }]}>
            <View style={styles.actionButtonContent}>
              <View style={[styles.iconCircle, { backgroundColor: colors.infoBackground }]}>
                <Ionicons name="notifications-outline" size={22} color={colors.info} />
              </View>
              <ThemedText variant="body" weight="semiBold" style={styles.actionButtonText}>
                Notifications
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.surfaceVariant }]}>
            <View style={styles.actionButtonContent}>
              <View style={[styles.iconCircle, { backgroundColor: '#F3E5F5' }]}>
                <Ionicons name="help-circle-outline" size={22} color="#9C27B0" />
              </View>
              <ThemedText variant="body" weight="semiBold" style={styles.actionButtonText}>
                Help & Support
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.surfaceVariant }]}>
            <View style={styles.actionButtonContent}>
              <View style={[styles.iconCircle, { backgroundColor: colors.warningBackground }]}>
                <Ionicons name="information-circle-outline" size={22} color={colors.warning} />
              </View>
              <ThemedText variant="body" weight="semiBold" style={styles.actionButtonText}>
                About Budget Wise
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Sign Out Button */}
        <ThemedButton
          variant="primary"
          size="large"
          onPress={handleSignOut}
          leftIcon={<Ionicons name="log-out-outline" size={22} color="white" />}
          fullWidth
          style={[styles.signOutButton, { backgroundColor: colors.error }]}
        >
          Sign Out
        </ThemedButton>

        <ThemedText variant="small" color="secondary" style={styles.version}>
          Budget Wise v1.0.0
        </ThemedText>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  profileHeader: {
    alignItems: 'center',
    marginBottom: 32,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  avatar: {
    width: 112,
    height: 112,
    backgroundColor: '#4CAF50',
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  cameraButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 8,
  },
  nameSection: {
    alignItems: 'center',
    width: '100%',
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    paddingHorizontal: 4,
  },
  nameInputContainer: {
    flex: 1,
  },
  nameInput: {
    flex: 1,
    minHeight: 44,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pencilIcon: {
    marginLeft: 8,
  },
  email: {
    marginTop: 4,
  },
  card: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 16,
    marginBottom: 16,
    borderBottomWidth: 1,
  },
  infoContent: {
    marginLeft: 12,
    flex: 1,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  budgetLabel: {
    marginBottom: 8,
  },
  budgetInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 2,
  },
  currencySymbol: {
    marginRight: 4,
  },
  budgetInput: {
    flex: 1,
  },
  budgetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
  },
  budgetButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  budgetText: {
    marginLeft: 8,
  },
  budgetHint: {
    marginTop: 8,
  },
  actionsSection: {
    gap: 12,
    marginBottom: 24,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    padding: 16,
  },
  actionButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButtonText: {
    marginLeft: 12,
  },
  signOutButton: {
    marginBottom: 16,
  },
  version: {
    textAlign: 'center',
    marginBottom: 16,
  },
});

