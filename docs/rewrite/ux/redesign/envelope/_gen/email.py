# UX-53: the citizen email in Envelope. Real email HTML (tables, inline styles, one <style>), the same skeleton
# as packages/templating/src/theme/index.ts renderEmail(), so FE-92 can port it line by line.
# email.html = A "Quiet" (recommended); email-letterhead.html = B "Letterhead". Shots: node _gen/shoot-email.mjs
from common import OUT

CREST = '../../../../../apps/web/public/email/sg-crest-red-32.png'  # the app serves it at /email/ (D-085 (2))
SUBJECT = 'Your free flu jab is ready, Tan Ah Kow'
SENDER = 'Ministry of Health'
# The test-suite body (theme/index.test.ts), plus a table as the editor stores it (table.ts newTable: legacy's
# inline #b5c4ff borders), because officers do insert tables and the theme must cope with that inline style.
CELL = 'border: solid 1px #b5c4ff; padding: 0.5rem; width: 50.000%;'
BODY = (
    '<p><strong>Dear Tan Ah Kow,</strong></p><p>Your free flu jab is ready. Your appointment is at <strong>Bukit Batok '
    'Polyclinic</strong> on <strong>24 Oct 2026, 10:00 am</strong>.</p><h2>What to bring</h2><ul><li><p>Your NRIC</p></li>'
    '<li><p>Your appointment letter (this email is enough)</p></li></ul>'
    '<h4>Clinic hours</h4>'
    '<table style="border: solid 1px #b5c4ff; border-collapse: collapse; min-width: 50%;"><tbody>'
    f'<tr style="border: solid 1px #b5c4ff;"><th style="{CELL}"><p>Day</p></th><th style="{CELL}"><p>Hours</p></th></tr>'
    f'<tr style="border: solid 1px #b5c4ff;"><td style="{CELL}"><p>Monday to Friday</p></td><td style="{CELL}"><p>8 am to 4:30 pm</p></td></tr>'
    f'<tr style="border: solid 1px #b5c4ff;"><td style="{CELL}"><p>Saturday</p></td><td style="{CELL}"><p>8 am to 12:30 pm</p></td></tr>'
    '</tbody></table>'
    '<p>To change your appointment, visit <a href="https://www.healthhub.sg" target="_blank">HealthHub</a> or call '
    '6123 4567.</p><p>Ministry of Health</p>'
)


def preheader_of(html):
    """As the theme's preheaderOf (theme/index.ts:97): the body as one line of text, cut at the last space within 200 characters."""
    import re
    t = ' '.join(re.sub(r'<[^>]+>', '', re.sub(r'</?(p|h\d|ul|ol|li|table|tbody|tr|th|td)\b[^>]*>', ' ', html)).split())
    if len(t) <= 200:
        return t
    cut = 200 if t[200] == ' ' else t[:200].rindex(' ')
    return t[:cut]


PREHEADER = preheader_of(BODY)  # no preview text in this sample, so the body's start
NOTICE = ('This email may contain confidential or legally privileged information and any unauthorised use, retention, or '
          'disclosure is prohibited. If you are not the intended recipient, please delete it and notify the sender immediately.')
SPACER = ' '.join(['&#8199;&#65279;&#847;'] * 20)

# Font stacks exactly as today (D-115 (4)). Changed from today: 6 px radius (was 11), headings on the 1.2 scale
# (28/23/19, was 28/22/18), table borders in the rule colour over the stored inline blue (!important), th on paper deep.
STYLE = '''    :root { color-scheme: light; supported-color-schemes: light; }
    .pw-body p { margin: 0 0 16px; }
    .pw-body > :first-child { margin-top: 0; }
    .pw-body h1, .pw-body h2, .pw-body h4 { font-family: Fraunces, Georgia, 'Times New Roman', serif; font-weight: 600; color: #221d17; margin: 28px 0 12px; }
    .pw-body h1 { font-size: 28px; line-height: 34px; }
    .pw-body h2 { font-size: 23px; line-height: 30px; }
    .pw-body h4 { font-size: 19px; line-height: 26px; }
    .pw-body ul, .pw-body ol { margin: 0 0 16px; padding-left: 24px; }
    .pw-body li { margin: 0 0 4px; }
    .pw-body li p, .pw-body td p, .pw-body th p { margin: 0; }
    .pw-body a { color: #1f2f5c; text-decoration: underline; }
    .pw-body img { max-width: 100%; height: auto; }
    .pw-body table { border-collapse: collapse; max-width: 100%; margin: 0 0 16px; }
    .pw-body td, .pw-body th, .pw-body tr, .pw-body table { border-color: #e2d8c6 !important; }
    .pw-body td, .pw-body th { padding: 6px 10px; vertical-align: top; text-align: left; }
    .pw-body th { background-color: #efe8da; font-weight: 600; }'''


def letterhead(on):
    if not on:
        return ''
    # B only: the sender as a letterhead under the masthead, ruled off in kraft (the envelope's colour, as the
    # compose sheet's top edge). Text, so it survives blocked images. fromName absent: the row is left out.
    return f'''
              <tr>
                <td style="padding: 20px 24px 14px; border-bottom: 3px solid #dfc9a4; font-size: 19px; line-height: 24px; font-weight: 600; color: #221d17;">
                  {SENDER}
                  <div style="font-size: 13px; line-height: 18px; font-weight: 400; color: #645a4c; padding-top: 2px;">via Postman</div>
                </td>
              </tr>'''


def email(name, lh):
    pad_top = 24 if lh else 32
    html = f'''<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>{SUBJECT}</title>
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <style>td, th, div, p, a, h1, h2, h4, li {{ font-family: Arial, sans-serif !important; }}</style>
  <![endif]-->
  <style>
{STYLE}
  </style>
</head>
<body style="margin: 0; padding: 0; word-spacing: normal; background-color: #f6f1e7;">
  <table role="presentation" style="mso-hide: all; display: none; max-height: 0; overflow: hidden;"><tr><td>
    <div style="display: none; max-height: 0; overflow: hidden;">{PREHEADER}</div>
  </td></tr></table>
  <div style="display: none; max-height: 0; overflow: hidden;">{SPACER}</div>
  <div role="article" aria-roledescription="email" aria-label="{SUBJECT}" lang="en"
    style="background-color: #f6f1e7; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 16px; line-height: 24px; color: #221d17;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f6f1e7;" bgcolor="#f6f1e7">
      <tr>
        <td align="center" style="padding: 24px 8px;">
          <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
          <div style="max-width: 600px; margin: 0 auto;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
              style="background-color: #fffcf6; border: 1px solid #e2d8c6; border-radius: 6px; border-collapse: separate; overflow: hidden;" bgcolor="#fffcf6">
              <tr>
                <td style="background-color: #f0f0f0; border-radius: 6px 6px 0 0; padding: 6px 24px; font-size: 13px; line-height: 18px; color: #333333;" bgcolor="#f0f0f0">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                    <td style="padding-right: 8px; vertical-align: middle;" valign="middle"><img src="{CREST}" width="16" height="16" alt="" style="display: block; width: 16px; height: 16px; border: 0;"></td>
                    <td style="vertical-align: middle; font-size: 13px; line-height: 18px; color: #333333;" valign="middle">Singapore Government emails are sent from .gov.sg addresses</td>
                  </tr></table>
                </td>
              </tr>{letterhead(lh)}
              <tr>
                <td class="pw-body" style="padding: {pad_top}px 24px 16px; font-size: 16px; line-height: 24px; color: #221d17; word-break: break-word;">
{BODY}
                </td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" style="padding: 24px 24px 8px; font-size: 13px; line-height: 20px; color: #645a4c; text-align: center;">
                  <p style="margin: 0 0 12px;">Sent by {SENDER} via Postman, the official tool government agencies use to email the public.</p>
                  <p style="margin: 0 0 12px;">Don’t want emails like this? <a href="https://postman.gov.sg/unsubscribe?t=7kQ2xVb9" style="display: inline-block; padding: 12px 4px; margin: -12px 0; color: #1f2f5c; text-decoration: underline; font-weight: 600;">Unsubscribe</a></p>
                  <p style="margin: 0 0 12px;">{NOTICE}</p>
                  <p style="margin: 0;">Built by Open Government Products</p>
                </td>
              </tr>
            </table>
          </div>
          <!--[if mso]></td></tr></table><![endif]-->
        </td>
      </tr>
    </table>
  </div>
</body>
</html>
'''
    open(OUT + name, 'w').write(html)
    print(name, len(html.encode()), 'bytes')


email('email.html', False)
email('email-letterhead.html', True)

# Before: today's theme output (the snapshot test's email), with the crest pointed at the local file.
SNAP = OUT + '../../../../../packages/templating/src/theme/__snapshots__/flu-row-2.html'
open(OUT + 'email-current.html', 'w').write(open(SNAP).read().replace('http://localhost:3000/email/sg-crest-red-32.png', CREST))
