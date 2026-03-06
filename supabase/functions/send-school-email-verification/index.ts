// @ts-nocheck — Deno edge function; not compiled by the project's tsconfig.
/* eslint-disable import/no-unresolved */
/* eslint-disable no-console */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type CreateChallengeResponse = {
  success: boolean | null;
  message: string | null;
  expires_at: string | null;
  verification_code: string | null;
};

const isBulsuEmail = (email?: string | null) =>
  !!email && email.toLowerCase().endsWith("@ms.bulsu.edu.ph");

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const configuredFromEmail =
      Deno.env.get("SCHOOL_VERIFICATION_FROM_EMAIL") ??
      Deno.env.get("RESEND_FROM_EMAIL") ??
      Deno.env.get("FROM_EMAIL");
    const fromEmail =
      configuredFromEmail ?? "BudgetWise <onboarding@resend.dev>";

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Missing Supabase environment variables",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (!resendApiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          message:
            "RESEND_API_KEY is not configured. Set it in Supabase Edge Function secrets.",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, message: "Missing authorization" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const clientSupabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
    });

    const adminSupabase = createClient(supabaseUrl, supabaseServiceRoleKey);

    const {
      data: { user },
      error: userError,
    } = await clientSupabase.auth.getUser();

    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, message: "Unauthorized user" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const { schoolEmail } = (await req.json()) as { schoolEmail?: string };
    const normalizedEmail = schoolEmail?.trim().toLowerCase() ?? "";

    if (!isBulsuEmail(normalizedEmail)) {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Only @ms.bulsu.edu.ph email addresses are allowed",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const { data, error } = await adminSupabase.rpc(
      "create_school_email_verification_challenge",
      {
        p_user_id: user.id,
        p_school_email: normalizedEmail,
      },
    );

    if (error) {
      return new Response(
        JSON.stringify({
          success: false,
          message: error.message || "Failed to create verification challenge",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const row = (data?.[0] ?? null) as CreateChallengeResponse | null;
    if (!row || !row.success || !row.verification_code) {
      return new Response(
        JSON.stringify({
          success: false,
          message: row?.message || "Failed to create verification challenge",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const subject = "Your BudgetWise school email verification code";
    const html = `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#222;">
        <h2 style="margin-bottom:12px;">Verify your school email</h2>
        <p>Use the code below to verify <strong>${normalizedEmail}</strong> for BulSU verification in Budget Wise.</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:4px;margin:18px 0;">${row.verification_code}</p>
        <p>This code expires in 10 minutes.</p>
        <p>If you did not request this, you can ignore this email.</p>
      </div>
    `;

    console.log(
      "[send-school-email-verification] Sending email from:",
      fromEmail,
      "to:",
      normalizedEmail,
      "key-prefix:",
      resendApiKey?.substring(0, 8) + "...",
    );

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [normalizedEmail],
        subject,
        html,
      }),
    });

    if (!resendResponse.ok) {
      const resendBody = await resendResponse.text();
      console.error(
        "[send-school-email-verification] Resend failure (HTTP",
        resendResponse.status,
        "):",
        resendBody,
      );

      // Surface actionable detail so the client can show a meaningful error.
      let detail = "Failed to send verification email";
      try {
        const parsed = JSON.parse(resendBody);
        if (parsed?.message || parsed?.error) {
          detail = parsed.message || parsed.error;
        }
      } catch {
        if (resendBody) {
          detail = resendBody;
        }
      }

      if (!configuredFromEmail) {
        detail =
          `${detail} Configure SCHOOL_VERIFICATION_FROM_EMAIL ` +
          "(or RESEND_FROM_EMAIL) in Supabase Edge Function secrets.";
      }

      return new Response(
        JSON.stringify({
          success: false,
          message: detail,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Read the Resend response to confirm the email was queued.
    const resendBody = await resendResponse.json();
    console.log(
      "[send-school-email-verification] Resend accepted:",
      resendBody?.id,
    );

    return new Response(
      JSON.stringify({
        success: true,
        message:
          "Verification code sent — check your inbox (and spam/junk folder).",
        expiresAt: row.expires_at,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("[send-school-email-verification] Unexpected error:", error);
    return new Response(
      JSON.stringify({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unexpected error sending verification email",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
