import { redirect } from "next/navigation";
import { redirectSignedInUser } from "@/lib/auth/auth-entry";

export default async function HomePage() {
  await redirectSignedInUser();
  redirect("/signup");
}
