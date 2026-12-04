import { NextRequest } from "next/server";
import { connectPublicProfile } from "@/lib/services/connected-accounts";

export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  return connectPublicProfile(req, "LEETCODE");
}
