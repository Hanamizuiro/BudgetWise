import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerBackVisible: false,
        gestureEnabled: false,
        animation: 'none',
      }}
    >
      <Stack.Screen 
        name="login" 
        options={{
          headerShown: false,
          headerBackVisible: false,
        }}
      />
      <Stack.Screen 
        name="register"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen 
        name="forgot-password"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen 
        name="callback"
        options={{
          headerShown: false,
        }}
      />
    </Stack>
  );
}
