// GET /api/admin/stats — admin dashboard data, AJ only.
// Auth: the browser sends its Supabase access token as
// `Authorization: Bearer <token>`. The service-role client verifies the
// token with Supabase Auth, and the email must equal ADMIN_EMAIL.
//   503 — ADMIN_EMAIL or the service-role key is not configured
//   401 — no / invalid token (not signed in)
//   403 — signed in, but not the admin
// No token, no data — the page never trusts a client-side claim.
import { createClient } from "@supabase/supabase-js";
import { getAdminStats } from "@/lib/supabase-cache";

export const dynamic = "force-dynamic";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export async function GET(request: Request) {
  if (!ADMIN_EMAIL) {
    return Response.json(
      { error: "ADMIN_EMAIL is not set. Add it to .env.local / Vercel Environment Variables (see .env.example)." },
      { status: 503 },
    );
  }
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return Response.json(
      { error: "Supabase service-role key is not configured, so admin stats cannot be read." },
      { status: 503 },
    );
  }
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return Response.json({ error: "Not signed in. Sign in on your Profile page first." }, { status: 401 });
  }
  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const { data, error } = await adminClient.auth.getUser(token);
  if (error || !data.user) {
    return Response.json({ error: "Session is invalid or expired. Sign in again." }, { status: 401 });
  }
  if ((data.user.email ?? "").toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    return Response.json({ error: "This account is not the admin." }, { status: 403 });
  }
  const stats = await getAdminStats();
  return Response.json({
    admin: data.user.email,
    generatedAt: new Date().toISOString(),
    ...stats,
  });
}
