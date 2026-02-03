/**
 * Unit tests for validation utilities
 * @module __tests__/utils/validation.test
 */

import {
  sanitizeInput,
  validateEmail,
  validateNumber,
  validatePassword,
  validatePhoneNumber,
  validateUrl,
} from "@/utils/validation";

describe("Validation Utilities", () => {
  describe("validateEmail", () => {
    it("should return true for valid email addresses", () => {
      expect(validateEmail("test@example.com")).toBe(true);
      expect(validateEmail("user.name@domain.co")).toBe(true);
      expect(validateEmail("user+tag@example.org")).toBe(true);
    });

    it("should return false for invalid email addresses", () => {
      expect(validateEmail("")).toBe(false);
      expect(validateEmail("invalid")).toBe(false);
      expect(validateEmail("invalid@")).toBe(false);
      expect(validateEmail("@domain.com")).toBe(false);
      // Note: user@domain is technically valid per RFC 5322 (single-label domains exist)
      // so we don't test for it being invalid
      expect(validateEmail("user name@domain.com")).toBe(false);
    });

    it("should trim whitespace before validation", () => {
      expect(validateEmail("  test@example.com  ")).toBe(true);
    });
  });

  describe("validatePassword", () => {
    it("should return null for valid passwords", () => {
      expect(validatePassword("Password1")).toBeNull();
      expect(validatePassword("MySecure123")).toBeNull();
      expect(validatePassword("StrongP@ss1")).toBeNull();
    });

    it("should return error message for short passwords", () => {
      const result = validatePassword("Pass1");
      expect(result).toContain("at least 8 characters");
    });

    it("should return error message for passwords without uppercase", () => {
      const result = validatePassword("password123");
      expect(result).toContain("uppercase letter");
    });

    it("should return error message for passwords without lowercase", () => {
      const result = validatePassword("PASSWORD123");
      expect(result).toContain("lowercase letter");
    });

    it("should return error message for passwords without numbers", () => {
      const result = validatePassword("PasswordOnly");
      expect(result).toContain("number");
    });
  });

  describe("sanitizeInput", () => {
    it("should trim leading and trailing whitespace", () => {
      expect(sanitizeInput("  hello  ")).toBe("hello");
    });

    it("should collapse multiple spaces into one", () => {
      expect(sanitizeInput("hello    world")).toBe("hello world");
    });

    it("should handle empty strings", () => {
      expect(sanitizeInput("")).toBe("");
      expect(sanitizeInput("   ")).toBe("");
    });
  });

  describe("validatePhoneNumber", () => {
    it("should return true for valid Philippine phone numbers", () => {
      expect(validatePhoneNumber("09123456789")).toBe(true);
      expect(validatePhoneNumber("+639123456789")).toBe(true);
    });

    it("should return false for invalid phone numbers", () => {
      expect(validatePhoneNumber("")).toBe(false);
      expect(validatePhoneNumber("1234567890")).toBe(false);
      // Note: 0812345678 is valid in Philippines (08 is a valid prefix for some carriers)
      // using libphonenumber-js which validates real carrier patterns
      expect(validatePhoneNumber("+1234567890")).toBe(false);
      expect(validatePhoneNumber("abc")).toBe(false);
    });

    it("should ignore spaces in phone numbers", () => {
      expect(validatePhoneNumber("09 123 456 789")).toBe(true);
    });
  });

  describe("validateUrl", () => {
    it("should return true for valid URLs", () => {
      expect(validateUrl("https://example.com")).toBe(true);
      expect(validateUrl("http://example.com/path")).toBe(true);
      expect(validateUrl("https://sub.domain.com:8080/path?query=1")).toBe(
        true
      );
    });

    it("should return false for invalid URLs", () => {
      expect(validateUrl("")).toBe(false);
      expect(validateUrl("not a url")).toBe(false);
      expect(validateUrl("example.com")).toBe(false);
    });
  });

  describe("validateNumber", () => {
    it("should return null for valid numbers", () => {
      expect(validateNumber("123")).toBeNull();
      expect(validateNumber("45.67")).toBeNull();
      expect(validateNumber("-10")).toBeNull();
    });

    it("should return error for non-numeric values", () => {
      const result = validateNumber("abc");
      expect(result).toContain("valid number");
    });

    it("should validate minimum value", () => {
      const result = validateNumber("5", 10);
      expect(result).toContain("at least 10");
    });

    it("should validate maximum value", () => {
      const result = validateNumber("100", undefined, 50);
      expect(result).toContain("not exceed 50");
    });

    it("should return null when within range", () => {
      expect(validateNumber("25", 10, 50)).toBeNull();
    });
  });
});
