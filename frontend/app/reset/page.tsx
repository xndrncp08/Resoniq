import type { Metadata } from "next";
import AuthPage from "@/components/auth/AuthPage";
import { ResetPassword } from "@/components/auth/TokenForms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <AuthPage>
      <ResetPassword token={typeof token === "string" ? token : ""} />
    </AuthPage>
  );
}
