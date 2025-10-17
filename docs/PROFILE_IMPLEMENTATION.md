# Profile & Settings Implementation Guide

## Overview
Complete implementation of the Profile & Settings feature for Budget Wise. Users can view and edit their profile information, manage account settings, and customize their experience.

## Features Implemented

### ✅ Profile Management
- **View Profile Information**: Display user's name, email, avatar, and account details
- **Edit Username**: Inline editing with save/cancel actions
- **Avatar Management**: Placeholder with camera icon (requires expo-image-picker installation)
- **Account Information**: Email and member since date display

### ✅ Settings
- **Default Budget**: Set a default budget amount for restaurant visits
- **Inline Editing**: Edit budget directly in the UI
- **Currency Formatting**: Proper display of monetary values

### ✅ Account Actions
- **Logout**: Confirmation dialog before signing out
- **Session Management**: Integrated with AuthContext

## Database Schema

### Updated users_profiles Table
```sql
-- Add new columns to users_profiles table
ALTER TABLE users_profiles
ADD COLUMN IF NOT EXISTS default_budget NUMERIC(10,2) DEFAULT 500.00,
ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}';

-- Add index for better query performance
CREATE INDEX IF NOT EXISTS idx_users_profiles_preferences 
ON users_profiles USING gin (preferences);
```

### Storage Bucket for Avatars
```sql
-- Create storage bucket for user avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload their own avatar
CREATE POLICY "Users can upload their own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to update their own avatar
CREATE POLICY "Users can update their own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to delete their own avatar
CREATE POLICY "Users can delete their own avatar"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow public access to view avatars
CREATE POLICY "Public can view avatars"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'avatars');
```

## Service Layer

### profileService.ts
Location: `services/profileService.ts`

#### Core Functions

**1. updateProfile(userId, updates)**
- Updates user profile information (name, avatar URL, etc.)
- Parameters:
  - `userId`: User's unique ID
  - `updates`: Partial profile data to update
- Returns: `{ data, error }`

**2. uploadAvatar(userId, imageUri)**
- Uploads an avatar image to Supabase Storage
- Generates unique filename with timestamp
- Updates profile with new avatar URL
- Parameters:
  - `userId`: User's unique ID
  - `imageUri`: Local URI of the image to upload
- Returns: `{ url, error }`

**3. pickAndUploadAvatar(userId)**
- Opens image picker and uploads selected image
- Requires `expo-image-picker` to be installed
- Shows alert if library is not available
- Parameters:
  - `userId`: User's unique ID
- Returns: `{ url, error }`

**4. deleteAvatar(userId)**
- Deletes user's avatar from storage and profile
- Extracts filename from avatar_url
- Removes from storage bucket
- Updates profile to null avatar_url
- Parameters:
  - `userId`: User's unique ID
- Returns: `{ error }`

**5. updateDefaultBudget(userId, budget)**
- Updates user's default budget setting
- Parameters:
  - `userId`: User's unique ID
  - `budget`: Budget amount (number)
- Returns: `{ data, error }`

**6. updatePreferences(userId, preferences)**
- Updates user preferences (JSONB)
- Merges with existing preferences
- Parameters:
  - `userId`: User's unique ID
  - `preferences`: Object with preference key-value pairs
- Returns: `{ data, error }`

**7. getProfile(userId)**
- Fetches complete profile data
- Parameters:
  - `userId`: User's unique ID
- Returns: `{ data, error }`

## UI Components

### ProfileScreen.tsx
Location: `app/(tabs)/ProfileScreen.tsx`

#### UI Sections

**1. Profile Header**
- Avatar display with camera icon button
- Placeholder for missing avatars
- User's name with inline editing
- Edit/Save/Cancel buttons

**2. Account Information**
- Email address (read-only)
- Member since date (formatted)

**3. Settings Section**
- Default Budget setting
- Inline editing with currency input
- Save/Cancel actions

**4. Logout**
- Prominent logout button
- Confirmation dialog

#### State Management
```typescript
const [isEditingName, setIsEditingName] = useState(false);
const [isEditingBudget, setIsEditingBudget] = useState(false);
const [fullName, setFullName] = useState(profile?.full_name || '');
const [budget, setBudget] = useState(profile?.default_budget?.toString() || '500');
const [isUpdating, setIsUpdating] = useState(false);
```

#### Key Features
- **Inline Editing**: Edit name and budget without navigation
- **Loading States**: Activity indicators during updates
- **Error Handling**: User-friendly error messages
- **Optimistic UI**: Immediate feedback on actions
- **Auto-refresh**: Profile data refreshes after updates

## Type Definitions

### Updated UserProfile Interface
```typescript
export interface UserProfile {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
  default_budget?: number;
  preferences?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}
```

### UpdateProfileData Type
```typescript
export interface UpdateProfileData {
  full_name?: string;
  avatar_url?: string;
  default_budget?: number;
  preferences?: Record<string, any>;
}
```

## Integration Points

### AuthContext Integration
- Uses `useAuth()` hook to access:
  - `user`: Current authenticated user
  - `profile`: User profile data
  - `signOut()`: Logout function
  - `refreshProfile()`: Refresh profile after updates

### Navigation
- Profile tab in main tab navigation
- Person icon in tab bar
- No additional navigation required

## Styling

### Design System
- **Colors**:
  - Primary Green: `#4CAF50`
  - Error Red: `#FF4444`
  - Gray Neutral: `#666`, `#999`, `#E0E0E0`
- **Spacing**: Consistent 16px/20px gaps
- **Typography**: Bold headers, regular body text
- **Borders**: Rounded corners (12px) with subtle borders

### NativeWind Classes
- Container: `flex-1 bg-white`
- Headers: `text-2xl font-bold mb-6`
- Sections: `bg-white rounded-xl p-5 mb-4`
- Buttons: `bg-green-500 rounded-full py-3 items-center`

## User Experience

### Success Scenarios
1. **Edit Name**: Click edit → Type new name → Click save → Success alert
2. **Edit Budget**: Click edit → Enter amount → Click save → Success alert
3. **Logout**: Click logout → Confirm → Redirected to login

### Error Handling
- Empty name validation
- Invalid budget validation (NaN, negative, zero)
- Network error alerts
- Async error logging with console.error

### Loading States
- Activity indicators during updates
- Disabled buttons during operations
- Visual feedback for all async actions

## Future Enhancements

### Planned Features (Not Yet Implemented)
1. **Avatar Upload**: Install expo-image-picker to enable
2. **Email Change**: Add email update functionality
3. **Password Change**: Link to password reset flow
4. **Notification Settings**: Push notification preferences
5. **Privacy Settings**: Data sharing preferences
6. **Theme Toggle**: Light/dark mode switch
7. **Language Selection**: Multi-language support
8. **Delete Account**: Account deletion with confirmation

### Technical Improvements
- Image compression for avatars
- Cached profile data
- Offline support
- Profile validation schemas
- Profile completion percentage

## Installation Requirements

### Required Packages (Already Installed)
```json
{
  "@supabase/supabase-js": "latest",
  "@expo/vector-icons": "latest",
  "react-native": "latest"
}
```

### Optional Packages (For Full Features)
```bash
# Required for avatar upload functionality
npx expo install expo-image-picker
```

## Testing Checklist

### Manual Testing Steps
- [ ] View profile with all fields populated
- [ ] View profile with missing fields (graceful fallback)
- [ ] Edit username successfully
- [ ] Cancel username edit (reverts changes)
- [ ] Try to save empty username (shows error)
- [ ] Edit budget successfully
- [ ] Cancel budget edit (reverts changes)
- [ ] Try to save invalid budget (shows error)
- [ ] Click avatar button (shows alert about expo-image-picker)
- [ ] Logout with confirmation
- [ ] Cancel logout
- [ ] Profile refreshes after updates

### Edge Cases
- [ ] Very long usernames (truncation/wrapping)
- [ ] Very large budget amounts (formatting)
- [ ] Rapid clicking (loading states prevent double-submit)
- [ ] Network errors (error handling)
- [ ] Missing profile data (defaults applied)

## Files Modified/Created

### New Files
1. `services/profileService.ts` - Profile service layer (167 lines)
2. `app/(tabs)/ProfileScreen.tsx` - Profile UI (289 lines)
3. `docs/PROFILE_SCHEMA.md` - Database migration guide
4. `docs/PROFILE_IMPLEMENTATION.md` - This documentation

### Modified Files
1. `services/authService.ts` - Added default_budget and preferences to UserProfile interface

## Migration Steps

### Step 1: Database Setup
Run the SQL from `docs/PROFILE_SCHEMA.md`:
```bash
# Connect to Supabase SQL Editor and run:
# 1. ALTER TABLE commands for users_profiles
# 2. Storage bucket creation
# 3. Storage policies (4 policies)
```

### Step 2: Install Dependencies (Optional)
```bash
# For avatar upload functionality
npx expo install expo-image-picker
```

### Step 3: Update Existing Profiles
```sql
-- Set default budget for existing users (optional)
UPDATE users_profiles 
SET default_budget = 500.00 
WHERE default_budget IS NULL;

-- Initialize preferences for existing users (optional)
UPDATE users_profiles 
SET preferences = '{}' 
WHERE preferences IS NULL;
```

### Step 4: Test
1. Launch app and navigate to Profile tab
2. Test all inline editing features
3. Verify database updates in Supabase dashboard
4. Test logout functionality

## Known Issues & Limitations

### Current Limitations
1. **Avatar Upload**: Requires expo-image-picker installation
2. **Image Optimization**: No compression before upload
3. **Preferences UI**: No UI for editing preferences (structure exists)
4. **Email Change**: Cannot change email (Supabase limitation without re-auth)

### Workarounds
- Avatar upload shows helpful alert when library not installed
- Default budget has sensible default (500.00)
- Preferences field available for future features

## Performance Considerations

### Optimizations
- Single profile update per edit (no batching needed)
- Conditional rendering based on edit state
- Minimal re-renders with proper state management
- Efficient image upload with unique filenames

### Best Practices
- Always call `refreshProfile()` after updates
- Use try-catch for all async operations
- Provide user feedback for all actions
- Log errors for debugging

## Support & Troubleshooting

### Common Issues

**Issue**: "expo-image-picker not found" alert
- **Solution**: Run `npx expo install expo-image-picker`

**Issue**: Budget not saving
- **Solution**: Check database schema migration was applied

**Issue**: Profile not updating
- **Solution**: Verify RLS policies on users_profiles table

**Issue**: Avatar upload fails
- **Solution**: Check storage bucket policies and permissions

### Debug Tips
- Check browser console for error logs
- Verify Supabase connection in Network tab
- Use Supabase dashboard to inspect data directly
- Test with different user accounts

## Credits
Implemented as part of the Budget Wise application profile management feature.
- UI: NativeWind CSS styling
- Backend: Supabase PostgreSQL + Storage
- State: React Context (AuthContext)
