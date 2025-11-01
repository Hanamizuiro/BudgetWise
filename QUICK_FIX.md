# 🚀 QUICK START - Fix All Issues

## ⚡ 3-Minute Fix

### Step 1: Run Database Migration (2 min)

1. Open Supabase Dashboard
2. Go to SQL Editor
3. Copy & paste content from: `supabase/migrations/fix_critical_issues.sql`
4. Click "Run"
5. Wait for success messages

### Step 2: Restart App (1 min)

```powershell
# Stop app (Ctrl+C in terminal)
npx expo start -c
```

### Step 3: Test (Optional)

- ✅ Email verification works
- ✅ Menus display correctly  
- ✅ "Locate on Map" button works
- ✅ Price shows actual range (₱50-400)

---

## 🎯 What Was Fixed

1. **Email Verification** → No more "unauthorized routes" error
2. **Menu Display** → Table renamed from menu_categories to menu_sections
3. **Locate Button** → Now zooms to restaurant on map
4. **Price Range** → Shows actual prices from menu (₱50-400) not just 1-4

---

## 📊 Expected Results

| Feature | Before | After |
|---------|--------|-------|
| Email verify | ❌ Error | ✅ Success message |
| Menu tab | ❌ "Not available" | ✅ Shows items |
| Locate button | ❌ Does nothing | ✅ Zooms to spot |
| Price range | ❌ "₱200-400" static | ✅ "₱50-450" dynamic |

---

## 🆘 If Something Fails

1. Check Supabase SQL output for errors
2. Read detailed instructions: `FIX_INSTRUCTIONS.md`
3. Check console for error messages

---

**That's it!** Just run the SQL migration and restart the app. All 4 issues will be fixed automatically. 🎉
