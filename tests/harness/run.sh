#!/usr/bin/env bash
# Runs every harness against the repo's index.html / functions / tools.
# Needs: node 18+, playwright (npm i -g playwright; browsers via PLAYWRIGHT_BROWSERS_PATH), python3.
# Usage: bash tests/harness/run.sh            (all)
#        PARALLEL=4 bash tests/harness/run.sh (all, 4 shards at once in git worktrees)
#        bash tests/harness/run.sh trustee    (only files matching a substring)
set -u
cd "$(dirname "$0")"
# The users are in Israel, so the browsers and node of the tests are too (01/01/2027: with a UTC browser
# every night from 00:00 to 02:00 Israel, and the first hours of each year, turned the suite red).
export TZ=Asia/Jerusalem
# One run at a time (lesson 29, 02/10/2026): the end removes the shared _build, and a
# second run.sh beside a full one crashed 30 mjs suites in it. A lock left by a dead run is taken over.
if ! mkdir .run.lock 2>/dev/null; then
  if kill -0 "$(cat .run.lock/pid 2>/dev/null)" 2>/dev/null; then echo "HARNESS ERROR: run.sh already running (pid $(cat .run.lock/pid)). One test alone: node <file>"; exit 1; fi
fi
echo $$ > .run.lock/pid; trap 'rm -rf .run.lock' EXIT
# PARALLEL=n (05/10/2026, Michael: "approve all"): n shards at once, each in its own git
# worktree (the shared _build and the lock allow one run per tree), with the working
# tree's uncommitted and untracked files copied in. 4 shards: about 11 minutes in the
# cloud instead of 45. A shard that the filter leaves empty is fine when another ran.
if [ -n "${PARALLEL:-}" ] && [ -z "${SHARD:-}" ]; then
  n=$PARALLEL; root=$(git rev-parse --show-toplevel); tmp=$(mktemp -d); rc=0; empty=0
  for ((i=0;i<n;i++)); do
    git -C "$root" worktree add -q "$tmp/w$i" HEAD || { echo "HARNESS ERROR: git worktree failed"; rm -rf "$tmp"; exit 1; }
    # 16/11/2026 (lesson 234): staged files too (git diff HEAD), not only unstaged (ls-files -m): a run after "git add" tested HEAD
    (cd "$root" && { git diff -z --name-only HEAD; git ls-files -z -o --exclude-standard; } | while IFS= read -r -d '' f; do [ -f "$f" ] || continue; mkdir -p "$tmp/w$i/$(dirname "$f")"; cp "$f" "$tmp/w$i/$f"; done)
    (cd "$tmp/w$i/tests/harness" && SHARD=$i/$n bash run.sh "$@" > "$tmp/s$i.log" 2>&1; echo "exit=$?" >> "$tmp/s$i.log") &
  done; wait
  for ((i=0;i<n;i++)); do
    if grep -q "^NO SUITE MATCHED" "$tmp/s$i.log"; then empty=$((empty + 1)); else grep -v "^exit=\|^ALL GREEN\|^FAILURES ABOVE" "$tmp/s$i.log"; grep -q "^exit=0" "$tmp/s$i.log" || rc=1; fi
    git -C "$root" worktree remove --force "$tmp/w$i"
  done
  rm -rf "$tmp"
  [ "$empty" -eq "$n" ] && { echo "NO SUITE MATCHED '${1:-}'"; rc=1; }
  [ $rc -eq 0 ] && echo "ALL GREEN" || echo "FAILURES ABOVE"
  exit $rc
fi
export NODE_PATH="${NODE_PATH:-$(npm root -g 2>/dev/null)}"
# the function unit test imports ESM copies of the Cloudflare function + shared helpers
mkdir -p _build
cp ../../functions/_shared.js _build/_shared.mjs
sed "s#'../_shared.js'#'./_shared.mjs'#" ../../functions/api/wa-templates.js > _build/wa-templates.mjs
# owner-sig (21/10/2026): the owner's signature screen
sed "s#'../_shared.js'#'./_shared.mjs'#" ../../functions/api/owner-sig.js > _build/owner-sig.mjs
sed -e "s#'../_shared.js'#'./_shared.mjs'#" -e "s#'../_onedrive.js'#'./_onedrive.mjs'#" ../../functions/api/vitre.js > _build/vitre.mjs
sed "s#'../_shared.js'#'./_shared.mjs'#" ../../functions/api/wa-send.js > _build/wa-send.mjs
sed "s#'../_shared.js'#'./_shared.mjs'#" ../../functions/api/wa-status.js > _build/wa-status.mjs
sed "s#'../_shared.js'#'./_shared.mjs'#" ../../functions/api/claude.js > _build/claude.mjs
# trustee-log (27/09): its own helper modules, imported as ../_xlsx.js and ../_onedrive.js
for m in _domains _claudelog _xlsx _onedrive _closelink _golink _indedit _xlsxpatch _ai _meeting _pptx _deckpatch _watchdog _faults _appjs _logo _wa _cas _mailid _sign _signcaption _pdflib _pdftext _ocr _push _stt _voice _permit _permitform _ctr _ctrdoc _ctrform _ctrok _ctrcheck _formprobe _geminiask _cards _chatexport _indarrive _incarrive _draftlate _sendfail _meet _live _lawstd; do cp ../../functions/$m.js _build/$m.mjs; done
# _meet (11/12/2026): the agents' meeting in /chat
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./api/works.js'#'./works.mjs'#" -e "s#'./_ctr.js'#'./_ctr.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_meet.mjs
# _formprobe (16/11/2026): the weekly check of form 146.03 through Microsoft's PDF
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_closelink.js'#'./_closelink.mjs'#" -e "s#'./_logo.js'#'./_logo.mjs'#" -e "s#'./_golink.js'#'./_golink.mjs'#" _build/_indedit.mjs
sed -e "s#'../../_golink.js'#'./_golink.mjs'#" "../../functions/go/[kind]/[tok].js" > _build/go-route.mjs
sed -e "s#'./_appjs.js'#'./_appjs.mjs'#" -e "s#'./_site.js'#'./_site.mjs'#" ../../functions/_middleware.js > _build/_middleware.mjs
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_pdflib.js'#'./_pdflib.mjs'#" -e "s#'./_pdftext.js'#'./_pdftext.mjs'#" -e "s#'./_ctrform.js'#'./_ctrform.mjs'#" -e "s#'./_onedrive.js'#'./_onedrive.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" -e "s#'./api/ctr-link.js'#'./ctr-link.mjs'#" -e "s#'./api/talk.js'#'./talk.mjs'#" _build/_formprobe.mjs
# _ctrok (16/11/2026): contractor link stage 2, approval on WhatsApp ; 20/12/2026: _ctrok imports ctr-req.js (the shutdown approval mail)
# _ctrcheck (25/12/2026): what a contractor's request has and lacks, read only (routine-db ctr_docs_check)
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_ctr.js'#'./_ctr.mjs'#" -e "s#'./_ctrok.js'#'./_ctrok.mjs'#" -e "s#'./api/ctr-link.js'#'./ctr-link.mjs'#" _build/_ctrcheck.mjs
sed -i -e "s#'./_ctr.js'#'./_ctr.mjs'#" -e "s#'./_ocr.js'#'./_ocr.mjs'#" _build/_ctrdoc.mjs  # 22/12/2026: does the file match its field
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" -e "s#'./_ctr.js'#'./_ctr.mjs'#" -e "s#'./_ctrdoc.js'#'./_ctrdoc.mjs'#" -e "s#'./api/ctr-link.js'#'./ctr-link.mjs'#" -e "s#'./api/works.js'#'./works.mjs'#" -e "s#'./api/ctr-req.js'#'./ctr-req.mjs'#" -e "s#'./_onedrive.js'#'./_onedrive.mjs'#" _build/_ctrok.mjs
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_push.js'#'./_push.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" _build/_wa.mjs
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" _build/_push.mjs
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_onedrive.js'#'./_onedrive.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_indarrive.mjs
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_incarrive.mjs  # the new-incident alert (13/12/2026)
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_onedrive.js'#'./_onedrive.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_draftlate.mjs  # the drafts flow late alert (14/12/2026)
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./api/routine-db.js'#'./routine-db.mjs'#" _build/_sendfail.mjs  # a silent mail failure as a morning line (09/12/2026)  # the induction mail arrival check (09/12/2026)
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" -e "s#'./_stt.js'#'./_stt.mjs'#" _build/_voice.mjs
# _sign (21/10/2026): the owner's signature, pdf-lib and the caption beside it
sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_pdflib.js'#'./_pdflib.mjs'#" -e "s#'./_signcaption.js'#'./_signcaption.mjs'#" _build/_sign.mjs
sed -i "s#'./_pdflib.js'#'./_pdflib.mjs'#" _build/_pdftext.mjs
# _permit (05/11/2026): the signed permit of an approved work (works.js)
sed -i -e "s#'./_xlsxpatch.js'#'./_xlsxpatch.mjs'#" -e "s#'./_pdflib.js'#'./_pdflib.mjs'#" -e "s#'./_sign.js'#'./_sign.mjs'#" -e "s#'./_pdftext.js'#'./_pdftext.mjs'#" -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_permitform.js'#'./_permitform.mjs'#" _build/_permit.mjs
sed -i "s#'./api/hazard-file.js'#'./hazard-file.mjs'#" _build/_meeting.mjs
sed -i "s#'./_xlsxpatch.js'#'./_xlsxpatch.mjs'#" _build/_pptx.mjs _build/_deckpatch.mjs _build/_ctrform.mjs _build/_permitform.mjs
sed -i "s#'./_meeting.js'#'./_meeting.mjs'#" _build/_deckpatch.mjs
sed -i -e "s#'./_onedrive.js'#'./_onedrive.mjs'#" -e "s#'./_faults.js'#'./_faults.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_watchdog.mjs
# _faults (31/10/2026): the fault alert the watchdog sends
sed -i -e "s#'./_onedrive.js'#'./_onedrive.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./api/routine-db.js'#'./routine-db.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" _build/_faults.mjs
cp ../../functions/_restore-drill.js _build/_restore-drill.mjs
for f in delivery-health trustee-log ms-auth trustee-notify mail-inbox close-hazard task-done hazard-file od-read od-pick od-scan hazard-report meeting-data hazard-deck weekly-digest backup-od talk signers xlsx-gaps routine-db duet-mcp codes weather registry wa-hook wa-morning chat works ctr-link ctr-req db-health watch-health live-view; do
  sed -e "s#'../_restore-drill.js'#'./_restore-drill.mjs'#" -e "s#'../_lawstd.js'#'./_lawstd.mjs'#" -e "s#'../_shared.js'#'./_shared.mjs'#" -e "s#'../_xlsx.js'#'./_xlsx.mjs'#" -e "s#'../_onedrive.js'#'./_onedrive.mjs'#" -e "s#'../_closelink.js'#'./_closelink.mjs'#" -e "s#'../_golink.js'#'./_golink.mjs'#" -e "s#'../_indedit.js'#'./_indedit.mjs'#" -e "s#'../_xlsxpatch.js'#'./_xlsxpatch.mjs'#" -e "s#'../_ai.js'#'./_ai.mjs'#" -e "s#'./hazard-file.js'#'./hazard-file.mjs'#" -e "s#'./hazard-deck.js'#'./hazard-deck.mjs'#" -e "s#'./od-read.js'#'./od-read.mjs'#" -e "s#'../_meeting.js'#'./_meeting.mjs'#" -e "s#'../_pptx.js'#'./_pptx.mjs'#" -e "s#'../_deckpatch.js'#'./_deckpatch.mjs'#" -e "s#'../_watchdog.js'#'./_watchdog.mjs'#" -e "s#'../_appjs.js'#'./_appjs.mjs'#" -e "s#'../_logo.js'#'./_logo.mjs'#" -e "s#'../_wa.js'#'./_wa.mjs'#" -e "s#'./talk.js'#'./talk.mjs'#" -e "s#'./hazard-report.js'#'./hazard-report.mjs'#" -e "s#'./wa-morning.js'#'./wa-morning.mjs'#" -e "s#'../_sign.js'#'./_sign.mjs'#" -e "s#'../_cas.js'#'./_cas.mjs'#" -e "s#'../_mailid.js'#'./_mailid.mjs'#" -e "s#'./routine-db.js'#'./routine-db.mjs'#" -e "s#'./weekly-digest.js'#'./weekly-digest.mjs'#" -e "s#'../_pdftext.js'#'./_pdftext.mjs'#" -e "s#'../_pdflib.js'#'./_pdflib.mjs'#" -e "s#'../_ocr.js'#'./_ocr.mjs'#" -e "s#'../_push.js'#'./_push.mjs'#" -e "s#'../_stt.js'#'./_stt.mjs'#" -e "s#'../_voice.js'#'./_voice.mjs'#" -e "s#'../_chatexport.js'#'./_chatexport.mjs'#" -e "s#'./wa-hook.js'#'./wa-hook.mjs'#" -e "s#'./works.js'#'./works.mjs'#" -e "s#'../_domains.js'#'./_domains.mjs'#" -e "s#'../_claudelog.js'#'./_claudelog.mjs'#" -e "s#'../_permit.js'#'./_permit.mjs'#" -e "s#'../_ctr.js'#'./_ctr.mjs'#" -e "s#'../_ctrdoc.js'#'./_ctrdoc.mjs'#" -e "s#'../_ctrform.js'#'./_ctrform.mjs'#" -e "s#'./ctr-link.js'#'./ctr-link.mjs'#" -e "s#'./ctr-req.js'#'./ctr-req.mjs'#" -e "s#'../_ctrok.js'#'./_ctrok.mjs'#" -e "s#'../_ctrcheck.js'#'./_ctrcheck.mjs'#" -e "s#'../_formprobe.js'#'./_formprobe.mjs'#" -e "s#'../_geminiask.js'#'./_geminiask.mjs'#" -e "s#'../_cards.js'#'./_cards.mjs'#" -e "s#'../_indarrive.js'#'./_indarrive.mjs'#" -e "s#'../_incarrive.js'#'./_incarrive.mjs'#" -e "s#'../_draftlate.js'#'./_draftlate.mjs'#" -e "s#'../_sendfail.js'#'./_sendfail.mjs'#" -e "s#'../_meet.js'#'./_meet.mjs'#" -e "s#'../_live.js'#'./_live.mjs'#" ../../functions/api/$f.js > _build/$f.mjs
done
# _site.js (17/10/2026): the factory's names and addresses, imported by _shared and the root modules
cp ../../functions/_aigw.js _build/_aigw.mjs; sed -i -e "s#'\.\./_aigw\.js'#'./_aigw.mjs'#" -e "s#'\./_aigw\.js'#'./_aigw.mjs'#" _build/*.mjs  # AI Gateway helper (27/11/2026): every copy imports it
# _recall (01/01/2027): the assistant's related facts and recall, pure
cp ../../functions/_recall.js _build/_recall.mjs; sed -i -e "s#'\.\./_recall\.js'#'./_recall.mjs'#" _build/*.mjs
# _lesson (01/01/2027): what he declined and corrected, carried to the next run
cp ../../functions/_lesson.js _build/_lesson.mjs; sed -i -e "s#'./_recall.js'#'./_recall.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" _build/_lesson.mjs; sed -i -e "s#'\.\./_lesson\.js'#'./_lesson.mjs'#" _build/*.mjs
cp ../../functions/_today.js _build/_today.mjs; sed -i -e "s#'\.\./_today\.js'#'./_today.mjs'#" -e "s#'\./_today\.js'#'./_today.mjs'#" _build/*.mjs; sed -i "s#'./_wa.js'#'./_wa.mjs'#" _build/_today.mjs  # the today tab's lines (06/12/2026)
cp ../../functions/_calclash.js _build/_calclash.mjs; sed -i -e "s#'\.\./_calclash\.js'#'./_calclash.mjs'#" _build/*.mjs  # calendar clashes (14/12/2026)
cp ../../functions/_budget.js _build/_budget.mjs; sed -i -e "s#'\.\./_budget\.js'#'./_budget.mjs'#" _build/*.mjs  # spending by supplier and category (25/12/2026, ideas-lab 41)
cp ../../functions/_calwarn.js _build/_calwarn.mjs; sed -i -e "s#'\.\./_calwarn\.js'#'./_calwarn.mjs'#" _build/*.mjs  # the warning line in the list for tomorrow (25/12/2026)
cp ../../functions/_open.js _build/_open.mjs; sed -i -e "s#'\.\./_open\.js'#'./_open.mjs'#" -e "s#'\./_open\.js'#'./_open.mjs'#" _build/*.mjs; sed -i "s#'./_wa.js'#'./_wa.mjs'#" _build/_open.mjs  # Michael's two open lists (14/12/2026)
cp ../../functions/_allowed.js _build/_allowed.mjs; sed -i -e "s#'\.\./_allowed\.js'#'./_allowed.mjs'#" _build/*.mjs  # "what are you allowed to do": the three lists (25/12/2026)
cp ../../functions/_msgpref.js _build/_msgpref.mjs; sed -i -e "s#'\.\./_msgpref\.js'#'./_msgpref.mjs'#" -e "s#'\./_msgpref\.js'#'./_msgpref.mjs'#" _build/*.mjs  # Michael's own settings for the proactive messages (21/12/2026)
cp ../../functions/_goals.js _build/_goals.mjs; sed -i -e "s#'\.\./_goals\.js'#'./_goals.mjs'#" _build/*.mjs; sed -i "s#'./_wa.js'#'./_wa.mjs'#" _build/_goals.mjs  # big goals the assistant leads (01/01/2027)
cp ../../functions/_learncheck.js _build/_learncheck.mjs; sed -i -e "s#'\.\./_learncheck\.js'#'./_learncheck.mjs'#" -e "s#'\./_open\.js'#'./_open.mjs'#" _build/*.mjs  # "did I understand right?" once a week (14/12/2026)
cp ../../functions/_proactive.js _build/_proactive.mjs; sed -i -e "s#'\.\./_proactive\.js'#'./_proactive.mjs'#" _build/*.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_msgpref.js'#'./_msgpref.mjs'#" _build/_proactive.mjs  # how useful the proactive messages are (25/12/2026)
cp ../../functions/_notifywhen.js _build/_notifywhen.mjs; sed -i -e "s#'\.\./_notifywhen\.js'#'./_notifywhen.mjs'#" _build/*.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_notifywhen.mjs  # "tell me when..." (25/12/2026)
cp ../../functions/_mailwake.js _build/_mailwake.mjs; sed -i -e "s#'\.\./_mailwake\.js'#'./_mailwake.mjs'#" _build/*.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_mailwake.mjs  # wake the assistant on a mail from someone waited for (21/12/2026)
cp ../../functions/_standing.js _build/_standing.mjs; sed -i -e "s#'\.\./_standing\.js'#'./_standing.mjs'#" _build/*.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_standing.mjs  # standing orders (25/12/2026)
cp ../../functions/_emergency.js _build/_emergency.mjs; sed -i -e "s#'\.\./_emergency\.js'#'./_emergency.mjs'#" _build/*.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" -e "s#'./_mailwake.js'#'./_mailwake.mjs'#" _build/_emergency.mjs  # emergency mode (02/01/2027)
cp ../../functions/_peoplemsg.js _build/_peoplemsg.mjs; sed -i -e "s#'\.\./_peoplemsg\.js'#'./_peoplemsg.mjs'#" _build/*.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" -e "s#'./_site.js'#'./_site.mjs'#" -e "s#'./_golink.js'#'./_golink.mjs'#" _build/_peoplemsg.mjs  # WhatsApp to other people (26/12/2026)
cp ../../functions/_signers.js _build/_signers.mjs; sed -i -e "s#'\.\./_signers\.js'#'./_signers.mjs'#" -e "s#'\./_signers\.js'#'./_signers.mjs'#" _build/*.mjs; sed -i -e "s#'./api/talk.js'#'./talk.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_signers.mjs
cp ../../functions/_talkvid.js _build/_talkvid.mjs; sed -i -e "s#'\.\./_talkvid\.js'#'./_talkvid.mjs'#" _build/*.mjs; sed -i "s#'./_shared.js'#'./_shared.mjs'#" _build/_talkvid.mjs; sed -e "s#'../_shared.js'#'./_shared.mjs'#" -e "s#'../_talkvid.js'#'./_talkvid.mjs'#" ../../functions/api/talk-video.js > _build/talk-video.mjs  # the training video through our cache (27/12/2026)
sed -i -e "s#'./api/signers.js'#'./signers.mjs'#" -e "s#'./signers.js'#'./signers.mjs'#" _build/*.mjs  # the manager's signature page (26/12/2026)
cp ../../functions/_liveview.js _build/_liveview.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_onedrive.js'#'./_onedrive.mjs'#" _build/_liveview.mjs; sed -i "s#'../_liveview.js'#'./_liveview.mjs'#" _build/live-view.mjs _build/wa-morning.mjs  # live view of the assistant's browser (20/12/2026)
cp ../../functions/_draftunsent.js _build/_draftunsent.mjs; sed -i -e "s#'\.\./_draftunsent\.js'#'./_draftunsent.mjs'#" _build/*.mjs; sed -i -e "s#'./_shared.js'#'./_shared.mjs'#" -e "s#'./_cas.js'#'./_cas.mjs'#" -e "s#'./_wa.js'#'./_wa.mjs'#" _build/_draftunsent.mjs  # a draft made and not sent, one line in the morning update (25/12/2026)
cp ../../functions/_site.js _build/_site.mjs; cp ../../functions/_site.js _build/_site.js  # also for tests that copy _shared.js into _build themselves
# /chat (24/10/2026): the page itself, at the root of functions/
sed "s#'./api/talk.js'#'./talk.mjs'#" ../../functions/chat.js > _build/chat-page.mjs
sed "s#'../chat.js'#'./chat.mjs'#" "../../functions/api/chat-file/[[name]].js" > _build/chat-file.mjs
sed -i "s#'./_site.js'#'./_site.mjs'#" _build/*.mjs
# every copy that imports the shared helpers (stage 3 of the Supabase keys, 25/12/2026); the .js copy is for tests that copy a module themselves
cp ../../functions/_shared.js _build/_shared.js; sed -i "s#'\./_shared\.js'#'./_shared.mjs'#" _build/*.mjs
filter="${1:-}"; fail=0
# SHARD=i/n (the GitHub workflow, 01/10/2026): one shard of the files. Since 25/10/2026 the files are
# split by measured time (.github/scripts/shard-plan.py), not every n-th by name: shard 0 drew the three
# slowest suites and ended a minute after the rest.
shard="${SHARD:-}"; mine=""
if [ -n "$shard" ]; then
  mine=$(python3 ../../.github/scripts/shard-plan.py "${shard#*/}" "${shard%/*}" *.js *.mjs *.py) || { echo "HARNESS ERROR: shard-plan failed"; exit 1; }
fi
# The only two scripts that legitimately print a report instead of a pass/fail
# count. Anything ELSE that prints no summary has crashed or timed out, and that
# is a failure — it used to be reported as "(report only)" and ALL GREEN still
# printed, which made a broken suite indistinguishable from a passing one.
NO_ASSERTIONS="notif-scan-test.js sc-test.js"
for f in *.js *.mjs *.py; do
  # visual-audit.js is the on-demand phone sweep (~5 min per width, screenshots
  # to a folder), not a pass/fail suite. Run it by name; see README.
  [ "$f" = "visual-audit.js" ] && continue
  [ -n "$filter" ] && [[ "$f" != *"$filter"* ]] && continue
  if [ -n "$shard" ]; then grep -qxF "$f" <<< "$mine" || continue; fi
  ran=$((${ran:-0} + 1))
  printf '%-28s ' "$f"
  case "$f" in
    *.py) out=$(timeout 300 python3 "$f" 2>&1); rc=$? ;;
    *)    out=$(timeout 300 node "$f" 2>&1); rc=$? ;;
  esac
  line=$(echo "$out" | grep -E "passed|HARNESS ERROR" | tail -1)
  if [ -z "$line" ]; then
    if [[ " $NO_ASSERTIONS " == *" $f "* ]] && [ $rc -eq 0 ]; then
      echo "(report only — no assertions by design)"
    else
      fail=1
      [ $rc -eq 124 ] && echo "TIMED OUT after 300s" || echo "NO SUMMARY — crashed (exit $rc)"
      echo "$out" | tail -5 | sed 's/^/    /'
    fi
  elif echo "$line" | grep -q " 0 failed"; then
    echo "$line"
    # a suite that passes every check but still exits non-zero is broken too
    [ $rc -ne 0 ] && { echo "    ...but exited $rc"; fail=1; }
  else
    echo "$line"; fail=1; echo "$out" | grep -E "✗|FAIL|HARNESS" | head -5
  fi
done
[ -n "${KEEP_BUILD:-}" ] || rm -rf _build
# A filter that matches no file used to print ALL GREEN over zero suites (01/10/2026, lesson 22).
[ "${ran:-0}" -eq 0 ] && { echo "NO SUITE MATCHED '$filter'"; fail=1; }
[ $fail -eq 0 ] && echo "ALL GREEN" || echo "FAILURES ABOVE"
exit $fail
