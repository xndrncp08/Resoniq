import type { Metadata } from "next";
import AuthForm from "@/components/auth/AuthForm";
import SiteHeader from "@/components/landing/SiteHeader";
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
    <>
    <SiteHeader bare />
    <main id="main" className="mx-auto w-full max-w-sm px-4 pb-20 pt-12 sm:pt-20">
      <AuthForm mode="login" googleEnabled={googleEnabled} passwordForm forgotPassword={mailConfigured()} callbackUrl={safeCallbackPath(callbackUrl, "/feed")}
        initialError={typeof error === "string" ? error : undefined}
      />
    </main>
    </>
  );
}
