import { redirectSignedInUser } from "@/lib/auth/auth-entry";
import SignupPage from "@/app/auth/signup/page";
import { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create your verified EdWorld Co. account.",
};

export default async function AuthPage({ searchParams }: { searchParams: { next?: string; redirectUrl?: string; error?: string } }) {
  if (!searchParams.error) await redirectSignedInUser(searchParams.redirectUrl || searchParams.next || "/workspace");
  return <SignupPage />;
}
