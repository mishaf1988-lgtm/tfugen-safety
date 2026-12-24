// /go/<kind>/<token> (09/12/2026): mails with a link to /api/...?... are dropped by Microsoft (mail_probe 09/12/2026),
// so every link a mail carries goes through /go, which sends the browser on to the old handler. Here: the builders make
// /go links, the route sends only to the fixed targets, refuses any other kind, a token of another shape, and POST.
import { goTarget, goUrl, GO_TARGETS } from './_build/_golink.mjs';
import { editUrl } from './_build/_indedit.mjs';
import { worksUrl, okUrl, sendUrl } from './_build/works.mjs';
import { ctrUrl } from './_build/ctr-link.mjs';
import { talkMailUrl } from './_build/talk.mjs';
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
console.log('\ngolink-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
