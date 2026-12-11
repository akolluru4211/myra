import { redirectSignedInUser } from "@/lib/auth/auth-entry";
import LoginPage from "@/app/auth/login/page";
import { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your verified EdWorld Co. account.",
};

export default async function AuthPage({ searchParams }: { searchParams: { next?: string; redirectUrl?: string; error?: string; reauth?: string } }) {
  if (!searchParams.error && searchParams.reauth !== "1") await redirectSignedInUser(searchParams.redirectUrl || searchParams.next);
  return <LoginPage />;
}
