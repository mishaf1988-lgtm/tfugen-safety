// "What are you allowed to do" (25/12/2026, Michael in the questionnaire on the assistants market review: "the assistant
// initiates and closes loops", "run, and ask only on what is sensitive"; assistant-market-2026-12.md, capability 9). Michael
// asks the assistant what it does alone, and gets three short lists: alone, only after his "do it", never. The lists are
// tied to the server itself: every routine-db op sits in exactly one line of CARD (or in CARD_HIDDEN, with the reason it
// is not Michael's business), and allowed-card-test.mjs reads routine-db.js and fails when a new op has no line, when an
// op the server gates behind his approval (SMALL_OPS, CAL_SERVER_ONLY, an "approved" field, an *_ask question, a write
// logged in the Claude Log) is listed as "alone", or when a fact behind a "never" line stops being true in the code.
// Pure: no reads, no writes. routine-db op allowed_card returns allowedCard().

// alone: reads, messages to Michael himself, the assistant's own lists.
// ask: writes that wait for Michael: some the server itself refuses without his words or his tap (the gates the test
// names), the rest wait by the assistant's instructions (CLAUDE.md rule 9, routine-wa-core.md).
// security review 25/12/2026: the card said "by the server's code" and "only after your do it", but part of the "ask" ops
// ran on the assistant's instructions alone (sign_now and talk_video_draft run on Michael's own request with no tap; ctr_remind
// and works_mail_now did too until the same day, when both got the gate of the small writes: his own "do it", used once). So the title
// says "by my rules", the header says "only when you asked, or after your do it", the OneDrive line names its one
// exception (the regular filing of induction forms, wa-topics/docs.md 0b8), and the works line says a mail goes out.
export const CARD = {
  alone: [
    { t: '\u05dc\u05e7\u05e8\u05d5\u05d0: \u05de\u05e1\u05d3, \u05e7\u05d1\u05e6\u05d9\u05dd, \u05d7\u05d5\u05e7 \u05d5\u05d9\u05d5\u05de\u05df', ops: ['select', 'state_get', 'item_card', 'recall', 'doc_read', 'pdf_read', 'law_check', 'std_check', 'source_read', 'cal_clash', 'emp_names', 'equip_folders', 'filing_prep', 'forms_check', 'inc_similar', 'invoice_find', 'mail_got', 'data_gaps', 'actlog', 'out_log', 'wa_review', 'wa_media', 'wa_chat', 'stt', 'skill_read', 'draft_status', 'talk_sign_link', 'msg_pref_get', 'open_list', 'goal_list', 'open_load', 'open_sug_pending', 'fact_get', 'partial_check', 'resp_check', 'ocr_txt', 'ocr_cross', 'gemini_ask', 'allowed_card', 'budget_get', 'cal_warn', 'ctr_docs_check', 'standing_list', 'people_msg_list', 'people_msg_signers'] },
    { t: '\u05dc\u05db\u05ea\u05d5\u05d1 \u05d5\u05dc\u05e9\u05dc\u05d5\u05d7 \u05dc\u05da \u05e7\u05d5\u05d1\u05e5', ops: ['wa_me', 'wa_file', 'sign_offer', 'hazard_choice'] },
    { t: '\u05d4\u05d1\u05d8\u05d7\u05d5\u05ea, "\u05ea\u05d5\u05d3\u05d9\u05e2 \u05dc\u05d9 \u05db\u05e9", \u05e4\u05ea\u05d5\u05d7\u05d9\u05dd \u05d5\u05de\u05d7\u05d1\u05e8\u05ea', ops: ['notify_when', 'notify_list', 'notify_off', 'promise', 'promise_done', 'open_add', 'open_set', 'goal_set', 'goal_step', 'goal_close', 'open_suggest', 'open_sug_drop', 'open_sug_keep', 'waiting_add', 'waiting_done', 'learn', 'learn_done', 'learn_topic', 'learn_confirm', 'fact_set', 'link_add', 'people_msg_edit'] },
    { t: '\u05ea\u05d5\u05e7\u05e3, \u05ea\u05d7\u05e7\u05d9\u05e8 \u05e9\u05e0\u05e9\u05dc\u05d7, \u05d7\u05e9\u05d1\u05d5\u05e0\u05d9\u05ea, \u05e4\u05d9\u05e0\u05d5\u05d9 \u05d8\u05d9\u05d5\u05d8\u05d4 \u05e9\u05dc\u05d9', ops: ['expiry_set', 'nm_sent', 'invoice_set', 'draft_trash'] },
    { t: '\u05dc\u05d1\u05e7\u05e9 \u05ea\u05d9\u05e7\u05d5\u05df \u05de\u05d4\u05e4\u05d9\u05ea\u05d5\u05d7, \u05dc\u05d4\u05e4\u05e2\u05d9\u05dc \u05e1\u05d5\u05db\u05df', ops: ['dev_request', 'dev_done', 'worker_now', 'worker_done'] },
  ],
  ask: [
    { t: '\u05d8\u05d9\u05d5\u05d8\u05ea \u05de\u05d9\u05d9\u05dc \u05d0\u05d5 \u05d4\u05d6\u05de\u05e0\u05d4 \u05d1\u05d9\u05d5\u05de\u05df (\u05d0\u05ea\u05d4 \u05e9\u05d5\u05dc\u05d7)', ops: ['mail_draft', 'mail_forward', 'mail_bundle', 'mail_request', 'cal_invite', 'cal_invite_ask', 'cal_move', 'cal_move_ask'] },
    { t: '\u05e9\u05d5\u05e8\u05d4 \u05d1\u05de\u05e1\u05d3, \u05dc\u05de\u05e9\u05dc \u05e6\u05d9\u05d5\u05d3, \u05de\u05e1\u05de\u05da, \u05e7\u05d1\u05dc\u05df, \u05d4\u05d3\u05e8\u05db\u05d4, \u05de\u05e9\u05d9\u05de\u05d4', ops: ['equip_add', 'docs_add', 'ctr_add', 'vendor_add', 'nm_add', 'ppe_add', 'tr_add', 'task_add', 'task_done', 'task_edit', 'inc_add', 'inc_reported', 'inc_action_done', 'thz_add', 'thz_photo_add', 'tour_sev_set', 'tour_text_set', 'talk_field', 'drl_add', 'wst_add', 'env_add', 'leg_eval'] },
    { t: 'OneDrive: \u05e9\u05de\u05d9\u05e8\u05d4, \u05d4\u05e2\u05d1\u05e8\u05d4, \u05d0\u05e8\u05db\u05d9\u05d5\u05df, \u05de\u05e6\u05d2\u05ea (\u05d7\u05d5\u05e5 \u05de\u05ea\u05d9\u05d5\u05e7 \u05e7\u05d1\u05d5\u05e2 \u05e9\u05dc \u05d8\u05e4\u05e1\u05d9 \u05e7\u05dc\u05d9\u05d8\u05d4)', ops: ['od_put_pdf', 'od_put_video', 'od_pdf', 'od_pull', 'od_mkdir', 'od_move', 'od_archive', 'od_expire', 'od_swap', 'iso_up', 'od_trash', 'od_dedupe', 'ctr_refile', 'deck_run'] },
    { t: '\u05d7\u05ea\u05d9\u05de\u05d4 \u05d1\u05e9\u05de\u05da \u05d5\u05e4\u05e8\u05e1\u05d5\u05dd \u05d4\u05d3\u05e8\u05db\u05d4', ops: ['sign_request', 'sign_now', 'talk_publish', 'talk_publish_ask', 'talk_close', 'talk_close_ask', 'talk_file0801', 'talk_video_draft', 'talk_video_wide', 'ind_refile'] },
    { t: '\u05e7\u05d1\u05dc\u05e0\u05d9\u05dd \u05d5\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea: \u05e7\u05d9\u05e9\u05d5\u05e8, \u05d4\u05d0\u05e8\u05db\u05d4, \u05ea\u05d6\u05db\u05d5\u05e8\u05d5\u05ea, \u05de\u05d9\u05d9\u05dc \u05d4\u05e2\u05d1\u05d5\u05d3\u05d5\u05ea', ops: ['ctr_link', 'ctr_batch', 'ctr_close', 'ctr_extend', 'ctr_rem_from', 'ctr_doc_bad', 'ctr_doc_ok', 'ctr_works_drop', 'ctr_wa_link', 'ctr_req_link', 'ctr_req_off', 'ctr_req_cc', 'ctr_req_report', 'ctr_revoke', 'ctr_remind', 'ctr_remind_ask', 'ctr_instructions_ask', 'works_mail_ask', 'ctr_cond_ask', 'works_cond_ask', 'works_try_mail', 'works_mail_now', 'works_approve_mail', 'works_permit', 'hazard_rcpt'] },
    { t: '\u05de\u05d7\u05d9\u05e7\u05d4, \u05e1\u05d2\u05d9\u05e8\u05ea \u05dc\u05d9\u05e7\u05d5\u05d9, \u05d1\u05d9\u05d8\u05d5\u05dc, \u05d4\u05d5\u05d3\u05e2\u05d5\u05ea \u05d9\u05d6\u05d5\u05de\u05d5\u05ea, \u05d4\u05d5\u05e8\u05d0\u05ea \u05e7\u05d1\u05e2: \u05d1\u05d0\u05d9\u05e9\u05d5\u05e8 \u05e9\u05dc\u05da', ops: ['del_ask', 'tour_close_ask', 'undo_ask', 'msg_pref_ask', 'draft_trash_ask', 'open_sug_ask', 'learn_check_ask', 'standing_ask', 'standing_add', 'standing_cancel', 'people_msg_ask', 'people_msg_do', 'people_msg_stop'] },
  ],
  // 25/12/2026 (merge of the standing orders, the contractor check and gaps 10-12): the database line says "for example" (it also
  // carries an event, a drill, a waste row and a monitoring row), so the card stays within CARD_MAX.
  // never: no op does it. probe = the fact allowed-card-test.mjs checks in the code.
  never: [
    { t: '\u05dc\u05e9\u05dc\u05d5\u05d7 \u05d1\u05e9\u05de\u05da \u05de\u05d9\u05d9\u05dc \u05e9\u05db\u05ea\u05d1\u05ea\u05d9 (\u05e8\u05e7 \u05d8\u05d9\u05d5\u05d8\u05d4)', probe: 'mail_draft_only' },
    { t: '\u05dc\u05de\u05d7\u05d5\u05e7 \u05dc\u05e6\u05de\u05d9\u05ea\u05d5\u05ea (\u05e8\u05e7 \u05dc\u05e1\u05dc)', probe: 'no_permanent_delete' },
    { t: '\u05dc\u05de\u05d7\u05d5\u05e7 \u05dc\u05d9\u05e7\u05d5\u05d9 (NCR) \u05d0\u05d5 \u05d3\u05d9\u05d5\u05d5\u05d7 \u05e9\u05dc \u05e0\u05d0\u05de\u05df', probe: 'ncr_never_deleted' },
    { t: '\u05dc\u05e7\u05e8\u05d5\u05d0 \u05ea\u05d5\u05e6\u05d0\u05d4 \u05e8\u05e4\u05d5\u05d0\u05d9\u05ea (\u05e8\u05e7 \u05ea\u05d5\u05e7\u05e3)', probe: 'medical_expiry_only' },
    { t: '\u05dc\u05db\u05ea\u05d5\u05d1 \u05d1-Teams', probe: 'no_teams_write' },
  ],
};
// Ops Michael does not meet: the development chat's and the agents' own plumbing, setup and measurements.
export const CARD_HIDDEN = {
  claim: 'development sessions', claims: 'development sessions', agent_report: 'an agent\'s run report', agent_log_since: 'an agent\'s run report',
  agents_pause: 'the agents switch', agents_resume: 'the agents switch', assistant_account: 'which Claude account answers', quota_set: 'the weekly quota',
  client_errors: 'browser errors for development', coach_prep: 'the weekly coach', staging_pw: 'the test site', wa_check: 'WhatsApp setup', wa_tpl: 'WhatsApp setup',
  wa_phone: 'WhatsApp setup', ctr_tpl: 'WhatsApp setup', ctr_probe: 'a measurement', form_probe: 'a measurement', hazard_photo_probe: 'a measurement',
  mail_probe: 'a diagnostic mail to the connected account only', ocr_probe: 'a measurement', tts_probe: 'a measurement', state_set: 'agents\' own bookmarks (STATE_WRITE)',
  drill_ask: 'the coach\'s drill, answered in the office', office_ask: 'a line typed in the office',
};
// The *_ask names that ask nobody for an approval (the server comment at gemini_ask says so).
export const ASK_NAME_ONLY = ['gemini_ask', 'drill_ask', 'office_ask'];
// Writes the Claude Log records that still run alone, each with the reason.
export const ALONE_LOGGED = {
  nm_sent: 'the day an investigation was mailed, a fact read in the sent mail (CLAUDE.md rule 5: update from a source that was read), one mark in the notes',
  ocr_txt: 'the text of a scan beside the scan, so it can be read',
  ocr_cross: 'the second reading of a scan, marks the text only',
  draft_trash: 'the assistant\'s own earlier draft, replaced by a newer one (DECISIONS 26/10/2026, to Deleted Items, restorable)',
  expiry_set: 'not in the Claude Log; a value read from the report itself (CLAUDE.md rule 5)',
};
export const CARD_MAX = 700;
const HEAD = { alone: '\u05dc\u05d1\u05d3:', ask: '\u05e8\u05e7 \u05db\u05e9\u05d1\u05d9\u05e7\u05e9\u05ea, \u05d0\u05d5 \u05d0\u05d7\u05e8\u05d9 "\u05d1\u05e6\u05e2" \u05e9\u05dc\u05da:', never: '\u05d0\u05e3 \u05e4\u05e2\u05dd:' };
export const CARD_TITLE = '\u05de\u05d4 \u05de\u05d5\u05ea\u05e8 \u05dc\u05d9, \u05dc\u05e4\u05d9 \u05d4\u05db\u05dc\u05dc\u05d9\u05dd \u05e9\u05dc\u05d9:';
// Every op that has a place: {op: 'alone' | 'ask' | 'hidden'}.
export function cardOps() {
  const out = {};
  for (const k of ['alone', 'ask']) for (const line of CARD[k]) for (const op of line.ops) out[op] = out[op] ? 'twice' : k;
  for (const op of Object.keys(CARD_HIDDEN)) out[op] = out[op] ? 'twice' : 'hidden';
  return out;
}
// The card: the three lists and one text for WhatsApp (within CARD_MAX).
export function allowedCard() {
  const lists = { alone: CARD.alone.map((x) => x.t), ask: CARD.ask.map((x) => x.t), never: CARD.never.map((x) => x.t) };
  const text = [CARD_TITLE].concat(...['alone', 'ask', 'never'].map((k) => [HEAD[k]].concat(lists[k].map((t) => '- ' + t)))).join('\n');
  return { text, lists };
}
