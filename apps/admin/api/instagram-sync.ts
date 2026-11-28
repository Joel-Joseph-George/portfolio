// POST /api/instagram-sync — "Sync now" in the CMS. Admins only.
// Pulls the latest posts and rebuilds the portfolio if anything changed.
import { syncInstagram } from "./_lib/instagram.js";
import { json, requireAdmin, serviceClient, triggerDeploy } from "./_lib/server.js";

export async function POST(request: Request): Promise<Response> {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  try {
    const result = await syncInstagram(serviceClient());
    let deployed = false;
    if (result.changed && process.env.DEPLOY_HOOK_URL) {
      await triggerDeploy();
      deployed = true;
    }
    return json(200, { ...result, deployed });
  } catch (e) {
    return json(502, { error: (e as Error).message });
  }
}
