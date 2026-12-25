// stateCas (30/10/2026, ideas-lab 12): a write to one server_state key that cannot overwrite what was saved after it was read.
// Reads the row with its updated_at, lets mutate(rawValue) build the new value, and writes with PATCH only if updated_at is
// still what was read. 0 rows changed = someone saved in between: read again and mutate again (mutate must be pure).
// A key that does not exist yet is created with POST that ignores a duplicate, so two first writes cannot both win.
// mutate returns { value } to write, or { write: false } to stop. Returns { written, conflict?, status? }.
// 25/12/2026 (run against a database that never answers): a caller that passed no signal waited for good (the induction
// queue, the held weekend line, a contractor's link), so each call now gets CAS_MS by itself when the caller sets no limit.
export const CAS_MS = 10000;
export async function stateCas(url, h, key, mutate, signalIn, tries = 5) {
  const base = url + '/rest/v1/server_state', signal = signalIn || (() => AbortSignal.timeout(CAS_MS));
  for (let i = 0; i < tries; i++) {
    const rd = await fetch(base + '?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: h, signal: signal() });
    if (!rd.ok) throw new Error('read ' + rd.status);
    const row = (await rd.json())[0];
    const m = mutate(row ? row.value : undefined);
    if (!m || m.write === false) return { written: false };
    let at = new Date().toISOString();
    // the same millisecond as the version read would look unchanged: always move forward
    if (row && Date.parse(at) <= Date.parse(row.updated_at)) at = new Date(Date.parse(row.updated_at) + 1).toISOString();
    const w = row
      ? await fetch(base + '?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(row.updated_at), { method: 'PATCH', headers: { ...h, Prefer: 'return=representation' }, body: JSON.stringify({ value: m.value, updated_at: at }), signal: signal() })
      : await fetch(base + '?on_conflict=key', { method: 'POST', headers: { ...h, Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify([{ key, value: m.value, updated_at: at }]), signal: signal() });
    if (!w.ok) return { written: false, status: w.status };
    const got = await w.json();
    if (Array.isArray(got) && got.length) return { written: true };
  }
  return { written: false, conflict: true };
}

// asRead (24/12/2026): the filters that let a PATCH on a table row land only while these columns still hold what was read,
// so a save in between is not overwritten: 0 rows back = changed meanwhile, read again. `row` = the row as read; a column
// that was not selected (undefined) gets no filter. A long text would overflow the request line, so past 3000 encoded
// characters its first 60 and last 180 characters are compared instead: every writer of notes appends at the end.
export function asRead(row, cols) {
  return cols.filter((c, i) => cols.indexOf(c) === i && row[c] !== undefined).map((c) => {
    if (row[c] === null) return '&' + c + '=is.null';
    const v = String(row[c]), enc = encodeURIComponent(v);
    if (enc.length <= 3000) return '&' + c + '=eq.' + enc;
    const ch = Array.from(v), lit = (a) => encodeURIComponent(a.join('').replace(/[\\%_]/g, '\\$&'));
    return '&' + c + '=like.' + lit(ch.slice(0, 60)) + '*' + lit(ch.slice(-180));
  }).join('');
}
