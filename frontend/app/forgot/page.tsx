import type { Metadata } from "next";
import { LinkButton } from "@/components/app/ui";
import AuthPage from "@/components/auth/AuthPage";
import { ForgotPassword } from "@/components/auth/TokenForms";
import { mailConfigured } from "@/lib/mailer";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function Page() {
  return (
    <AuthPage>
      {mailConfigured() ? (
        <ForgotPassword />
      ) : (
        <div className="space-y-4" role="status">
          <h1 className="title !text-[2.75rem]">Password reset isn&apos;t available</h1>
          <p className="font-body text-ink-dim">Resoniq can&apos;t send email yet, so passwords can&apos;t be reset by link. If you joined with Google, sign in with Google.</p>
          <LinkButton href="/login" variant="primary">Back to sign in</LinkButton>
        </div>
      )}
    </AuthPage>
  );
}
