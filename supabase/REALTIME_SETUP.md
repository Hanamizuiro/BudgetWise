# Supabase Realtime Setup Guide

## Problem
You're seeing this error:
```
[RealtimeSync] Error subscribing to dining_spots: [Error: mismatch between server and client bindings for postgres changes]
```

This means **Realtime Replication is not enabled** for your database tables in Supabase.

## Solution

### Option 1: Enable via Supabase Dashboard (Recommended for Production)

1. **Login to Supabase Dashboard**
   - Go to https://supabase.com/dashboard
   - Open your project

2. **Navigate to Database Replication**
   - Click **Database** in the left sidebar
   - Click **Replication** tab

3. **Enable Replication for Tables**
   
   Toggle ON replication for these tables:
   - ✅ `dining_spots`
   - ✅ `menu_items`
   - ✅ `menu_categories`
   - ✅ `menu_item_variants`
   - ✅ `reviews`

4. **Restart Your App**
   - The realtime subscriptions should now work
   - You'll see `[RealtimeSync] Successfully subscribed to...` messages

### Option 2: Enable via SQL Migration (Recommended for Development)

If you have access to the SQL editor or are running migrations locally:

1. **Run the migration file**:
   ```bash
   # Apply the migration in Supabase Dashboard > SQL Editor
   # Or if using Supabase CLI:
   supabase db push
   ```

2. **The migration file** (`enable_realtime_replication.sql`) contains:
   ```sql
   ALTER PUBLICATION supabase_realtime ADD TABLE dining_spots;
   ALTER PUBLICATION supabase_realtime ADD TABLE menu_items;
   ALTER PUBLICATION supabase_realtime ADD TABLE menu_categories;
   ALTER PUBLICATION supabase_realtime ADD TABLE menu_item_variants;
   ALTER PUBLICATION supabase_realtime ADD TABLE reviews;
   ```

### Option 3: Manual SQL Execution

1. Go to **SQL Editor** in Supabase Dashboard
2. Run this SQL:

```sql
-- Enable realtime for all tables
ALTER PUBLICATION supabase_realtime ADD TABLE dining_spots;
ALTER PUBLICATION supabase_realtime ADD TABLE menu_items;
ALTER PUBLICATION supabase_realtime ADD TABLE menu_categories;
ALTER PUBLICATION supabase_realtime ADD TABLE menu_item_variants;
ALTER PUBLICATION supabase_realtime ADD TABLE reviews;

-- Verify it worked
SELECT schemaname, tablename 
FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime';
```

## Verification

After enabling realtime, you should see these success messages in your app logs:

```
✅ [RealtimeSync] Successfully subscribed to dining_spots
✅ [RealtimeSync] Successfully subscribed to menu_items
✅ [RealtimeSync] Successfully subscribed to menu_categories
✅ [RealtimeSync] Successfully subscribed to menu_item_variants
✅ [RealtimeSync] Successfully subscribed to reviews
```

## What is Realtime Replication?

Realtime replication allows your app to receive instant updates when data changes in the database:

- **Without Realtime**: App needs to manually refresh to see changes
- **With Realtime**: Changes appear instantly across all connected devices

## Performance Impact

Realtime replication uses WebSocket connections and has minimal overhead:
- Only enabled tables send updates
- Changes are debounced (500ms) to prevent excessive re-renders
- Subscriptions are automatically cleaned up when components unmount

## Troubleshooting

### Error: "relation already exists in publication"
This means realtime is already enabled. You can safely ignore this error.

### Error: "permission denied for publication supabase_realtime"
You need admin privileges to modify publications. Contact your Supabase project admin.

### Realtime still not working after enabling
1. Verify tables are in the publication:
   ```sql
   SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
   ```

2. Check if RLS policies allow your user to read the data:
   ```sql
   SELECT * FROM menu_items LIMIT 1;
   ```

3. Restart your app completely (not just hot reload)

## Related Files

- `services/realtimeSync.ts` - Realtime subscription logic
- `supabase/migrations/enable_realtime_replication.sql` - SQL migration
- `components/features/restaurant/tabs/MenuTab.tsx` - User menu realtime sync
- `app/admin/menu-management.tsx` - Admin menu realtime sync

## Need Help?

Check Supabase Realtime documentation:
- https://supabase.com/docs/guides/realtime
- https://supabase.com/docs/guides/realtime/postgres-changes
