module.exports = () => {
  return {
    expo: {
      name: "Budget Wise",
      slug: "BudgetWise",
      version: "1.0.0",
      orientation: "portrait",
      icon: "./assets/images/logo-bg.png",
      scheme: "budgetwise",
      userInterfaceStyle: "automatic",
      splash: {
        image: "./assets/images/logo-bg.png",
        resizeMode: "contain",
        backgroundColor: "#FFFFFF",
        dark: {
          image: "./assets/images/logo.png",
          resizeMode: "contain",
          backgroundColor: "#1a1a1a",
        },
      },
      newArchEnabled: true,
      ios: {
        bundleIdentifier: "com.budgetwise.app",
        buildNumber: "1",
        supportsTablet: true,
        icon: "./assets/images/logo-bg.png",
        associatedDomains: ["applinks:agadhjybuvyshbcdlskc.supabase.co"],
        infoPlist: {
          NSLocationWhenInUseUsageDescription:
            "BudgetWise needs your location to show nearby restaurants and provide navigation.",
          NSLocationAlwaysUsageDescription:
            "BudgetWise needs your location to provide turn-by-turn navigation to restaurants.",
          NSCameraUsageDescription:
            "BudgetWise needs camera access to take photos of restaurants and upload them.",
          NSPhotoLibraryUsageDescription:
            "BudgetWise needs access to your photo library to select and upload restaurant images.",
          NSPhotoLibraryAddUsageDescription:
            "BudgetWise needs permission to save restaurant photos to your library.",
          CFBundleURLTypes: [
            {
              CFBundleURLSchemes: [
                "budgetwise",
                "com.googleusercontent.apps.1031486348087-8id2i7c03lokfqjo3a5gu02lrl87e3h0",
              ],
            },
          ],
          ITSAppUsesNonExemptEncryption: false,
        },
      },
      android: {
        adaptiveIcon: {
          foregroundImage: "./assets/images/logo-bg.png",
          backgroundColor: "#ffffff",
        },
        googleServicesFile: "./google-services.json",
        edgeToEdgeEnabled: true,
        predictiveBackGestureEnabled: false,
        permissions: [
          "android.permission.ACCESS_COARSE_LOCATION",
          "android.permission.ACCESS_FINE_LOCATION",
        ],
        intentFilters: [
          {
            action: "VIEW",
            autoVerify: true,
            data: [
              {
                scheme: "https",
                host: "*.supabase.co",
                pathPrefix: "/auth/v1/verify",
              },
            ],
            category: ["BROWSABLE", "DEFAULT"],
          },
        ],
        softwareKeyboardLayoutMode: "adjustResize",
      },
      web: {
        output: "static",
        bundler: "metro",
      },
      plugins: [
        "expo-router",
        [
          "@rnmapbox/maps",
          {
            RNMAPBOX_MAPS_DOWNLOAD_TOKEN:
              process.env.RNMAPBOX_MAPS_DOWNLOAD_TOKEN ||
              process.env.EXPO_PUBLIC_MAPBOX_DOWNLOAD_TOKEN,
          },
        ],
        [
          "expo-location",
          {
            locationWhenInUsePermission: "Show current location on map.",
          },
        ],
        "expo-font",
        "expo-web-browser",
        "expo-secure-store",
        [
          "expo-local-authentication",
          {
            faceIDPermission:
              "Allow BudgetWise to use Face ID for secure authentication.",
          },
        ],
        [
          "expo-notifications",
          {
            defaultChannel: "general",
          },
        ],
        // Sentry for error tracking (free tier: 5,000 errors/month)
        // NOTE: This plugin requires a development build (not Expo Go)
        // Enabled for all environments: development, preview, and production
        ...(process.env.EXPO_PUBLIC_SENTRY_DSN
          ? [
              [
                "@sentry/react-native/expo",
                {
                  organization: process.env.SENTRY_ORG || "thesisgroup",
                  project: process.env.SENTRY_PROJECT || "budgetwise",
                  // Upload source maps based on environment
                  uploadSourceMaps:
                    process.env.SENTRY_UPLOAD_ENABLED === "true",
                  // Set appropriate environment
                  environment: process.env.EAS_BUILD_PROFILE || "development",
                },
              ],
            ]
          : []),
      ],
      experiments: {
        typedRoutes: true,
        reactCompiler: true,
      },
      extra: {
        router: {},
        eas: {
          projectId: "3db7e316-51ea-40a5-b2ba-dcb15f8dab2b",
        },
        // Build environment info
        EAS_BUILD_PROFILE: process.env.EAS_BUILD_PROFILE,
        // Sentry DSN for error tracking (free tier) - accessible at runtime
        SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
        EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
        // Map EAS Secrets to app config so they're accessible at runtime
        EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
        EXPO_PUBLIC_SUPABASE_ANON_KEY:
          process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
        EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN:
          process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN,
        EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID:
          process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
        EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:
          process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
        EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID:
          process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
        EXPO_PUBLIC_MAPBOX_DOWNLOAD_TOKEN:
          process.env.EXPO_PUBLIC_MAPBOX_DOWNLOAD_TOKEN,
      },
    },
  };
};
