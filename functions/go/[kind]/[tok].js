// /go/<kind>/<token> (09/12/2026, Michael: "the new-worker form did not arrive"). Microsoft accepts a mail from the server
// (Graph 202) and then drops it, with no quarantine and no bounce, when it holds a link to /api/...?... : proved with
// mail_probe on 09/12/2026 (editlink, apinotok and shorttok swallowed; pathtok, hashtok and link arrived), the same as the
// close links of 08/12/2026. So a link in a mail carries its token in the path, and this page sends the browser on to the
// handler that was always there. Only the fixed targets below, the token checked for shape only (the handler checks
// the signature, as before), and a 302 for GET only: nothing here reads or writes data.
import { goTarget } from '../../_golink.js';

export async function onRequest({ request, params }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('method not allowed', { status: 405 });
  const to = goTarget(String(params.kind || ''), String(params.tok || ''));
  if (!to) return new Response('\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0 \u05ea\u05e7\u05d9\u05df', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  return new Response(null, { status: 302, headers: { Location: new URL(to, request.url).toString(), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
