import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from 'react';
import { Animated, StyleSheet, View } from 'react-native';

interface PaginationDotsProps {
  data: any[];
  scrollX: Animated.Value;
  width: number;
}

export default function PaginationDots({ data, scrollX, width }: PaginationDotsProps) {
  const { theme } = useTheme();

  return (
    <View style={styles.container}>
      {data.map((_, index) => {
        const inputRange = [(index - 1) * width, index * width, (index + 1) * width];
        
        const dotWidth = scrollX.interpolate({
          inputRange,
          outputRange: [8, 24, 8],
          extrapolate: 'clamp',
        });

        const opacity = scrollX.interpolate({
          inputRange,
          outputRange: [0.3, 1, 0.3],
          extrapolate: 'clamp',
        });

        return (
          <Animated.View
            key={index}
            style={[
              styles.dot,
              {
                width: dotWidth,
                backgroundColor: theme.colors.primary,
                opacity,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 64,
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
});
