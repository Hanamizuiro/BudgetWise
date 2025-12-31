/**
 * Seed Script: Create a test dining spot near Bulacan State University
 * Run with: npx ts-node scripts/seedTestDiningSpot.ts
 * Or use Supabase SQL editor with the generated SQL below
 */

import { supabase } from '../services/supabase';

// Bulacan State University coordinates (Malolos, Bulacan)
const BULSU_LAT = 14.8527;
const BULSU_LNG = 120.8103;

// Generate a random offset for nearby location (within ~500m)
const getRandomOffset = () => (Math.random() - 0.5) * 0.01;

const testDiningSpot = {
    name: "Kusina ni Aling Nena",
    description: "A cozy Filipino eatery serving authentic home-cooked meals near BulSU. Famous for our affordable silog meals, hearty lugaw, and refreshing halo-halo. Perfect hangout spot for students looking for delicious budget-friendly food!",
    address: "123 McArthur Highway, Brgy. Sumapang Matanda, Malolos, Bulacan (Near BulSU Main Gate)",
    longitude: BULSU_LNG + getRandomOffset(),
    latitude: BULSU_LAT + getRandomOffset(),
    price_range: 1, // Budget-friendly
    food_category: "Filipino",
    image_url: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800",
    logo_image: "https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=200",
    phone: "+63 44 123 4567",
    website: null,
    foodpanda_url: null,
    hours: "Mon-Sat: 6:00 AM - 9:00 PM, Sun: 7:00 AM - 8:00 PM",
    average_rating: 4.5,
    total_reviews: 127
};

const menuCategories = [
    {
        name: "Silog Meals",
        description: "Classic Filipino breakfast meals with garlic rice and egg",
        display_order: 1,
        is_active: true
    },
    {
        name: "Rice Meals",
        description: "Hearty rice meals to fill you up",
        display_order: 2,
        is_active: true
    },
    {
        name: "Merienda",
        description: "Perfect snacks for any time of the day",
        display_order: 3,
        is_active: true
    },
    {
        name: "Lugaw & Soup",
        description: "Warm and comforting bowls",
        display_order: 4,
        is_active: true
    },
    {
        name: "Beverages",
        description: "Refreshing drinks to beat the heat",
        display_order: 5,
        is_active: true
    },
    {
        name: "Desserts",
        description: "Sweet treats to end your meal",
        display_order: 6,
        is_active: true
    }
];

const menuItems = [
    // Silog Meals
    {
        category: "Silog Meals",
        name: "Tapsilog",
        description: "Tender beef tapa marinated in special sauce, served with garlic rice and sunny-side up egg",
        price: 85,
        base_price: 85,
        is_available: true,
        is_popular: true,
        allergens: ["soy"],
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 plate (350g)",
        calories: 650,
        protein_g: 32,
        carbs_g: 58,
        fat_g: 28,
        fiber_g: 2,
        sugar_g: 4,
        sodium_mg: 980,
        saturated_fat_g: 8,
        cholesterol_mg: 245,
        serving_size_g: 350,
        nutrition_source: "manual",
        display_order: 1,
        has_variants: false
    },
    {
        category: "Silog Meals",
        name: "Longsilog",
        description: "Sweet Filipino longganisa sausage with garlic rice and egg",
        price: 75,
        base_price: 75,
        is_available: true,
        is_popular: true,
        allergens: null,
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 plate (320g)",
        calories: 580,
        protein_g: 24,
        carbs_g: 52,
        fat_g: 26,
        fiber_g: 1,
        sugar_g: 8,
        sodium_mg: 890,
        saturated_fat_g: 10,
        cholesterol_mg: 220,
        serving_size_g: 320,
        nutrition_source: "manual",
        display_order: 2,
        has_variants: false
    },
    {
        category: "Silog Meals",
        name: "Tocilog",
        description: "Sweet cured pork tocino with garlic rice and egg",
        price: 70,
        base_price: 70,
        is_available: true,
        is_popular: true,
        allergens: null,
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 plate (310g)",
        calories: 620,
        protein_g: 22,
        carbs_g: 54,
        fat_g: 30,
        fiber_g: 1,
        sugar_g: 12,
        sodium_mg: 750,
        saturated_fat_g: 12,
        cholesterol_mg: 195,
        serving_size_g: 310,
        nutrition_source: "manual",
        display_order: 3,
        has_variants: false
    },
    {
        category: "Silog Meals",
        name: "Bangsilog",
        description: "Crispy fried milkfish (bangus) with garlic rice and egg",
        price: 90,
        base_price: 90,
        is_available: true,
        is_popular: false,
        allergens: ["fish"],
        dietary_tags: ["pescatarian"],
        spice_level: 0,
        serving_size: "1 plate (330g)",
        calories: 520,
        protein_g: 35,
        carbs_g: 48,
        fat_g: 18,
        fiber_g: 1,
        sugar_g: 2,
        sodium_mg: 680,
        saturated_fat_g: 4,
        cholesterol_mg: 180,
        serving_size_g: 330,
        nutrition_source: "manual",
        display_order: 4,
        has_variants: false
    },
    {
        category: "Silog Meals",
        name: "Cornsilog",
        description: "Crispy corned beef hash with garlic rice and egg",
        price: 65,
        base_price: 65,
        is_available: true,
        is_popular: false,
        allergens: null,
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 plate (300g)",
        calories: 590,
        protein_g: 20,
        carbs_g: 50,
        fat_g: 32,
        fiber_g: 2,
        sugar_g: 3,
        sodium_mg: 1100,
        saturated_fat_g: 14,
        cholesterol_mg: 210,
        serving_size_g: 300,
        nutrition_source: "manual",
        display_order: 5,
        has_variants: false
    },
    {
        category: "Silog Meals",
        name: "Spamsilog",
        description: "Grilled spam slices with garlic rice and egg",
        price: 95,
        base_price: 95,
        is_available: true,
        is_popular: false,
        allergens: null,
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 plate (310g)",
        calories: 640,
        protein_g: 18,
        carbs_g: 52,
        fat_g: 38,
        fiber_g: 1,
        sugar_g: 4,
        sodium_mg: 1350,
        saturated_fat_g: 14,
        cholesterol_mg: 225,
        serving_size_g: 310,
        nutrition_source: "manual",
        display_order: 6,
        has_variants: false
    },

    // Rice Meals
    {
        category: "Rice Meals",
        name: "Adobo Rice Bowl",
        description: "Classic chicken and pork adobo simmered in soy sauce and vinegar, served over steamed rice",
        price: 75,
        base_price: 75,
        is_available: true,
        is_popular: true,
        allergens: ["soy"],
        dietary_tags: null,
        spice_level: 1,
        serving_size: "1 bowl (400g)",
        calories: 580,
        protein_g: 28,
        carbs_g: 62,
        fat_g: 22,
        fiber_g: 2,
        sugar_g: 5,
        sodium_mg: 1200,
        saturated_fat_g: 6,
        cholesterol_mg: 95,
        serving_size_g: 400,
        nutrition_source: "manual",
        display_order: 1,
        has_variants: false
    },
    {
        category: "Rice Meals",
        name: "Sinigang na Baboy Rice",
        description: "Sour pork soup with vegetables served with steamed rice",
        price: 85,
        base_price: 85,
        is_available: true,
        is_popular: true,
        allergens: null,
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 meal (450g)",
        calories: 520,
        protein_g: 26,
        carbs_g: 58,
        fat_g: 18,
        fiber_g: 4,
        sugar_g: 6,
        sodium_mg: 890,
        saturated_fat_g: 5,
        cholesterol_mg: 75,
        serving_size_g: 450,
        nutrition_source: "manual",
        display_order: 2,
        has_variants: false
    },
    {
        category: "Rice Meals",
        name: "Kare-Kare",
        description: "Traditional oxtail stew in rich peanut sauce with vegetables, served with bagoong",
        price: 120,
        base_price: 120,
        is_available: true,
        is_popular: false,
        allergens: ["peanuts"],
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 meal (480g)",
        calories: 720,
        protein_g: 35,
        carbs_g: 55,
        fat_g: 38,
        fiber_g: 5,
        sugar_g: 8,
        sodium_mg: 1050,
        saturated_fat_g: 12,
        cholesterol_mg: 110,
        serving_size_g: 480,
        nutrition_source: "manual",
        display_order: 3,
        has_variants: false
    },
    {
        category: "Rice Meals",
        name: "Bicol Express Rice",
        description: "Spicy pork belly in coconut milk with chili, served with rice",
        price: 90,
        base_price: 90,
        is_available: true,
        is_popular: false,
        allergens: null,
        dietary_tags: null,
        spice_level: 4,
        serving_size: "1 meal (380g)",
        calories: 680,
        protein_g: 24,
        carbs_g: 52,
        fat_g: 40,
        fiber_g: 2,
        sugar_g: 4,
        sodium_mg: 920,
        saturated_fat_g: 22,
        cholesterol_mg: 85,
        serving_size_g: 380,
        nutrition_source: "manual",
        display_order: 4,
        has_variants: false
    },
    {
        category: "Rice Meals",
        name: "Lechon Kawali Rice",
        description: "Crispy deep-fried pork belly served with lechon sauce and rice",
        price: 95,
        base_price: 95,
        is_available: true,
        is_popular: true,
        allergens: null,
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 meal (370g)",
        calories: 750,
        protein_g: 28,
        carbs_g: 48,
        fat_g: 48,
        fiber_g: 1,
        sugar_g: 5,
        sodium_mg: 850,
        saturated_fat_g: 18,
        cholesterol_mg: 120,
        serving_size_g: 370,
        nutrition_source: "manual",
        display_order: 5,
        has_variants: false
    },

    // Merienda
    {
        category: "Merienda",
        name: "Lumpiang Shanghai",
        description: "Crispy fried spring rolls filled with seasoned ground pork (6 pcs)",
        price: 45,
        base_price: 45,
        is_available: true,
        is_popular: true,
        allergens: ["wheat", "soy"],
        dietary_tags: null,
        spice_level: 0,
        serving_size: "6 pieces (150g)",
        calories: 320,
        protein_g: 12,
        carbs_g: 28,
        fat_g: 18,
        fiber_g: 1,
        sugar_g: 2,
        sodium_mg: 520,
        saturated_fat_g: 5,
        cholesterol_mg: 45,
        serving_size_g: 150,
        nutrition_source: "manual",
        display_order: 1,
        has_variants: false
    },
    {
        category: "Merienda",
        name: "Tokwa't Baboy",
        description: "Crispy fried tofu and pork ears in spiced vinegar dip",
        price: 55,
        base_price: 55,
        is_available: true,
        is_popular: false,
        allergens: ["soy"],
        dietary_tags: null,
        spice_level: 2,
        serving_size: "1 plate (180g)",
        calories: 280,
        protein_g: 18,
        carbs_g: 12,
        fat_g: 18,
        fiber_g: 2,
        sugar_g: 3,
        sodium_mg: 680,
        saturated_fat_g: 5,
        cholesterol_mg: 55,
        serving_size_g: 180,
        nutrition_source: "manual",
        display_order: 2,
        has_variants: false
    },
    {
        category: "Merienda",
        name: "Kwek-Kwek",
        description: "Deep-fried battered quail eggs with sweet and spicy sauce (8 pcs)",
        price: 25,
        base_price: 25,
        is_available: true,
        is_popular: true,
        allergens: ["eggs", "wheat"],
        dietary_tags: ["vegetarian"],
        spice_level: 2,
        serving_size: "8 pieces (120g)",
        calories: 220,
        protein_g: 10,
        carbs_g: 18,
        fat_g: 12,
        fiber_g: 0,
        sugar_g: 4,
        sodium_mg: 380,
        saturated_fat_g: 3,
        cholesterol_mg: 280,
        serving_size_g: 120,
        nutrition_source: "manual",
        display_order: 3,
        has_variants: false
    },
    {
        category: "Merienda",
        name: "Turon",
        description: "Caramelized banana spring roll with jackfruit (2 pcs)",
        price: 20,
        base_price: 20,
        is_available: true,
        is_popular: true,
        allergens: ["wheat"],
        dietary_tags: ["vegetarian", "vegan"],
        spice_level: 0,
        serving_size: "2 pieces (100g)",
        calories: 240,
        protein_g: 2,
        carbs_g: 42,
        fat_g: 8,
        fiber_g: 2,
        sugar_g: 24,
        sodium_mg: 85,
        saturated_fat_g: 2,
        cholesterol_mg: 0,
        serving_size_g: 100,
        nutrition_source: "manual",
        display_order: 4,
        has_variants: false
    },
    {
        category: "Merienda",
        name: "Puto",
        description: "Soft steamed rice cakes (4 pcs)",
        price: 20,
        base_price: 20,
        is_available: true,
        is_popular: false,
        allergens: ["eggs"],
        dietary_tags: ["vegetarian"],
        spice_level: 0,
        serving_size: "4 pieces (80g)",
        calories: 180,
        protein_g: 4,
        carbs_g: 36,
        fat_g: 2,
        fiber_g: 0,
        sugar_g: 12,
        sodium_mg: 120,
        saturated_fat_g: 1,
        cholesterol_mg: 25,
        serving_size_g: 80,
        nutrition_source: "manual",
        display_order: 5,
        has_variants: false
    },
    {
        category: "Merienda",
        name: "Pancit Canton",
        description: "Stir-fried egg noodles with vegetables, meat, and savory sauce",
        price: 55,
        base_price: 55,
        is_available: true,
        is_popular: true,
        allergens: ["wheat", "soy", "eggs"],
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 plate (280g)",
        calories: 420,
        protein_g: 15,
        carbs_g: 52,
        fat_g: 16,
        fiber_g: 3,
        sugar_g: 6,
        sodium_mg: 980,
        saturated_fat_g: 4,
        cholesterol_mg: 65,
        serving_size_g: 280,
        nutrition_source: "manual",
        display_order: 6,
        has_variants: false
    },

    // Lugaw & Soup
    {
        category: "Lugaw & Soup",
        name: "Lugaw Special",
        description: "Comforting rice porridge topped with tokwa, egg, chicken, and crispy garlic",
        price: 45,
        base_price: 45,
        is_available: true,
        is_popular: true,
        allergens: ["soy", "eggs"],
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 bowl (350g)",
        calories: 320,
        protein_g: 18,
        carbs_g: 42,
        fat_g: 8,
        fiber_g: 1,
        sugar_g: 2,
        sodium_mg: 720,
        saturated_fat_g: 2,
        cholesterol_mg: 145,
        serving_size_g: 350,
        nutrition_source: "manual",
        display_order: 1,
        has_variants: false
    },
    {
        category: "Lugaw & Soup",
        name: "Plain Lugaw",
        description: "Simple rice porridge with ginger and green onions",
        price: 25,
        base_price: 25,
        is_available: true,
        is_popular: false,
        allergens: null,
        dietary_tags: ["vegetarian", "vegan", "gluten-free"],
        spice_level: 0,
        serving_size: "1 bowl (300g)",
        calories: 180,
        protein_g: 4,
        carbs_g: 38,
        fat_g: 1,
        fiber_g: 1,
        sugar_g: 0,
        sodium_mg: 380,
        saturated_fat_g: 0,
        cholesterol_mg: 0,
        serving_size_g: 300,
        nutrition_source: "manual",
        display_order: 2,
        has_variants: false
    },
    {
        category: "Lugaw & Soup",
        name: "Arroz Caldo",
        description: "Chicken rice porridge with ginger, safflower, and boiled egg",
        price: 55,
        base_price: 55,
        is_available: true,
        is_popular: true,
        allergens: ["eggs"],
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 bowl (380g)",
        calories: 380,
        protein_g: 22,
        carbs_g: 45,
        fat_g: 12,
        fiber_g: 1,
        sugar_g: 2,
        sodium_mg: 850,
        saturated_fat_g: 3,
        cholesterol_mg: 165,
        serving_size_g: 380,
        nutrition_source: "manual",
        display_order: 3,
        has_variants: false
    },
    {
        category: "Lugaw & Soup",
        name: "Bulalo Soup",
        description: "Rich beef shank and bone marrow soup with corn and vegetables",
        price: 150,
        base_price: 150,
        is_available: true,
        is_popular: false,
        allergens: null,
        dietary_tags: ["gluten-free"],
        spice_level: 0,
        serving_size: "1 bowl (450g)",
        calories: 480,
        protein_g: 32,
        carbs_g: 18,
        fat_g: 32,
        fiber_g: 3,
        sugar_g: 5,
        sodium_mg: 920,
        saturated_fat_g: 14,
        cholesterol_mg: 95,
        serving_size_g: 450,
        nutrition_source: "manual",
        display_order: 4,
        has_variants: false
    },
    {
        category: "Lugaw & Soup",
        name: "Mami Bola-Bola",
        description: "Egg noodle soup with pork meatballs and vegetables",
        price: 50,
        base_price: 50,
        is_available: true,
        is_popular: false,
        allergens: ["wheat", "eggs"],
        dietary_tags: null,
        spice_level: 0,
        serving_size: "1 bowl (400g)",
        calories: 350,
        protein_g: 18,
        carbs_g: 38,
        fat_g: 14,
        fiber_g: 2,
        sugar_g: 3,
        sodium_mg: 1100,
        saturated_fat_g: 5,
        cholesterol_mg: 75,
        serving_size_g: 400,
        nutrition_source: "manual",
        display_order: 5,
        has_variants: false
    },

    // Beverages
    {
        category: "Beverages",
        name: "Sago't Gulaman",
        description: "Sweet brown sugar drink with tapioca pearls and grass jelly",
        price: 25,
        base_price: 20,
        is_available: true,
        is_popular: true,
        allergens: null,
        dietary_tags: ["vegetarian", "vegan"],
        spice_level: 0,
        serving_size: "16oz (480ml)",
        calories: 180,
        protein_g: 0,
        carbs_g: 45,
        fat_g: 0,
        fiber_g: 1,
        sugar_g: 38,
        sodium_mg: 15,
        saturated_fat_g: 0,
        cholesterol_mg: 0,
        serving_size_g: 480,
        nutrition_source: "manual",
        display_order: 1,
        has_variants: true
    },
    {
        category: "Beverages",
        name: "Calamansi Juice",
        description: "Fresh squeezed Philippine lime juice, sweetened to taste",
        price: 20,
        base_price: 15,
        is_available: true,
        is_popular: false,
        allergens: null,
        dietary_tags: ["vegetarian", "vegan", "gluten-free"],
        spice_level: 0,
        serving_size: "12oz (350ml)",
        calories: 80,
        protein_g: 0,
        carbs_g: 20,
        fat_g: 0,
        fiber_g: 0,
        sugar_g: 18,
        sodium_mg: 5,
        saturated_fat_g: 0,
        cholesterol_mg: 0,
        serving_size_g: 350,
        nutrition_source: "manual",
        display_order: 2,
        has_variants: true
    },
    {
        category: "Beverages",
        name: "Buko Juice",
        description: "Fresh young coconut water served in a coconut shell",
        price: 35,
        base_price: 35,
        is_available: true,
        is_popular: true,
        allergens: null,
        dietary_tags: ["vegetarian", "vegan", "gluten-free"],
        spice_level: 0,
        serving_size: "1 buko (400ml)",
        calories: 95,
        protein_g: 2,
        carbs_g: 22,
        fat_g: 0,
        fiber_g: 3,
        sugar_g: 12,
        sodium_mg: 250,
        saturated_fat_g: 0,
        cholesterol_mg: 0,
        serving_size_g: 400,
        nutrition_source: "manual",
        display_order: 3,
        has_variants: false
    },
    {
        category: "Beverages",
        name: "Iced Coffee",
        description: "Strong brewed coffee over ice with condensed milk",
        price: 30,
        base_price: 25,
        is_available: true,
        is_popular: true,
        allergens: ["milk"],
        dietary_tags: ["vegetarian"],
        spice_level: 0,
        serving_size: "16oz (480ml)",
        calories: 150,
        protein_g: 3,
        carbs_g: 28,
        fat_g: 3,
        fiber_g: 0,
        sugar_g: 26,
        sodium_mg: 45,
        saturated_fat_g: 2,
        cholesterol_mg: 10,
        serving_size_g: 480,
        nutrition_source: "manual",
        display_order: 4,
        has_variants: true
    },
    {
        category: "Beverages",
        name: "Melon Juice",
        description: "Sweet cantaloupe melon juice blended with milk",
        price: 30,
        base_price: 25,
        is_available: true,
        is_popular: false,
        allergens: ["milk"],
        dietary_tags: ["vegetarian"],
        spice_level: 0,
        serving_size: "16oz (480ml)",
        calories: 140,
        protein_g: 4,
        carbs_g: 28,
        fat_g: 2,
        fiber_g: 1,
        sugar_g: 24,
        sodium_mg: 65,
        saturated_fat_g: 1,
        cholesterol_mg: 8,
        serving_size_g: 480,
        nutrition_source: "manual",
        display_order: 5,
        has_variants: true
    },
    {
        category: "Beverages",
        name: "Bottled Water",
        description: "500ml purified drinking water",
        price: 15,
        base_price: 15,
        is_available: true,
        is_popular: false,
        allergens: null,
        dietary_tags: ["vegetarian", "vegan", "gluten-free"],
        spice_level: 0,
        serving_size: "500ml",
        calories: 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
        fiber_g: 0,
        sugar_g: 0,
        sodium_mg: 0,
        saturated_fat_g: 0,
        cholesterol_mg: 0,
        serving_size_g: 500,
        nutrition_source: "manual",
        display_order: 6,
        has_variants: false
    },

    // Desserts
    {
        category: "Desserts",
        name: "Halo-Halo Special",
        description: "Classic shaved ice dessert with beans, jellies, fruits, ube ice cream, and leche flan",
        price: 65,
        base_price: 45,
        is_available: true,
        is_popular: true,
        allergens: ["milk", "eggs"],
        dietary_tags: ["vegetarian"],
        spice_level: 0,
        serving_size: "1 tall glass (350g)",
        calories: 420,
        protein_g: 8,
        carbs_g: 82,
        fat_g: 8,
        fiber_g: 4,
        sugar_g: 58,
        sodium_mg: 180,
        saturated_fat_g: 4,
        cholesterol_mg: 85,
        serving_size_g: 350,
        nutrition_source: "manual",
        display_order: 1,
        has_variants: true
    },
    {
        category: "Desserts",
        name: "Leche Flan",
        description: "Creamy caramel custard made with egg yolks and condensed milk",
        price: 35,
        base_price: 35,
        is_available: true,
        is_popular: true,
        allergens: ["milk", "eggs"],
        dietary_tags: ["vegetarian", "gluten-free"],
        spice_level: 0,
        serving_size: "1 slice (80g)",
        calories: 280,
        protein_g: 6,
        carbs_g: 38,
        fat_g: 12,
        fiber_g: 0,
        sugar_g: 34,
        sodium_mg: 95,
        saturated_fat_g: 6,
        cholesterol_mg: 185,
        serving_size_g: 80,
        nutrition_source: "manual",
        display_order: 2,
        has_variants: false
    },
    {
        category: "Desserts",
        name: "Mais con Yelo",
        description: "Shaved ice with sweet corn kernels and evaporated milk",
        price: 40,
        base_price: 40,
        is_available: true,
        is_popular: false,
        allergens: ["milk"],
        dietary_tags: ["vegetarian", "gluten-free"],
        spice_level: 0,
        serving_size: "1 glass (280g)",
        calories: 220,
        protein_g: 5,
        carbs_g: 42,
        fat_g: 4,
        fiber_g: 2,
        sugar_g: 28,
        sodium_mg: 85,
        saturated_fat_g: 2,
        cholesterol_mg: 15,
        serving_size_g: 280,
        nutrition_source: "manual",
        display_order: 3,
        has_variants: false
    },
    {
        category: "Desserts",
        name: "Buko Pandan",
        description: "Coconut and pandan-flavored gelatin in sweet cream",
        price: 45,
        base_price: 45,
        is_available: true,
        is_popular: false,
        allergens: ["milk"],
        dietary_tags: ["vegetarian"],
        spice_level: 0,
        serving_size: "1 cup (200g)",
        calories: 280,
        protein_g: 4,
        carbs_g: 45,
        fat_g: 10,
        fiber_g: 2,
        sugar_g: 32,
        sodium_mg: 75,
        saturated_fat_g: 8,
        cholesterol_mg: 20,
        serving_size_g: 200,
        nutrition_source: "manual",
        display_order: 4,
        has_variants: false
    },
    {
        category: "Desserts",
        name: "Ube Halaya",
        description: "Purple yam jam, rich and creamy (homemade)",
        price: 30,
        base_price: 30,
        is_available: true,
        is_popular: false,
        allergens: ["milk"],
        dietary_tags: ["vegetarian", "gluten-free"],
        spice_level: 0,
        serving_size: "1 serving (100g)",
        calories: 180,
        protein_g: 2,
        carbs_g: 35,
        fat_g: 4,
        fiber_g: 2,
        sugar_g: 22,
        sodium_mg: 45,
        saturated_fat_g: 2,
        cholesterol_mg: 10,
        serving_size_g: 100,
        nutrition_source: "manual",
        display_order: 5,
        has_variants: false
    }
];

// Variants for items with has_variants: true
const menuVariants = [
    // Sago't Gulaman variants
    { itemName: "Sago't Gulaman", variants: [
        { name: "Regular", price: 20, size_value: "12oz", is_default: true, sort_order: 1 },
        { name: "Large", price: 25, size_value: "16oz", is_default: false, sort_order: 2 },
        { name: "Extra Large", price: 35, size_value: "22oz", is_default: false, sort_order: 3 }
    ]},
    // Calamansi Juice variants
    { itemName: "Calamansi Juice", variants: [
        { name: "Regular", price: 15, size_value: "12oz", is_default: true, sort_order: 1 },
        { name: "Large", price: 20, size_value: "16oz", is_default: false, sort_order: 2 }
    ]},
    // Iced Coffee variants
    { itemName: "Iced Coffee", variants: [
        { name: "Regular", price: 25, size_value: "12oz", is_default: true, sort_order: 1 },
        { name: "Large", price: 30, size_value: "16oz", is_default: false, sort_order: 2 }
    ]},
    // Melon Juice variants
    { itemName: "Melon Juice", variants: [
        { name: "Regular", price: 25, size_value: "12oz", is_default: true, sort_order: 1 },
        { name: "Large", price: 30, size_value: "16oz", is_default: false, sort_order: 2 }
    ]},
    // Halo-Halo variants
    { itemName: "Halo-Halo Special", variants: [
        { name: "Regular", price: 45, size_value: "Small", is_default: true, sort_order: 1 },
        { name: "Special", price: 65, size_value: "Large", is_default: false, sort_order: 2 },
        { name: "Supreme", price: 85, size_value: "Extra Large", is_default: false, sort_order: 3 }
    ]}
];

/**
 * Generate SQL statements to insert the test data
 */
function generateSQL(): string {
    const timestamp = new Date().toISOString();
    const diningSpotId = 'test-bulsu-kusina-' + Date.now();
    
    let sql = `-- Test Dining Spot near Bulacan State University\n`;
    sql += `-- Generated on: ${timestamp}\n`;
    sql += `-- Run this in Supabase SQL Editor\n\n`;
    
    // Insert dining spot
    sql += `-- 1. Insert Dining Spot\n`;
    sql += `INSERT INTO dining_spots (
    id, name, description, address, longitude, latitude, 
    price_range, food_category, image_url, logo_image, 
    phone, website, foodpanda_url, hours, average_rating, total_reviews
) VALUES (
    '${diningSpotId}',
    '${testDiningSpot.name}',
    '${testDiningSpot.description}',
    '${testDiningSpot.address}',
    ${testDiningSpot.longitude},
    ${testDiningSpot.latitude},
    ${testDiningSpot.price_range},
    '${testDiningSpot.food_category}',
    '${testDiningSpot.image_url}',
    '${testDiningSpot.logo_image}',
    '${testDiningSpot.phone}',
    ${testDiningSpot.website ? `'${testDiningSpot.website}'` : 'NULL'},
    ${testDiningSpot.foodpanda_url ? `'${testDiningSpot.foodpanda_url}'` : 'NULL'},
    '${testDiningSpot.hours}',
    ${testDiningSpot.average_rating},
    ${testDiningSpot.total_reviews}
);\n\n`;

    // Insert categories
    sql += `-- 2. Insert Menu Categories\n`;
    const categoryIds: Record<string, string> = {};
    menuCategories.forEach((cat, index) => {
        const catId = `${diningSpotId}-cat-${index + 1}`;
        categoryIds[cat.name] = catId;
        sql += `INSERT INTO menu_sections (id, dining_spot_id, name, description, display_order, is_active)
VALUES ('${catId}', '${diningSpotId}', '${cat.name}', '${cat.description}', ${cat.display_order}, ${cat.is_active});\n`;
    });
    sql += '\n';

    // Insert menu items
    sql += `-- 3. Insert Menu Items\n`;
    const itemIds: Record<string, string> = {};
    menuItems.forEach((item, index) => {
        const itemId = `${diningSpotId}-item-${index + 1}`;
        itemIds[item.name] = itemId;
        const categoryId = categoryIds[item.category];
        
        sql += `INSERT INTO menu_items (
    id, dining_spot_id, section_id, name, description, price, base_price,
    is_available, is_popular, allergens, dietary_tags, spice_level,
    serving_size, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g,
    sodium_mg, saturated_fat_g, cholesterol_mg, serving_size_g,
    nutrition_source, display_order, has_variants
) VALUES (
    '${itemId}',
    '${diningSpotId}',
    '${categoryId}',
    '${item.name.replace(/'/g, "''")}',
    '${item.description?.replace(/'/g, "''") || ''}',
    ${item.price},
    ${item.base_price},
    ${item.is_available},
    ${item.is_popular},
    ${item.allergens ? `ARRAY[${item.allergens.map(a => `'${a}'`).join(', ')}]` : 'NULL'},
    ${item.dietary_tags ? `ARRAY[${item.dietary_tags.map(t => `'${t}'`).join(', ')}]` : 'NULL'},
    ${item.spice_level ?? 'NULL'},
    '${item.serving_size}',
    ${item.calories},
    ${item.protein_g},
    ${item.carbs_g},
    ${item.fat_g},
    ${item.fiber_g},
    ${item.sugar_g},
    ${item.sodium_mg},
    ${item.saturated_fat_g},
    ${item.cholesterol_mg},
    ${item.serving_size_g},
    '${item.nutrition_source}',
    ${item.display_order},
    ${item.has_variants}
);\n`;
    });
    sql += '\n';

    // Insert variants
    sql += `-- 4. Insert Menu Item Variants\n`;
    menuVariants.forEach((variantGroup) => {
        const itemId = itemIds[variantGroup.itemName];
        if (itemId) {
            variantGroup.variants.forEach((variant, vIndex) => {
                const variantId = `${itemId}-var-${vIndex + 1}`;
                sql += `INSERT INTO menu_item_variants (id, menu_item_id, name, price, size_value, is_default, sort_order)
VALUES ('${variantId}', '${itemId}', '${variant.name}', ${variant.price}, '${variant.size_value}', ${variant.is_default}, ${variant.sort_order});\n`;
            });
        }
    });
    sql += '\n';

    // Update price range
    sql += `-- 5. Update price range calculations\n`;
    sql += `UPDATE dining_spots 
SET min_price = (SELECT MIN(base_price) FROM menu_items WHERE dining_spot_id = '${diningSpotId}'),
    max_price = (SELECT MAX(price) FROM menu_items WHERE dining_spot_id = '${diningSpotId}'),
    price_range_text = (
        SELECT '₱' || MIN(base_price)::text || ' - ₱' || MAX(price)::text 
        FROM menu_items WHERE dining_spot_id = '${diningSpotId}'
    )
WHERE id = '${diningSpotId}';\n\n`;

    sql += `-- Done! Dining spot '${testDiningSpot.name}' has been created with ${menuItems.length} menu items.\n`;
    
    return sql;
}

/**
 * Insert data directly using Supabase client
 */
async function seedDiningSpot() {
    console.log('🍽️  Starting to seed test dining spot near BulSU...\n');
    
    const timestamp = new Date().toISOString();
    const diningSpotId = 'test-bulsu-kusina-' + Date.now();

    try {
        // 1. Insert dining spot
        console.log('📍 Creating dining spot...');
        const { data: spot, error: spotError } = await supabase
            .from('dining_spots')
            .insert({
                id: diningSpotId,
                ...testDiningSpot
            })
            .select()
            .single();

        if (spotError) throw spotError;
        console.log(`✅ Created: ${spot.name}`);

        // 2. Insert categories
        console.log('\n📂 Creating menu categories...');
        const categoryIds: Record<string, string> = {};
        
        for (let i = 0; i < menuCategories.length; i++) {
            const cat = menuCategories[i];
            const catId = `${diningSpotId}-cat-${i + 1}`;
            categoryIds[cat.name] = catId;
            
            const { error: catError } = await supabase
                .from('menu_sections')
                .insert({
                    id: catId,
                    dining_spot_id: diningSpotId,
                    ...cat
                });
            
            if (catError) throw catError;
            console.log(`  ✅ ${cat.name}`);
        }

        // 3. Insert menu items
        console.log('\n🍜 Creating menu items...');
        const itemIds: Record<string, string> = {};
        
        for (let i = 0; i < menuItems.length; i++) {
            const item = menuItems[i];
            const itemId = `${diningSpotId}-item-${i + 1}`;
            itemIds[item.name] = itemId;
            
            const { category, ...itemData } = item;
            const { error: itemError } = await supabase
                .from('menu_items')
                .insert({
                    id: itemId,
                    dining_spot_id: diningSpotId,
                    section_id: categoryIds[category],
                    ...itemData
                });
            
            if (itemError) throw itemError;
            console.log(`  ✅ ${item.name} - ₱${item.price}`);
        }

        // 4. Insert variants
        console.log('\n📊 Creating menu variants...');
        for (const variantGroup of menuVariants) {
            const itemId = itemIds[variantGroup.itemName];
            if (itemId) {
                for (let i = 0; i < variantGroup.variants.length; i++) {
                    const variant = variantGroup.variants[i];
                    const variantId = `${itemId}-var-${i + 1}`;
                    
                    const { error: varError } = await supabase
                        .from('menu_item_variants')
                        .insert({
                            id: variantId,
                            menu_item_id: itemId,
                            ...variant
                        });
                    
                    if (varError) throw varError;
                }
                console.log(`  ✅ ${variantGroup.itemName} (${variantGroup.variants.length} variants)`);
            }
        }

        // 5. Update price ranges
        console.log('\n💰 Updating price ranges...');
        const { error: updateError } = await supabase
            .from('dining_spots')
            .update({
                min_price: 15, // Bottled water
                max_price: 150, // Bulalo
                price_range_text: '₱15 - ₱150'
            })
            .eq('id', diningSpotId);

        if (updateError) throw updateError;
        console.log('✅ Price range updated');

        console.log('\n🎉 Successfully seeded dining spot!');
        console.log(`📍 Location: Near Bulacan State University`);
        console.log(`🏪 Name: ${testDiningSpot.name}`);
        console.log(`🆔 ID: ${diningSpotId}`);
        console.log(`📋 Categories: ${menuCategories.length}`);
        console.log(`🍽️  Menu Items: ${menuItems.length}`);
        
        return { success: true, diningSpotId };
    } catch (error) {
        console.error('❌ Error seeding dining spot:', error);
        return { success: false, error };
    }
}

// Export for use
export { generateSQL, seedDiningSpot, testDiningSpot, menuCategories, menuItems, menuVariants };

// Run if executed directly
if (require.main === module) {
    // Generate SQL file
    const sql = generateSQL();
    console.log('Generated SQL:\n');
    console.log(sql);
    
    // Optionally run the seed
    // seedDiningSpot();
}
