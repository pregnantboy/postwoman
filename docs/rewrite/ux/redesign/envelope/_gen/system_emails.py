"""UX-72: the system emails to the officer (S-058 completion, S-081 API key expiry), to SA-68 §7-§8. Plain like the digest
and the OTP email (packages/core/src/delivery/digest.ts, identity/otp.ts): short paragraphs, no images, no recipient data or
message content. Legacy: legacy/worker/src/core/loaders/message-worker/index.ts (finalize), legacy/sst/packages/functions/src/cron-jobs/api-key-expiry/."""
from common import OUT, FONT

LINK = lambda t: f'<a href="#">{t}</a>'
EMAILS = {
    'sent': ('Sent: Flu jab reminder, Oct 2026', [
        'Your campaign Flu jab reminder, Oct 2026 finished sending on Fri 30 Oct 2026, 11:04 am SGT.',
        'Sent to 4,812 of 4,812.',
        f'See delivery, bounces and spam reports: {LINK("postman.gov.sg/campaigns/1042")}']),
    'problems': ('Sent with problems: School term letter', [
        'Your campaign School term letter finished sending on Mon 26 Oct 2026, 5:00 pm SGT.',
        'Sent to 4,795 of 4,812. Failed: 3. Not sent: 14.',
        f'You can retry the failed emails from the campaign: {LINK("postman.gov.sg/campaigns/1038")}']),
    'halted': ('Halted: Polling station change', [
        'Your campaign Polling station change stopped itself on Mon 7 Sep 2026, 6:34 pm SGT, because too many emails bounced: 14 of the first 240.',
        'Sent to 226 of 4,798. The rest weren’t sent.',
        f'See what to do next: {LINK("postman.gov.sg/campaigns/1031")}']),
    'nobody': ('Nothing sent: Flu clinic change, Sep', [
        'Your campaign Flu clinic change, Sep finished on Tue 15 Sep 2026, 9:30 am SGT. Everyone unsubscribed or bounced before sending started, so nothing was sent.',
        LINK('postman.gov.sg/campaigns/1029')]),
    'not-started': ('Didn’t start: Flu jab reminder, Nov 2026', [
        'Your campaign Flu jab reminder, Nov 2026 was scheduled for Fri 20 Nov 2026, 9:00 am SGT, but it hasn’t started. Nothing was sent.',
        'We’re looking into it. You can change the time or cancel the schedule from the campaign.',
        LINK('postman.gov.sg/campaigns/1047')]),
    'bcc': ('Your free flu jab is ready, Tan Ah Kow', [
        '<span class="copy">Your copy of Flu jab reminder, Oct 2026: the email sent to its first recipient when sending started.</span>',
        'Dear Tan Ah Kow,', 'Your free flu jab is ready. Your appointment is at Bukit Batok Polyclinic on 24 Oct 2026, 10:00 am.']),
    'key-28': ('Your Postman API key expires in 28 days', [
        'Your API key Payroll system (ending a7K2q) expires on Sat 19 Dec 2026, 3:15 pm SGT. After that, emails sent with it are refused.',
        f'Create a new key and switch your system to it before then: {LINK("postman.gov.sg/settings/api-keys")}',
        f'How to change keys: {LINK("guide.postman.gov.sg/api/keys#rotate")}',
        'Key owner: officer@example.gov.sg']),
    'key-1': ('Last reminder: your Postman API key expires tomorrow', [
        'Your API key Payroll system (ending a7K2q) expires on Sat 19 Dec 2026, 3:15 pm SGT. After that, emails sent with it are refused.',
        f'Create a new key and switch your system to it now: {LINK("postman.gov.sg/settings/api-keys")}',
        f'How to change keys: {LINK("guide.postman.gov.sg/api/keys#rotate")}',
        'Key owner: officer@example.gov.sg',
        'This is the last reminder.']),
}
cards = ''.join(f'''<article class="em" data-show="{k}">
  <dl class="hdr"><dt>From</dt><dd>{'Ministry of Health via Postman &lt;info@mail.postman.gov.sg&gt;' if k == 'bcc' else 'Postman &lt;donotreply@mail.postman.gov.sg&gt;'}</dd><dt>To</dt><dd>officer@example.gov.sg</dd><dt>Subject</dt><dd><strong>{sub}</strong></dd></dl>
  <div class="bd">{''.join(f'<p>{p}</p>' for p in ps)}{'' if k == 'bcc' else '<p>Postman</p>'}</div>
</article>''' for k, (sub, ps) in EMAILS.items())
html = f'''<!doctype html>
<html lang="en-SG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>System emails - Postman</title>
<meta name="description" content="System emails to the officer (UX-72, SA-68): finished, finished with problems, halted, scheduled send didn’t start, the BCC me copy, API key expiry at 28 days and the last reminder.">
<meta name="states" content="{' '.join(EMAILS)}">
{FONT}
<style>
  body {{ margin: 0; background: #e9e9e9; font: 15px/1.5 Arial, Helvetica, sans-serif; color: #222; }}
  .em {{ max-width: 40rem; margin: 24px auto; background: #fff; border: 1px solid #d0d0d0; }}
  .hdr {{ display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; padding: 12px 16px; border-bottom: 1px solid #e0e0e0; font-size: 13px; color: #555; }}
  .hdr dd {{ margin: 0; color: #222; }}
  .copy {{ display: block; padding: 8px 12px; background: #f0f0f0; font-size: 13px; color: #444; }}
  .bd {{ padding: 16px 20px; }} .bd p {{ margin: 0 0 12px; }} a {{ color: #1f2f5c; }}
  @media (max-width: 40rem) {{ .em {{ margin: 8px; }} }}
</style></head>
<body data-default="sent">
{cards}
<script>const s = location.hash.slice(1) || document.body.dataset.default; document.querySelectorAll('[data-show]').forEach((e) => {{ e.hidden = e.dataset.show !== s; }});</script>
</body></html>
'''
open(OUT + 'system-emails.html', 'w').write(html)
