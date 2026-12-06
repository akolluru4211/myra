import type { Metadata } from "next";
import AdminSignInForm from "./AdminSignInForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin sign-in",
  robots: { index: false, follow: false },
};

export default function AdminSignInPage() {
  return <AdminSignInForm />;
}
