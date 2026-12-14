import { redirect } from "next/navigation";
import { workspace } from "@/lib/auth/workspace";

export default async function EmployerLayout({ children }: { children: React.ReactNode }) {
  if (!await workspace("business")) redirect("/dashboard");
  return children;
}
