import { redirect } from "next/navigation";
import { workspace } from "@/lib/auth/workspace";

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  if (!await workspace("staff")) redirect("/dashboard");
  return children;
}
