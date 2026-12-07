import type { ReactNode } from "react";
import AuthGuard from "@/components/auth/AuthGuard";

export const dynamic = "force-dynamic";

export default function BillingLayout({ children }: { children: ReactNode }) {
  return <AuthGuard>{children}</AuthGuard>;
}
