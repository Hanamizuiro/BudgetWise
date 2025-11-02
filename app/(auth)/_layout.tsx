import { Stack } from 'expo-router';
import React from 'react';

/**
 * Authentication Flow Layout
 * Handles login, registration, password reset, and OAuth callbacks
 * Prevents back navigation and gestures for security
 */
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
          title: 'Login',
        }}
      />
      <Stack.Screen 
        name="register"
        options={{
          title: 'Register',
        }}
      />
      <Stack.Screen 
        name="forgot-password"
        options={{
          title: 'Forgot Password',
        }}
      />
      <Stack.Screen 
        name="reset-password"
        options={{
          title: 'Reset Password',
        }}
      />
      <Stack.Screen 
        name="callback"
        options={{
          title: 'Authenticating...',
        }}
      />
    </Stack>
  );
}
