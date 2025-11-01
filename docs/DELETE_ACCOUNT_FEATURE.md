# Delete Account Feature

## Overview
The delete account feature allows users to permanently delete their account and all associated data. This action requires password confirmation for security.

## Implementation Details

### 1. Password Confirmation Flow
1. User taps "Delete Account" in Settings
2. Initial confirmation alert shows consequences
3. Password confirmation modal appears
4. User enters their password
5. System reauthenticates user
6. If password is correct, account is deleted
7. User is redirected to login screen

### 2. What Gets Deleted
When a user deletes their account, the following data is permanently removed:
- User profile (`users_profiles`)
- User preferences (`user_preferences`)
- Reviews and ratings (`reviews`)
- Favorites (`favorites`)
- Restaurant owner data (if applicable)
- Admin user data (if applicable)
- Auth account (`auth.users`)

### 3. Database Migration Required
Run the following migration file before using this feature:
```
supabase/migrations/delete_user_function.sql
```

This creates the `delete_user()` function that handles cascading deletion of all user data.

### 4. Security Features
- ✅ Password re-authentication required
- ✅ Multiple confirmation steps
- ✅ Clear warning messages
- ✅ Secure DEFINER function (only current user can delete their own account)
- ✅ Graceful error handling

### 5. Files Modified

**Services:**
- `services/authService.ts`
  - Added `reauthenticateWithPassword()` function
  - Added `deleteUserAccount()` function

**UI:**
- `app/settings.tsx`
  - Added password confirmation modal
  - Updated delete account handler
  - Added form state management
  - Added redirect to login after deletion

**Database:**
- `supabase/migrations/delete_user_function.sql`
  - Created `delete_user()` function
  - Handles cascading deletion
  - Security DEFINER permissions

### 6. User Experience Flow

```
Settings → Delete Account Button
    ↓
Confirmation Alert (consequences)
    ↓
Password Modal
    ↓
Enter Password
    ↓
Validate Password (reauthenticate)
    ↓
Delete Account (if valid)
    ↓
Success Alert
    ↓
Redirect to Login Screen
```

### 7. Error Handling
- Invalid password → Error alert, try again
- Network error → Error alert with retry option
- User not found → Error alert
- Database error → Error alert

### 8. Testing Checklist
- [ ] Test with correct password
- [ ] Test with incorrect password
- [ ] Test cancel button (modal closes)
- [ ] Test with weak internet connection
- [ ] Verify all user data is deleted from database
- [ ] Verify redirect to login screen
- [ ] Test loading state (button disabled during deletion)
- [ ] Verify user cannot log in after deletion

## Usage

### For Users
1. Open app and go to Profile
2. Tap Settings icon
3. Scroll to "DANGER ZONE" section
4. Tap "Delete Account"
5. Read the warning and tap "Continue"
6. Enter your password
7. Tap "Delete My Account"
8. Account is permanently deleted

### For Developers
To implement in other screens:
```typescript
import { reauthenticateWithPassword, deleteUserAccount, getCurrentUser } from '@/services/authService';

// Reauthenticate
const user = await getCurrentUser();
const { success } = await reauthenticateWithPassword(user.email, password);

// Delete account
if (success) {
  const { error } = await deleteUserAccount(user.id);
  if (!error) {
    // Redirect to login
    router.replace('/(auth)/login');
  }
}
```

## Important Notes
⚠️ **This action is irreversible!** Once deleted, the account and all data cannot be recovered.

🔒 **Security:** Password verification ensures only the account owner can delete the account.

🗄️ **Database:** Make sure to run the migration before deploying this feature to production.
