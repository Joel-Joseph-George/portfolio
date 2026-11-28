// GET /api/daily — run once a day by Vercel Cron (see vercel.json).
//
// 1. Keeps the free Supabase project awake (it pauses after 7 idle days).
// 2. Syncs the latest Instagram posts and renews the Instagram token.
// 3. Rebuilds the portfolio only if the feed changed.
//
// Hobby plans allow two daily cron jobs; this uses one.
import { syncInstagram } from "./_lib/instagram.js";
import { env, json, serviceClient, triggerDeploy } from "./_lib/server.js";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const report: Record<string, unknown> = {};

  // Keep-alive: one tiny public read.
  const supabaseUrl = env("SUPABASE_URL");
  const anonKey = env("SUPABASE_ANON_KEY");
  if (supabaseUrl && anonKey) {
    const res = await fetch(`${supabaseUrl}/rest/v1/profile?select=id&limit=1`, {
      headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` },
    });
    report.keepalive = res.ok ? "ok" : `failed (${res.status})`;
  } else {
    report.keepalive = "skipped: SUPABASE_URL / SUPABASE_ANON_KEY missing";
  }

  // Instagram: optional until a token is connected.
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const result = await syncInstagram(serviceClient());
      report.instagram = result;
      if (result.changed && process.env.DEPLOY_HOOK_URL) {
        await triggerDeploy();
        report.deployed = true;
      }
    } catch (e) {
      report.instagram = { error: (e as Error).message };
    }
  } else {
    report.instagram = "skipped: SUPABASE_SERVICE_ROLE_KEY missing";
  }

  return json(200, report);
}
