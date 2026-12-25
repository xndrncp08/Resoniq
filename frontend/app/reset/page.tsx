import type { Metadata } from "next";
import SiteHeader from "@/components/landing/SiteHeader";
import { ResetPassword } from "@/components/auth/TokenForms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <>
      <SiteHeader bare />
      <main id="main" className="mx-auto w-full max-w-sm px-4 pb-20 pt-12 sm:pt-20">
        <ResetPassword token={typeof token === "string" ? token : ""} />
      </main>
    </>
  );
}
