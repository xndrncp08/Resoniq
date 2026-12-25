import type { Metadata } from "next";
import AuthForm from "@/components/auth/AuthForm";
import { LinkButton } from "@/components/app/ui";
import SiteHeader from "@/components/landing/SiteHeader";
import { googleEnabled } from "@/auth";
import { safeCallbackPath } from "@/lib/safe-redirect";
import { passwordSignupsOpen } from "@/lib/hosting";
import { isEnabled } from "@/lib/flags";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}) {
  const { callbackUrl } = await searchParams;
  const [password, accountsOpen] = await Promise.all([passwordSignupsOpen(), isEnabled("signups")]);
  // Google sign-up needs no email delivery; the password form only shows when addresses can be verified.
  const open = accountsOpen && (googleEnabled || password.open);
  return (
    <>
    <SiteHeader bare />
    <main id="main" className="mx-auto w-full max-w-sm px-4 pb-20 pt-12 sm:pt-20">
      {open ? (
        <AuthForm mode="signup" googleEnabled={googleEnabled} passwordForm={password.open} passwordNote={password.reason}
          callbackUrl={safeCallbackPath(callbackUrl, "/welcome")} />
      ) : (
        <div className="space-y-4" role="status">
          <h1 className="font-display text-display-sm font-semibold">Not open yet</h1>
          <p className="font-body text-ink-dim">{password.reason}</p>
          <LinkButton href="/login" variant="primary">Sign in</LinkButton>
        </div>
      )}
    </main>
    </>
  );
}
