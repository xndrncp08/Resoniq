import type { Metadata } from "next";
import AuthForm from "@/components/auth/AuthForm";
import AuthPage from "@/components/auth/AuthPage";
import { googleEnabled } from "@/auth";
import { safeCallbackPath } from "@/lib/safe-redirect";
import { mailConfigured } from "@/lib/mailer";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; error?: string | string[] }>;
}) {
  const { callbackUrl, error } = await searchParams;
  return (
    <AuthPage>
      <AuthForm mode="login" googleEnabled={googleEnabled} passwordForm forgotPassword={mailConfigured()} callbackUrl={safeCallbackPath(callbackUrl, "/feed")}
        initialError={typeof error === "string" ? error : undefined}
      />
    </AuthPage>
  );
}
