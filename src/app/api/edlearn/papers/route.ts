import { NextRequest, NextResponse } from "next/server";
import { HOSTED_RESEARCH_PAPERS } from "@/lib/learn/research-papers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const course = searchParams.get("course");
    const topic = searchParams.get("topic");
    const sector = searchParams.get("sector")?.trim().toLowerCase();
    const query = searchParams.get("search");

    let papers = HOSTED_RESEARCH_PAPERS;

    if (sector && sector !== "all") {
      papers = papers.filter(paper => paper.sectors?.some(value => value.toLowerCase() === sector));
    }

    if (course && course !== "all" && course !== "All") {
      papers = papers.filter((p) => p.courseSlugs.includes(course.toLowerCase()));
    }

    if (topic && topic !== "all" && topic !== "All") {
      papers = papers.filter((p) =>
        p.topics.some((t) => t.toLowerCase() === topic.toLowerCase())
      );
    }

    if (query && query.trim()) {
      const q = query.trim().toLowerCase();
      papers = papers.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.authors.some((a) => a.toLowerCase().includes(q)) ||
          p.topics.some(topic => topic.toLowerCase().includes(q)) ||
          p.sectors?.some(value => value.toLowerCase().includes(q)) ||
          p.abstract.toLowerCase().includes(q) ||
          p.whatYouCanLearn.toLowerCase().includes(q)
      );
    }

    return NextResponse.json({
      success: true,
      total: papers.length,
      papers: papers.map(({ url, ...paper }) => paper),
    });
  } catch (err: any) {
    console.error("[EdLearn Papers Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to retrieve papers catalog" }, { status: 500 });
  }
}
