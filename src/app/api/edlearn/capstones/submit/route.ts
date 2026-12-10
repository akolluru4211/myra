import { NextRequest, NextResponse } from "next/server";
import { EDLEARN_COURSES } from "@/lib/learn/edlearn-courses";
import { getDbPool } from "@/lib/db-server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
async function resolveSessionUserId(req: NextRequest) { return (await resolveAuthenticatedUser(req))?.userId || null; }
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { courseSlug, submissionTextOrCode, complexityExplanation = "" } = body;

    if (!courseSlug || !submissionTextOrCode) {
      return NextResponse.json({ success: false, error: "Course slug and submission are required" }, { status: 400 });
    }

    const course = EDLEARN_COURSES[courseSlug.toLowerCase()];
    if (!course) {
      return NextResponse.json({ success: false, error: "Course not found" }, { status: 404 });
    }

    const userId = await resolveSessionUserId(req);
    if (!userId) return NextResponse.json({ success: false, error: "Sign in to submit your capstone." }, { status: 401 });
    const capstone = course.capstone;

    // Automated grading evaluation
    let earnedScore = 0;
    const feedbackItems: string[] = [];
    const testResults: Array<{ name: string; passed: boolean; message: string }> = [];

    const submissionNormalized = submissionTextOrCode.replace(/\s+/g, " ");

    for (const test of capstone.solutionTests) {
      let passed = false;
      if (submissionNormalized.toLowerCase().includes(test.expectedRegexOrResult.toLowerCase())) {
        passed = true;
      }

      if (passed) {
        testResults.push({ name: test.name, passed: true, message: "Met deliverable requirements." });
      } else {
        testResults.push({ name: test.name, passed: false, message: `Missing requirement: ${test.name}` });
      }
    }

    const passedCount = testResults.filter((t) => t.passed).length;
    const totalTests = testResults.length;
    earnedScore = Math.round((passedCount / totalTests) * 100);

    // Bonus for clear complexity explanation
    if (complexityExplanation.trim().length > 25) {
      earnedScore = Math.min(100, earnedScore + 10);
    }

    const hasPassed = earnedScore >= capstone.passingScore;

    let certificateData = null;
    let certificateCode = null;

    if (hasPassed) {
      feedbackItems.push("🎉 Congratulations! Your submission reached the passing score for this course.");

      // Serialize issuance for the same student and reuse any existing credential.
      const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
      certificateCode = `EDW-CERT-${new Date().getFullYear()}-${randomSuffix}`;
      const verificationHash = crypto.createHash("sha256").update(`${certificateCode}:${userId}:${course.slug}:${earnedScore}`).digest("hex");

      const client = await Promise.resolve().then(() => getDbPool().connect()).catch((error) => {
        console.error("Certificate database unavailable", error);
        return null;
      });
      if (!client) return NextResponse.json({ success: false, error: "The certificate database is unavailable." }, { status: 503 });
      try {
        await client.query("BEGIN");
        const profile = await client.query<{ name: string | null }>("SELECT name FROM public.profiles WHERE id = $1 FOR UPDATE", [userId]);
        const studentName = profile.rows[0]?.name?.trim();
        if (!studentName) {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Add your name to your profile before requesting a certificate." }, { status: 409 });
        }
        const existing = await client.query("SELECT id, certificate_code, recipient_name, course_title, course_slug, course_category, score_percentage, passed, verification_hash, issued_at FROM public.course_certificates WHERE user_id = $1 AND course_slug = $2 AND passed = true ORDER BY issued_at DESC LIMIT 1", [userId, course.slug]);
        let courseId: string | undefined;
        if (!existing.rows.length) {
          const courseRecord = await client.query<{ id: string }>(
            `INSERT INTO public.courses (slug, title, tagline, category)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
             RETURNING id`,
            [course.slug, course.title, course.tagline, course.track]
          );
          courseId = courseRecord.rows[0]?.id;
          if (!courseId) throw new Error("Course record is unavailable.");
        }

        const certRes = existing.rows.length ? existing : await client.query(
          `INSERT INTO public.course_certificates (
            certificate_code, user_id, recipient_name, course_id, course_title, course_slug,
            course_category, score_percentage, passed, verification_hash, issued_at, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9, NOW(), $10)
          RETURNING id, certificate_code, recipient_name, course_title, course_slug,
                    course_category, score_percentage, passed, verification_hash, issued_at`,
          [
            certificateCode,
            userId,
            studentName,
            courseId,
            course.title,
            course.slug,
            course.track,
            earnedScore,
            verificationHash,
            JSON.stringify({
              capstoneTitle: capstone.title,
              passingScore: capstone.passingScore,
              earnedScore,
            }),
          ]
        );
        certificateData = certRes.rows[0];
        certificateCode = certificateData.certificate_code;

        // Also add certificate to Student Record if user is logged in
        if (userId) {
          await client.query(
            `INSERT INTO public.student_certificates (
              user_id, title, issuer, issue_date, credential_id, verification_url,
              is_verified, verified_by, source, created_at, updated_at
            ) SELECT $1, $2, $3, NOW(), $4, $5, true, $6, 'edworld_issued', NOW(), NOW()
            WHERE NOT EXISTS (SELECT 1 FROM public.student_certificates WHERE user_id = $1 AND credential_id = $4)`,
            [
              userId,
              `${course.title} Capstone Credential`,
              "Edworld Certification Authority",
              certificateCode,
              `/verify/${certificateCode}`,
              "Edworld Official Academic Verification Registry",
            ]
          );

          // Update user's course progress to passed
          await client.query(
            `INSERT INTO public.edlearn_progress (user_id, course_slug, capstone_status, capstone_grade, updated_at)
             VALUES ($1, $2, 'passed', $3, NOW())
             ON CONFLICT (user_id, course_slug)
             DO UPDATE SET capstone_status = 'passed', capstone_grade = $3, updated_at = NOW()`,
            [userId, course.slug, JSON.stringify({ score: certificateData.score_percentage, passed: true, certificateCode })]
          );
        }
        await client.query("COMMIT");
      } catch (dbErr) {
        await client.query("ROLLBACK").catch(() => undefined);
        console.warn("DB error recording certificate:", dbErr);
        return NextResponse.json({ success: false, error: "Your certificate couldn’t be saved. Try again." }, { status: 503 });
      } finally {
        client.release();
      }
    } else {
      feedbackItems.push("Your submission is partial or missing key rubric deliverables. Please review the failed test deliverables below, revise your solution, and resubmit.");
    }

    return NextResponse.json({
      success: true,
      passed: hasPassed,
      score: earnedScore,
      passingScore: capstone.passingScore,
      feedback: feedbackItems.join(" "),
      testResults,
      certificateCode,
      certificate: certificateData,
      verificationUrl: certificateCode ? `/verify/${certificateCode}` : null,
    });
  } catch (err: any) {
    console.error("[EdLearn Capstone Submit Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to evaluate capstone project" }, { status: 500 });
  }
}
