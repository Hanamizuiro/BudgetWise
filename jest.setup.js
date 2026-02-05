/**
 * Jest setup file for BudgetWise
 * Configure global mocks and test utilities
 */

// Mock expo import meta registry before anything else
global.__ExpoImportMetaRegistry = {
  url: "file:///test",
  require: jest.fn(),
  getMetadata: jest.fn(),
};

// Mock structuredClone if not available
if (typeof global.structuredClone !== "function") {
  global.structuredClone = (obj) => JSON.parse(JSON.stringify(obj));
}

// Mock expo module
jest.mock("expo", () => ({
  registerRootComponent: jest.fn(),
}));

// Mock polyfills
jest.mock("react-native-get-random-values", () => {});
jest.mock("react-native-url-polyfill/auto", () => {});

// Mock expo-constants
jest.mock("expo-constants", () => ({
  expoConfig: {
    extra: {
      EXPO_PUBLIC_SUPABASE_URL: "https://test.supabase.co",
      EXPO_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
      EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN: "pk.test",
    },
  },
}));

// Mock AsyncStorage
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// Mock react-native-reanimated
jest.mock("react-native-reanimated", () => {
  const Reanimated = require("react-native-reanimated/mock");
  Reanimated.default.call = () => {};
  return Reanimated;
});

// Mock expo-haptics
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: {
    Light: "light",
    Medium: "medium",
    Heavy: "heavy",
  },
  NotificationFeedbackType: {
    Success: "success",
    Warning: "warning",
    Error: "error",
  },
}));

// Mock @react-native-community/netinfo
jest.mock("@react-native-community/netinfo", () => ({
  fetch: jest.fn().mockResolvedValue({
    isConnected: true,
    isInternetReachable: true,
    type: "wifi",
  }),
  addEventListener: jest.fn(() => jest.fn()),
}));

// Mock @rnmapbox/maps
jest.mock("@rnmapbox/maps", () => ({
  MapView: "MapView",
  Camera: "Camera",
  PointAnnotation: "PointAnnotation",
  ShapeSource: "ShapeSource",
  SymbolLayer: "SymbolLayer",
  LineLayer: "LineLayer",
  FillLayer: "FillLayer",
  CircleLayer: "CircleLayer",
  FillExtrusionLayer: "FillExtrusionLayer",
  Images: "Images",
  UserLocation: "UserLocation",
  MarkerView: "MarkerView",
  Callout: "Callout",
  setAccessToken: jest.fn(),
  requestAndroidLocationPermissions: jest.fn().mockResolvedValue(true),
  getAnnotationsLayerID: jest.fn(),
  StyleURL: {
    Street: "mapbox://styles/mapbox/streets-v12",
    Dark: "mapbox://styles/mapbox/dark-v11",
    Light: "mapbox://styles/mapbox/light-v11",
    Satellite: "mapbox://styles/mapbox/satellite-v9",
    SatelliteStreet: "mapbox://styles/mapbox/satellite-streets-v12",
  },
  Logger: {
    setLogLevel: jest.fn(),
  },
  offlineManager: {
    createPack: jest.fn().mockResolvedValue({ name: "test-pack" }),
    getPacks: jest.fn().mockResolvedValue([]),
    deletePack: jest.fn().mockResolvedValue(undefined),
    invalidatePack: jest.fn().mockResolvedValue(undefined),
    resetDatabase: jest.fn().mockResolvedValue(undefined),
    subscribe: jest.fn(),
    unsubscribe: jest.fn(),
  },
}));

// Mock @gorhom/bottom-sheet
jest.mock("@gorhom/bottom-sheet", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: React.forwardRef(({ children }, ref) => {
      React.useImperativeHandle(ref, () => ({
        snapToIndex: jest.fn(),
        snapToPosition: jest.fn(),
        expand: jest.fn(),
        collapse: jest.fn(),
        close: jest.fn(),
        forceClose: jest.fn(),
      }));
      return children;
    }),
    BottomSheetView: ({ children }) => children,
    BottomSheetScrollView: ({ children }) => children,
    BottomSheetFlatList: ({ children }) => children,
    BottomSheetTextInput: "TextInput",
    BottomSheetBackdrop: () => null,
    useBottomSheet: () => ({
      snapToIndex: jest.fn(),
      snapToPosition: jest.fn(),
      expand: jest.fn(),
      collapse: jest.fn(),
      close: jest.fn(),
    }),
    useBottomSheetModal: () => ({
      dismiss: jest.fn(),
      dismissAll: jest.fn(),
    }),
  };
});

// Mock react-native-safe-area-context
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: ({ children }) => children,
  SafeAreaView: ({ children }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  useSafeAreaFrame: () => ({ x: 0, y: 0, width: 375, height: 812 }),
}));

// Mock expo-image
jest.mock("expo-image", () => ({
  Image: "Image",
  ImageBackground: "ImageBackground",
}));

// Mock expo-linear-gradient
jest.mock("expo-linear-gradient", () => ({
  LinearGradient: "LinearGradient",
}));

// Mock expo-blur (virtual - may not be installed)
try {
  require.resolve("expo-blur");
  jest.mock("expo-blur", () => ({
    BlurView: "BlurView",
  }));
} catch {
  // expo-blur not installed, skip mock
}

// Mock expo-location
jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: jest
    .fn()
    .mockResolvedValue({ status: "granted" }),
  requestBackgroundPermissionsAsync: jest
    .fn()
    .mockResolvedValue({ status: "granted" }),
  getCurrentPositionAsync: jest.fn().mockResolvedValue({
    coords: {
      latitude: 14.5995,
      longitude: 120.9842,
      altitude: 0,
      accuracy: 10,
    },
    timestamp: Date.now(),
  }),
  watchPositionAsync: jest.fn().mockReturnValue({ remove: jest.fn() }),
  getLastKnownPositionAsync: jest.fn().mockResolvedValue({
    coords: {
      latitude: 14.5995,
      longitude: 120.9842,
      altitude: 0,
      accuracy: 10,
    },
    timestamp: Date.now(),
  }),
  Accuracy: {
    Lowest: 1,
    Low: 2,
    Balanced: 3,
    High: 4,
    Highest: 5,
    BestForNavigation: 6,
  },
}));

// Mock expo-notifications
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: "granted" }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: "granted" }),
  getExpoPushTokenAsync: jest
    .fn()
    .mockResolvedValue({ data: "ExponentPushToken[test]" }),
  setNotificationHandler: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({
    remove: jest.fn(),
  })),
  scheduleNotificationAsync: jest.fn().mockResolvedValue("notification-id"),
  cancelScheduledNotificationAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  getBadgeCountAsync: jest.fn().mockResolvedValue(0),
  setBadgeCountAsync: jest.fn(),
  AndroidImportance: {
    DEFAULT: 3,
    HIGH: 4,
    LOW: 2,
    MAX: 5,
    MIN: 1,
  },
}));

// Mock expo-device
jest.mock("expo-device", () => ({
  isDevice: true,
  brand: "Test",
  manufacturer: "Test",
  modelName: "Test Device",
  osName: "iOS",
  osVersion: "16.0",
  deviceType: 1,
  DeviceType: {
    UNKNOWN: 0,
    PHONE: 1,
    TABLET: 2,
    DESKTOP: 3,
    TV: 4,
  },
}));

// Mock expo-local-authentication (biometrics)
jest.mock("expo-local-authentication", () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(true),
  isEnrolledAsync: jest.fn().mockResolvedValue(true),
  authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
  supportedAuthenticationTypesAsync: jest.fn().mockResolvedValue([1, 2]),
  getEnrolledLevelAsync: jest.fn().mockResolvedValue(2),
  AuthenticationType: {
    FINGERPRINT: 1,
    FACIAL_RECOGNITION: 2,
    IRIS: 3,
  },
  SecurityLevel: {
    NONE: 0,
    SECRET: 1,
    BIOMETRIC: 2,
    BIOMETRIC_STRONG: 2,
    BIOMETRIC_WEAK: 1,
  },
}));

// Mock expo-secure-store
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

// Mock expo-clipboard
jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
  getStringAsync: jest.fn().mockResolvedValue(""),
  hasStringAsync: jest.fn().mockResolvedValue(false),
}));

// Mock expo-sharing
jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));

// Mock expo-file-system
jest.mock("expo-file-system", () => ({
  documentDirectory: "file:///test/documents/",
  cacheDirectory: "file:///test/cache/",
  getInfoAsync: jest
    .fn()
    .mockResolvedValue({ exists: false, isDirectory: false }),
  readAsStringAsync: jest.fn().mockResolvedValue(""),
  writeAsStringAsync: jest.fn().mockResolvedValue(undefined),
  deleteAsync: jest.fn().mockResolvedValue(undefined),
  makeDirectoryAsync: jest.fn().mockResolvedValue(undefined),
  copyAsync: jest.fn().mockResolvedValue(undefined),
  moveAsync: jest.fn().mockResolvedValue(undefined),
  downloadAsync: jest.fn().mockResolvedValue({ uri: "file:///test/download" }),
  EncodingType: {
    UTF8: "utf8",
    Base64: "base64",
  },
}));

// Mock expo-linking
jest.mock("expo-linking", () => ({
  openURL: jest.fn().mockResolvedValue(undefined),
  canOpenURL: jest.fn().mockResolvedValue(true),
  createURL: jest.fn((path) => `budgetwise://${path}`),
  parse: jest.fn((url) => ({ path: url })),
}));

// Mock react-native-mmkv
jest.mock("react-native-mmkv", () => ({
  MMKV: jest.fn().mockImplementation(() => ({
    set: jest.fn(),
    getString: jest.fn().mockReturnValue(undefined),
    getNumber: jest.fn().mockReturnValue(undefined),
    getBoolean: jest.fn().mockReturnValue(undefined),
    delete: jest.fn(),
    contains: jest.fn().mockReturnValue(false),
    clearAll: jest.fn(),
    getAllKeys: jest.fn().mockReturnValue([]),
  })),
}));

// Mock @sentry/react-native
jest.mock("@sentry/react-native", () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  setUser: jest.fn(),
  setTag: jest.fn(),
  setExtra: jest.fn(),
  addBreadcrumb: jest.fn(),
  withScope: jest.fn((callback) =>
    callback({ setExtra: jest.fn(), setTag: jest.fn() }),
  ),
  Severity: {
    Fatal: "fatal",
    Error: "error",
    Warning: "warning",
    Info: "info",
    Debug: "debug",
  },
}));

// Mock @react-native-google-signin/google-signin
jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: jest.fn().mockResolvedValue({
      user: { id: "test-id", email: "test@example.com", name: "Test User" },
      idToken: "test-id-token",
    }),
    signOut: jest.fn().mockResolvedValue(undefined),
    revokeAccess: jest.fn().mockResolvedValue(undefined),
    isSignedIn: jest.fn().mockResolvedValue(false),
    getCurrentUser: jest.fn().mockResolvedValue(null),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED",
    IN_PROGRESS: "IN_PROGRESS",
    PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE",
  },
}));

// Mock expo-router
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn().mockReturnValue(true),
    setParams: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
  useSegments: () => [],
  usePathname: () => "/",
  Link: "Link",
  Stack: {
    Screen: "Screen",
  },
  Tabs: {
    Screen: "Screen",
  },
  Redirect: "Redirect",
}));

// Mock react-native-gesture-handler
jest.mock("react-native-gesture-handler", () => {
  const View = require("react-native").View;
  return {
    Swipeable: View,
    DrawerLayout: View,
    State: {},
    ScrollView: View,
    Slider: View,
    Switch: View,
    TextInput: View,
    ToolbarAndroid: View,
    ViewPagerAndroid: View,
    DrawerLayoutAndroid: View,
    WebView: View,
    NativeViewGestureHandler: View,
    TapGestureHandler: View,
    FlingGestureHandler: View,
    ForceTouchGestureHandler: View,
    LongPressGestureHandler: View,
    PanGestureHandler: View,
    PinchGestureHandler: View,
    RotationGestureHandler: View,
    RawButton: View,
    BaseButton: View,
    RectButton: View,
    BorderlessButton: View,
    FlatList: View,
    gestureHandlerRootHOC: jest.fn((component) => component),
    Directions: {},
    GestureDetector: View,
    Gesture: {
      Pan: jest.fn(() => ({
        onStart: jest.fn(),
        onUpdate: jest.fn(),
        onEnd: jest.fn(),
      })),
      Tap: jest.fn(() => ({ onStart: jest.fn(), onEnd: jest.fn() })),
      LongPress: jest.fn(() => ({ onStart: jest.fn(), onEnd: jest.fn() })),
      Pinch: jest.fn(() => ({
        onStart: jest.fn(),
        onUpdate: jest.fn(),
        onEnd: jest.fn(),
      })),
      Rotation: jest.fn(() => ({
        onStart: jest.fn(),
        onUpdate: jest.fn(),
        onEnd: jest.fn(),
      })),
    },
  };
});

// Mock Supabase realtime
jest.mock("@supabase/supabase-js", () => {
  const mockChannel = {
    on: jest.fn().mockReturnThis(),
    subscribe: jest.fn().mockReturnValue({ unsubscribe: jest.fn() }),
    unsubscribe: jest.fn(),
  };

  return {
    createClient: jest.fn(() => {
      // Create a single query builder that's fully chainable
      const queryBuilder = {
        select: jest.fn(function () {
          return this;
        }),
        insert: jest.fn(function () {
          return this;
        }),
        update: jest.fn(function () {
          return this;
        }),
        upsert: jest.fn(function () {
          return this;
        }),
        delete: jest.fn(function () {
          return this;
        }),
        eq: jest.fn(function () {
          return this;
        }),
        neq: jest.fn(function () {
          return this;
        }),
        gt: jest.fn(function () {
          return this;
        }),
        gte: jest.fn(function () {
          return this;
        }),
        lt: jest.fn(function () {
          return this;
        }),
        lte: jest.fn(function () {
          return this;
        }),
        like: jest.fn(function () {
          return this;
        }),
        ilike: jest.fn(function () {
          return this;
        }),
        is: jest.fn(function () {
          return this;
        }),
        in: jest.fn(function () {
          return this;
        }),
        contains: jest.fn(function () {
          return this;
        }),
        containedBy: jest.fn(function () {
          return this;
        }),
        range: jest.fn(function () {
          return this;
        }),
        order: jest.fn(function () {
          return this;
        }),
        limit: jest.fn(function () {
          return this;
        }),
        single: jest.fn().mockResolvedValue({ data: null, error: null }),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
        then: jest.fn((resolve) => resolve({ data: [], error: null })),
      };

      return {
        auth: {
          getSession: jest
            .fn()
            .mockResolvedValue({ data: { session: null }, error: null }),
          getUser: jest
            .fn()
            .mockResolvedValue({ data: { user: null }, error: null }),
          signInWithPassword: jest.fn().mockResolvedValue({
            data: { user: null, session: null },
            error: null,
          }),
          signUp: jest.fn().mockResolvedValue({
            data: { user: null, session: null },
            error: null,
          }),
          signOut: jest.fn().mockResolvedValue({ error: null }),
          signInWithOAuth: jest
            .fn()
            .mockResolvedValue({ data: { url: "test-url" }, error: null }),
          resetPasswordForEmail: jest.fn().mockResolvedValue({ error: null }),
          updateUser: jest
            .fn()
            .mockResolvedValue({ data: { user: null }, error: null }),
          onAuthStateChange: jest.fn(() => ({
            data: { subscription: { unsubscribe: jest.fn() } },
          })),
        },
        from: jest.fn(() => queryBuilder),
        channel: jest.fn(() => mockChannel),
        removeChannel: jest.fn(),
        rpc: jest.fn().mockResolvedValue({ data: null, error: null }),
        storage: {
          from: jest.fn(() => ({
            upload: jest
              .fn()
              .mockResolvedValue({ data: { path: "test-path" }, error: null }),
            download: jest
              .fn()
              .mockResolvedValue({ data: new Blob(), error: null }),
            remove: jest.fn().mockResolvedValue({ data: [], error: null }),
            getPublicUrl: jest.fn().mockReturnValue({
              data: { publicUrl: "https://test.com/image.jpg" },
            }),
            list: jest.fn().mockResolvedValue({ data: [], error: null }),
          })),
        },
      };
    }),
  };
});

// Mock @tanstack/react-query
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQuery: jest.fn().mockReturnValue({
    data: undefined,
    error: null,
    isLoading: false,
    isError: false,
    isSuccess: true,
    refetch: jest.fn(),
  }),
  useMutation: jest.fn().mockReturnValue({
    mutate: jest.fn(),
    mutateAsync: jest.fn(),
    isLoading: false,
    isError: false,
    isSuccess: false,
    error: null,
    reset: jest.fn(),
  }),
  useQueryClient: jest.fn().mockReturnValue({
    invalidateQueries: jest.fn(),
    setQueryData: jest.fn(),
    getQueryData: jest.fn(),
    prefetchQuery: jest.fn(),
    cancelQueries: jest.fn(),
    removeQueries: jest.fn(),
  }),
}));

// Global test utilities
global.console = {
  ...console,
  // Suppress console.log in tests unless debugging
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  // Keep warn and error for debugging
  warn: console.warn,
  error: console.error,
};

// Set up global __DEV__ flag
global.__DEV__ = true;

// Mock fetch globally
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({}),
    text: () => Promise.resolve(""),
    blob: () => Promise.resolve(new Blob()),
  }),
);

// Mock Alert
jest.mock("react-native/Libraries/Alert/Alert", () => ({
  alert: jest.fn(),
}));

// Silence React Native warnings in tests
jest.mock("react-native/Libraries/LogBox/LogBox", () => ({
  ignoreLogs: jest.fn(),
  ignoreAllLogs: jest.fn(),
}));
