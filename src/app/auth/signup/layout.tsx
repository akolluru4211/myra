import { redirectSignedInUser } from "@/lib/auth/auth-entry";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Join EdWorld",
  description: "Create your free EdWorld Co. account and accelerate your career readiness.",
};

export default async function SectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await redirectSignedInUser();
  return <>{children}</>;
}
