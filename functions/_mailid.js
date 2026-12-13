// 13/12/2026 (dev-20261213094621-w1qe): three reply drafts to a supplier failed in flow 3 in under a second. The
// assistant copied the Outlook id with one extra "A" (AAAi6nBy... for AAi6nBy...), and the server's Graph check could not
// catch it: the server has no Mail.Read (DECISIONS 27/09/2026), Graph answers 403, and 403 passes. An Outlook id is
// base64 of a binary entry id, so its length is a multiple of 4 and "=" comes only at the end (at most two). One extra or
// missing character breaks that, with no read permission needed. Pure: returns an error string, or null when the shape is fine.
export function mailIdShape(id) {
  const s = String(id || '');
  if (!/^[A-Za-z0-9_+\/-]+={0,2}$/.test(s)) return 'not an Outlook id: letters, digits, - _ + / and "=" only at the end';
  if (s.length % 4 !== 0) return 'the id has ' + s.length + ' characters, not a multiple of 4: a character was added or dropped when it was copied. Copy the "id" exactly as outlook_email_search returns it';
  return null;
}
