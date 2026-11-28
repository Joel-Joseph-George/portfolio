// POST /api/publish — triggers a rebuild of the public portfolio.
//
// The Vercel deploy hook URL is a secret (anyone holding it can trigger
// builds), so it lives here on the server, not in the browser bundle.
import { json, requireAdmin, triggerDeploy } from "./_lib/server.js";

export async function POST(request: Request): Promise<Response> {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  try {
    await triggerDeploy();
    return json(200, { ok: true });
  } catch (e) {
    return json(502, { error: (e as Error).message });
  }
}
