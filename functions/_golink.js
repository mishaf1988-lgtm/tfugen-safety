// /go links (09/12/2026): see functions/go/[kind]/[tok].js for why. Pure, shared by the route and the link builders.
export const GO_TARGETS = {
  edit: '/api/talk?op=edit&e=',   // correction of a sent induction (functions/_indedit.js)
  works: '/api/works?k=',         // the Friday works list for maintenance
  ok: '/api/works?a=',            // approving one work
  send: '/api/works?s=',          // Michael: send the works mail now
  ctr: '/api/ctr-link?k=',        // the contractor's link
  req: '/api/ctr-req?k=',         // the requester's link (11/12/2026, the plant shutdown)
  wa: '/api/ctr-req?w=',           // a WhatsApp message Michael sends to a contractor from his phone (24/12/2026)
  board: '/api/ctr-req?b=',       // Michael's daily picture of an event's contractors (11/12/2026)
  talk: '/api/talk?k=',           // the induction/training link a mail or draft carries (perm token, no extra params)
  group: '/api/talk?g=1&k=',      // the one-day group link: one phone, workers sign one after another (30/12/2026)
  qa: '/api/talk?q=',             // the quality trainer's personal link (30/12/2026)
};
export const GO_TOKEN_RE = /^[A-Za-z0-9_-]{1,64}\.[0-9a-z]{1,10}\.[A-Za-z0-9_-]{10,100}$/;
// Pure: the place to send the browser to, or null.
export function goTarget(kind, tok) {
  if (!Object.prototype.hasOwnProperty.call(GO_TARGETS, kind)) return null;
  if (!GO_TOKEN_RE.test(String(tok || ''))) return null;
  return GO_TARGETS[kind] + encodeURIComponent(tok);
}
// The link to put in a mail or a message. appUrl is SITE.appUrl.
export const goUrl = (appUrl, kind, tok) => appUrl + '/go/' + kind + '/' + encodeURIComponent(tok);
// The text of a mail draft (30/12/2026, Michael: "I send mails and they are not received"; mail_probe that day: the /api link
// was swallowed again, the path link arrived). A link of ours to /api/...?... turns into its /go form; one that has no /go
// form is an error, since the mail would vanish with no bounce. A token is copied, never checked here. Pure: {text} or {error}.
export function mailSafeLinks(appUrl, text) {
  const host = String(appUrl).replace(/^https?:\/\//i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const out = String(text || '').replace(new RegExp('(?:https?:\\/\\/)?' + host + '(\\/api\\/[a-z-]+\\?[A-Za-z0-9_=&.%-]*[A-Za-z0-9_=%-])', 'gi'), (m, path) => {
    const p = path.replace(/^(\/api\/talk\?)(k=[^&]+)&g=1$/, '$1g=1&$2');
    for (const kind of Object.keys(GO_TARGETS)) {
      const tok = p.startsWith(GO_TARGETS[kind]) ? p.slice(GO_TARGETS[kind].length) : '';
      if (GO_TOKEN_RE.test(tok)) return goUrl(appUrl, kind, tok);
    }
    return m;
  });
  if (new RegExp(host + '\\/api\\/[^\\s?]*\\?', 'i').test(out)) return { error: 'the draft has a link to /api/...?... : Microsoft drops such a mail with no bounce. Use the /go/<kind>/<token> link (functions/_golink.js), or leave the link out and send it on WhatsApp (30/12/2026)' };
  return { text: out };
}
