# BudgetWise - Full Documentation 📚

**Version**: 1.0.0  
**Last Updated**: October 25, 2025  
**Status**: Production Ready ✅

---

## 📖 Table of Contents

1. [Overview](#overview)
2. [Getting Started](#getting-started)
3. [User Features](#user-features)
4. [Owner Features](#owner-features)
5. [Admin Features](#admin-features)
6. [Technical Architecture](#technical-architecture)
7. [API Reference](#api-reference)
8. [Database Schema](#database-schema)
9. [Security & Privacy](#security--privacy)
10. [Troubleshooting](#troubleshooting)
11. [FAQ](#faq)

---

## Overview

### What is BudgetWise?

BudgetWise is a comprehensive mobile application designed to help users discover dining spots within their budget, manage restaurants as owners, and moderate content as administrators. The app features:

- **Real-time map-based restaurant discovery**
- **Community review and rating system**
- **Restaurant owner submission and management**
- **Admin moderation and verification tools**
- **Interactive menu management with sections and items**
- **Cross-platform support (iOS & Android)**

### Who Can Use BudgetWise?

| Role | Capabilities |
|------|--------------|
| **Regular User** | Browse restaurants, write reviews, add favorites, view menus |
| **Restaurant Owner** | Submit restaurants, manage menus, view submissions |
| **Administrator** | Moderate owners, approve submissions, manage content |
| **Super Admin** | Everything + manage other admin accounts |

### Key Statistics

- **Supported Platforms**: iOS 13+, Android 8+
- **Performance**: Optimized for sub-100ms navigation
- **Security**: End-to-end encryption for sensitive data
- **Database**: 15+ tables with row-level security
- **Documentation**: 8+ comprehensive guides

---

## Getting Started

### System Requirements

**Minimum**:
- iOS 13+ or Android 8+
- 100MB free storage
- Stable internet connection

**Development**:
- Node.js 18+
- npm 8+
- Expo CLI
- iOS: Xcode (macOS)
- Android: Android Studio

### First Login

1. **Sign Up**: Create account with email and password
2. **Complete Profile**: Add your budget preferences
3. **Explore**: Browse restaurants on the map
4. **Write Review**: Share your dining experience

---

## User Features

### 🗺️ Map Navigation

#### How to Use Map

1. **Open Map Tab**: Navigate to the map screen
2. **View Restaurants**: See all restaurants as red markers
3. **Select Restaurant**: Tap a marker to see restaurant details
4. **View Details**: Swipe up to see full restaurant information
5. **Open Menu**: View restaurant menus by sections
6. **Navigate**: Get turn-by-turn directions

#### Map Features

| Feature | Description |
|---------|-------------|
| **Zoom In/Out** | Pinch to zoom or use + / - buttons |
| **Search** | Find specific restaurants by name |
| **Filter** | Filter by food category (Fast Food, etc.) |
| **My Location** | Center map on your current location |
| **Directions** | Get navigation to selected restaurant |

#### Price Range Symbols
- 💰 Budget (₱100-200)
- 💰💰 Moderate (₱200-400)
- 💰💰💰 Expensive (₱500-1000)
- 💰💰💰💰 Premium (₱1000-2000)

### ⭐ Reviews & Ratings

#### Write a Review

1. **Open Restaurant Detail**: Tap a restaurant marker or search result
2. **Scroll to Reviews Tab**: Select the "Reviews" section
3. **Tap "Write Review"**: Click the add review button
4. **Fill Details**:
   - Rate 1-5 stars
   - Write review text (optional)
   - Add photos (optional)
5. **Submit**: Post your review

#### Review Guidelines

✅ **Do**:
- Be honest and specific
- Mention food, service, atmosphere
- Include relevant photos
- Be respectful to staff

❌ **Don't**:
- Use offensive language
- Post competitor spam
- Share personal information
- Post multiple identical reviews

#### Editing Reviews

1. Open restaurant detail
2. Find your review in Reviews tab
3. Tap the menu button (•••)
4. Select "Edit" or "Delete"
5. Update and save changes

### 💖 Favorites System

#### Add to Favorites

1. **Open Restaurant Detail**
2. **Tap Heart Icon** (❤️) at top
3. Restaurant added to your favorites

#### Manage Favorites

1. **Go to Favorites Tab**
2. **View Saved Restaurants**
3. **Remove**: Swipe left or tap menu
4. **Sort**: By name, rating, or date added

#### Favorites Features

- Save unlimited restaurants
- Access offline (cached list)
- Filter by food category
- Quick access to favorites

### 👤 User Profile

#### Profile Settings

1. **Open Settings**: Tap profile icon in navigation
2. **Edit Profile**: Update name, email, preferences
3. **Change Password**: Update password securely
4. **Budget Preferences**: Set your dining budget
5. **Notification Settings**: Manage alerts

#### Budget Preferences

Set your preferred spending range:
- Budget: ₱100-200 per meal
- Moderate: ₱200-400 per meal
- Expensive: ₱500-1000 per meal
- Premium: ₱1000+ per meal

#### Account Security

- ✅ Two-factor authentication (planned)
- ✅ Biometric login support (planned)
- ✅ Secure password reset
- ✅ Session timeout for security

### 🌓 Dark Mode

#### Toggle Dark Mode

1. **Open Settings**
2. **Select "Appearance"**
3. **Toggle "Dark Mode"**
4. App switches immediately

#### Dark Mode Features

- ✅ Automatic adjustment to system setting (optional)
- ✅ Reduces eye strain in low light
- ✅ Battery saving mode
- ✅ Consistent across all screens

### 🏷️ Food Categories

#### Available Categories

- Fast Food
- Street Food
- Restaurant
- Cafe
- Bakery
- And more...

#### Filter by Category

1. **Open Map Tab**
2. **Tap Filter Icon**
3. **Select Categories**
4. **View Filtered Results**

---

## Owner Features

### 🏪 Becoming a Restaurant Owner

#### Application Process

1. **Tap "Are you a restaurant owner?"** in Settings
2. **Fill Application Form**:
   - Business name
   - Owner name
   - Phone number
   - Email address
3. **Submit Application**
4. **Wait for Approval** (typically 24-48 hours)

#### Document Requirements

**Business Permit**:
- Clear, legible image
- All text visible
- Recent and not expired
- Acceptable formats: JPG, PNG, PDF

**Valid ID**:
- Full photo ID
- All information visible
- Recent photo
- Same formats as permit

#### Approval Status

| Status | Meaning | Next Steps |
|--------|---------|-----------|
| **Pending** | Under review | Wait for admin approval |
| **Approved** ✅ | Verified owner | Submit restaurants |
| **Rejected** ❌ | Not approved | Contact admin for reason |

### 📝 Submitting a Restaurant

#### Submit New Restaurant

1. **Go to Owner Dashboard**
2. **Tap "Add New Restaurant"**
3. **Fill Restaurant Details**:
   - Restaurant name (required)
   - Description
   - Address (required)
   - Location (tap map to set)
   - Price range (1-4)
   - Food category
   - Phone number
   - Website URL
4. **Upload Images**:
   - Main restaurant photo
   - Logo
5. **Set Hours** (if needed)
6. **Add FoodPanda URL** (optional)
7. **Submit for Review**

#### Restaurant Details Explained

| Field | Purpose |
|-------|---------|
| **Name** | Restaurant display name |
| **Description** | About your restaurant |
| **Address** | Physical location |
| **Location** | GPS coordinates (set on map) |
| **Price Range** | Customer spending estimate |
| **Category** | Food type (Fast Food, etc.) |
| **Hours** | Operating hours |
| **FoodPanda** | Delivery integration link |

#### Submission Status

| Status | Meaning | Time |
|--------|---------|------|
| **Pending** | Admin review | 24-48 hours |
| **Approved** ✅ | Visible in app | Immediate |
| **Rejected** ❌ | Not approved | Check notes |
| **Changes Requested** | Resubmit with fixes | After editing |

### 🗂️ Menu Management

#### Create Menu Sections

1. **Go to Approved Restaurant**
2. **Tap "Manage Menu"**
3. **Tap "Add Section"**
4. **Enter Section Name** (e.g., "Appetizers")
5. **Add Description** (optional)
6. **Save Section**

#### Common Menu Sections

```
Appetizers
├── Fried Spring Rolls
├── Chicken Wings
└── Fried Calamari

Mains
├── Beef Steak
├── Grilled Chicken
└── Seafood Pasta

Desserts
├── Chocolate Cake
├── Ice Cream
└── Fresh Fruit

Beverages
├── Soft Drinks
├── Coffee
└── Juices
```

#### Add Menu Items

1. **Select Section**
2. **Tap "Add Item"**
3. **Enter Item Details**:
   - Item name (required)
   - Description
   - Price (required)
   - Image (optional)
4. **Set Properties**:
   - Allergens (nuts, dairy, gluten, etc.)
   - Dietary tags (vegetarian, vegan, etc.)
   - Is Featured? (highlight special items)
5. **Save Item**

#### Item Properties

**Allergens**:
- Nuts
- Shellfish
- Dairy
- Gluten
- Soy
- And more...

**Dietary Tags**:
- Vegetarian
- Vegan
- Gluten-free
- Low-sodium
- Sugar-free

#### Manage Availability

1. **Open Menu**
2. **Find Item**
3. **Toggle Availability Switch**
   - ✅ Available
   - ❌ Out of Stock
4. Changes apply immediately

### 📈 Restaurant Dashboard

#### Dashboard Overview

Shows:
- Total submissions
- Pending reviews
- Approved restaurants
- Recent feedback from admin

#### View Submissions

1. **Open Dashboard**
2. **See All Submissions** listed
3. **Tap Submission** to view details
4. **View Status**, feedback, and admin notes

#### Analytics

Per restaurant, see:
- Total reviews count
- Average rating
- Total views
- Popular menu items

---

## Admin Features

### 🔍 Admin Dashboard

#### Access Admin Panel

1. **Admin users only**
2. **Requires super_admin account**
3. **Navigate to Admin Dashboard**
4. **View Statistics**:
   - Pending owners
   - Pending submissions
   - Total restaurants
   - Total reviews

#### Dashboard Widgets

| Widget | Shows |
|--------|-------|
| **Pending Owners** | Applications awaiting review |
| **Pending Submissions** | Restaurants awaiting approval |
| **Total Spots** | All restaurants in system |
| **Recent Activity** | Latest admin actions |

### 👥 Owner Verification

#### Review Owner Applications

1. **Go to "Pending Owners"**
2. **View Application Details**:
   - Business information
   - Owner contact info
   - Uploaded documents
3. **Make Decision**

#### Approve Owner

1. **Review documents carefully**
2. **Verify information matches**
3. **Tap "Approve"**
4. Owner receives verification email ✅

#### Reject Owner

1. **If documents insufficient**
2. **Tap "Reject"**
3. **Provide reason** (required)
4. Owner receives rejection email ❌

### 📋 Submission Moderation

#### Review Restaurant Submissions

1. **Go to "Pending Submissions"**
2. **View Restaurant Details**:
   - Location on map
   - Photos
   - Business hours
   - Contact info
3. **Check Information** for accuracy

#### Approve Submission

1. **If details look good**
2. **Verify location is accurate**
3. **Tap "Approve"**
4. Restaurant immediately visible in app ✅
5. Owner receives approval email

#### Reject Submission

1. **If information is incorrect/spam**
2. **Tap "Reject"**
3. **Provide detailed reason**
4. Owner can resubmit after fixes ❌

#### Request Changes

1. **If details need improvement**
2. **Tap "Request Changes"**
3. **Provide specific notes**
   - "Address is incomplete"
   - "Photo quality too low"
   - "Hours are unclear"
4. Owner notified to edit and resubmit

### 🗄️ Direct Database Management

#### Create Dining Spot

1. **Go to "Manage Spots"**
2. **Tap "Create New"**
3. **Fill All Details**
   - Name, address, location
   - Price range, category
   - Images, hours
4. **Save**

#### Edit Any Restaurant

1. **Search restaurant** by name
2. **Tap to open**
3. **Edit any field**
4. **Save changes**

#### Delete Restaurant

1. **Select restaurant**
2. **Tap Menu** (•••)
3. **Select Delete**
4. **Confirm deletion**

### 📊 Audit Logging

#### View Audit Log

1. **Go to "Audit Log"**
2. **See All Admin Actions**
3. **Filter by**:
   - Admin user
   - Action type
   - Date range
4. **View Details**

#### Actions Tracked

- Owner approved/rejected
- Submission approved/rejected
- Restaurant created/edited/deleted
- Changes requested
- Menu items modified
- Items deleted

---

## Technical Architecture

### System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    BudgetWise App                       │
│              (React Native + Expo SDK 54)               │
└──────────────┬──────────────────────────────────────────┘
               │
      ┌────────┴─────────┐
      │                  │
      ▼                  ▼
  ┌────────┐         ┌──────────┐
  │ Mapbox │         │ Supabase │
  │  Maps  │         │  Backend │
  └────────┘         └─────┬────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
              ▼            ▼            ▼
        PostgreSQL    Auth      Storage
        Database      System    (S3/CDN)
```

### Authentication Flow

```
User Input
    ↓
Authentication Service
    ↓
Supabase Auth ←→ JWT Token
    ↓
Store Session (Encrypted)
    ↓
Update Auth Context
    ↓
Access Protected Routes
```

### Data Flow

```
Component
    ↓
Service (ownerService, menuService, etc.)
    ↓
Supabase Client
    ↓
PostgreSQL Database / Storage
    ↓
Response
    ↓
Update State (Context API)
    ↓
Re-render Component
```

### State Management

**React Context API** with three main contexts:

1. **AuthContext**
   - Current user
   - Authentication status
   - Session management

2. **ThemeContext**
   - Dark/light mode
   - Color scheme
   - Theme utilities

3. **Component State**
   - Local component data
   - UI interactions

### Component Architecture

**Component Types**:

1. **Page Components** (`app/`)
   - Screens (full screen views)
   - Tab screens
   - Modal screens

2. **Feature Components** (`components/features/`)
   - Complex domain logic
   - Multi-component features
   - Business logic

3. **UI Components** (`components/ui/`)
   - Reusable UI elements
   - Simple, presentational
   - No business logic

4. **Utility Components**
   - Helpers, wrappers
   - Provider setup
   - Navigation

---

## API Reference

### Authentication Service

#### `signUp(email, password)`
- **Description**: Create new user account
- **Params**: email (string), password (string)
- **Returns**: User object or error
- **Auth Required**: No

#### `signIn(email, password)`
- **Description**: Login to existing account
- **Params**: email, password
- **Returns**: Session object
- **Auth Required**: No

#### `signOut()`
- **Description**: Logout current user
- **Returns**: Success status
- **Auth Required**: Yes

#### `resetPassword(email)`
- **Description**: Send password reset email
- **Params**: email (string)
- **Returns**: Success message
- **Auth Required**: No

### Restaurant Service

#### `getDiningSpots()`
- **Description**: Get all restaurants
- **Returns**: Array of dining spots
- **Auth Required**: No

#### `getDiningSpotById(id)`
- **Description**: Get single restaurant details
- **Params**: id (UUID)
- **Returns**: Dining spot object
- **Auth Required**: No

#### `searchRestaurants(query)`
- **Description**: Search restaurants by name
- **Params**: query (string)
- **Returns**: Array of matching restaurants
- **Auth Required**: No

#### `getDiningSpotsByCategory(category)`
- **Description**: Filter by food category
- **Params**: category (string)
- **Returns**: Array of restaurants
- **Auth Required**: No

### Review Service

#### `createReview(data)`
- **Description**: Write new review
- **Params**: {restaurantId, rating, text, photos}
- **Returns**: Review object
- **Auth Required**: Yes

#### `updateReview(id, data)`
- **Description**: Edit existing review
- **Params**: id (UUID), update data
- **Returns**: Updated review
- **Auth Required**: Yes (owner only)

#### `deleteReview(id)`
- **Description**: Remove review
- **Params**: id (UUID)
- **Returns**: Success status
- **Auth Required**: Yes (owner only)

#### `getReviews(restaurantId, page)`
- **Description**: Get restaurant reviews paginated
- **Params**: restaurantId, page number
- **Returns**: {reviews, count, hasMore}
- **Auth Required**: No

### Owner Service

#### `createOwnerProfile(userId, data)`
- **Description**: Register as owner
- **Params**: userId, {businessName, ownerName, phone, email}
- **Returns**: Owner profile
- **Auth Required**: Yes

#### `getOwnerSubmissions(ownerId)`
- **Description**: Get owner's submissions
- **Returns**: Array of submissions
- **Auth Required**: Yes (owner only)

#### `createRestaurantSubmission(ownerId, data)`
- **Description**: Submit restaurant for approval
- **Params**: ownerId, restaurant data
- **Returns**: Submission object
- **Auth Required**: Yes

### Menu Service

#### `getMenuSections(restaurantId)`
- **Description**: Get all menu sections
- **Returns**: Array of sections with items
- **Auth Required**: No

#### `createMenuSection(restaurantId, data)`
- **Description**: Create menu section
- **Auth Required**: Yes (owner only)

#### `createMenuItem(sectionId, data)`
- **Description**: Add item to menu
- **Auth Required**: Yes (owner only)

#### `updateMenuItem(itemId, data)`
- **Description**: Edit menu item
- **Auth Required**: Yes (owner only)

#### `deleteMenuItem(itemId)`
- **Description**: Remove menu item
- **Auth Required**: Yes (owner only)

### Admin Service

#### `getDashboardStats()`
- **Description**: Get admin dashboard data
- **Returns**: {pendingOwners, pendingSubmissions, stats}
- **Auth Required**: Yes (admin only)

#### `approveOwner(ownerId, adminId)`
- **Description**: Approve owner application
- **Auth Required**: Yes (admin only)

#### `approveSubmission(submissionId, adminId)`
- **Description**: Approve restaurant submission
- **Auth Required**: Yes (admin only)

#### `getAuditLogs(limit, offset)`
- **Description**: Get admin action history
- **Auth Required**: Yes (admin only)

---

## Database Schema

### Users Tables

#### `auth.users` (Supabase Auth)
```sql
id (UUID)
email (TEXT)
encrypted_password (TEXT)
email_confirmed_at (TIMESTAMP)
created_at (TIMESTAMP)
```

#### `restaurant_owners`
```sql
id (UUID) - Primary Key
user_id (UUID) - FK: auth.users
business_name (TEXT)
owner_name (TEXT)
phone (TEXT)
email (TEXT)
verification_status (TEXT) - pending|approved|rejected
business_permit_url (TEXT)
valid_id_url (TEXT)
verified_at (TIMESTAMP)
verified_by (UUID) - FK: admin_users
created_at (TIMESTAMP)
updated_at (TIMESTAMP)
```

#### `admin_users`
```sql
id (UUID) - Primary Key
user_id (UUID) - FK: auth.users
role (TEXT) - super_admin|admin|moderator
permissions (JSONB)
created_at (TIMESTAMP)
updated_at (TIMESTAMP)
```

### Restaurant Tables

#### `dining_spots`
```sql
id (UUID) - Primary Key
name (TEXT)
description (TEXT)
address (TEXT)
latitude (DECIMAL)
longitude (DECIMAL)
price_range (INT) - 1-4
food_category (TEXT)
image_url (TEXT)
logo_image (TEXT)
phone (TEXT)
website (TEXT)
foodpanda_url (TEXT)
hours (TEXT)
owner_id (UUID) - FK: restaurant_owners
created_at (TIMESTAMP)
updated_at (TIMESTAMP)
average_rating (DECIMAL)
total_reviews (INT)
```

#### `restaurant_submissions`
```sql
id (UUID) - Primary Key
owner_id (UUID) - FK: restaurant_owners
name (TEXT)
address (TEXT)
submission_status (TEXT) - pending|approved|rejected|changes_requested
admin_notes (TEXT)
dining_spot_id (UUID) - FK: dining_spots (after approval)
created_at (TIMESTAMP)
```

### Menu Tables

#### `menu_sections`
```sql
id (UUID) - Primary Key
dining_spot_id (UUID) - FK: dining_spots
name (TEXT) - e.g., "Appetizers"
description (TEXT)
display_order (INT)
is_active (BOOLEAN)
created_at (TIMESTAMP)
```

#### `menu_items`
```sql
id (UUID) - Primary Key
section_id (UUID) - FK: menu_sections
dining_spot_id (UUID) - FK: dining_spots
name (TEXT)
description (TEXT)
price (DECIMAL)
image_url (TEXT)
is_available (BOOLEAN)
is_featured (BOOLEAN)
allergens (TEXT[]) - Array
dietary_tags (TEXT[]) - Array
display_order (INT)
created_at (TIMESTAMP)
```

### Review Tables

#### `reviews`
```sql
id (UUID) - Primary Key
user_id (UUID) - FK: auth.users
dining_spot_id (UUID) - FK: dining_spots
rating (INT) - 1-5
text (TEXT)
photos (JSONB) - Array of URLs
created_at (TIMESTAMP)
updated_at (TIMESTAMP)
```

### Management Tables

#### `admin_audit_log`
```sql
id (UUID) - Primary Key
admin_user_id (UUID) - FK: admin_users
action_type (TEXT)
target_type (TEXT)
target_id (UUID)
old_values (JSONB)
new_values (JSONB)
created_at (TIMESTAMP)
```

---

## Security & Privacy

### Data Protection

**Encryption**:
- ✅ HTTPS for all API calls
- ✅ Password hashing (Supabase Auth)
- ✅ Session tokens (JWT)
- ✅ Database encryption at rest

**Access Control**:
- ✅ Row Level Security (RLS) on all tables
- ✅ Role-based permissions
- ✅ User isolation
- ✅ Admin audit logging

### Privacy Practices

**Data Collection**:
- Email and account information
- Location data (when using map)
- Reviews and ratings
- Preferences and settings

**Data Usage**:
- ✅ Improve app experience
- ✅ Personalize recommendations
- ✅ Prevent fraud/spam
- ✅ Comply with legal requirements

**Data Sharing**:
- ❌ Never sold to third parties
- ❌ Not shared with marketers
- ✅ Shared with restaurant owners (for their reviews)
- ✅ Shared with admins (for moderation)

### Security Best Practices

**For Users**:
- Use strong, unique passwords
- Don't share your login details
- Log out after using public devices
- Update app regularly

**For Owners**:
- Keep business documents secure
- Update password regularly
- Report suspicious activity
- Use separate admin account

**For Admins**:
- Use super strong passwords
- Enable two-factor auth (planned)
- Review audit logs regularly
- Never share admin credentials

### GDPR Compliance

- ✅ Right to access your data
- ✅ Right to delete your account
- ✅ Right to data portability
- ✅ Right to rectification

**Request your data**: Email support

### Terms of Service

By using BudgetWise, you agree to:
- Use the app responsibly
- Provide accurate information
- Respect other users
- Not post offensive content
- Follow all local laws

---

## Troubleshooting

### Installation Issues

**Q: npm install fails**
```
Solution: 
npm cache clean --force
npm install
```

**Q: Expo start doesn't work**
```
Solution:
npx expo start --clear
Reinstall node modules if needed
```

### Authentication Issues

**Q: Can't login**
```
Solution:
1. Check internet connection
2. Verify email is correct
3. Reset password if forgotten
4. Contact support
```

**Q: Password reset not working**
```
Solution:
1. Check spam folder
2. Wait a few minutes
3. Try resetting again
4. Check .env SUPABASE credentials
```

### Map Issues

**Q: Map not loading**
```
Solution:
1. Check Mapbox token in .env.local
2. Verify internet connection
3. Restart app
4. Clear cache
```

**Q: Location not accurate**
```
Solution:
1. Enable location permissions
2. Check GPS signal
3. Move outside (GPS needs sky view)
4. Restart app
```

### Performance Issues

**Q: App is slow**
```
Solution:
1. Close other apps
2. Restart phone
3. Clear app cache
4. Update app to latest version
5. Reinstall if problem persists
```

**Q: Crashes on startup**
```
Solution:
1. Clear app cache
2. Reinstall app
3. Update operating system
4. Contact support with error
```

### Owner/Admin Issues

**Q: Can't submit restaurant**
```
Solution:
1. Verify owner account is approved
2. Fill all required fields
3. Check documents are uploaded
4. Refresh page
```

**Q: Admin dashboard not loading**
```
Solution:
1. Verify you're super admin
2. Refresh page
3. Check permissions
4. Contact main admin
```

---

## FAQ

### General Questions

**Q: Is BudgetWise free?**
A: Yes, basic features are free. Premium features coming soon.

**Q: Is my data safe?**
A: Yes, we use enterprise-grade encryption and security.

**Q: Can I delete my account?**
A: Yes, go to Settings → Delete Account. Data is permanently removed.

**Q: How do I contact support?**
A: Email vincilouisperez@gmail.com

### User Questions

**Q: How do I find restaurants in my area?**
A: Open the map, it shows nearby restaurants. Enable location permission.

**Q: Can I edit my review?**
A: Yes, tap your review → menu → edit.

**Q: Why can't I see a restaurant?**
A: Restaurant might be under review or not approved yet.

### Owner Questions

**Q: How long does approval take?**
A: Typically 24-48 hours for verification and submissions.

**Q: What if my application is rejected?**
A: You'll receive an email with the reason. You can reapply after fixing issues.

**Q: Can I manage multiple restaurants?**
A: Yes, submit multiple restaurants after verification.

**Q: How do I update menu items?**
A: Go to "Manage Menu" → select item → edit → save.

### Admin Questions

**Q: How do I access admin dashboard?**
A: You must be added as admin user. Contact main admin or developer.

**Q: What do I do if I can't approve?**
A: Check if you have proper permissions. Contact super admin.

**Q: How often should I check approvals?**
A: Check daily to keep response time quick.

---

## Additional Resources

- **GitHub**: https://github.com/Hanamizuiro/BudgetWise
- **Supabase Docs**: https://supabase.com/docs
- **Expo Docs**: https://docs.expo.dev
- **React Native**: https://reactnative.dev

## Support

**Need help?** Reach out:
- Email: vincilouisperez@gmail.com
- GitHub Issues: https://github.com/Hanamizuiro/BudgetWise/issues

---

**Last Updated**: October 25, 2025  
**Version**: 1.0.0  
**Maintained by**: Vinci Perez
