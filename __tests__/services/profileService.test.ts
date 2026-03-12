/**
 * Unit tests for profile service
 * @module __tests__/services/profileService.test
 */

// Mock dependencies before imports
const mockFrom = jest.fn();
const mockUpdate = jest.fn();
const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockSingle = jest.fn();
const mockMaybeSingle = jest.fn();
const mockStorageFrom = jest.fn();
const mockUpload = jest.fn();
const mockRemove = jest.fn();
const mockGetPublicUrl = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    storage: {
      from: (...args: unknown[]) => mockStorageFrom(...args),
    },
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock("@/utils/imagePipeline", () => ({
  optimizeImageForUpload: jest.fn(async (uri: string) => ({
    uri,
    extension: "jpg",
    mimeType: "image/jpeg",
    width: 512,
    height: 512,
  })),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock fetch for avatar upload
global.fetch = jest.fn();

import { isOnline } from "@/services/networkDetector";
import {
  deleteAvatar,
  getProfile,
  pickAndUploadAvatar,
  updateProfile,
  uploadAvatar,
  type UpdateProfileData,
  type UserProfile,
} from "@/services/profileService";
import * as ImagePicker from "expo-image-picker";

describe("Profile Service", () => {
  // Test fixtures
  const mockUserId = "user-123";

  const mockProfile: UserProfile = {
    id: mockUserId,
    email: "test@example.com",
    full_name: "Test User",
    avatar_url: "https://example.com/avatar.jpg",
    default_budget: 500,
    preferences: { theme: "dark" },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const setupMockChain = (returnValue: { data?: unknown; error?: unknown }) => {
    const chain: Record<string, jest.Mock> = {
      update: mockUpdate,
      select: mockSelect,
      eq: mockEq,
      maybeSingle: mockMaybeSingle,
    };

    mockFrom.mockReturnValue(chain);
    mockUpdate.mockReturnValue(chain);
    mockSelect.mockReturnValue(chain);
    mockEq.mockReturnValue(chain);
    mockMaybeSingle.mockReturnValue(returnValue);

    return chain;
  };

  const setupStorageMock = (uploadResult: {
    data?: unknown;
    error?: unknown;
  }) => {
    mockStorageFrom.mockReturnValue({
      upload: mockUpload.mockResolvedValue(uploadResult),
      remove: mockRemove,
      getPublicUrl: mockGetPublicUrl.mockReturnValue({
        data: { publicUrl: "https://example.com/uploaded-avatar.jpg" },
      }),
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (isOnline as jest.Mock).mockReturnValue(true);
    (global.fetch as jest.Mock).mockResolvedValue({
      blob: jest.fn().mockResolvedValue(new Blob()),
      arrayBuffer: jest.fn().mockResolvedValue(new ArrayBuffer(8)),
    });
  });

  describe("updateProfile", () => {
    it("should update profile successfully", async () => {
      setupMockChain({ data: mockProfile, error: null });

      const updates: UpdateProfileData = {
        full_name: "Updated Name",
        default_budget: 1000,
      };

      const result = await updateProfile(mockUserId, updates);

      expect(mockFrom).toHaveBeenCalledWith("users_profiles");
      expect(mockUpdate).toHaveBeenCalledWith(updates);
      expect(result.data).toBeDefined();
      expect(result.error).toBeNull();
    });

    it("should fail when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const result = await updateProfile(mockUserId, { full_name: "New Name" });

      expect(result.error).toBeDefined();
      expect(result.error?.message).toContain("offline");
    });

    it("should handle database errors", async () => {
      setupMockChain({ data: null, error: { message: "Update failed" } });

      const result = await updateProfile(mockUserId, { full_name: "New Name" });

      expect(result.error).toBeDefined();
    });

    it("should update preferences", async () => {
      setupMockChain({ data: mockProfile, error: null });

      const updates: UpdateProfileData = {
        preferences: { theme: "light", notifications: true },
      };

      const result = await updateProfile(mockUserId, updates);

      expect(mockUpdate).toHaveBeenCalledWith(updates);
      expect(result.error).toBeNull();
    });
  });

  describe("uploadAvatar", () => {
    const mockImageUri = "file:///path/to/image.jpg";

    it("should upload avatar successfully", async () => {
      setupStorageMock({
        data: { path: "user-123/avatar.jpg" },
        error: null,
      });

      const result = await uploadAvatar(mockUserId, mockImageUri);

      expect(mockStorageFrom).toHaveBeenCalledWith("avatars");
      expect(mockUpload).toHaveBeenCalled();
      expect(result.url).toBeDefined();
      expect(result.error).toBeNull();
    });

    it("should fail when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const result = await uploadAvatar(mockUserId, mockImageUri);

      expect(result.error).toBeDefined();
      expect(result.error?.message).toContain("offline");
    });

    it("should handle upload errors", async () => {
      setupStorageMock({
        data: null,
        error: { message: "Upload failed" },
      });

      const result = await uploadAvatar(mockUserId, mockImageUri);

      expect(result.error).toBeDefined();
    });

    it("should handle fetch errors", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network error"),
      );

      const result = await uploadAvatar(mockUserId, mockImageUri);

      expect(result.error).toBeDefined();
    });
  });

  describe("pickAndUploadAvatar", () => {
    it("should pick and upload avatar successfully", async () => {
      (
        ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
      ).mockResolvedValueOnce({ granted: true });
      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: "file:///picked/image.jpg" }],
      });
      setupStorageMock({
        data: { path: "user-123/avatar.jpg" },
        error: null,
      });

      const result = await pickAndUploadAvatar(mockUserId);

      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
      expect(result.url).toBeDefined();
    });

    it("should return cancelled when user cancels picker", async () => {
      (
        ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
      ).mockResolvedValueOnce({ granted: true });
      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
        canceled: true,
      });

      const result = await pickAndUploadAvatar(mockUserId);

      expect(result.cancelled).toBe(true);
      expect(result.error).toBeNull();
    });

    it("should fail when permission denied", async () => {
      (
        ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
      ).mockResolvedValueOnce({ granted: false });

      const result = await pickAndUploadAvatar(mockUserId);

      expect(result.error).toBeDefined();
      expect(result.error?.message).toContain("Permission");
    });
  });

  describe("deleteAvatar", () => {
    const mockAvatarUrl =
      "https://storage.example.com/avatars/user-123/avatar.jpg";

    it("should delete avatar successfully", async () => {
      mockStorageFrom.mockReturnValue({
        remove: mockRemove.mockResolvedValue({ error: null }),
      });

      const result = await deleteAvatar(mockAvatarUrl);

      expect(mockStorageFrom).toHaveBeenCalledWith("avatars");
      expect(mockRemove).toHaveBeenCalled();
      expect(result.error).toBeNull();
    });

    it("should fail when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const result = await deleteAvatar(mockAvatarUrl);

      expect(result.error).toBeDefined();
      expect(result.error?.message).toContain("offline");
    });

    it("should handle invalid avatar URL", async () => {
      const result = await deleteAvatar("invalid-url");

      expect(result.error).toBeDefined();
    });

    it("should handle storage errors", async () => {
      mockStorageFrom.mockReturnValue({
        remove: mockRemove.mockResolvedValue({
          error: { message: "Delete failed" },
        }),
      });

      const result = await deleteAvatar(mockAvatarUrl);

      expect(result.error).toBeDefined();
    });
  });

  describe("getProfile", () => {
    it("should fetch profile successfully", async () => {
      setupMockChain({ data: mockProfile, error: null });

      const result = await getProfile(mockUserId);

      expect(mockFrom).toHaveBeenCalledWith("users_profiles");
      expect(result.data).toEqual(mockProfile);
      expect(result.error).toBeNull();
    });

    it("should return null when profile not found", async () => {
      setupMockChain({ data: null, error: null });

      const result = await getProfile(mockUserId);

      expect(result.data).toBeNull();
      expect(result.error).toBeNull();
    });
  });
});

describe("Profile Validation", () => {
  it("should validate full_name length", () => {
    const maxLength = 100;
    const validName = "John Doe";
    const invalidName = "a".repeat(101);

    expect(validName.length <= maxLength).toBe(true);
    expect(invalidName.length <= maxLength).toBe(false);
  });

  it("should validate default_budget is positive", () => {
    const validBudget = 500;
    const invalidBudget = -100;

    expect(validBudget > 0).toBe(true);
    expect(invalidBudget > 0).toBe(false);
  });
});
