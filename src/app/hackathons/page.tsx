import type { Metadata } from "next";
import OpportunityBoard from "@/components/dashboard/OpportunityBoard";
import { getOpenHackathons } from "@/lib/data/opportunities";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hackathons",
  description: "Browse upcoming online and in-person hackathons.",
};

export default function HackathonsPage() {
  return <OpportunityBoard hackathonsOnly initialHackathons={getOpenHackathons()} />;
}
