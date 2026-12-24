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

