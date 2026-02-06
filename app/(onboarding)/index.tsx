import OnboardingSlide from "@/components/features/onboarding/OnboardingSlide";
import PaginationDots from "@/components/features/onboarding/PaginationDots";
import { ThemedButton, ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { FLATLIST_CONFIG_SMALL } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import {
    Animated,
    Dimensions,
    FlatList,
    StyleSheet,
        View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

const { width } = Dimensions.get("window");

const ONBOARDING_DATA = [
  {
    id: "1",
    icon: "map-outline" as const,
    title: "Discover Nearby Stores",
    description:
      "Find amazing food or stores around you with our interactive map.",
  },
  {
    id: "2",
    icon: "wallet-outline" as const,
    title: "Stay Within Budget",
    description: "Look up food within your budget by inputting your money. ",
  },
  {
    id: "3",
    icon: "star-outline" as const,
    title: "Save Your Favorites",
    description:
      "Review stores, save your favorites, and share your experiences.",
  },
];

export default function OnboardingScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const slidesRef = useRef<FlatList>(null);

  const viewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index || 0);
    }
  }).current;

  const viewConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const handleGetStarted = async () => {
    try {
      logger.log("[Onboarding] handleGetStarted - START");
      // Mark onboarding as completed
      await AsyncStorage.setItem("hasCompletedOnboarding", "true");
      logger.log("[Onboarding] AsyncStorage set to true");
      logger.log("[Onboarding] Onboarding completed, navigating to login");
      // Use replace to prevent going back to onboarding
      logger.log("[Onboarding] Calling router.replace");
      router.replace("/(auth)/login");
      logger.log("[Onboarding] router.replace called");
    } catch (error) {
      logger.error("[Onboarding] Error saving onboarding status:", error);
    }
  };

  const handleSkip = async () => {
    try {
      logger.log("[Onboarding] handleSkip - START");
      await AsyncStorage.setItem("hasCompletedOnboarding", "true");
      logger.log("[Onboarding] AsyncStorage set to true");
      logger.log("[Onboarding] Onboarding skipped, navigating to login");
      // Use replace to prevent going back to onboarding
      logger.log("[Onboarding] Calling router.replace");
      router.replace("/(auth)/login");
      logger.log("[Onboarding] router.replace called");
    } catch (error) {
      logger.error("[Onboarding] Error saving onboarding status:", error);
    }
  };

  const isLastSlide = currentIndex === ONBOARDING_DATA.length - 1;

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {/* Skip button */}
      {!isLastSlide && (
        <SimplePressable style={styles.skipButton} onPress={handleSkip}>
          <ThemedText
            variant="body"
            style={{ color: theme.colors.textSecondary }}
          >
            Skip
          </ThemedText>
        </SimplePressable>
      )}

      {/* Slides */}
      <FlatList
        data={ONBOARDING_DATA}
        renderItem={({ item }) => (
          <OnboardingSlide
            icon={item.icon}
            title={item.title}
            description={item.description}
          />
        )}
        horizontal
        showsHorizontalScrollIndicator={false}
        pagingEnabled
        bounces={false}
        keyExtractor={(item) => item.id}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false },
        )}
        scrollEventThrottle={32}
        onViewableItemsChanged={viewableItemsChanged}
        viewabilityConfig={viewConfig}
        ref={slidesRef}
        {...FLATLIST_CONFIG_SMALL}
      />

      {/* Pagination Dots */}
      <PaginationDots data={ONBOARDING_DATA} scrollX={scrollX} width={width} />

      {/* Get Started Button - Only on last slide */}
      <View style={styles.buttonContainer}>
        {isLastSlide ? (
          <ThemedButton
            variant="primary"
            onPress={handleGetStarted}
            style={styles.button}
          >
            <View style={styles.buttonContent}>
              <ThemedText
                variant="body"
                style={{
                  color: theme.colors.textInverse,
                  fontWeight: "600",
                  fontSize: 16,
                }}
              >
                Get Started
              </ThemedText>
              <Ionicons
                name="arrow-forward"
                size={20}
                color={theme.colors.textInverse}
              />
            </View>
          </ThemedButton>
        ) : (
          <View style={styles.buttonPlaceholder} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skipButton: {
    position: "absolute",
    top: 50,
    right: 20,
    zIndex: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  buttonContainer: {
    paddingHorizontal: 40,
    paddingBottom: 50,
    minHeight: 100,
  },
  button: {
    paddingVertical: 16,
    borderRadius: 12,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonPlaceholder: {
    height: 56,
  },
});

