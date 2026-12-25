import type { Metadata } from "next";
import AuthPage from "@/components/auth/AuthPage";
import { VerifyEmail } from "@/components/auth/TokenForms";

export const metadata: Metadata = { title: "Confirm email", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <AuthPage>
      <VerifyEmail token={typeof token === "string" ? token : ""} />
    </AuthPage>
  );
}
