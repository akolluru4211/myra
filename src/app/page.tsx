import { redirect } from "next/navigation";
import { redirectSignedInUser } from "@/lib/auth/auth-entry";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const status = await redirectSignedInUser("/dashboard");
  if (status === "profile_unavailable") {
    redirect("/login?error=We%20could%20not%20load%20your%20profile.%20Please%20try%20signing%20in%20again.");
  }
  redirect("/signup");
}
