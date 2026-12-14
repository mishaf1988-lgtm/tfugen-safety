// Calendar clashes (14/12/2026, DECISIONS 14/12/2026 "the Duet tools go to the assistant": reading Teams and the calendar,
// read only, CLAUDE.md rule 9). The assistant reads Michael's calendar itself (outlook_calendar_search, Microsoft 365
// connector) and passes the events here; the server only compares times, so no clock arithmetic is done in a model's head
// (the lesson of 25/10/2026: UTC+2 / UTC+3 computed by hand went wrong). Nothing is read or written in Microsoft 365 here.
// Pure. Times are wall-clock strings in one zone (the connector's "Israel Standard Time"), compared as text-parsed minutes.

export const CLASH_MAX_EVENTS = 60;
// events that cannot clash: cancelled, free, all-day; focus time that Viva Insights books is "soft" (shown, never alarming)
const FOCUS_RE = /^(\u05d6\u05de\u05df \u05dc\u05d4\u05ea\u05de\u05e7\u05d3\u05d5\u05ea|focus time)$/i;

// security review 14/12/2026: a value that is not a string or a number becomes '' (an object made String() throw -> 500)
const prim = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const ANSWERS = ['accepted', 'tentativelyAccepted', 'declined', 'notResponded', 'none', 'organizer'];
const wall = (x) => {
  const s = prim(x && typeof x === 'object' ? x.dateTime : x);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : NaN;
};
const hm = (min) => { const d = new Date(min * 60000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
const day = (min) => { const d = new Date(min * 60000); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); };
const clean = (x, n) => prim(x).replace(/[\u2013\u2014\u05be]/g, '-').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

// events: [{ subject, start, end, showAs, isCancelled, isAllDay, isOrganizer, organizerName, calendarOwnerResponse }]
// Returns { clashes: [{ day, a, b, from, to, soft }], skipped, checked } where a and b are { subject, start, end, mine, answer }.
// soft = one side is focus time or "tentative" without an answer (Michael has not said he comes). Order: by start.
export function calClashes(events) {
  if (!Array.isArray(events)) return { error: 'events: the list outlook_calendar_search returned' };
  if (events.length > CLASH_MAX_EVENTS) return { error: 'too many events: up to ' + CLASH_MAX_EVENTS + ' (ask for a shorter range)' };
  let skipped = 0;
  const ev = [];
  events.forEach((e) => {
    if (!e || typeof e !== 'object') { skipped++; return; }
    const s = wall(e.start), t = wall(e.end), show = (prim(e.showAs) || 'busy').toLowerCase();
    if (e.isCancelled === true || e.isAllDay === true || show === 'free' || show === 'workingelsewhere' || isNaN(s) || isNaN(t) || t <= s) { skipped++; return; }
    if (/^(canceled|cancelled|\u05d1\u05d5\u05d8\u05dc\u05d4)\s*:/i.test(clean(e.subject, 200))) { skipped++; return; }
    const subj = clean(e.subject, 80) || '(\u05dc\u05dc\u05d0 \u05e0\u05d5\u05e9\u05d0)';
    const answer = ANSWERS.indexOf(prim(e.calendarOwnerResponse)) >= 0 ? prim(e.calendarOwnerResponse) : '';
    ev.push({ s, t, subject: subj, mine: e.isOrganizer === true, answer, soft: FOCUS_RE.test(subj) || (show === 'tentative' && (answer === 'notResponded' || answer === 'none' || answer === '')) });
  });
  ev.sort((x, y) => x.s - y.s || x.t - y.t);
  const out = [];
  for (let i = 0; i < ev.length; i++) {
    for (let j = i + 1; j < ev.length && ev[j].s < ev[i].t; j++) {
      const a = ev[i], b = ev[j], from = Math.max(a.s, b.s), to = Math.min(a.t, b.t);
      if (to <= from) continue;
      const side = (x) => ({ subject: x.subject, start: hm(x.s), end: hm(x.t), mine: x.mine, answer: x.answer });
      out.push({ day: day(from), from: hm(from), to: hm(to), a: side(a), b: side(b), soft: a.soft || b.soft });
    }
  }
  return { clashes: out, checked: ev.length, skipped };
}
