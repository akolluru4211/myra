import { redirectSignedInUser } from "@/lib/auth/auth-entry";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your EdWorld Co. account.",
};

export default async function SectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await redirectSignedInUser();
  return <>{children}</>;
}
