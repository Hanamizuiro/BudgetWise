import { AppSettings, getMapStyleURL } from "@/services/appSettings";
import { storage } from "@/services/mmkvStorage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface AppSettingsState extends AppSettings {
  // Actions
  setSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  setMapStyle: (style: AppSettings["mapStyle"]) => void;
}

const mmkvStorage = {
  getItem: (name: string): string | null => {
    const value = storage.getString(name);
    return value ?? null;
  },
  setItem: (name: string, value: string): void => {
    storage.set(name, value);
  },
  removeItem: (name: string): void => {
    storage.remove(name);
  },
};

export const useAppSettingsStore = create<AppSettingsState>()(
  persist(
    (set) => ({
      // Initial state
      allowReviewImages: true,
      showGpsAccuracy: true,
      dataSaverMode: false,
      wifiOnlySync: false,
      mapStyle: "streets",

      // Actions
      setSetting: (key, value) => set((state) => ({ ...state, [key]: value })),
      setMapStyle: (style) => set({ mapStyle: style }),
    }),
    {
      name: "app-settings-store",
      storage: createJSONStorage(() => mmkvStorage),
      onRehydrateStorage: () => (state) => {
        // One-time migration from secureStorage to MMKV if needed
        if (state) {
          const hasMigrated = storage.getBoolean("app_settings_migrated");
          if (!hasMigrated) {
            import("@/services/appSettings").then(async (module) => {
              try {
                const oldSettings = await module.getAllSettings();
                state.setSetting("allowReviewImages", oldSettings.allowReviewImages);
                state.setSetting("showGpsAccuracy", oldSettings.showGpsAccuracy);
                state.setSetting("dataSaverMode", oldSettings.dataSaverMode);
                state.setSetting("wifiOnlySync", oldSettings.wifiOnlySync);
                state.setSetting("mapStyle", oldSettings.mapStyle);
                storage.set("app_settings_migrated", true);
                console.log("[AppSettingsStore] Migrated settings from secureStorage");
              } catch (error) {
                console.error("[AppSettingsStore] Migration failed:", error);
              }
            });
          }
        }
      },
    }
  )
);

/**
 * Hook to get the current map style URL reactively
 */
export const useMapStyleURL = () => {
  const mapStyle = useAppSettingsStore((state) => state.mapStyle);
  return getMapStyleURL(mapStyle);
};
