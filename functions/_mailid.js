// 13/12/2026 (dev-20261213094621-w1qe): three reply drafts to a supplier failed in flow 3 in under a second. The
// assistant retyped the Outlook id with one extra "A", and the server's Graph check could not catch it: the server has no
// Mail.Read (DECISIONS 27/09/2026), Graph answers 403, and 403 passes. An Outlook id is base64, so "=" comes only at the end
// and no length is 1 mod 4. Same rule as draftRequest's reply_to (#3499): an id copied without its "=" padding still passes.
// Used for message_id (mail_forward, mail_request) and ids (mail_bundle). Pure: an error string, or null.
export function mailIdShape(id) {
  const s = String(id || '');
  if (!/^[A-Za-z0-9_+\/-]+={0,2}$/.test(s)) return 'not an Outlook id: "=" only at the end';
  if (s.length % 4 === 1) return 'not a valid message id (length ' + s.length + ' is impossible for a base64 id). Copy the id exactly as outlook_email_search returned it; do not retype it';
  return null;
}
