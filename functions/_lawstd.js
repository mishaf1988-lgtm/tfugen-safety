// Law validity and official standards (31/12/2026, Michael on the decision card after the market research:
// "do it: all three"; DECISIONS 31/12/2026). Two official public sources, no key, read only:
//  - law_check: the Knesset legislation database (KNS_IsraelLaw). Laws and ordinances only; regulations
//    (takanot) are not in it, and it has no law text.
//  - std_check: the Ministry of Economy list of official standards on data.gov.il (package mandatory-standards).
//    Official standards only: a standard that is not listed may still exist as a voluntary one.
// Only fixed hosts and paths. The law name goes into the OData filter after cleaning, with quotes doubled; the
// standard number never leaves the server (the whole list is fetched and filtered here).

export const KNS = 'https://knesset.gov.il/Odata/ParliamentInfo.svc/KNS_IsraelLaw()';
export const CKAN = 'https://data.gov.il/api/3/action/datastore_search';
export const RES_STD = '1a4d94e2-369a-488d-a223-eb1020612fbd';
export const TIMEOUT_MS = 12000;
export const MAX = 8;
export const STD_MAX = 60;   // one number can have dozens of parts (900: 35 on 31/12/2026)
export const VALID = '\u05ea\u05e7\u05e3';   // "\u05ea\u05e7\u05e3": in force
export const LAW_NOTE = '\u05d7\u05d5\u05e7\u05d9\u05dd \u05d5\u05e4\u05e7\u05d5\u05d3\u05d5\u05ea \u05d1\u05dc\u05d1\u05d3, \u05ea\u05e7\u05e0\u05d5\u05ea \u05dc\u05d0 \u05e0\u05d1\u05d3\u05e7\u05d5';
export const STD_NOTE = '\u05ea\u05e7\u05e0\u05d9\u05dd \u05e8\u05e9\u05de\u05d9\u05d9\u05dd \u05d1\u05dc\u05d1\u05d3: \u05ea\u05e7\u05df \u05e9\u05dc\u05d0 \u05e0\u05de\u05e6\u05d0 \u05d0\u05d5\u05dc\u05d9 \u05e7\u05d9\u05d9\u05dd \u05db\u05ea\u05e7\u05df \u05dc\u05d0 \u05e8\u05e9\u05de\u05d9';

// A law name: Hebrew, Latin, digits, spaces and the marks law names carry; 3..80 characters. null = refuse. Pure.
export function cleanName(raw) {
  const s = String(raw || '').replace(/[^\u0590-\u05ffa-zA-Z0-9 '"()\[\]\-]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length >= 3 && s.length <= 80 ? s : null;
}
// A standard number: 1..5 digits, taken from forms like "129", "\u05ea"\u05d9 129", "SI 129". null = refuse. Pure.
export function cleanStd(raw) {
  const m = /^\s*(?:\u05ea["'\u05f4]\u05d9|SI)?\s*(\d{1,5})\s*$/i.exec(String(raw || ''));
  return m ? String(Number(m[1])) : null;
}

const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 120);

export function lawRows(value) {
  return (value || []).slice(0, MAX).map((r) => ({
    id: Number(r.IsraelLawID) || null, name: str(r.Name, 200), validity: str(r.LawValidityDesc, 20),
    in_force: r.LawValidityDesc === VALID, last_publication: str(r.LatestPublicationDate, 10),
  }));
}
// The number in "\u05ea\"\u05d9 129 \u05d7\u05dc\u05e7 1" is 129: the first run of digits. Pure.
export function stdRows(records, num) {
  return (records || []).filter((r) => ((/\d+/.exec(String(r.standard_number || '')) || [])[0]) === num).map((r) => ({
    number: str(r.standard_number, 40), name: str(r.standard_name, 200), edition: str(r.standard_edition, 40),
    validity: str(r.validity_to, 40), mandatory_sections: str(r.mandatory_sections, 200), amendments: str(r.amendments, 200),
  }));
}

async function getJson(u, who) {
  const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'safety-app' }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (r.status !== 200) throw new Error(who + ' HTTP ' + r.status);
  try { return await r.json(); } catch (e) { throw new Error(who + ': not JSON'); }
}

// A failed or changed source is an error, never "not found".
export async function lawCheck(raw) {
  const name = cleanName(raw);
  if (!name) return { ok: false, error: 'name: a law name, 3-80 characters' };
  const u = new URL(KNS);
  u.searchParams.set('$filter', "substringof('" + name.replace(/'/g, "''") + "',Name)");
  u.searchParams.set('$top', String(MAX + 1));
  u.searchParams.set('$format', 'json');
  try {
    const j = await getJson(u.toString(), 'knesset');
    if (!j || !Array.isArray(j.value)) throw new Error('knesset: no list');
    return { ok: true, asked: name, matches: lawRows(j.value), more: j.value.length > MAX, note: LAW_NOTE, source: 'knesset.gov.il' };
  } catch (e) { return { ok: false, error: String((e && e.message) || e).slice(0, 160) }; }
}

export async function stdCheck(raw) {
  const num = cleanStd(raw);
  if (!num) return { ok: false, error: 'number: a standard number, e.g. 129' };
  const u = new URL(CKAN);
  u.searchParams.set('resource_id', RES_STD);
  u.searchParams.set('limit', '2000');
  try {
    const j = await getJson(u.toString(), 'data.gov.il');
    const res = j && j.success && j.result;
    if (!res || !Array.isArray(res.records) || !res.records.length || !('standard_number' in res.records[0])) throw new Error('data.gov.il: the list changed or is empty');
    if (res.total > res.records.length) throw new Error('data.gov.il: the list is longer than one page');
    const rows = stdRows(res.records, num);
    return { ok: true, asked: num, matches: rows.slice(0, STD_MAX), total: rows.length, more: rows.length > STD_MAX, note: STD_NOTE, source: 'data.gov.il' };
  } catch (e) { return { ok: false, error: String((e && e.message) || e).slice(0, 160) }; }
}
