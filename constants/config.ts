/**
 * Application Configuration Constants
 * Centralized configuration values to avoid magic numbers throughout the codebase
 * Industry Standard: Used by major apps (Instagram, Twitter, etc.) for maintainability
 */

/**
 * Timing Constants
 * All values in milliseconds unless specified otherwise
 */
export const TIMING = {
  // Debounce delays for preventing excessive updates
  DEBOUNCE_DELAY: 500,
  DEBOUNCE_SEARCH: 300,
  
  // Throttle limits for high-frequency events
  THROTTLE_LIMIT: 1000,
  THROTTLE_SCROLL: 100,
  
  // State propagation and sync delays
  STATE_PROPAGATION: 300,
  SESSION_REFRESH_DELAY: 500,
  OAUTH_SESSION_WAIT: 2000,
  
  // Animation durations
  ANIMATION_SHORT: 200,
  ANIMATION_MEDIUM: 300,
  ANIMATION_LONG: 500,
  
  // Timeout values
  API_TIMEOUT: 10000,
  NETWORK_CHECK_INTERVAL: 30000,
} as const;

/**
 * Cache Expiration Times
 * All values in milliseconds
 */
export const CACHE_EXPIRATION = {
  DINING_SPOTS: 5 * 60 * 1000,    // 5 minutes
  MENU: 10 * 60 * 1000,            // 10 minutes
  RECOMMENDATIONS: 15 * 60 * 1000, // 15 minutes
  USER_PROFILE: 30 * 60 * 1000,   // 30 minutes
  SEARCH_RESULTS: 5 * 60 * 1000,  // 5 minutes
} as const;

/**
 * Data Limits
 */
export const LIMITS = {
  // Recommendations and listings
  RECOMMENDATIONS_DEFAULT: 10,
  RECOMMENDATIONS_MAX: 50,
  TOP_REVIEWED: 3,
  SEARCH_RESULTS_DEFAULT: 20,
  
  // Pagination
  PAGE_SIZE: 20,
  INITIAL_BATCH: 10,
  
  // Retry attempts
  MAX_RETRY_ATTEMPTS: 3,
  MAX_LOGIN_ATTEMPTS: 5,
  
  // Input constraints
  MIN_PASSWORD_LENGTH: 8,
  MAX_PASSWORD_LENGTH: 128,
  MAX_REVIEW_LENGTH: 500,
  MAX_COMMENT_LENGTH: 200,
  MAX_USERNAME_LENGTH: 30,
  MIN_USERNAME_LENGTH: 3,
  
  // File uploads
  MAX_IMAGE_SIZE: 5 * 1024 * 1024, // 5MB
  MAX_IMAGES_PER_REVIEW: 4,
} as const;

/**
 * Performance Configuration
 */
export const PERFORMANCE = {
  // FlatList optimization
  FLATLIST_WINDOW_SIZE: 10,
  FLATLIST_MAX_TO_RENDER_PER_BATCH: 10,
  FLATLIST_UPDATE_CELLS_BATCHING_PERIOD: 50,
  FLATLIST_INITIAL_NUM_TO_RENDER: 5,
  
  // Image optimization
  IMAGE_THUMBNAIL_SIZE: 100,
  IMAGE_PREVIEW_SIZE: 300,
  IMAGE_FULL_SIZE: 1024,
  
  // Network
  CONCURRENT_REQUESTS_MAX: 5,
} as const;

/**
 * UI Constants
 */
export const UI = {
  // Spacing
  SPACING_XS: 4,
  SPACING_SM: 8,
  SPACING_MD: 16,
  SPACING_LG: 24,
  SPACING_XL: 32,
  
  // Border radius
  RADIUS_SM: 8,
  RADIUS_MD: 12,
  RADIUS_LG: 16,
  RADIUS_FULL: 9999,
  
  // Dimensions
  HEADER_HEIGHT: 60,
  TAB_BAR_HEIGHT: 60,
  BUTTON_HEIGHT: 48,
  INPUT_HEIGHT: 48,
  CARD_HEIGHT: 200,
  
  // Opacity
  DISABLED_OPACITY: 0.5,
  OVERLAY_OPACITY: 0.6,
  PRESSED_OPACITY: 0.7,
} as const;

/**
 * Validation Regex Patterns
 */
export const VALIDATION = {
  // RFC 5322 compliant email regex
  EMAIL: /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
  PASSWORD: {
    HAS_LOWERCASE: /[a-z]/,
    HAS_UPPERCASE: /[A-Z]/,
    HAS_LETTER: /[a-zA-Z]/,
    HAS_NUMBER: /\d/,
    HAS_SPECIAL: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/,
    NO_REPEATED_CHARS: /^(?!.*(.)\1{2,})/,
  },
  USERNAME: /^[a-zA-Z0-9_-]+$/,
  PHONE: /^\+?[1-9]\d{1,14}$/,
  URL: /^https?:\/\/.+/,
  // Safe URL schemes for external links
  SAFE_URL_SCHEME: /^(https?|tel|mailto):/i,
  // Name validation (letters, spaces, hyphens, apostrophes)
  NAME: /^[a-zA-Z\s\-'.]+$/,
} as const;

/**
 * Security Configuration
 */
export const SECURITY = {
  // Password requirements
  PASSWORD: {
    MIN_LENGTH: 8,
    MAX_LENGTH: 128,
    REQUIRE_LOWERCASE: true,
    REQUIRE_UPPERCASE: true,
    REQUIRE_NUMBER: true,
    REQUIRE_SPECIAL: true,
  },
  
  // Rate limiting
  RATE_LIMIT: {
    MAX_LOGIN_ATTEMPTS: 5,
    LOCKOUT_THRESHOLD: 10,
    LOCKOUT_DURATION_MS: 15 * 60 * 1000, // 15 minutes
    EXTENDED_LOCKOUT_MS: 60 * 60 * 1000, // 1 hour
    COOLDOWN_DURATIONS_MS: [30000, 60000, 120000, 300000, 900000], // 30s, 1m, 2m, 5m, 15m
  },
  
  // Session
  SESSION: {
    REFRESH_BUFFER_SECONDS: 60, // Refresh token 1 minute before expiry
    MAX_INACTIVE_MS: 30 * 60 * 1000, // 30 minutes
  },
  
  // Input sanitization
  INPUT: {
    MAX_LENGTH_DEFAULT: 10000,
    MAX_REVIEW_LENGTH: 1000,
    MAX_COMMENT_LENGTH: 500,
    MAX_NAME_LENGTH: 100,
  },
  
  // OAuth/CSRF
  OAUTH: {
    STATE_LENGTH: 32, // Bytes for state parameter
    STATE_EXPIRY_MS: 10 * 60 * 1000, // 10 minutes
  },
  
  // Deep link validation
  ALLOWED_SCHEMES: ['budgetwise', 'https'],
  ALLOWED_HOSTS: ['agadhjybuvyshbcdlskc.supabase.co'],
} as const;

/**
 * Error Tracking Configuration
 * Hybrid solution: Sentry (free tier) + Supabase (unlimited)
 */
export const ERROR_TRACKING = {
  // Queue settings for offline support
  MAX_QUEUE_SIZE: 100,
  QUEUE_PROCESS_INTERVAL: 30000, // 30 seconds
  
  // Sampling rates (to stay within free tier limits)
  SENTRY_SAMPLE_RATE: 0.1, // 10% of errors to Sentry in production
  SENTRY_TRACES_RATE: 0.05, // 5% of transactions for performance
  
  // Error deduplication window (ms)
  DEDUP_WINDOW: 60000, // Don't report same error within 1 minute
  
  // Severity levels to report to Sentry (save quota)
  SENTRY_SEVERITIES: ['fatal', 'error'] as const,
  
  // Breadcrumb limits
  MAX_BREADCRUMBS: 50,
  
  // Retention (for Supabase cleanup)
  RETENTION_DAYS: 30,
} as const;

/**
 * Error Messages
 */
export const ERRORS = {
  NETWORK: {
    NO_CONNECTION: 'No internet connection. Please check your network settings.',
    TIMEOUT: 'Request timed out. Please try again.',
    UNKNOWN: 'An unexpected network error occurred.',
  },
  AUTH: {
    INVALID_CREDENTIALS: 'Invalid email or password.',
    EMAIL_TAKEN: 'This email is already registered.',
    WEAK_PASSWORD: 'Password must be at least 8 characters with uppercase, lowercase, number, and special character.',
    SESSION_EXPIRED: 'Your session has expired. Please log in again.',
    ACCOUNT_LOCKED: 'Your account has been temporarily locked due to too many failed attempts. Please try again later.',
    RATE_LIMITED: 'Too many attempts. Please wait before trying again.',
  },
  VALIDATION: {
    REQUIRED_FIELD: 'This field is required.',
    INVALID_EMAIL: 'Please enter a valid email address.',
    PASSWORD_MISMATCH: 'Passwords do not match.',
    MIN_LENGTH: (min: number) => `Must be at least ${min} characters.`,
    MAX_LENGTH: (max: number) => `Must be no more than ${max} characters.`,
    PROFANITY_DETECTED: 'Your content contains inappropriate language. Please revise before submitting.',
    COMMON_PASSWORD: 'Password is too common. Please choose a more unique password.',
    WEAK_PASSWORD: 'Password must contain uppercase, lowercase, number, and special character.',
  },
  SECURITY: {
    CSRF_FAILED: 'Security validation failed. Please try again.',
    INVALID_URL: 'Invalid or unsafe URL detected.',
    SUSPICIOUS_INPUT: 'Suspicious input detected. Please try again with different content.',
  },
} as const;

/**
 * Feature Flags
 * Toggle features on/off without code changes
 */
export const FEATURES = {
  ENABLE_ANALYTICS: !__DEV__,
  ENABLE_CRASH_REPORTING: !__DEV__,
  ENABLE_PERFORMANCE_MONITORING: !__DEV__,
  ENABLE_DEBUG_LOGGING: __DEV__,
  ENABLE_ERROR_TRACKING: true, // Always enabled - uses Sentry + Supabase
  ENABLE_SENTRY: !__DEV__, // Sentry only in production (free tier: 5K errors/month)
  ENABLE_SUPABASE_ERRORS: true, // Always store in Supabase (free unlimited)
  ENABLE_OFFLINE_MODE: true,
  ENABLE_REAL_TIME_SYNC: true,
  ENABLE_HAPTIC_FEEDBACK: true,
  ENABLE_BIOMETRIC_AUTH: false, // Coming soon
} as const;

/**
 * API Configuration
 */
export const API = {
  // Retry configuration
  RETRY_DELAY: 1000,
  RETRY_MULTIPLIER: 2,
  MAX_RETRY_DELAY: 10000,
  
  // Rate limiting
  RATE_LIMIT_WINDOW: 60000, // 1 minute
  RATE_LIMIT_MAX_REQUESTS: 100,
} as const;

/**
 * Storage Keys
 * Centralized AsyncStorage keys to prevent typos
 */
export const STORAGE_KEYS = {
  ONBOARDING_COMPLETE: '@onboarding_complete',
  PREFERENCES_PREFIX: 'preferencesCompleted:',
  THEME_MODE: '@theme_mode',
  USER_CACHE_PREFIX: '@user_cache_',
  LAST_SYNC: '@last_sync',
} as const;

/**
 * App Information
 * Centralized app metadata - single source of truth for version info
 */
export const APP_INFO = {
  NAME: 'BudgetWise',
  VERSION: '1.0.0',
  VERSION_LABEL: 'Alpha',
  COPYRIGHT_YEAR: 2025,
  get versionDisplay() {
    return `${this.NAME} v${this.VERSION}`;
  },
  get versionWithLabel() {
    return `${this.versionDisplay} (${this.VERSION_LABEL})`;
  },
  get copyright() {
    return `© ${this.COPYRIGHT_YEAR} All rights reserved`;
  },
} as const;

/**
 * School Year Information
 * Used for price verification badges and academic year tracking
 */
export const SCHOOL_YEAR = {
  /** Current academic year (e.g., "2024-2025") */
  CURRENT: '2025-2026',
  /** Short display text (e.g., "SY 24-25") */
  SHORT_TEXT: 'SY 25-26',
  /** Full display text (e.g., "School Year 2024-2025") */
  DISPLAY_TEXT: 'School Year 2025-2026',
} as const;

/**
 * Location Constants
 * Default and reference coordinates
 */
export const LOCATION = {
  // BSU (Bulacan State University) as default location
  BSU_COORDINATES: {
    longitude: 120.8136,
    latitude: 14.8578,
  },
  // Default map zoom levels
  DEFAULT_ZOOM: 14,
  CLOSE_ZOOM: 16,
  FAR_ZOOM: 12,
} as const;

/**
 * Navigation Constants
 * For turn-by-turn navigation
 */
export const NAVIGATION = {
  // Distance thresholds in meters
  STEP_ADVANCE_THRESHOLD: 20,      // Auto-advance when within 20m of maneuver
  ARRIVAL_THRESHOLD: 30,           // Consider arrived when within 30m
  OFF_ROUTE_THRESHOLD: 50,         // Reroute when 50m+ off route
  
  // Timing in milliseconds
  LOCATION_UPDATE_INTERVAL: 1000,  // Location update frequency during nav
  ROUTE_TRIM_INTERVAL: 500,        // How often to trim route behind user
  
  // Search parameters
  MAX_SEARCH_DISTANCE_KM: 50,      // Max search radius
  DEFAULT_SUGGESTIONS: 15,          // Number of search suggestions
} as const;

/**
 * Helper function to get preferences key for a user
 */
export const getPreferencesKey = (userId: string) => 
  `${STORAGE_KEYS.PREFERENCES_PREFIX}${userId}`;

/**
 * Helper function to get user cache key
 */
export const getUserCacheKey = (userId: string) => 
  `${STORAGE_KEYS.USER_CACHE_PREFIX}${userId}`;

// Freeze all exports to prevent accidental modifications
Object.freeze(TIMING);
Object.freeze(CACHE_EXPIRATION);
Object.freeze(LIMITS);
Object.freeze(PERFORMANCE);
Object.freeze(UI);
Object.freeze(VALIDATION);
Object.freeze(ERRORS);
Object.freeze(FEATURES);
Object.freeze(API);
Object.freeze(STORAGE_KEYS);
Object.freeze(APP_INFO);
Object.freeze(LOCATION);
Object.freeze(NAVIGATION);
