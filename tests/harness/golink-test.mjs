// /go/<kind>/<token> (09/12/2026): mails with a link to /api/...?... are dropped by Microsoft (mail_probe 09/12/2026),
// so every link a mail carries goes through /go, which sends the browser on to the old handler. Here: the builders make
// /go links, the route sends only to the fixed targets, refuses any other kind, a token of another shape, and POST.
import { goTarget, goUrl, GO_TARGETS, mailSafeLinks } from './_build/_golink.mjs';
import { editUrl } from './_build/_indedit.mjs';
import { worksUrl, okUrl, sendUrl } from './_build/works.mjs';
import { ctrUrl } from './_build/ctr-link.mjs';
import { talkMailUrl, groupMailUrl, qaLink } from './_build/talk.mjs';
import { onRequest } from './_build/go-route.mjs';
import { publicPath } from './_build/_middleware.mjs';

let pass = 0, fail = 0;
const check = (l, c, d) => { if (c) { pass++; console.log('  ✓ ' + l); } else { fail++; console.log('  ✗ ' + l + (d !== undefined ? '  -> ' + JSON.stringify(d).slice(0, 300) : '')); } };
const T = 'mxfnekynhlt1.tbc12x.' + 'Ab_-'.repeat(11);
for (const [name, u, kind] of [['editUrl', editUrl(T), 'edit'], ['worksUrl', worksUrl(T), 'works'], ['okUrl', okUrl(T), 'ok'], ['sendUrl', sendUrl(T), 'send'], ['ctrUrl', ctrUrl(T), 'ctr'], ['talkMailUrl (missing-training mail, contractor worker link)', talkMailUrl(T), 'talk']]) {
  check(name + ': a /go link, no /api and no ?', u.indexOf('/go/' + kind + '/') > 0 && u.indexOf('/api/') < 0 && u.indexOf('?') < 0, u);
  check(name + ': the route sends it to the old handler with the same token', goTarget(kind, decodeURIComponent(u.split('/go/' + kind + '/')[1])) === GO_TARGETS[kind] + encodeURIComponent(T), u);
}
check('wa: the WhatsApp message link goes to ctr-req', goTarget('wa', T) === '/api/ctr-req?w=' + encodeURIComponent(T));
check('an unknown kind is refused', goTarget('admin', T) === null && goTarget('__proto__', T) === null && goTarget('constructor', T) === null);
check('a token of another shape is refused', ['', 'x', '../../api/x', 'a.b.c', T + '/x', T + '?a=1', 'https://evil.example', T.replace('.', '%2e')].every((t) => goTarget('edit', t) === null));
check('the target is always a local path', Object.values(GO_TARGETS).every((p) => /^\/api\/[a-z-]+\?[a-z]+(=|&)/.test(p) && p.indexOf('//') < 0));
check('goUrl encodes the token', goUrl('https://a', 'edit', 'a b') === 'https://a/go/edit/a%20b');
const req = (m) => new Request('https://tapugan-safety.pages.dev/go/edit/' + T, { method: m });
const r1 = await onRequest({ request: req('GET'), params: { kind: 'edit', tok: T } });
check('GET: 302 to the handler on the same host', r1.status === 302 && r1.headers.get('Location') === 'https://tapugan-safety.pages.dev/api/talk?op=edit&e=' + encodeURIComponent(T), r1.headers.get('Location'));
check('GET: not cached, no referrer', r1.headers.get('Cache-Control') === 'no-store' && r1.headers.get('Referrer-Policy') === 'no-referrer');
const rq = await onRequest({ request: new Request('https://tapugan-safety.pages.dev/go/talk/' + T + '?g=1&t=1', { method: 'GET' }), params: { kind: 'talk', tok: T } });
check('talk: the query of the /go link is not carried on (no g, no t)', rq.status === 302 && rq.headers.get('Location') === 'https://tapugan-safety.pages.dev/api/talk?k=' + encodeURIComponent(T), rq.headers.get('Location'));
const r2 = await onRequest({ request: req('POST'), params: { kind: 'edit', tok: T } });
check('POST refused', r2.status === 405);
const r3 = await onRequest({ request: req('GET'), params: { kind: 'nope', tok: T } });
check('unknown kind: 404, no Location', r3.status === 404 && !r3.headers.get('Location'));
// security review 09/12/2026: the site gate answered 404 to every path outside /api, so the route was never reached
check('the site gate lets /go/<kind>/<token> through', publicPath('/go/edit/' + T) && publicPath('/go/works/' + T));
check('...and nothing else under /go', !publicPath('/go/') && !publicPath('/go/edit') && !publicPath('/go/edit/a/b') && !publicPath('/gox/edit/a'));
// 30/12/2026 (Michael: "I send mails and they are not received"): the group and personal links too, and every draft's text
check('group: a /go link to the group page', groupMailUrl(T).indexOf('/go/group/') > 0 && goTarget('group', T) === '/api/talk?g=1&k=' + encodeURIComponent(T));
const ql = await qaLink({ TRUSTEE_NOTIFY_SECRET: 's' }, { id: 'jt1', qa_tr: { name: 'x' } });
check('qa: the personal link is a /go link, and the route opens it', !!ql && ql.indexOf('/api/') < 0 && goTarget('qa', ql.split('/go/qa/')[1]) === '/api/talk?q=' + ql.split('/go/qa/')[1], ql);
const H = 'https://tapugan-safety.pages.dev', safe = (t) => mailSafeLinks(H, t);
for (const [n, from, kind] of [['workers', '/api/talk?k=' + T, 'talk'], ['personal', '/api/talk?q=' + T, 'qa'], ['group as the app wrote it', '/api/talk?k=' + T + '&g=1', 'group'], ['contractor', '/api/ctr-link?k=' + T, 'ctr']]) {
  check('draft text, ' + n + ': turned into /go, the rest of the text kept', safe('a ' + H + from + '.\nb').text === 'a ' + H + '/go/' + kind + '/' + T + '.\nb', safe('a ' + H + from + '.\nb'));
}
check('draft text: two links in one text', (safe(H + '/api/talk?k=' + T + '\n' + H + '/api/talk?q=' + T).text.match(/\/go\//g) || []).length === 2);
check('draft text: a link with no /go form is refused', [H + '/api/close-hazard?k=' + T, H + '/api/talk?k=' + T + '&l=th', H + '/api/talk?op=edit', 'tapugan-safety.pages.dev/api/talk?k=x', H + '/api/talk?'].every((t) => !!safe(t).error));
check('draft text: other text and other sites are not touched', ['', 'hello', H + '/', H + '/#x', H + '/go/talk/' + T, 'https://a.example/api/talk?k=' + T].every((t) => safe(t).text === t));
console.log('\ngolink-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
