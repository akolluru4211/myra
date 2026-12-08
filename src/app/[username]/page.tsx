import { permanentRedirect, notFound } from "next/navigation";
import { queryDb } from "@/lib/db-server";

// Reserved first-level route segments that belong to authenticated or app-internal sections
const RESERVED_FIRST_LEVEL_ROUTES = new Set([
  "about",
  "admin",
  "ambassador",
  "api",
  "aptitude",
  "auth",
  "billing",
  "career",
  "colleges",
  "college",
  "companies",
  "consent",
  "contact",
  "cookies",
  "daily",
  "dashboard",
  "dsa",
  "edbuild",
  "edmail",
  "employee",
  "employer",
  "focus",
  "for",
  "for-career",
  "for-college",
  "for-professionals",
  "founder",
  "hr",
  "interview-experiences",
  "interviews",
  "jobs",
  "leadership-assessment",
  "learn",
  "login",
  "mails",
  "messages",
  "mobile",
  "network",
  "networking",
  "newsletter",
  "offers",
  "onboarding",
  "portfolio",
  "practice",
  "pricing",
  "privacy",
  "problems",
  "profile",
  "projects",
  "projectstudio",
  "refund",
  "resumes",
  "sector",
  "sector-landing",
  "settings",
  "signup",
  "squads",
  "student-record",
  "styleguide",
  "terms",
  "u",
  "verify",
]);

interface LegacyUsernameProps {
  params: {
    username: string;
  };
}

export default async function LegacyUsernameCatchAllRoute({ params }: LegacyUsernameProps) {
  const username = params?.username?.trim().toLowerCase();

  // If segment is empty, matches a known system route, or contains a dot (static asset)
  if (!username || RESERVED_FIRST_LEVEL_ROUTES.has(username) || username.includes(".")) {
    notFound();
  }

  // Check if a registered user exists with this username (or as uid)
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(username);
  try {
    const { rows: profileRows } = await queryDb(
      isUuid
        ? `SELECT username, id FROM public.profiles WHERE LOWER(username) = LOWER($1) OR id = $1::uuid LIMIT 1`
        : `SELECT username, id FROM public.profiles WHERE LOWER(username) = LOWER($1) LIMIT 1`,
      [username]
    );

    let resolvedHandle = profileRows[0]?.username || profileRows[0]?.id || null;

    if (!resolvedHandle && !isUuid) {
      const { rows: userRows } = await queryDb(
        `SELECT id, email, name FROM public.users
         WHERE LOWER(SPLIT_PART(email, '@', 1)) = LOWER($1)
            OR LOWER(REPLACE(COALESCE(name, ''), ' ', '_')) = LOWER($1)
         LIMIT 1`,
        [username]
      );
      if (userRows[0]) {
        resolvedHandle = username;
      }
    }

    if (resolvedHandle) {
      permanentRedirect(`/u/${encodeURIComponent(resolvedHandle)}/portfolio`);
    }
  } catch (err: any) {
    // If it's a redirect error thrown by Next.js permanentRedirect, rethrow it
    if (err?.digest?.startsWith("NEXT_REDIRECT")) {
      throw err;
    }
  }

  // If not found in database, return 404
  notFound();
}
