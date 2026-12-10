import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  exportResumeToDocxBuffer,
  exportResumeToHtml,
  exportResumeToMarkdown,
  exportResumeToPdfBuffer,
  exportResumeToText,
} from "@/lib/resume/resume-exporter";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";
import type { ResumeStructuredContent } from "@/lib/resume/ats-analyzer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid resume ID" }, { status: 400 });

    const { rows } = await queryDb<{ user_id: string; title: string; content: ResumeStructuredContent }>(
      `SELECT user_id, title, content FROM public.resumes WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    const resume = rows[0];
    if (!resume) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });
    if (resume.user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const format = String(body.format || "pdf").toLowerCase();
    const safeName = (resume.title || "resume").replace(/[^a-z0-9_-]+/gi, "_").slice(0, 60);

    await queryDb(`UPDATE public.resumes SET export_count = export_count + 1 WHERE id = $1::uuid`, [params.id]);

    if (format === "txt") {
      const txt = exportResumeToText(resume.title, resume.content);
      return new NextResponse(txt, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeName}.txt"`,
        },
      });
    }
    if (format === "md" || format === "markdown") {
      const md = exportResumeToMarkdown(resume.title, resume.content);
      return new NextResponse(md, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeName}.md"`,
        },
      });
    }
    if (format === "html") {
      const html = exportResumeToHtml(resume.title, resume.content);
      return new NextResponse(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeName}.html"`,
        },
      });
    }
    if (format === "docx") {
      const buf = await exportResumeToDocxBuffer(resume.title, resume.content);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="${safeName}.docx"`,
        },
      });
    }

    const pdfBuf = exportResumeToPdfBuffer(resume.title, resume.content);
    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
      },
    });
  } catch (err) {
    console.error("[Resume Export Error]:", err);
    return NextResponse.json({ success: false, error: "Export failed" }, { status: 500 });
  }
}
