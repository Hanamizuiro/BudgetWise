# Database Migrations

This folder contains SQL migrations for the BudgetWise database schema and data, including dining spots and campus services collected from Bulacan State University.

## Schema Overview

The database uses **separate tables** for dining spots and campus services:

| Table             | Description                               |
| ----------------- | ----------------------------------------- |
| `dining_spots`    | Food stalls and dining locations          |
| `campus_services` | Printing, supplies, merchandise, etc.     |
| `menu_sections`   | Menu categories for dining spots          |
| `menu_items`      | Individual food items with prices         |
| `service_items`   | Service/product items for campus services |
| `favorites`       | User favorites (supports both types)      |
| `reviews`         | User reviews (supports both types)        |
| `spot_analytics`  | View/favorite analytics                   |

## Migration Order

Run these migrations in numerical order:

| Order | File                            | Description                                                 |
| ----- | ------------------------------- | ----------------------------------------------------------- |
| 1     | `005_separate_spots_tables.sql` | **SCHEMA** - Drops old tables, creates new separated schema |
| 2     | `006_campus_services_data.sql`  | **DATA** - Inserts campus services and service items        |
| 3     | `007_dining_spots_data.sql`     | **DATA** - Inserts dining spots                             |
| 4     | `008_menu_items_data.sql`       | **DATA** - Inserts menu sections and menu items             |

### Legacy Files (Do Not Use)

- `001_create_campus_services_table.sql` - Superseded by 005
- `002_dining_spots_data.sql` - Superseded by 007
- `003_campus_services_data.sql` - Superseded by 006

## How to Run

### Using Supabase CLI

```bash
# Step 1: Create new schema (DROPS EXISTING DATA!)
supabase db execute --file database-datas/migrations/005_separate_spots_tables.sql

# Step 2: Insert campus services
supabase db execute --file database-datas/migrations/006_campus_services_data.sql

# Step 3: Insert dining spots
supabase db execute --file database-datas/migrations/007_dining_spots_data.sql

# Step 4: Insert menu items
supabase db execute --file database-datas/migrations/008_menu_items_data.sql
```

### Using psql

```bash
psql -U postgres -d your_database -f database-datas/migrations/005_separate_spots_tables.sql
psql -U postgres -d your_database -f database-datas/migrations/006_campus_services_data.sql
psql -U postgres -d your_database -f database-datas/migrations/007_dining_spots_data.sql
psql -U postgres -d your_database -f database-datas/migrations/008_menu_items_data.sql
```

### Using Supabase Dashboard

1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Copy and paste the contents of each migration file (in order)
4. Click **Run**

## Data Summary

### Campus Services (5 locations, 123 items)

| Service                            | Category  | Items |
| ---------------------------------- | --------- | ----- |
| GJ Photocopy Services              | photocopy | 10    |
| Mon's Print and Photocopy          | photocopy | 15    |
| Printing with Computers (Near COE) | printing  | 8     |
| Riona Photocopy Services           | photocopy | 5     |
| University Shop                    | souvenir  | 85    |

### Dining Spots (45+ locations)

**Food Categories:**

- Filipino (rice meals, lutong ulam, sizzling)
- Korean (samgyupsal, bibimbap, K-street food)
- Coffee & Snacks (cafes, beverages)
- Shawarma (Middle Eastern)
- Street Food (tusok-tusok, fishballs, kwek-kwek)
- Chinese (siomai, noodles, dimsum)
- Bakery (bread, pastries)
- Japanese (takoyaki)
- Chicken (wings, tenders)

### Menu Items (500+ items across all dining spots)

Each dining spot has:

- Menu sections (categories like "Rice Meals", "Drinks", "Snacks")
- Menu items with names, descriptions, and prices
- Popular items flagged for recommendations

## Data Sources

- `first.json` - Campus services and merchandise (GPS Coordinates BulSU Stalls_3.pdf)
- `second.json` - Food stalls and menus (GPS Coordinates BulSU Stalls_2.pdf)
- `third.json` - Additional stall information

## Schema Features

### Unified Search View

A `all_spots` view combines both dining_spots and campus_services for unified search:

```sql
SELECT * FROM all_spots WHERE name ILIKE '%coffee%';
```

### Row Level Security (RLS)

- Public read access for visible spots
- User-specific access for favorites and reviews
- Owner access for managing their spots

### Automatic Timestamps

All tables have `created_at` and `updated_at` with automatic triggers.

## Verification Queries

```sql
-- Count all spots
SELECT 'dining_spots' as table_name, COUNT(*) FROM dining_spots
UNION ALL
SELECT 'campus_services', COUNT(*) FROM campus_services;

-- Count items per dining spot
SELECT ds.name, COUNT(mi.id) as menu_items
FROM dining_spots ds
LEFT JOIN menu_items mi ON ds.id = mi.dining_spot_id
GROUP BY ds.id, ds.name
ORDER BY menu_items DESC;

-- Count items per campus service
SELECT cs.name, COUNT(si.id) as service_items
FROM campus_services cs
LEFT JOIN service_items si ON cs.id = si.campus_service_id
GROUP BY cs.id, cs.name
ORDER BY service_items DESC;
```
