"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/app/ui";
import Feedback from "@/components/ui/Feedback";

const input = "panel-inset mt-1.5 h-11 w-full rounded-md px-3 text-base";

const SIGN_IN_ERRORS: Record<string, string> = {
  rate_limited: "Too many sign-in attempts. Wait a few minutes and try again.",
  account_disabled: "This account has been disabled. If you think that's a mistake, contact support.",
  // Auth.js codes and our own redirects from the OAuth sign-in callback.
  OAuthAccountNotLinked: "An account with this email already exists. Sign in with its email and password instead.",
  email_unverified: "Google hasn't verified this email address, so it can't be used to sign in.",
  signups_closed: "New accounts are paused right now. Existing members can sign in.",
  AccessDenied: "Sign-in was refused.",
  Configuration: "Sign-in isn't configured correctly. Try again later.",
  OAuthCallbackError: "Google sign-in didn't complete. Try again.",
  OAuthSignin: "Google sign-in didn't complete. Try again.",
};

export default function AuthForm({
  mode,
  googleEnabled,
  passwordForm,
  passwordNote,
  forgotPassword = false,
  callbackUrl,
  initialError,
}: {
  mode: "login" | "signup";
  googleEnabled: boolean;
  /** Email/password fields: always for sign-in, only when email sign-up is open for sign-up. */
  passwordForm: boolean;
  passwordNote?: string | null;
  /** The reset link needs email delivery. */
  forgotPassword?: boolean;
  callbackUrl: string;
  initialError?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError ? (SIGN_IN_ERRORS[initialError] ?? "Sign-in didn't complete. Try again.") : null);
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAttempts((n) => n + 1);
    setError(null);
    setLoading(true);

    try {
      if (mode === "signup") {
        const res = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const body = await res.json();
        if (!res.ok) {
          setError(body.error ?? "Something went wrong creating your account.");
          setLoading(false);
          return;
        }
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(
          (result.code && SIGN_IN_ERRORS[result.code]) ??
            (mode === "signup"
              ? "Couldn't sign you in with those details. If you already have an account, sign in instead."
              : "That email and password combination doesn't match."),
        );
        setLoading(false);
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="font-body">
      <h1 className="font-display text-display-sm font-semibold">{mode === "login" ? "Sign in" : "Create your account"}</h1>
      <p className="mt-1 text-muted">{mode === "login" ? "Back to your riffs, tones and people." : "Free, no card required."}</p>

      <div className="mt-8 space-y-4">
        {googleEnabled && <Button size="lg" className="w-full" onClick={() => signIn("google", { callbackUrl })}>Continue with Google</Button>}
        {googleEnabled && passwordForm && <p className="flex items-center gap-3 text-[13px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</p>}

        {passwordForm ? (
          <>
            {mode === "signup" && (
              <label className="block"><span className="label-engraved">Name</span><input type="text" required autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={input} /></label>
            )}
            <label className="block"><span className="label-engraved">Email</span><input type="email" required autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className={input} /></label>
            <div>
              <label className="block"><span className="label-engraved">Password</span><input type="password" required minLength={8} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={mode === "signup" ? "password-hint" : undefined} className={input} /></label>
              {mode === "signup" && <p id="password-hint" className="mt-1.5 text-[13px] text-muted">At least 8 characters.</p>}
              {mode === "login" && forgotPassword && <p className="mt-2 text-sm"><Link href="/forgot" className="link">Forgot password?</Link></p>}
            </div>
            <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">{loading ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</Button>
          </>
        ) : (
          passwordNote && <p className="text-sm text-muted">{passwordNote}</p>
        )}
      </div>

      {error && <Feedback tone="error" trigger={attempts} className="mt-3 text-sm">{error}</Feedback>}

      <p className="mt-6 text-sm text-muted">
        {mode === "login"
          ? <>New here? <Link href={`/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="link">Create an account</Link></>
          : <>Already have an account? <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="link">Sign in</Link></>}
      </p>
      <p className="mt-6 border-t border-line pt-4 text-[13px] text-muted">
        By continuing you agree to the <Link href="/terms" className="underline hover:text-ink">Terms</Link> and <Link href="/privacy" className="underline hover:text-ink">Privacy policy</Link>.
      </p>
    </form>
  );
}
