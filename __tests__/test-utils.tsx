/**
 * Test Utilities for BudgetWise
 *
 * This file provides:
 * - Custom render function with all providers
 * - Mock data factories for common entities
 * - Helper functions for testing async operations
 */

import { AuthProvider } from "@/contexts/AuthContext";
import { FavoritesProvider } from "@/contexts/FavoritesContext";
import { MapFocusProvider } from "@/contexts/MapFocusContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { ReviewsProvider } from "@/contexts/ReviewsContext";
import { SearchProvider } from "@/contexts/SearchContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, RenderOptions } from "@testing-library/react-native";
import React, { ReactElement, ReactNode } from "react";

// Create a fresh QueryClient for each test
const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        staleTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });

// All providers wrapper
interface AllProvidersProps {
  children: ReactNode;
}

function AllProviders({ children }: AllProvidersProps) {
  const queryClient = createTestQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <NotificationProvider>
          <FavoritesProvider>
            <ReviewsProvider>
              <SearchProvider>
                <MapFocusProvider>{children}</MapFocusProvider>
              </SearchProvider>
            </ReviewsProvider>
          </FavoritesProvider>
        </NotificationProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

// Custom render with providers
function customRender(
  ui: ReactElement,
  options?: Omit<RenderOptions, "wrapper">,
) {
  return render(ui, { wrapper: AllProviders, ...options });
}

// Re-export everything from testing library
export * from "@testing-library/react-native";
export { customRender as render };

// ============================================================================
// Mock Data Factories
// ============================================================================

/**
 * Creates a mock user object
 */
export function createMockUser(overrides: Partial<MockUser> = {}): MockUser {
  return {
    id: "user-123",
    email: "test@example.com",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    aud: "authenticated",
    role: "authenticated",
    ...overrides,
  };
}

interface MockUser {
  id: string;
  email: string;
  created_at: string;
  updated_at: string;
  aud: string;
  role: string;
}

/**
 * Creates a mock user profile
 */
export function createMockProfile(
  overrides: Partial<MockProfile> = {},
): MockProfile {
  return {
    id: "user-123",
    email: "test@example.com",
    full_name: "Test User",
    avatar_url: null,
    role: "user",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

interface MockProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
  created_at: string;
  updated_at: string;
}

/**
 * Creates a mock session
 */
export function createMockSession(
  overrides: Partial<MockSession> = {},
): MockSession {
  return {
    access_token: "test-access-token",
    refresh_token: "test-refresh-token",
    expires_in: 3600,
    token_type: "bearer",
    user: createMockUser(),
    ...overrides,
  };
}

interface MockSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  user: MockUser;
}

/**
 * Creates a mock restaurant
 */
export function createMockRestaurant(
  overrides: Partial<MockRestaurant> = {},
): MockRestaurant {
  return {
    id: "restaurant-123",
    name: "Test Restaurant",
    description: "A test restaurant for testing purposes",
    address: "123 Test Street, Test City",
    latitude: 14.5995,
    longitude: 120.9842,
    phone: "+1234567890",
    website: "https://testrestaurant.com",
    price_range: 2,
    cuisine_type: ["Filipino", "Asian"],
    opening_hours: {
      monday: { open: "08:00", close: "22:00" },
      tuesday: { open: "08:00", close: "22:00" },
      wednesday: { open: "08:00", close: "22:00" },
      thursday: { open: "08:00", close: "22:00" },
      friday: { open: "08:00", close: "23:00" },
      saturday: { open: "09:00", close: "23:00" },
      sunday: { open: "09:00", close: "21:00" },
    },
    images: ["https://example.com/image1.jpg"],
    rating: 4.5,
    review_count: 100,
    is_verified: true,
    owner_id: "owner-123",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    spot_type: "dining" as const,
    ...overrides,
  };
}

interface MockRestaurant {
  id: string;
  name: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
  phone: string | null;
  website: string | null;
  price_range: number;
  cuisine_type: string[];
  opening_hours: Record<string, { open: string; close: string }> | null;
  images: string[];
  rating: number;
  review_count: number;
  is_verified: boolean;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
  spot_type: "dining";
}

/**
 * Creates a mock menu item
 */
export function createMockMenuItem(
  overrides: Partial<MockMenuItem> = {},
): MockMenuItem {
  return {
    id: "menu-item-123",
    restaurant_id: "restaurant-123",
    name: "Test Dish",
    description: "A delicious test dish",
    price: 150,
    category: "Main Course",
    image_url: "https://example.com/dish.jpg",
    is_available: true,
    is_featured: false,
    allergens: [],
    nutritional_info: null,
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

interface MockMenuItem {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  image_url: string | null;
  is_available: boolean;
  is_featured: boolean;
  allergens: string[];
  nutritional_info: Record<string, number> | null;
  created_at: string;
  updated_at: string;
}

/**
 * Creates a mock review
 */
export function createMockReview(
  overrides: Partial<MockReview> = {},
): MockReview {
  return {
    id: "review-123",
    restaurant_id: "restaurant-123",
    user_id: "user-123",
    rating: 4,
    comment: "Great food and service!",
    images: [],
    helpful_count: 5,
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    user: {
      id: "user-123",
      full_name: "Test User",
      avatar_url: null,
    },
    ...overrides,
  };
}

interface MockReview {
  id: string;
  restaurant_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  images: string[];
  helpful_count: number;
  created_at: string;
  updated_at: string;
  user: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  };
}

/**
 * Creates a mock favorite
 */
export function createMockFavorite(
  overrides: Partial<MockFavorite> = {},
): MockFavorite {
  return {
    id: "favorite-123",
    user_id: "user-123",
    restaurant_id: "restaurant-123",
    created_at: "2024-01-01T00:00:00Z",
    restaurant: createMockRestaurant(),
    ...overrides,
  };
}

interface MockFavorite {
  id: string;
  user_id: string;
  restaurant_id: string;
  created_at: string;
  restaurant: MockRestaurant;
}

/**
 * Creates a mock notification
 */
export function createMockNotification(
  overrides: Partial<MockNotification> = {},
): MockNotification {
  return {
    id: "notification-123",
    user_id: "user-123",
    title: "Test Notification",
    body: "This is a test notification",
    type: "general",
    data: {},
    is_read: false,
    created_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

interface MockNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  data: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

/**
 * Creates a mock report
 */
export function createMockReport(
  overrides: Partial<MockReport> = {},
): MockReport {
  return {
    id: "report-123",
    reporter_id: "user-123",
    reported_item_id: "restaurant-123",
    reported_item_type: "restaurant",
    category: "inappropriate_content",
    description: "This content is inappropriate",
    status: "pending",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

interface MockReport {
  id: string;
  reporter_id: string;
  reported_item_id: string;
  reported_item_type: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
  updated_at: string;
}

/**
 * Creates mock coordinates
 */
export function createMockCoordinates(
  overrides: Partial<MockCoordinates> = {},
): MockCoordinates {
  return {
    latitude: 14.5995,
    longitude: 120.9842,
    ...overrides,
  };
}

interface MockCoordinates {
  latitude: number;
  longitude: number;
}

/**
 * Creates a mock price history entry
 */
export function createMockPriceHistory(
  overrides: Partial<MockPriceHistory> = {},
): MockPriceHistory {
  return {
    id: "price-history-123",
    menu_item_id: "menu-item-123",
    old_price: 120,
    new_price: 150,
    changed_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

interface MockPriceHistory {
  id: string;
  menu_item_id: string;
  old_price: number;
  new_price: number;
  changed_at: string;
}

// ============================================================================
// Test Helpers
// ============================================================================

/**
 * Waits for all pending promises to resolve
 */
export function flushPromises(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * Creates a delayed promise for testing loading states
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Creates a mock function that resolves after a delay
 */
export function createDelayedMock<T>(value: T, delayMs = 100) {
  return jest.fn().mockImplementation(async () => {
    await delay(delayMs);
    return value;
  });
}

/**
 * Creates a mock function that rejects after a delay
 */
export function createDelayedErrorMock(error: Error, delayMs = 100) {
  return jest.fn().mockImplementation(async () => {
    await delay(delayMs);
    throw error;
  });
}

/**
 * Wraps a component in providers for hook testing
 */
export function createHookWrapper() {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <AllProviders>{children}</AllProviders>;
  };
}

/**
 * Creates a mock Supabase response
 */
export function createSupabaseResponse<T>(
  data: T,
  error: null,
): { data: T; error: null };
export function createSupabaseResponse<T>(
  data: null,
  error: { message: string; code?: string },
): { data: null; error: { message: string; code?: string } };
export function createSupabaseResponse<T>(
  data: T | null,
  error: { message: string; code?: string } | null,
) {
  return { data, error };
}

/**
 * Creates a mock Mapbox feature
 */
export function createMockMapboxFeature(
  overrides: Partial<MockMapboxFeature> = {},
): MockMapboxFeature {
  return {
    type: "Feature",
    geometry: {
      type: "Point",
      coordinates: [120.9842, 14.5995],
    },
    properties: {
      name: "Test Location",
      address: "123 Test Street",
    },
    id: "feature-123",
    ...overrides,
  };
}

interface MockMapboxFeature {
  type: string;
  geometry: {
    type: string;
    coordinates: number[];
  };
  properties: Record<string, unknown>;
  id: string;
}

/**
 * Creates a mock isochrone response
 */
export function createMockIsochroneResponse() {
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [120.98, 14.59],
              [120.99, 14.59],
              [120.99, 14.6],
              [120.98, 14.6],
              [120.98, 14.59],
            ],
          ],
        },
        properties: {
          contour: 10,
        },
      },
    ],
  };
}

/**
 * Creates a mock directions response
 */
export function createMockDirectionsResponse() {
  return {
    routes: [
      {
        geometry: {
          coordinates: [
            [120.9842, 14.5995],
            [120.985, 14.6],
            [120.986, 14.601],
          ],
          type: "LineString",
        },
        duration: 600,
        distance: 1500,
        legs: [
          {
            steps: [
              {
                maneuver: {
                  instruction: "Head north",
                  type: "depart",
                },
                distance: 500,
                duration: 200,
              },
            ],
          },
        ],
      },
    ],
    waypoints: [
      { location: [120.9842, 14.5995], name: "Start" },
      { location: [120.986, 14.601], name: "End" },
    ],
  };
}

/**
 * Assert that a function was called with specific arguments
 */
export function expectCalledWith(mockFn: jest.Mock, ...args: unknown[]): void {
  expect(mockFn).toHaveBeenCalledWith(...args);
}

/**
 * Assert that a function was called exactly n times
 */
export function expectCalledTimes(mockFn: jest.Mock, times: number): void {
  expect(mockFn).toHaveBeenCalledTimes(times);
}

/**
 * Assert that a function was not called
 */
export function expectNotCalled(mockFn: jest.Mock): void {
  expect(mockFn).not.toHaveBeenCalled();
}

/**
 * Creates a mock event for form testing
 */
export function createMockEvent(overrides: Partial<MockEvent> = {}): MockEvent {
  return {
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
    target: { value: "" },
    ...overrides,
  };
}

interface MockEvent {
  preventDefault: jest.Mock;
  stopPropagation: jest.Mock;
  target: { value: string };
}

/**
 * Creates mock analytics data
 */
export function createMockAnalyticsData() {
  return {
    totalViews: 1000,
    totalFavorites: 50,
    totalReviews: 25,
    averageRating: 4.2,
    viewsOverTime: [
      { date: "2024-01-01", count: 100 },
      { date: "2024-01-02", count: 150 },
      { date: "2024-01-03", count: 120 },
    ],
    topRestaurants: [
      { id: "r1", name: "Restaurant 1", views: 500 },
      { id: "r2", name: "Restaurant 2", views: 300 },
    ],
  };
}

/**
 * Creates mock sales data for owner dashboard
 */
export function createMockSalesData() {
  return {
    totalSales: 50000,
    totalOrders: 200,
    averageOrderValue: 250,
    salesByDay: [
      { date: "2024-01-01", amount: 5000 },
      { date: "2024-01-02", amount: 7500 },
      { date: "2024-01-03", amount: 6000 },
    ],
    topItems: [
      { id: "m1", name: "Dish 1", quantity: 50, revenue: 7500 },
      { id: "m2", name: "Dish 2", quantity: 40, revenue: 6000 },
    ],
  };
}
