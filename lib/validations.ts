/**
 * Zod Validation Schemas
 *
 * Type-safe validation schemas for forms and data
 * Works seamlessly with react-hook-form via @hookform/resolvers
 *
 * Usage:
 * ```tsx
 * import { useForm } from 'react-hook-form';
 * import { zodResolver } from '@hookform/resolvers/zod';
 * import { loginSchema, type LoginFormData } from '@/lib/validations';
 *
 * const { control, handleSubmit } = useForm<LoginFormData>({
 *   resolver: zodResolver(loginSchema),
 * });
 * ```
 */

import { z } from "zod";
import {
  validateBusinessHours,
  validatePhilippinePhone,
} from "@/utils/validation";

// ============================================================================
// Auth Schemas
// ============================================================================

/**
 * Login form validation
 */
export const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Please enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required")
    .min(6, "Password must be at least 6 characters"),
});

export type LoginFormData = z.infer<typeof loginSchema>;

/**
 * Common/weak passwords to reject for security
 */
const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "123456",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty",
  "abc123",
  "letmein",
  "welcome",
  "admin",
  "iloveyou",
  "monkey",
  "dragon",
  "master",
  "sunshine",
  "princess",
  "football",
  "baseball",
  "budgetwise",
  "budget123",
]);

/**
 * Registration form validation
 * Enhanced with stronger password requirements for security
 */
export const registerSchema = z
  .object({
    fullName: z
      .string()
      .min(1, "Full name is required")
      .min(2, "Name must be at least 2 characters")
      .max(50, "Name is too long")
      .regex(/^[a-zA-Z\s\-'.]+$/, "Name contains invalid characters"),
    email: z
      .string()
      .min(1, "Email is required")
      .email("Please enter a valid email address")
      .max(254, "Email is too long"),
    password: z
      .string()
      .min(1, "Password is required")
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long")
      .regex(/[a-z]/, "Password must contain at least one lowercase letter")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[0-9]/, "Password must contain at least one number")
      .regex(/[0-9]/, "Password must contain at least one number")
      .refine(
        (val) => !COMMON_PASSWORDS.has(val.toLowerCase()),
        "Password is too common. Please choose a more unique password",
      )
      .refine(
        (val) => !/(.)\1{2,}/.test(val),
        "Password should not contain repeated characters (e.g., 'aaa')",
      ),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type RegisterFormData = z.infer<typeof registerSchema>;

/**
 * Forgot password form validation
 */
export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Please enter a valid email address"),
});

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

/**
 * Reset password form validation
 * Enhanced with stronger password requirements
 */
export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(1, "Password is required")
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long")
      .regex(/[a-z]/, "Password must contain at least one lowercase letter")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[0-9]/, "Password must contain at least one number")
      .regex(/[0-9]/, "Password must contain at least one number")
      .refine(
        (val) => !COMMON_PASSWORDS.has(val.toLowerCase()),
        "Password is too common. Please choose a more unique password",
      ),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

/**
 * Change password form validation
 * Enhanced with stronger password requirements
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(1, "New password is required")
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long")
      .regex(/[a-z]/, "Password must contain at least one lowercase letter")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[0-9]/, "Password must contain at least one number")
      .regex(/[0-9]/, "Password must contain at least one number")
      .refine(
        (val) => !COMMON_PASSWORDS.has(val.toLowerCase()),
        "Password is too common. Please choose a more unique password",
      ),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from current password",
    path: ["newPassword"],
  });

export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;

// ============================================================================
// Restaurant Submission Schema
// ============================================================================

/**
 * Submit spot form validation
 */
export const submitSpotSchema = z.object({
  name: z
    .string()
    .min(1, "Restaurant name is required")
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),
  description: z
    .string()
    .min(1, "Description is required")
    .min(10, "Description must be at least 10 characters")
    .max(500, "Description is too long"),
  address: z
    .string()
    .min(1, "Address is required")
    .min(5, "Address must be at least 5 characters"),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  phone: z
    .string()
    .optional()
    .refine(
      (val) => !val || validatePhilippinePhone(val),
      "Please enter a valid phone number",
    ),
  website: z
    .string()
    .url("Please enter a valid URL (e.g., https://example.com)")
    .optional()
    .or(z.literal("")),
  priceMin: z.number().min(0, "Price must be positive"),
  priceMax: z.number().min(0, "Price must be positive"),
  cuisineType: z.string().min(1, "Please select a cuisine type"),
  openingHours: z.string().optional(),
  photos: z
    .array(z.string())
    .min(1, "At least one photo is required")
    .max(5, "Maximum 5 photos allowed"),
});

export type SubmitSpotFormData = z.infer<typeof submitSpotSchema>;

// ============================================================================
// Review Schema
// ============================================================================

/**
 * Review form validation
 */
export const reviewSchema = z.object({
  rating: z
    .number()
    .min(1, "Please select a rating")
    .max(5, "Rating must be between 1 and 5"),
  reviewText: z
    .string()
    .min(1, "Review text is required")
    .min(10, "Review must be at least 10 characters")
    .max(1000, "Review is too long (max 1000 characters)"),
  photos: z.array(z.string()).max(5, "Maximum 5 photos allowed").optional(),
});

export type ReviewFormData = z.infer<typeof reviewSchema>;

// ============================================================================
// Profile Schema
// ============================================================================

/**
 * Profile update form validation
 */
export const profileSchema = z.object({
  fullName: z
    .string()
    .min(1, "Full name is required")
    .min(2, "Name must be at least 2 characters")
    .max(50, "Name is too long"),
  bio: z.string().max(200, "Bio is too long (max 200 characters)").optional(),
  phone: z
    .string()
    .optional()
    .refine(
      (val) =>
        !val || /^(?:\+63|0)[2-9]\d{1,2}\d{7}$|^[+]?[\d\s-]{10,}$/.test(val),
      "Please enter a valid phone number",
    ),
});

export type ProfileFormData = z.infer<typeof profileSchema>;

// ============================================================================
// Contact/Support Schema
// ============================================================================

/**
 * Contact form validation
 */
export const contactSchema = z.object({
  subject: z
    .string()
    .min(1, "Subject is required")
    .min(5, "Subject must be at least 5 characters")
    .max(100, "Subject is too long"),
  message: z
    .string()
    .min(1, "Message is required")
    .min(20, "Message must be at least 20 characters")
    .max(2000, "Message is too long"),
  email: z
    .string()
    .min(1, "Email is required")
    .email("Please enter a valid email"),
});

export type ContactFormData = z.infer<typeof contactSchema>;

/**
 * Support ticket form validation (settings page)
 */
export const supportTicketSchema = z.object({
  type: z.enum(["bug", "feedback", "question"]),
  subject: z.string().max(100, "Subject is too long").optional(),
  message: z
    .string()
    .min(1, "Please enter a message")
    .min(10, "Message must be at least 10 characters")
    .max(2000, "Message is too long (max 2000 characters)"),
});

export type SupportTicketFormData = z.infer<typeof supportTicketSchema>;

/**
 * School email verification form validation
 */
export const schoolEmailSchema = z.object({
  schoolEmail: z
    .string()
    .min(1, "School email is required")
    .email("Please enter a valid school email")
    .transform((val) => val.trim().toLowerCase())
    .refine((val) => val.endsWith("@ms.bulsu.edu.ph"), {
      message: "Only @ms.bulsu.edu.ph emails are allowed",
    }),
});

export type SchoolEmailFormData = z.infer<typeof schoolEmailSchema>;

/**
 * School email OTP code validation
 */
export const schoolVerificationCodeSchema = z.object({
  code: z
    .string()
    .min(1, "Verification code is required")
    .transform((val) => val.trim())
    .refine((val) => /^[0-9]{6}$/.test(val), {
      message: "Code must be exactly 6 digits",
    }),
});

export type SchoolVerificationCodeFormData = z.infer<
  typeof schoolVerificationCodeSchema
>;

/**
 * Invite code validation for joining a store
 */
export const inviteCodeSchema = z.object({
  code: z
    .string()
    .min(1, "Please enter an invite code")
    .transform((val) =>
      val
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, ""),
    )
    .refine((val) => val.length === 8, {
      message: "Invite code must be exactly 8 characters",
    })
    .refine((val) => /^[A-Z0-9]+$/.test(val), {
      message: "Invite code can only contain letters and numbers",
    }),
});

export type InviteCodeFormData = z.infer<typeof inviteCodeSchema>;

/**
 * Password confirmation for account deletion
 */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Please enter your password to confirm"),
});

export type DeleteAccountFormData = z.infer<typeof deleteAccountSchema>;

// ============================================================================
// Search Schema
// ============================================================================

/**
 * Search filters validation
 */
export const searchFiltersSchema = z.object({
  query: z.string().optional(),
  dietary: z
    .array(z.enum(["vegetarian", "vegan", "gluten-free", "halal"]))
    .optional(),
  maxDistance: z.number().min(0).max(50).optional(),
  minRating: z.number().min(0).max(5).optional(),
  openNow: z.boolean().optional(),
  priceRange: z
    .object({
      min: z.number().min(0),
      max: z.number().min(0),
    })
    .optional(),
});

export type SearchFiltersFormData = z.infer<typeof searchFiltersSchema>;

// ============================================================================
// Menu Item Schema (for admin)
// ============================================================================

/**
 * Menu item form validation
 */
export const menuItemSchema = z.object({
  name: z.string().min(1, "Item name is required").max(100, "Name is too long"),
  description: z.string().max(500, "Description is too long").optional(),
  price: z.number().min(0, "Price must be positive"),
  categoryId: z.string().min(1, "Please select a category"),
  isAvailable: z.boolean().default(true),
  allergens: z.array(z.string()).optional(),
  nutritionalInfo: z
    .object({
      calories: z.number().optional(),
      protein: z.number().optional(),
      carbs: z.number().optional(),
      fat: z.number().optional(),
    })
    .optional(),
});

export type MenuItemFormData = z.infer<typeof menuItemSchema>;

// ============================================================================
// Spot Submission Schema
// ============================================================================

/**
 * Spot submission form validation
 */
export const spotSubmissionSchema = z.object({
  name: z
    .string()
    .min(1, "Eatery name is required")
    .min(3, "Name must be at least 3 characters")
    .max(100, "Name is too long"),
  description: z.string().max(500, "Description is too long").optional(),
  address: z
    .string()
    .min(1, "Address is required")
    .min(10, "Please enter a complete address"),
  latitude: z
    .string()
    .refine(
      (val) =>
        !val ||
        (!isNaN(parseFloat(val)) &&
          parseFloat(val) >= -90 &&
          parseFloat(val) <= 90),
      "Latitude must be between -90 and 90",
    )
    .optional()
    .or(z.literal("")),
  longitude: z
    .string()
    .refine(
      (val) =>
        !val ||
        (!isNaN(parseFloat(val)) &&
          parseFloat(val) >= -180 &&
          parseFloat(val) <= 180),
      "Longitude must be between -180 and 180",
    )
    .optional()
    .or(z.literal("")),
  foodCategory: z.string().min(1, "Please select at least one food category"),
  phone: z
    .string()
    .optional()
    .refine(
      (val) =>
        !val || /^(?:\+63|0)[2-9]\d{1,2}\d{7}$|^[+]?[\d\s-]{10,}$/.test(val),
      "Please enter a valid phone number",
    ),
  website: z
    .string()
    .url("Please enter a valid URL (e.g., https://example.com)")
    .optional()
    .or(z.literal("")),
  hours: z
    .string()
    .max(200, "Operating hours description is too long")
    .refine(
      (val) => !val || validateBusinessHours(val),
      "Please enter valid hours (e.g., Mon-Sat 7:00 AM-8:00 PM, Sun Closed)",
    )
    .optional(),
  accepts_gcash: z.boolean(),
});

export type SpotSubmissionFormData = z.infer<typeof spotSubmissionSchema>;

// ============================================================================
// Utility function to get error message from Zod error
// ============================================================================

export function getZodErrorMessage(error: z.ZodError): string {
  return error.issues.map((issue) => issue.message).join(", ");
}
