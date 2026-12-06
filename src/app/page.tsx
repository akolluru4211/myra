import { redirect } from "next/navigation";
import { redirectSignedInUser } from "@/lib/auth/auth-entry";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await redirectSignedInUser("/dashboard");
  redirect("/signup");
}
