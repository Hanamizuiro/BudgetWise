-- Migration: 008_menu_items_data
-- Description: Insert menu sections and menu items for all dining spots (from second.json)
-- Date: 2026-02-03
-- Requires: 007_dining_spots_data.sql
-- Source: GPS Coordinates BulSU Stalls_2.pdf - Food Menus and Prices

-- =============================================================================
-- HELPER: Create menu sections and items for each dining spot
-- =============================================================================

-- -----------------------------------------------------------------------------
-- UNIVERSITY CANTEEN
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_coffee UUID;
  v_section_street UUID;
  v_section_sizzling UUID;
  v_section_meals UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'University Canteen' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    -- Create sections
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Coffee', 1) RETURNING id INTO v_section_coffee;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Street Food', 2) RETURNING id INTO v_section_street;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sizzling Plates', 3) RETURNING id INTO v_section_sizzling;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Meals', 4) RETURNING id INTO v_section_meals;
    
    -- Coffee items
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_coffee, 'Iced Coffee Latte', 39.00, 1),
      (v_spot_id, v_section_coffee, 'Iced Coffee (with sugar)', 29.00, 2),
      (v_spot_id, v_section_coffee, 'Iced Americano (No Sugar)', 29.00, 3),
      (v_spot_id, v_section_coffee, 'Brewed Coffee Hot', 25.00, 4);
    
    -- Street Food items
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_street, 'Kikiam', '5 pieces', 15.00, 1),
      (v_spot_id, v_section_street, 'Fish Ball', '10 pieces', 15.00, 2),
      (v_spot_id, v_section_street, 'Squid Ball', '3 pieces', 15.00, 3),
      (v_spot_id, v_section_street, 'Hotdog on Stick', NULL, 35.00, 4),
      (v_spot_id, v_section_street, 'Hungarian Sausage on Stick', NULL, 50.00, 5),
      (v_spot_id, v_section_street, 'Pancit Canton', NULL, 35.00, 6);
    
    -- Sizzling Plates
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_sizzling, 'Sizzling Pork Sisig', 119.00, 1, true),
      (v_spot_id, v_section_sizzling, 'Sizzling Burger Steak', 129.00, 2, false),
      (v_spot_id, v_section_sizzling, 'Sizzling Hungarian', 99.00, 3, false),
      (v_spot_id, v_section_sizzling, 'Spicy Hotdog', 109.00, 4, false),
      (v_spot_id, v_section_sizzling, 'Sizzling Chicken', 129.00, 5, false),
      (v_spot_id, v_section_sizzling, 'Sizzling Tofu', 69.00, 6, false),
      (v_spot_id, v_section_sizzling, 'Sizzling Bangus', 119.00, 7, false),
      (v_spot_id, v_section_sizzling, 'Sizzling Pork', 139.00, 8, false),
      (v_spot_id, v_section_sizzling, 'Sizzling Shawarma', 129.00, 9, false);
    
    -- Meals
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Lutong Ulam with Rice', 90.00, 1);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- KUYA BUDDY'S SHAWARMA & QUESADILLAS
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_silog UUID;
  v_section_shawarma UUID;
  v_section_burgers UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Kuya Buddy''s Shawarma & Quesadillas' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Silog Meals', 1) RETURNING id INTO v_section_silog;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Shawarma & Quesadillas', 2) RETURNING id INTO v_section_shawarma;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Burgers', 3) RETURNING id INTO v_section_burgers;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 4) RETURNING id INTO v_section_drinks;
    
    -- Silog Meals
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_silog, 'Tosilog', 60.00, 1),
      (v_spot_id, v_section_silog, 'Longsilog', 60.00, 2),
      (v_spot_id, v_section_silog, 'Burgersilog', 60.00, 3),
      (v_spot_id, v_section_silog, 'Chicken Nuggets Silog', 60.00, 4),
      (v_spot_id, v_section_silog, 'Shanghaisilog', 60.00, 5),
      (v_spot_id, v_section_silog, 'Hotsilog', 60.00, 6),
      (v_spot_id, v_section_silog, 'Tapa', 60.00, 7),
      (v_spot_id, v_section_silog, 'Siomaisilog', 60.00, 8),
      (v_spot_id, v_section_silog, 'Sisig', 60.00, 9),
      (v_spot_id, v_section_silog, 'Pancit Canton Combo Meals', 60.00, 10);
    
    -- Shawarma & Quesadillas
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_shawarma, 'Shawarma Rice (Regular)', NULL, 75.00, 1, true),
      (v_spot_id, v_section_shawarma, 'Shawarma Rice (Large)', NULL, 99.00, 2, false),
      (v_spot_id, v_section_shawarma, 'Quesadillas (Regular)', NULL, 75.00, 3, false),
      (v_spot_id, v_section_shawarma, 'Quesadillas (Large)', NULL, 115.00, 4, false),
      (v_spot_id, v_section_shawarma, 'Shawarma (Regular)', NULL, 75.00, 5, false),
      (v_spot_id, v_section_shawarma, 'Shawarma (Large)', NULL, 120.00, 6, false);
    
    -- Burgers
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_burgers, 'Burger with Egg and Cheese', 55.00, 1),
      (v_spot_id, v_section_burgers, 'Cheese Burger', 40.00, 2),
      (v_spot_id, v_section_burgers, 'Burger with Veggie', 35.00, 3);
    
    -- Drinks
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Cucumber/Lemon Iced Tea/Melon/Gulaman', 25.00, 1),
      (v_spot_id, v_section_drinks, 'Water', 15.00, 2);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- TRI-A'S FOOD HOUSE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_siomai UUID;
  v_section_meals UUID;
  v_section_sides UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Tri-A''s Food House' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Siomai', 1) RETURNING id INTO v_section_siomai;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 2) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sides', 3) RETURNING id INTO v_section_sides;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 4) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_siomai, 'Siomai', '5 pieces', 25.00, 1),
      (v_spot_id, v_section_siomai, 'Japanese Siomai', '5 pieces', 30.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, '1 Meal (Meat and Rice)', 70.00, 1),
      (v_spot_id, v_section_meals, '1 Meal (Gulay and Rice)', 60.00, 2),
      (v_spot_id, v_section_meals, 'Fried Siomai with Rice', 70.00, 3),
      (v_spot_id, v_section_meals, 'Dinuguan with Rice', 70.00, 4),
      (v_spot_id, v_section_meals, 'Torta Talong with Rice', 60.00, 5),
      (v_spot_id, v_section_meals, 'Sweet and Sour Tilapya with Rice', 70.00, 6);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_sides, 'Fries (Small)', NULL, 25.00, 1),
      (v_spot_id, v_section_sides, 'Fries (Medium)', NULL, 40.00, 2),
      (v_spot_id, v_section_sides, 'Fries (Large)', NULL, 60.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Buko/Mango/Banana/Melon Shake (Large)', NULL, 48.00, 1),
      (v_spot_id, v_section_drinks, 'Buko/Mango/Banana/Melon Shake (XL)', NULL, 58.00, 2);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- JIGZ 2 GO
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_snacks UUID;
  v_section_meals UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Jigz 2 Go' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Snacks', 1) RETURNING id INTO v_section_snacks;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 2) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 3) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_snacks, 'Japanese Cake', 'Oreo, Cheese, Chocolate, Dulce de Leche', 15.00, 1),
      (v_spot_id, v_section_snacks, 'Fries (Small)', NULL, 25.00, 2),
      (v_spot_id, v_section_snacks, 'Fries (Medium)', NULL, 40.00, 3),
      (v_spot_id, v_section_snacks, 'Fries (Large)', NULL, 60.00, 4),
      (v_spot_id, v_section_snacks, 'Cheese Sticks', '4 pieces', 25.00, 5),
      (v_spot_id, v_section_snacks, 'Siomai', '4 pieces', 25.00, 6);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Tapsilog', 65.00, 1),
      (v_spot_id, v_section_meals, 'Spamsilog', 60.00, 2),
      (v_spot_id, v_section_meals, 'Nuggets', 55.00, 3),
      (v_spot_id, v_section_meals, 'Burger Steak', 60.00, 4),
      (v_spot_id, v_section_meals, 'Chicken Pastil', 50.00, 5),
      (v_spot_id, v_section_meals, 'Siomai Rice', 45.00, 6);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Magnolia Healthtea', NULL, 17.00, 1),
      (v_spot_id, v_section_drinks, 'Fruit Soda (16 oz)', NULL, 30.00, 2),
      (v_spot_id, v_section_drinks, 'Fruit Soda (22 oz)', NULL, 40.00, 3),
      (v_spot_id, v_section_drinks, 'Thailand Ice Popsicle', NULL, 16.00, 4);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- MOMMY'S VARIETY STORE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_coffee UUID;
  v_section_sandwiches UUID;
  v_section_sides UUID;
  v_section_noodles UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Mommy''s Variety Store' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Coffee', 1) RETURNING id INTO v_section_coffee;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sandwiches & Burgers', 2) RETURNING id INTO v_section_sandwiches;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sides', 3) RETURNING id INTO v_section_sides;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Noodles', 4) RETURNING id INTO v_section_noodles;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 5) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_coffee, 'Strawberry Blast', 70.00, 1),
      (v_spot_id, v_section_coffee, 'Spanish Latte', 60.00, 2),
      (v_spot_id, v_section_coffee, 'Caramel Macchiato', 60.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_sandwiches, 'Bacon and Egg', 60.00, 1),
      (v_spot_id, v_section_sandwiches, 'Egg Sandwich', 30.00, 2),
      (v_spot_id, v_section_sandwiches, 'TJ Hotdog on Stick', 30.00, 3),
      (v_spot_id, v_section_sandwiches, 'TJ Hotdog Sandwich', 40.00, 4),
      (v_spot_id, v_section_sandwiches, 'Hamburger', 40.00, 5),
      (v_spot_id, v_section_sandwiches, 'Cheese Burger', 50.00, 6),
      (v_spot_id, v_section_sandwiches, 'Aloha Burger', 70.00, 7),
      (v_spot_id, v_section_sandwiches, 'Ham and Egg', 50.00, 8),
      (v_spot_id, v_section_sandwiches, 'Ham and Cheese', 45.00, 9);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_sides, 'French Fries (Small)', NULL, 25.00, 1),
      (v_spot_id, v_section_sides, 'French Fries (Medium)', NULL, 40.00, 2),
      (v_spot_id, v_section_sides, 'French Fries (Large)', NULL, 60.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_noodles, 'Pancit Canton', 30.00, 1),
      (v_spot_id, v_section_noodles, 'Cup Noodles', 35.00, 2),
      (v_spot_id, v_section_noodles, 'Buldak Cheese', 100.00, 3),
      (v_spot_id, v_section_noodles, 'Buldak Carbonara', 110.00, 4);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Red Iced Tea (16oz)', NULL, 20.00, 1),
      (v_spot_id, v_section_drinks, 'Red Iced Tea (22oz)', NULL, 30.00, 2),
      (v_spot_id, v_section_drinks, 'Pineapple Juice (16oz)', NULL, 25.00, 3),
      (v_spot_id, v_section_drinks, 'Pineapple Juice (22oz)', NULL, 35.00, 4);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- CESILYA KITCHENETTE X BARRIO ALIMENTOS
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_silog UUID;
  v_section_meals UUID;
  v_section_twists UUID;
  v_section_coffee UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Cesilya Kitchenette x Barrio Alimentos' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Silog Meals', 1) RETURNING id INTO v_section_silog;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 2) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Golden Twists', 3) RETURNING id INTO v_section_twists;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Coffee & Drinks', 4) RETURNING id INTO v_section_coffee;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_silog, 'Siomai Rice', 40.00, 1),
      (v_spot_id, v_section_silog, 'Longsilog', 50.00, 2),
      (v_spot_id, v_section_silog, 'Hotsilog', 50.00, 3),
      (v_spot_id, v_section_silog, 'Hamsilog', 50.00, 4),
      (v_spot_id, v_section_silog, 'Burger Steak', 50.00, 5),
      (v_spot_id, v_section_silog, 'Longgadog', 50.00, 6);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Pork Binagoongan with Rice', 85.00, 1),
      (v_spot_id, v_section_meals, 'Pork Menudo with Rice', 85.00, 2),
      (v_spot_id, v_section_meals, 'Chicken Adobo with Rice', 75.00, 3),
      (v_spot_id, v_section_meals, 'Sinigang na Manok with Rice', 75.00, 4),
      (v_spot_id, v_section_meals, 'Fried Chicken with Rice', 75.00, 5),
      (v_spot_id, v_section_meals, 'Fried Tilapya with Rice', 65.00, 6),
      (v_spot_id, v_section_meals, 'Tortang Talong with Rice', 55.00, 7);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_twists, 'Golden Twist - Sesame', 55.00, 1, false),
      (v_spot_id, v_section_twists, 'Golden Twist - Cinnamon', 65.00, 2, false),
      (v_spot_id, v_section_twists, 'Golden Twist - Nutella', 70.00, 3, true),
      (v_spot_id, v_section_twists, 'Golden Twist - Biscoff', 85.00, 4, false),
      (v_spot_id, v_section_twists, 'Golden Twist - Matcha', 65.00, 5, false),
      (v_spot_id, v_section_twists, 'Golden Twist - Creamy Spinach', 95.00, 6, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_coffee, 'Coffee (Cebu/Meztizo/Kalinga/Agta/Takip Silim)', '60-114 PHP', 60.00, 1),
      (v_spot_id, v_section_coffee, 'Milk Based (Tagalog/Bukang Liwayway/Laguna/Baguio)', '60-99 PHP', 60.00, 2);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- SHOW MAI LUV
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_siomai UUID;
  v_section_meals UUID;
  v_section_premium UUID;
  v_section_noodles UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Show Mai Luv' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Siomai Rice', 1) RETURNING id INTO v_section_siomai;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 2) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Premium Meals', 3) RETURNING id INTO v_section_premium;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Noodles', 4) RETURNING id INTO v_section_noodles;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 5) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_siomai, 'Steamed Siomai with Rice', 40.00, 1),
      (v_spot_id, v_section_siomai, 'Fried Siomai with Rice', 45.00, 2),
      (v_spot_id, v_section_siomai, 'Fried Sharksfin Siomai with Rice', 50.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Chicken/Pork Hotdog with Rice', '40-57 PHP', 40.00, 1),
      (v_spot_id, v_section_meals, 'Skinless Longganisa with Rice', '54-56 PHP', 54.00, 2),
      (v_spot_id, v_section_meals, 'Embutido with Rice', '48-50 PHP', 48.00, 3),
      (v_spot_id, v_section_meals, 'Shanghai with Rice', '43-51 PHP', 43.00, 4),
      (v_spot_id, v_section_meals, 'Longgadog with Rice', '50-55 PHP', 50.00, 5),
      (v_spot_id, v_section_meals, 'Ulam Burger with Rice', '50-55 PHP', 50.00, 6),
      (v_spot_id, v_section_meals, 'Ham/Luncheon Meat with Rice', '45-54 PHP', 45.00, 7);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_premium, 'Lechon Kawali with Rice', 85.00, 1),
      (v_spot_id, v_section_premium, 'Pork Steak with Rice', 85.00, 2),
      (v_spot_id, v_section_premium, 'Chicken Curry with Rice', 75.00, 3),
      (v_spot_id, v_section_premium, 'Tofu Sisig with Rice', 55.00, 4);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_noodles, 'Yakisoba/Pancit Canton/Mi Goreng', '42-53 PHP', 42.00, 1);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Nestea Pitcher', NULL, 50.00, 1),
      (v_spot_id, v_section_drinks, 'Coffee/Milo', '15-30 PHP', 15.00, 2);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- MIG'S BREADHOUSE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_bread UUID;
  v_section_meals UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Mig''s Breadhouse' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Bread & Pastries', 1) RETURNING id INTO v_section_bread;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Meals & Sandwiches', 2) RETURNING id INTO v_section_meals;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_bread, 'Choconada/Ube/Ham and Cheese', 8.00, 1),
      (v_spot_id, v_section_bread, 'Mojacko/Pan de Coco/Melted Cheese/Crinkles/Pudding', 10.00, 2),
      (v_spot_id, v_section_bread, 'Hopia/Cinnamon', 12.00, 3),
      (v_spot_id, v_section_bread, 'Empanadas/Taiyaki/Banana Bread', 15.00, 4),
      (v_spot_id, v_section_bread, 'Choco Muffins/Ensaymada', 20.00, 5),
      (v_spot_id, v_section_bread, 'Red Velvet', 10.00, 6);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Baked Mac', 50.00, 1),
      (v_spot_id, v_section_meals, 'Palabok', 40.00, 2),
      (v_spot_id, v_section_meals, 'Breaded Ham and Cheese/Egg', 35.00, 3),
      (v_spot_id, v_section_meals, 'Chicken Croquettes Sandwich', 40.00, 4),
      (v_spot_id, v_section_meals, 'Sisig with Rice', 40.00, 5);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4GD FOOD HOUSE FLYING SAUCER
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_saucer UUID;
  v_section_meals UUID;
  v_section_korean UUID;
  v_section_siomai UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = '4GD Food House Flying Saucer' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Flying Saucer', 1) RETURNING id INTO v_section_saucer;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 2) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Korean Style', 3) RETURNING id INTO v_section_korean;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Siomai & Snacks', 4) RETURNING id INTO v_section_siomai;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_saucer, 'Flying Saucer', 'Shawarma, Pizza, Tuna, Egg & Cheese, Ham & Egg, Hotdog & Cheese', 25.00, 1, true);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Hungarian Sausage with Egg Rice', 55.00, 1),
      (v_spot_id, v_section_meals, 'Spam Egg Rice', 55.00, 2),
      (v_spot_id, v_section_meals, 'Chicken Onion Ring Rice', 55.00, 3),
      (v_spot_id, v_section_meals, 'Rice Toppings', 65.00, 4),
      (v_spot_id, v_section_meals, 'Siomai Rice', 45.00, 5);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_korean, 'Kimchi Rice Egg with Seaweeds', 65.00, 1),
      (v_spot_id, v_section_korean, 'Kimbap with Kimchi', 100.00, 2),
      (v_spot_id, v_section_korean, 'Musubi', 50.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_siomai, 'Fish Cake', NULL, 30.00, 1),
      (v_spot_id, v_section_siomai, 'Rice Cake', NULL, 25.00, 2),
      (v_spot_id, v_section_siomai, 'Pork Siomai (3 pcs)', NULL, 15.00, 3),
      (v_spot_id, v_section_siomai, 'Pork Siomai (5 pcs)', NULL, 20.00, 4);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- DEAN'S VARIETY STORE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_meals UUID;
  v_section_sandwiches UUID;
  v_section_noodles UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Dean''s Variety Store' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Hot Meals', 1) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sandwiches', 2) RETURNING id INTO v_section_sandwiches;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Noodles', 3) RETURNING id INTO v_section_noodles;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks & Desserts', 4) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Sopas/Champorado', 43.00, 1),
      (v_spot_id, v_section_meals, 'Spaghetti/Carbonara', 50.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_sandwiches, 'Sandwiches', 'Egg, Bacon, Burger, Ham, Hotdog, Tuna', 30.00, 1),
      (v_spot_id, v_section_sandwiches, 'Turon', NULL, 20.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_noodles, 'Cup Noodles/Mami', 30.00, 1),
      (v_spot_id, v_section_noodles, 'Pancit Canton/Yakisoba', 35.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Drinks (Zesto, Chuckie, Coffee, Milk, Energen)', '16-30 PHP', 16.00, 1),
      (v_spot_id, v_section_drinks, 'Dan Eric''s Ice Cream (Medium)', NULL, 21.00, 2),
      (v_spot_id, v_section_drinks, 'Dan Eric''s Ice Cream (Big)', NULL, 28.00, 3);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- POTATO CORNER
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_fries UUID;
  v_section_chicken UUID;
  v_section_combos UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Potato Corner' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Flavored Fries', 1) RETURNING id INTO v_section_fries;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Chicken Pops', 2) RETURNING id INTO v_section_chicken;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Combos', 3) RETURNING id INTO v_section_combos;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_fries, 'Fries (Regular)', 41.00, 1, false),
      (v_spot_id, v_section_fries, 'Fries (Large)', 67.00, 2, true),
      (v_spot_id, v_section_fries, 'Fries (Jumbo)', 97.00, 3, false),
      (v_spot_id, v_section_fries, 'Fries (Mega)', 127.00, 4, false),
      (v_spot_id, v_section_fries, 'Fries (Giga)', 198.00, 5, false),
      (v_spot_id, v_section_fries, 'Fries (Tera)', 228.00, 6, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_chicken, 'Crunchy Chicken Pops (Solo)', 75.00, 1),
      (v_spot_id, v_section_chicken, 'Crunchy Chicken Pops (Large)', 99.00, 2),
      (v_spot_id, v_section_chicken, 'Crunchy Chicken Pops with Rice', 130.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_combos, 'Mega Mix Combos', 'Pops + Fries/Loopys', 149.00, 1);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- KIAMPONG BOWL
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_bowls UUID;
  v_section_ramen UUID;
  v_section_sides UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Kiampong Bowl' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Famous Bowls', 1) RETURNING id INTO v_section_bowls;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Ramen', 2) RETURNING id INTO v_section_ramen;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sides & Drinks', 3) RETURNING id INTO v_section_sides;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_bowls, 'Famous Bowls', 'Siomai/Sharksfin/Gyoza with Kiampong Rice', 55.00, 1, true),
      (v_spot_id, v_section_bowls, 'Pork Tonkatzu with Kiampong Rice', NULL, 65.00, 2, false),
      (v_spot_id, v_section_bowls, 'Hungarian Sausage with Kiampong Rice', NULL, 65.00, 3, false),
      (v_spot_id, v_section_bowls, 'Luncheon Meat with Kiampong Rice', NULL, 65.00, 4, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_ramen, 'Creamy Shifudo Ramen', 50.00, 1),
      (v_spot_id, v_section_ramen, 'Spicy Chizu Men', 50.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_sides, 'Dimsums', 'Siomai, Gyoza, Sharksfin', 30.00, 1),
      (v_spot_id, v_section_sides, 'Black Gulaman/Red Tea', NULL, 20.00, 2);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- BOSS KAPE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_hot UUID;
  v_section_iced UUID;
  v_section_frappe UUID;
  v_section_cheesecake UUID;
  v_section_food UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Boss Kape' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Hot Coffee', 1) RETURNING id INTO v_section_hot;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Iced Coffee', 2) RETURNING id INTO v_section_iced;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Frappe', 3) RETURNING id INTO v_section_frappe;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Cheesecake Series', 4) RETURNING id INTO v_section_cheesecake;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Food', 5) RETURNING id INTO v_section_food;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_hot, 'Hot Coffee (8 oz)', 'Americano, Latte, Spanish, Matcha, etc.', 49.00, 1);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_iced, 'Iced Coffee (18oz)', 'Amerikano, Mestiza, Morena, Dulce, Acuzar', 59.00, 1),
      (v_spot_id, v_section_iced, 'Iced Coffee (22oz)', 'Amerikano, Mestiza, Morena, Dulce, Acuzar', 79.00, 2),
      (v_spot_id, v_section_iced, 'Iced Latte/Non-Coffee (18oz)', 'Strawberry, Matcha, Chocolate, Ube', 69.00, 3),
      (v_spot_id, v_section_iced, 'Iced Latte/Non-Coffee (22oz)', 'Strawberry, Matcha, Chocolate, Ube', 89.00, 4),
      (v_spot_id, v_section_iced, 'Sparkling Fruit Drink/Lemon Series', NULL, 59.00, 5);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_frappe, 'Frappe (18oz)', 'Mocha, Coffee Jelly, Choco Chip, Salted Caramel, Oreo', 89.00, 1, true),
      (v_spot_id, v_section_frappe, 'Frappe (22oz)', 'Mocha, Coffee Jelly, Choco Chip, Salted Caramel, Oreo', 109.00, 2, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_cheesecake, 'Cheesecake Series (18oz)', 'Oreo, Strawberry, Blueberry, Matcha, Ube, Mango, Avocado', 99.00, 1),
      (v_spot_id, v_section_cheesecake, 'Cheesecake Series (22oz)', 'Oreo, Strawberry, Blueberry, Matcha, Ube, Mango, Avocado', 109.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_food, 'Special Pasta', 'Sausage & Spinach, Tuna Marinara, Baked Mac, Chicken Alfredo, Carbonara, Pesto', 85.00, 1),
      (v_spot_id, v_section_food, 'Salad (Caesar/Vegetable)', NULL, 85.00, 2),
      (v_spot_id, v_section_food, 'Potato Salad', NULL, 60.00, 3);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- MUNCHIES TAKE OUT EATING PLACE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_meals UUID;
  v_section_extras UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Munchies Take Out Eating Place' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 1) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Extras', 2) RETURNING id INTO v_section_extras;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Corned Beef with Rice', 60.00, 1),
      (v_spot_id, v_section_meals, 'Chicken Pastil with Rice', 60.00, 2),
      (v_spot_id, v_section_meals, 'Tofu with Rice', 60.00, 3),
      (v_spot_id, v_section_meals, 'Chicken Adobo with Rice', 70.00, 4);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_extras, 'Iced Tea/Juices', NULL, 20.00, 1),
      (v_spot_id, v_section_extras, 'Siomai', 'per piece', 11.00, 2);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- FED STORE (NEAR BOSS KAPE)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_burgers UUID;
  v_section_meals UUID;
  v_section_snacks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'FED Store (Near Boss Kape)' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Burgers', 1) RETURNING id INTO v_section_burgers;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 2) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Snacks & Drinks', 3) RETURNING id INTO v_section_snacks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_burgers, 'Hotdog with Cheese', 48.00, 1),
      (v_spot_id, v_section_burgers, 'Cheese Burger', 45.00, 2),
      (v_spot_id, v_section_burgers, 'Classic Egg', 30.00, 3),
      (v_spot_id, v_section_burgers, 'Regular Burger', 35.00, 4);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Shanghai Rice', 55.00, 1),
      (v_spot_id, v_section_meals, 'Siomai Rice', 55.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_snacks, 'Siomai (3 pcs)', NULL, 20.00, 1),
      (v_spot_id, v_section_snacks, 'Cheese Sticks (5 pcs)', NULL, 20.00, 2),
      (v_spot_id, v_section_snacks, 'French Fries (Small)', NULL, 20.00, 3),
      (v_spot_id, v_section_snacks, 'French Fries (Medium)', NULL, 40.00, 4),
      (v_spot_id, v_section_snacks, 'French Fries (Large)', NULL, 70.00, 5),
      (v_spot_id, v_section_snacks, 'Gulaman/Blue Lemonade', NULL, 15.00, 6),
      (v_spot_id, v_section_snacks, 'Chicken Poppers', NULL, 70.00, 7);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- FED STORE (NEAR POTATO CORNER)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_drinks UUID;
  v_section_fries UUID;
  v_section_street UUID;
  v_section_snacks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'FED Store (Near Potato Corner)' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 1) RETURNING id INTO v_section_drinks;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Fries', 2) RETURNING id INTO v_section_fries;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Street Food', 3) RETURNING id INTO v_section_street;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Snacks', 4) RETURNING id INTO v_section_snacks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Drinks', 'Lemon, Red Tea, Four Season', 20.00, 1),
      (v_spot_id, v_section_drinks, 'Mango/Banana Shake', NULL, 45.00, 2),
      (v_spot_id, v_section_drinks, 'Combined Shake', NULL, 60.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_fries, 'Fries (Small)', 20.00, 1),
      (v_spot_id, v_section_fries, 'Fries (Medium)', 35.00, 2),
      (v_spot_id, v_section_fries, 'Fries (Large)', 55.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_street, 'Streetfoods', 'Fish, Kikiam, Squid Ball', 15.00, 1);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_snacks, 'Chicharon', 25.00, 1),
      (v_spot_id, v_section_snacks, 'Liza''s Biscocho', 35.00, 2);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- NOODLE HOUSE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_noodles UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Noodle House' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Noodles', 1) RETURNING id INTO v_section_noodles;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 2) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_noodles, 'Fried Noodles', 45.00, 1),
      (v_spot_id, v_section_noodles, 'Fried Noodles with Pork/Beef Siomai', 55.00, 2),
      (v_spot_id, v_section_noodles, 'Fried Noodles with Beef Teriyaki', 65.00, 3),
      (v_spot_id, v_section_noodles, 'Fried Noodles with Wanton Siomai', 57.00, 4);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Black Gulaman', 18.00, 1);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- NONO'S FOOD STALL
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_meals UUID;
  v_section_rice UUID;
  v_section_snacks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Nono''s Food Stall' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals with Egg', 1) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 2) RETURNING id INTO v_section_rice;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Snacks', 3) RETURNING id INTO v_section_snacks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Bacon with Egg Rice', NULL, 80.00, 1),
      (v_spot_id, v_section_meals, 'Hungarian with Egg Rice', NULL, 80.00, 2),
      (v_spot_id, v_section_meals, 'Spam with Egg Rice', NULL, 80.00, 3),
      (v_spot_id, v_section_meals, 'Hotdog with Egg Rice', NULL, 70.00, 4),
      (v_spot_id, v_section_meals, 'Nuggets with Egg Rice', NULL, 70.00, 5),
      (v_spot_id, v_section_meals, 'Tocino with Egg Rice', NULL, 70.00, 6);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_rice, 'Burger Steak (Single)', NULL, 55.00, 1),
      (v_spot_id, v_section_rice, 'Burger Steak (Double)', NULL, 65.00, 2),
      (v_spot_id, v_section_rice, 'Tapa', NULL, 85.00, 3),
      (v_spot_id, v_section_rice, 'Longganisa', NULL, 80.00, 4),
      (v_spot_id, v_section_rice, 'Siomai Rice', NULL, 45.00, 5),
      (v_spot_id, v_section_rice, 'Dumpling Rice', NULL, 50.00, 6),
      (v_spot_id, v_section_rice, 'Tofu Sisig', NULL, 55.00, 7),
      (v_spot_id, v_section_rice, 'Tonkatsu Rice', NULL, 85.00, 8),
      (v_spot_id, v_section_rice, 'Chao Fan', NULL, 50.00, 9);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_snacks, 'Siomai (4 pcs)', NULL, 30.00, 1),
      (v_spot_id, v_section_snacks, 'Sharksfin (4 pcs)', NULL, 35.00, 2),
      (v_spot_id, v_section_snacks, 'Hotdog on Stick', NULL, 25.00, 3);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- TJ HOTDOG SANDWICH
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_stick UUID;
  v_section_sandwich UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'TJ Hotdog Sandwich' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'On Stick', 1) RETURNING id INTO v_section_stick;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sandwich', 2) RETURNING id INTO v_section_sandwich;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_stick, 'TJ Jumbo (Stick)', 25.00, 1),
      (v_spot_id, v_section_stick, 'TJ Kingsize (Stick)', 35.00, 2),
      (v_spot_id, v_section_stick, 'TJ Giant (Stick)', 45.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_sandwich, 'TJ Jumbo (Sandwich)', 35.00, 1),
      (v_spot_id, v_section_sandwich, 'TJ Kingsize (Sandwich)', 45.00, 2),
      (v_spot_id, v_section_sandwich, 'TJ Giant (Sandwich)', 55.00, 3);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- LEROY'S FOOD STALL
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_coffee UUID;
  v_section_refresh UUID;
  v_section_milk UUID;
  v_section_fries UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Leroy''s Food Stall' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Coffee', 1) RETURNING id INTO v_section_coffee;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Refreshments', 2) RETURNING id INTO v_section_refresh;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Milk-Based & Floats', 3) RETURNING id INTO v_section_milk;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Fries', 4) RETURNING id INTO v_section_fries;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_coffee, 'Iced Americano', 45.00, 1),
      (v_spot_id, v_section_coffee, 'Biscoff Latte', 95.00, 2),
      (v_spot_id, v_section_coffee, 'Caramel Macchiato', 70.00, 3),
      (v_spot_id, v_section_coffee, 'White Choco Mocha', 70.00, 4),
      (v_spot_id, v_section_coffee, 'French Vanilla', 70.00, 5),
      (v_spot_id, v_section_coffee, 'Dirty Matcha', 80.00, 6),
      (v_spot_id, v_section_coffee, 'Matcha Latte', 70.00, 7);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_refresh, 'Refreshments', 'Lychee, Peach, Kiwi, Green Apple, etc.', 45.00, 1),
      (v_spot_id, v_section_refresh, 'Fruity Soda', NULL, 55.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_milk, 'Milky Strawberry', NULL, 60.00, 1),
      (v_spot_id, v_section_milk, 'Milky Blueberry', NULL, 65.00, 2),
      (v_spot_id, v_section_milk, 'Milo Dinosaur', NULL, 60.00, 3),
      (v_spot_id, v_section_milk, 'Coffee/Soda/Chuckie Float', NULL, 75.00, 4);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_fries, 'Flavored Fries (Medium)', 35.00, 1),
      (v_spot_id, v_section_fries, 'Flavored Fries (Large)', 45.00, 2),
      (v_spot_id, v_section_fries, 'Friescream (Medium)', 60.00, 3),
      (v_spot_id, v_section_fries, 'Friescream (Large)', 70.00, 4);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- BIBIMYUMMY BY WOK-N-RUN
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_spot_id UUID;
  v_section_rice UUID;
  v_section_main UUID;
  v_section_street UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Bibimyummy by Wok-n-Run' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Bowls', 1) RETURNING id INTO v_section_rice;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Main Dishes', 2) RETURNING id INTO v_section_main;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'K-Street Foods', 3) RETURNING id INTO v_section_street;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 4) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_rice, 'Kimchi Egg Bokkeumbap', 49.00, 1, false),
      (v_spot_id, v_section_rice, 'Meat Lover Bibimbap (Pork)', 99.00, 2, true),
      (v_spot_id, v_section_rice, 'Meat Lover Bibimbap (Beef)', 129.00, 3, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_main, 'Samgyup On The Go (Pork)', 99.00, 1),
      (v_spot_id, v_section_main, 'Samgyup On The Go (Beef)', 129.00, 2),
      (v_spot_id, v_section_main, 'Chicken Donkaseu', 119.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_street, 'K-Street Foods', 'Mandu, Lobster, Odeng, Scallop, Tteokbokki, Crab Stick, Shrimp, Fish, Tofu, Squid, Sausage, Cheese', 35.00, 1);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'K-Drinks', 'Blueberry, Green Apple, Strawberry', 29.00, 1);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- Continue with remaining stalls...
-- (ARABIYA, WAFFLE TIME, SHAWTIME, JJ'S SIOMAI, etc.)
-- -----------------------------------------------------------------------------

-- ARABIYA
DO $$
DECLARE
  v_spot_id UUID;
  v_section_meals UUID;
  v_section_shawarma UUID;
  v_section_drinks UUID;
  v_section_street UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Arabiya' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 1) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Shawarma & Kebab', 2) RETURNING id INTO v_section_shawarma;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 3) RETURNING id INTO v_section_drinks;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Street Food', 4) RETURNING id INTO v_section_street;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_meals, 'Burger Steak with Rice', 70.00, 1),
      (v_spot_id, v_section_meals, 'Sisig with Rice', 70.00, 2),
      (v_spot_id, v_section_meals, 'Bulalo', 70.00, 3),
      (v_spot_id, v_section_meals, 'Crispy Chicken with Rice', 75.00, 4),
      (v_spot_id, v_section_meals, 'Tapa with Rice', 75.00, 5),
      (v_spot_id, v_section_meals, 'Tonkatsu with Rice', 75.00, 6),
      (v_spot_id, v_section_meals, 'Yangchow and Wanton Dumplings', 85.00, 7),
      (v_spot_id, v_section_meals, 'Jollysilog', 55.00, 8),
      (v_spot_id, v_section_meals, 'Shanghai Rice', 55.00, 9),
      (v_spot_id, v_section_meals, 'Crispy Liempo', 75.00, 10);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_shawarma, 'Chicken Shawarma with Rice', 80.00, 1, true),
      (v_spot_id, v_section_shawarma, 'Beef Shawarma with Rice', 90.00, 2, false),
      (v_spot_id, v_section_shawarma, 'Chicken Kebab Shawarma', 110.00, 3, false),
      (v_spot_id, v_section_shawarma, 'Mix Kebab', 195.00, 4, false),
      (v_spot_id, v_section_shawarma, 'Cheesy Burger', 35.00, 5, false),
      (v_spot_id, v_section_shawarma, 'Shawarma Burger', 45.00, 6, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Milktea (16oz)', 'Okinawa, Matcha, Dark Choco, Taro, Wintermelon, Cookies and Cream, Red Velvet, Black Forest', 45.00, 1),
      (v_spot_id, v_section_drinks, 'Milktea (22oz)', 'Okinawa, Matcha, Dark Choco, Taro, Wintermelon, Cookies and Cream, Red Velvet, Black Forest', 55.00, 2),
      (v_spot_id, v_section_drinks, 'Lemonade', 'Blueberry, Strawberry, Plain', 45.00, 3);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_street, 'Squidballs/Chickenballs/Kikiam', 20.00, 1),
      (v_spot_id, v_section_street, 'Kwek-Kwek', 20.00, 2);
  END IF;
END $$;

-- WAFFLE TIME
DO $$
DECLARE
  v_spot_id UUID;
  v_section_savory UUID;
  v_section_sweet UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Waffle Time' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Savory Waffles', 1) RETURNING id INTO v_section_savory;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Sweet Waffles', 2) RETURNING id INTO v_section_sweet;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_savory, 'German Cheese Franks', 35.00, 1, true),
      (v_spot_id, v_section_savory, 'Ham N'' Cheese', 32.00, 2, false),
      (v_spot_id, v_section_savory, 'American Hotdog', 32.00, 3, false),
      (v_spot_id, v_section_savory, 'Chicken Hotdog', 32.00, 4, false),
      (v_spot_id, v_section_savory, 'Tuna Salad', 32.00, 5, false),
      (v_spot_id, v_section_savory, 'Bacon & Cheese', 35.00, 6, false),
      (v_spot_id, v_section_savory, 'Cheesedog', 35.00, 7, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_sweet, 'Bavarian Cream', 28.00, 1),
      (v_spot_id, v_section_sweet, 'Belgian Chocolate', 30.00, 2),
      (v_spot_id, v_section_sweet, 'Ultimate Ube', 26.00, 3),
      (v_spot_id, v_section_sweet, 'Cream Cheese', 35.00, 4),
      (v_spot_id, v_section_sweet, 'Cheese Delite', 25.00, 5);
  END IF;
END $$;

-- SHAWTIME
DO $$
DECLARE
  v_spot_id UUID;
  v_section_meals UUID;
  v_section_siomai UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Shawtime' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Rice Meals', 1) RETURNING id INTO v_section_meals;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Siomai', 2) RETURNING id INTO v_section_siomai;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_meals, 'Hungarian Rice', 70.00, 1, false),
      (v_spot_id, v_section_meals, 'Shawrice', 65.00, 2, true),
      (v_spot_id, v_section_meals, 'Siomai Rice', 55.00, 3, false),
      (v_spot_id, v_section_meals, 'Sisig Rice', 65.00, 4, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_siomai, 'Beef/Pork Siomai', '3 pieces', 35.00, 1),
      (v_spot_id, v_section_siomai, 'Japanese Siomai', '3 pieces', 40.00, 2);
  END IF;
END $$;

-- JJ'S SIOMAI
DO $$
DECLARE
  v_spot_id UUID;
  v_section_siomai UUID;
  v_section_combos UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'JJ''s Siomai' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Siomai', 1) RETURNING id INTO v_section_siomai;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Combo Meals', 2) RETURNING id INTO v_section_combos;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 3) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_siomai, 'Pork Siomai', '5 pieces', 20.00, 1),
      (v_spot_id, v_section_siomai, 'Beef Siomai', '5 pieces', 23.00, 2),
      (v_spot_id, v_section_siomai, 'Shark''s Fin', '5 pieces', 23.00, 3),
      (v_spot_id, v_section_siomai, 'Japanese Siomai', '3 pieces', 20.00, 4),
      (v_spot_id, v_section_siomai, 'Combo Siomai', '5 pieces', 25.00, 5);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_combos, 'Chicken Pastil with 2 Rice and 3 Siomai', NULL, 60.00, 1),
      (v_spot_id, v_section_combos, 'Chicken Pastil with 1 Rice and 4 Siomai', NULL, 55.00, 2);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Black Gulaman/Lemonade/Pineapple', 10.00, 1);
  END IF;
END $$;

-- BULSU MPC COOP STORE
DO $$
DECLARE
  v_spot_id UUID;
  v_section_samgyup UUID;
  v_section_chicken UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'BulSU MPC Coop Store' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Samgyupsal', 1) RETURNING id INTO v_section_samgyup;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Chicken', 2) RETURNING id INTO v_section_chicken;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_samgyup, 'Samgyupsal Rice (Pork) Small', NULL, 79.00, 1, false),
      (v_spot_id, v_section_samgyup, 'Samgyupsal Rice (Pork) Medium', NULL, 99.00, 2, true),
      (v_spot_id, v_section_samgyup, 'Samgyupsal Rice (Pork) Large', NULL, 159.00, 3, false),
      (v_spot_id, v_section_samgyup, 'Samgyupsal (Pork Only) Small', NULL, 69.00, 4, false),
      (v_spot_id, v_section_samgyup, 'Samgyupsal (Pork Only) Medium', NULL, 89.00, 5, false),
      (v_spot_id, v_section_samgyup, 'Samgyupsal (Pork Only) Large', NULL, 149.00, 6, false),
      (v_spot_id, v_section_samgyup, 'Woosamgyup Rice (Beef) Small', NULL, 99.00, 7, false),
      (v_spot_id, v_section_samgyup, 'Woosamgyup Rice (Beef) Medium', NULL, 118.00, 8, false),
      (v_spot_id, v_section_samgyup, 'Woosamgyup Rice (Beef) Large', NULL, 198.00, 9, false),
      (v_spot_id, v_section_samgyup, 'Woosamgyup (Beef Only) Small', NULL, 88.00, 10, false),
      (v_spot_id, v_section_samgyup, 'Woosamgyup (Beef Only) Medium', NULL, 108.00, 11, false),
      (v_spot_id, v_section_samgyup, 'Woosamgyup (Beef Only) Large', NULL, 188.00, 12, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_chicken, 'Chicken Bulgogi/Spicy Chicken with Rice (Small)', NULL, 88.00, 1),
      (v_spot_id, v_section_chicken, 'Chicken Bulgogi/Spicy Chicken with Rice (Medium)', NULL, 108.00, 2),
      (v_spot_id, v_section_chicken, 'Chicken Bulgogi/Spicy Chicken with Rice (Large)', NULL, 129.00, 3);
  END IF;
END $$;

-- ALONBEE'S CHICKEN WINGS
DO $$
DECLARE
  v_spot_id UUID;
  v_section_chicken UUID;
  v_section_drinks UUID;
BEGIN
  SELECT id INTO v_spot_id FROM dining_spots WHERE name = 'Alonbee''s Chicken Wings' LIMIT 1;
  
  IF v_spot_id IS NOT NULL THEN
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Chicken & Seafood', 1) RETURNING id INTO v_section_chicken;
    INSERT INTO menu_sections (dining_spot_id, name, display_order) VALUES
      (v_spot_id, 'Drinks', 2) RETURNING id INTO v_section_drinks;
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order, is_popular) VALUES
      (v_spot_id, v_section_chicken, 'Chicken Wings with Rice', '4 pieces - Cheese, Garlic Mayo, Garlic Butter, Sweet Spicy, Barbecue', 75.00, 1, true),
      (v_spot_id, v_section_chicken, 'Chicken Tenders with Rice', '3 pieces', 70.00, 2, false),
      (v_spot_id, v_section_chicken, 'Calamares with Rice', '6 pieces', 70.00, 3, false),
      (v_spot_id, v_section_chicken, 'Chicken Sausage with Egg and Rice', NULL, 55.00, 4, false),
      (v_spot_id, v_section_chicken, 'Wonton Fritters with Rice', NULL, 60.00, 5, false);
    
    INSERT INTO menu_items (dining_spot_id, section_id, name, description, price, display_order) VALUES
      (v_spot_id, v_section_drinks, 'Lemonade/Lychee (16 oz)', NULL, 25.00, 1),
      (v_spot_id, v_section_drinks, 'Lemonade/Lychee (22 oz)', NULL, 40.00, 2),
      (v_spot_id, v_section_drinks, 'Lemonade/Lychee with Yakult (16 oz)', NULL, 35.00, 3),
      (v_spot_id, v_section_drinks, 'Lemonade/Lychee with Yakult (22 oz)', NULL, 50.00, 4);
  END IF;
END $$;

-- =============================================================================
-- UPDATE has_menu flags
-- =============================================================================
UPDATE dining_spots 
SET has_menu = true 
WHERE id IN (
  SELECT DISTINCT dining_spot_id FROM menu_items
);

-- =============================================================================
-- VERIFICATION
-- =============================================================================
-- SELECT name, has_menu FROM dining_spots ORDER BY name;
-- SELECT ds.name, COUNT(mi.id) as menu_count FROM dining_spots ds LEFT JOIN menu_items mi ON ds.id = mi.dining_spot_id GROUP BY ds.id, ds.name ORDER BY ds.name;
-- SELECT ds.name, ms.name as section, COUNT(mi.id) FROM dining_spots ds JOIN menu_sections ms ON ds.id = ms.dining_spot_id JOIN menu_items mi ON ms.id = mi.section_id GROUP BY ds.name, ms.name ORDER BY ds.name, ms.display_order;
