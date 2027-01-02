import { NextRequest, NextResponse } from "next/server";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import { capstoneCheckout } from "@/lib/billing/capstone";
import { jsPDF } from "jspdf";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows } = await queryDb(`SELECT * FROM public.project_documents WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`, [
      params.id,
      auth.userId,
    ]);
    const p = rows[0];
    if (!p) return NextResponse.json({ success: false, error: "Project not found or forbidden" }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const format = String(body.format || "md").toLowerCase();
    if (["Year 3 Capstone", "Year 4 Capstone"].includes(p.project_type)) {
      if (format !== "pdf") return NextResponse.json({ error: "Choose PDF for capstone submissions." }, { status: 400 });
      try {
        const checkoutUrl = await capstoneCheckout(params.id, auth.userId);
        if (checkoutUrl) return NextResponse.json({ checkoutUrl }, { status: 402 });
      } catch {
        return NextResponse.json({ error: "Payment could not be verified. If you have paid, try the download again shortly." }, { status: 503 });
      }
    }
    const safeName = (p.title || "project_report").replace(/[^a-z0-9_-]+/gi, "_").slice(0, 60);

    const sections = [
      { heading: "1. Title & Category", body: `${p.title} (${p.project_type})` },
      { heading: "2. Problem Statement", body: p.problem_statement || "Not specified." },
      { heading: "3. Objectives", body: p.objectives || "Not specified." },
      { heading: "4. Proposed Solution", body: p.proposed_solution || "Not specified." },
      { heading: "5. Technology Stack", body: Array.isArray(p.tech_stack) ? p.tech_stack.join(", ") : "" },
      { heading: "6. System Architecture", body: p.architecture_notes || "Not specified." },
      { heading: "7. Implementation Details", body: p.implementation_details || "Not specified." },
      { heading: "8. Challenges & Results", body: `${p.challenges || ""}\n\nResults:\n${p.results || ""}`.trim() },
      { heading: "9. Future Scope", body: p.future_improvements || "Not specified." },
    ];

    if (format === "docx") {
      const children: Paragraph[] = [new Paragraph({ text: p.title, heading: HeadingLevel.TITLE })];
      for (const s of sections) {
        children.push(new Paragraph({ text: s.heading, heading: HeadingLevel.HEADING_2 }), new Paragraph(s.body));
      }
      const buf = await Packer.toBuffer(new Document({ sections: [{ children }] }));
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="${safeName}_report.docx"`,
        },
      });
    }

    if (format === "pdf") {
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const text = sections.map((s) => `${s.heading}\n${s.body}\n`).join("\n");
      const lines = doc.splitTextToSize(text, 515);
      let y = 48;
      doc.setFontSize(10.5);
      for (const line of lines) {
        if (y > 790) {
          doc.addPage();
          y = 48;
        }
        doc.text(line, 40, y);
        y += 14;
      }
      return new NextResponse(new Uint8Array(doc.output("arraybuffer")), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeName}_report.pdf"`,
        },
      });
    }

    const md = `# ${p.title}\n\n` + sections.map((s) => `## ${s.heading}\n\n${s.body}\n`).join("\n");
    return new NextResponse(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeName}_report.md"`,
      },
    });
  } catch (err) {
    console.error("[Project Studio Report Error]:", err);
    return NextResponse.json({ success: false, error: "Report generation failed" }, { status: 500 });
  }
}
