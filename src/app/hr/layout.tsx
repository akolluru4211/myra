import {redirect} from "next/navigation";
import {workspace} from "@/lib/auth/workspace";

export default async function HRLayout({children}:{children:React.ReactNode}) {
  if (!await workspace("hr")) redirect("/dashboard");
  return children;
}
