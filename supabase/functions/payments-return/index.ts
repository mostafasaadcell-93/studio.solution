// After the Whish checkout, Whish redirects the browser here (an https URL), and we send it on
// to the app deep link. The app never trusts this redirect: /payment-return waits for the
// server to confirm the payment (webhook or reconcile).
// Deploy with: npx supabase functions deploy payments-return --no-verify-jwt
import { isAllowedReturnUrl } from '../_shared/returnUrl.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

Deno.serve((req) => {
  const to = new URL(req.url).searchParams.get('to') ?? '';
  if (!isAllowedReturnUrl(to)) return new Response('Invalid return address', { status: 400 });
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ClientTalentLink</title><meta http-equiv="refresh" content="0;url=${esc(to)}"></head>
<body style="font-family:system-ui,sans-serif;background:#F7F3EC;color:#17140F;display:grid;place-items:center;min-height:100vh;margin:0">
<div style="text-align:center;padding:24px"><p>Taking you back to ClientTalentLink…</p>
<p><a href="${esc(to)}" style="display:inline-block;background:#D9822B;color:#17140F;font-weight:600;padding:12px 20px;border-radius:12px;text-decoration:none">Open the app</a></p>
<p dir="rtl">العودة إلى ClientTalentLink</p></div></body></html>`;
  return new Response(html, { status: 302, headers: { location: to, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
});
