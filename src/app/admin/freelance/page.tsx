import { redirect } from "next/navigation";
import { identity } from "@/lib/freelance/server";
import FreelanceApp from "@/components/freelance/FreelanceApp";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function FreelanceAdminPage() {
  const user = await identity().catch(() => null);
  if (!user) redirect("/auth/admin-login?redirectUrl=%2Fadmin%2Ffreelance");
  if (!user.admin) redirect("/admin");
  return <FreelanceApp adminOnly/>;
}
