/**
 * Unit tests for authentication service
 * @module __tests__/services/authService.test
 */

import type { AuthError, Session, User } from "@supabase/supabase-js";
import { Platform } from "react-native";

// Mock dependencies before imports
const mockSignUp = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockSignOut = jest.fn();
const mockSignInWithOAuth = jest.fn();
const mockGetSession = jest.fn();
const mockSetSession = jest.fn();
const mockResetPasswordForEmail = jest.fn();
const mockUpdateUser = jest.fn();
const mockFrom = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    auth: {
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      signInWithOAuth: (...args: unknown[]) => mockSignInWithOAuth(...args),
      getSession: () => mockGetSession(),
      setSession: (...args: unknown[]) => mockSetSession(...args),
      resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args),
      updateUser: (...args: unknown[]) => mockUpdateUser(...args),
    },
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));

jest.mock("@/services/googleSignIn", () => ({
  signInWithGoogleNative: jest.fn(),
  signOutFromGoogle: jest.fn(),
}));

jest.mock("@/services/offlineCache", () => ({
  clearAllCaches: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Import after mocks
import {
    getCurrentSession,
    getCurrentUser,
    resetPassword,
    signIn,
    signInWithGoogle,
    signOut,
    signUp,
    updatePassword,
} from "@/services/authService";
import { signInWithGoogleNative, signOutFromGoogle } from "@/services/googleSignIn";
import { clearAllCaches } from "@/services/offlineCache";

describe("Auth Service", () => {
  // Test fixtures
  const mockUser: User = {
    id: "user-123",
    email: "test@example.com",
    email_confirmed_at: new Date().toISOString(),
    app_metadata: {},
    user_metadata: { full_name: "Test User" },
    aud: "authenticated",
    created_at: new Date().toISOString(),
  };

  const mockSession: Session = {
    access_token: "access-token-123",
    refresh_token: "refresh-token-123",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: mockUser,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset Platform.OS for each test
    (Platform as any).OS = "ios";
  });

  describe("signUp", () => {
    it("should successfully sign up a new user", async () => {
      mockSignUp.mockResolvedValueOnce({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockResolvedValueOnce({ data: null, error: null }),
      });

      const result = await signUp("test@example.com", "password123", "Test User");

      expect(result.user).toEqual(mockUser);
      expect(result.session).toEqual(mockSession);
      expect(result.error).toBeNull();
      expect(mockSignUp).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "password123",
        options: expect.objectContaining({
          data: {
            full_name: "Test User",
            needs_preferences: true,
          },
        }),
      });
    });

    it("should handle signup error", async () => {
      const authError = new Error("Email already registered") as AuthError;
      mockSignUp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: authError,
      });

      const result = await signUp("existing@example.com", "password123");

      expect(result.user).toBeNull();
      expect(result.session).toBeNull();
      expect(result.error).toEqual(authError);
    });

    it("should create profile after successful signup", async () => {
      const mockInsert = jest.fn().mockResolvedValueOnce({ data: null, error: null });
      mockFrom.mockReturnValueOnce({ insert: mockInsert });

      mockSignUp.mockResolvedValueOnce({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      await signUp("test@example.com", "password123", "Test User");

      expect(mockFrom).toHaveBeenCalledWith("users_profiles");
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          id: mockUser.id,
          email: mockUser.email,
          full_name: "Test User",
        })
      );
    });

    it("should handle profile creation error gracefully", async () => {
      mockSignUp.mockResolvedValueOnce({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      mockFrom.mockReturnValueOnce({
        insert: jest.fn().mockRejectedValueOnce(new Error("Database error")),
      });

      // Should not throw - profile error is logged but doesn't fail signup
      const result = await signUp("test@example.com", "password123");

      expect(result.user).toEqual(mockUser);
      expect(result.session).toEqual(mockSession);
    });
  });

  describe("signIn", () => {
    it("should successfully sign in with email/password", async () => {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await signIn("test@example.com", "password123");

      expect(result.user).toEqual(mockUser);
      expect(result.session).toEqual(mockSession);
      expect(result.error).toBeNull();
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "password123",
      });
    });

    it("should handle invalid credentials", async () => {
      const authError = new Error("Invalid login credentials") as AuthError;
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: authError,
      });

      const result = await signIn("test@example.com", "wrongpassword");

      expect(result.user).toBeNull();
      expect(result.session).toBeNull();
      expect(result.error).toEqual(authError);
    });

    it("should handle unverified email", async () => {
      const authError = new Error("Email not confirmed") as AuthError;
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: authError,
      });

      const result = await signIn("test@example.com", "password123");

      expect(result.error?.message).toContain("verify your email");
    });

    it("should sign out user with unconfirmed email", async () => {
      const unconfirmedUser = { ...mockUser, email_confirmed_at: null };
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: unconfirmedUser, session: mockSession },
        error: null,
      });
      mockSignOut.mockResolvedValueOnce({ error: null });

      const result = await signIn("test@example.com", "password123");

      expect(mockSignOut).toHaveBeenCalled();
      expect(result.error?.message).toContain("verify your email");
    });
  });

  describe("signInWithGoogle", () => {
    it("should use native Google Sign-In on Android", async () => {
      (Platform as any).OS = "android";
      (signInWithGoogleNative as jest.Mock).mockResolvedValueOnce({
        user: mockUser,
        session: mockSession,
        error: null,
      });

      const result = await signInWithGoogle();

      expect(signInWithGoogleNative).toHaveBeenCalled();
      expect(result.user).toEqual(mockUser);
      expect(result.session).toEqual(mockSession);
    });

    it("should use native Google Sign-In on iOS", async () => {
      (Platform as any).OS = "ios";
      (signInWithGoogleNative as jest.Mock).mockResolvedValueOnce({
        user: mockUser,
        session: mockSession,
        error: null,
      });

      const result = await signInWithGoogle();

      expect(signInWithGoogleNative).toHaveBeenCalled();
      expect(result.user).toEqual(mockUser);
    });

    it("should handle native Google Sign-In errors", async () => {
      (Platform as any).OS = "android";
      const googleError = new Error("Google Sign-In cancelled");
      (signInWithGoogleNative as jest.Mock).mockResolvedValueOnce({
        user: null,
        session: null,
        error: googleError,
      });

      const result = await signInWithGoogle();

      expect(result.error).toEqual(googleError);
    });
  });

  describe("signOut", () => {
    it("should successfully sign out", async () => {
      mockSignOut.mockResolvedValueOnce({ error: null });
      (signOutFromGoogle as jest.Mock).mockResolvedValueOnce(undefined);

      const result = await signOut();

      expect(result.error).toBeNull();
      expect(mockSignOut).toHaveBeenCalled();
      expect(clearAllCaches).toHaveBeenCalled();
    });

    it("should handle sign out error", async () => {
      const signOutError = new Error("Sign out failed") as AuthError;
      mockSignOut.mockResolvedValueOnce({ error: signOutError });

      const result = await signOut();

      expect(result.error).toEqual(signOutError);
    });

    it("should clear caches even on error", async () => {
      mockSignOut.mockResolvedValueOnce({ error: new Error("Error") });
      (signOutFromGoogle as jest.Mock).mockResolvedValueOnce(undefined);

      await signOut();

      expect(clearAllCaches).toHaveBeenCalled();
    });
  });

  describe("resetPassword", () => {
    it("should send password reset email", async () => {
      mockResetPasswordForEmail.mockResolvedValueOnce({
        data: {},
        error: null,
      });

      const result = await resetPassword("test@example.com");

      expect(result.error).toBeNull();
      expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
        "test@example.com",
        expect.any(Object)
      );
    });

    it("should handle reset email error", async () => {
      const resetError = new Error("User not found") as AuthError;
      mockResetPasswordForEmail.mockResolvedValueOnce({
        data: null,
        error: resetError,
      });

      const result = await resetPassword("nonexistent@example.com");

      expect(result.error).toEqual(resetError);
    });
  });

  describe("resetPassword", () => {
    it("should reset password with new value", async () => {
      mockUpdateUser.mockResolvedValueOnce({
        data: { user: mockUser },
        error: null,
      });

      const result = await resetPassword("newPassword123");

      expect(result.error).toBeNull();
      expect(mockUpdateUser).toHaveBeenCalledWith({
        password: "newPassword123",
      });
    });

    it("should handle weak password error", async () => {
      const weakPasswordError = new Error("Password too weak") as AuthError;
      mockUpdateUser.mockResolvedValueOnce({
        data: { user: null },
        error: weakPasswordError,
      });

      const result = await resetPassword("weak");

      expect(result.error).toEqual(weakPasswordError);
    });
  });

  describe("updatePassword", () => {
    it("should update password successfully", async () => {
      mockUpdateUser.mockResolvedValueOnce({
        data: { user: mockUser },
        error: null,
      });

      const result = await updatePassword("newPassword456");

      expect(result.error).toBeNull();
      expect(mockUpdateUser).toHaveBeenCalledWith({
        password: "newPassword456",
      });
    });
  });

  describe("getCurrentUser", () => {
    it("should return current user from session", async () => {
      mockGetSession.mockResolvedValueOnce({
        data: { session: mockSession },
        error: null,
      });

      const user = await getCurrentUser();

      expect(user).toEqual(mockUser);
    });

    it("should return null when no session", async () => {
      mockGetSession.mockResolvedValueOnce({
        data: { session: null },
        error: null,
      });

      const user = await getCurrentUser();

      expect(user).toBeNull();
    });
  });

  describe("getCurrentSession", () => {
    it("should return current session", async () => {
      mockGetSession.mockResolvedValueOnce({
        data: { session: mockSession },
        error: null,
      });

      const session = await getCurrentSession();

      expect(session).toEqual(mockSession);
    });

    it("should return null when no session", async () => {
      mockGetSession.mockResolvedValueOnce({
        data: { session: null },
        error: null,
      });

      const session = await getCurrentSession();

      expect(session).toBeNull();
    });
  });

});

describe("Auth Error Messages", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should provide user-friendly message for email not confirmed", async () => {
    const mockSignInWithPassword = jest.fn().mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Email not confirmed" },
    });

    jest.mock("@/services/supabase", () => ({
      supabase: {
        auth: {
          signInWithPassword: mockSignInWithPassword,
        },
      },
    }));

    // The service should translate this to a user-friendly message
    const result = await signIn("test@example.com", "password");
    expect(result.error?.message).toContain("verify");
  });
});
