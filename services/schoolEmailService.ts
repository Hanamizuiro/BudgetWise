import { logger } from "@/utils/logger";
import { supabase } from "./supabase";

export const BULSU_DOMAIN = "ms.bulsu.edu.ph";

export interface SchoolEmailStatus {
  authEmail: string | null;
  authEmailConfirmed: boolean;
  authEmailIsBulsu: boolean;
  linkedSchoolEmail: string | null;
  linkedSchoolEmailVerifiedAt: string | null;
  schoolEmailPending: boolean;
  canPlacePickupOrder: boolean;
}

type SchoolEmailStatusRow = {
  auth_email: string | null;
  auth_email_confirmed: boolean | null;
  auth_email_is_bulsu: boolean | null;
  linked_school_email: string | null;
  linked_school_email_verified_at: string | null;
  school_email_pending: boolean | null;
  can_place_pickup_order: boolean | null;
};

type StartSchoolVerificationRow = {
  success: boolean | null;
  message: string | null;
  expires_at: string | null;
  dev_code: string | null;
};

type ConfirmSchoolVerificationRow = {
  success: boolean | null;
  message: string | null;
  verified_at: string | null;
};

type UnlinkSchoolVerificationRow = {
  success: boolean | null;
  message: string | null;
};

const emptyStatus: SchoolEmailStatus = {
  authEmail: null,
  authEmailConfirmed: false,
  authEmailIsBulsu: false,
  linkedSchoolEmail: null,
  linkedSchoolEmailVerifiedAt: null,
  schoolEmailPending: false,
  canPlacePickupOrder: false,
};

const SCHOOL_EMAIL_FUNCTION_TIMEOUT_MS = 12000;

export function isBulsuEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${BULSU_DOMAIN}`);
}

export async function getSchoolEmailStatus(): Promise<SchoolEmailStatus> {
  try {
    const { data, error } = await supabase.rpc("get_school_email_status");

    if (error) {
      logger.error("[SchoolEmail] Failed to load status:", error);
      return emptyStatus;
    }

    const row = (data?.[0] ?? null) as SchoolEmailStatusRow | null;
    if (!row) return emptyStatus;

    return {
      authEmail: row.auth_email,
      authEmailConfirmed: !!row.auth_email_confirmed,
      authEmailIsBulsu: !!row.auth_email_is_bulsu,
      linkedSchoolEmail: row.linked_school_email,
      linkedSchoolEmailVerifiedAt: row.linked_school_email_verified_at,
      schoolEmailPending: !!row.school_email_pending,
      canPlacePickupOrder: !!row.can_place_pickup_order,
    };
  } catch (error) {
    logger.error("[SchoolEmail] Unexpected status error:", error);
    return emptyStatus;
  }
}

export async function startSchoolEmailVerification(
  schoolEmail: string,
): Promise<{
  success: boolean;
  message: string;
  expiresAt?: string;
  devCode?: string;
}> {
  const normalizedEmail = schoolEmail.trim().toLowerCase();

  // Primary path: edge function sends real email.
  try {
    const invokeResult = await Promise.race([
      supabase.functions.invoke("send-school-email-verification", {
        body: { schoolEmail: normalizedEmail },
      }),
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(
            new Error("Verification request timed out before the server replied"),
          );
        }, SCHOOL_EMAIL_FUNCTION_TIMEOUT_MS);
      }),
    ]);

    const { data, error } = invokeResult;

    if (!error && data?.success) {
      return {
        success: true,
        message: data.message || "Verification code sent",
        expiresAt: data.expiresAt,
      };
    }

    // When the edge function returns a non-2xx status, supabase.functions.invoke
    // sets data to null and wraps the response in `error`. Extract the actual
    // error message from the response body so users see a meaningful message.
    let edgeMessage =
      data?.message ||
      "Verification service is temporarily unavailable. Please try again.";
    if (error && !data?.message) {
      try {
        // FunctionsHttpError stores the response; try extracting JSON body.
        const errorContext = (
          error as { context?: { json?: () => Promise<{ message?: string }> } }
        ).context;
        const errorBody:
          | { message?: string; error?: string }
          | null
          | undefined =
          typeof errorContext?.json === "function"
            ? await errorContext.json()
            : null;
        if (errorBody?.message || errorBody?.error) {
          edgeMessage = errorBody.message || errorBody.error;
        }
      } catch {
        // Could not parse error body — keep the generic message.
      }
      logger.warn("[SchoolEmail] Edge function error:", edgeMessage);
    }

    if (!__DEV__) {
      return {
        success: false,
        message: edgeMessage,
      };
    }
  } catch (edgeError) {
    logger.warn(
      "[SchoolEmail] Edge verification email unavailable:",
      edgeError,
    );

    if (!__DEV__) {
      return {
        success: false,
        message:
          "Verification service is temporarily unavailable. Please try again.",
      };
    }
  }

  // Fallback path for local/dev where edge function is not deployed.
  try {
    const { data, error } = await supabase.rpc(
      "start_school_email_verification",
      {
        p_school_email: normalizedEmail,
      },
    );

    if (error) {
      logger.error("[SchoolEmail] Failed to start verification:", error);
      return {
        success: false,
        message: error.message || "Failed to start verification",
      };
    }

    const row = (data?.[0] ?? null) as StartSchoolVerificationRow | null;
    if (!row) {
      return { success: false, message: "No verification response returned" };
    }

    return {
      success: !!row.success,
      message: row.message || "Verification requested",
      expiresAt: row.expires_at ?? undefined,
      devCode: row.dev_code ?? undefined,
    };
  } catch (error) {
    logger.error("[SchoolEmail] Unexpected start verification error:", error);
    return { success: false, message: "Unexpected verification error" };
  }
}

export async function confirmSchoolEmailVerification(
  code: string,
): Promise<{ success: boolean; message: string; verifiedAt?: string }> {
  try {
    const { data, error } = await supabase.rpc(
      "confirm_school_email_verification",
      {
        p_code: code.trim(),
      },
    );

    if (error) {
      logger.error("[SchoolEmail] Failed to confirm verification:", error);
      return {
        success: false,
        message: error.message || "Failed to verify code",
      };
    }

    const row = (data?.[0] ?? null) as ConfirmSchoolVerificationRow | null;
    if (!row) {
      return { success: false, message: "No verification response returned" };
    }

    return {
      success: !!row.success,
      message: row.message || "Verification completed",
      verifiedAt: row.verified_at ?? undefined,
    };
  } catch (error) {
    logger.error("[SchoolEmail] Unexpected confirm verification error:", error);
    return { success: false, message: "Unexpected verification error" };
  }
}

export async function unlinkSchoolEmailVerification(): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    const { data, error } = await supabase.rpc(
      "unlink_school_email_verification",
    );

    if (error) {
      logger.error("[SchoolEmail] Failed to unlink school email:", error);
      return {
        success: false,
        message: error.message || "Failed to unlink school email",
      };
    }

    const row = (data?.[0] ?? null) as UnlinkSchoolVerificationRow | null;
    if (!row) {
      return { success: false, message: "No unlink response returned" };
    }

    return {
      success: !!row.success,
      message: row.message || "School email unlinked",
    };
  } catch (error) {
    logger.error("[SchoolEmail] Unexpected unlink verification error:", error);
    return { success: false, message: "Unexpected unlink error" };
  }
}
