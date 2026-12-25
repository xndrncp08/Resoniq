import type { Metadata } from "next";
import { LinkButton } from "@/components/app/ui";
import SiteHeader from "@/components/landing/SiteHeader";
import { ForgotPassword } from "@/components/auth/TokenForms";
import { mailConfigured } from "@/lib/mailer";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function Page() {
  return (
    <>
      <SiteHeader bare />
      <main id="main" className="mx-auto w-full max-w-sm px-4 pb-20 pt-12 sm:pt-20">
        {mailConfigured() ? (
          <ForgotPassword />
        ) : (
          <div className="space-y-4" role="status">
            <h1 className="font-display text-display-sm font-semibold">Password reset isn&apos;t available</h1>
            <p className="font-body text-ink-dim">Resoniq can&apos;t send email yet, so passwords can&apos;t be reset by link. If you joined with Google, sign in with Google.</p>
            <LinkButton href="/login" variant="primary">Back to sign in</LinkButton>
          </div>
        )}
      </main>
    </>
  );
}
