"""The Postman mascot (UX-69 round 3, human 2026-11-23): a paper-cut letter carrier, built from flat cut shapes joined at
paper fasteners like a paper automaton, so each limb turns on one pin. One symbol sheet (SHEET) holds every part; a pose is
a small <svg> of <use> elements with transforms. Envelope palette only. Decorative: every figure is aria-hidden.

Character: a letter carrier with a kraft-paper face (paper, not a skin tone, so nobody is singled out), a navy cap and jacket,
a satchel, short hair under the cap; no gendered cues. Original: not SingPost's red or its logo, no existing mascot."""
import gzip
import re

# ---- the parts, in a 120 x 170 box, front view. Pivot points are where the fasteners sit.
SHEET = '''<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
  <filter id="pc" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.13  0 0 0 0 0.11  0 0 0 0 0.09  0.3 0 0 0 -0.11" result="g"/>
    <feComposite in="g" in2="SourceAlpha" operator="in" result="gi"/>
    <feMerge result="m"><feMergeNode in="SourceGraphic"/><feMergeNode in="gi"/></feMerge>
    <feDropShadow in="m" dx="0" dy="1.6" stdDeviation="1.1" flood-color="#221d17" flood-opacity="0.3"/>
  </filter>
  <symbol id="m-leg" viewBox="-7 0 14 40" preserveAspectRatio="none" overflow="visible"><rect x="-6" y="0" width="12" height="34" rx="4" fill="#142045"/><path d="M-7 31h15a5 5 0 0 1 5 5v2H-7z" fill="#221d17"/></symbol>
  <symbol id="m-arm" viewBox="-6 -4 12 40" overflow="visible"><rect x="-6" y="-4" width="12" height="32" rx="6" fill="#1f2f5c"/><circle cx="0" cy="30" r="6.5" fill="#ead9bc"/><circle cx="0" cy="0" r="1.8" fill="#dfc9a4"/></symbol>
  <symbol id="m-body" viewBox="0 0 120 170" overflow="visible"><path d="M40 72h40q8 0 9 9l4 41q1 6-5 6H32q-6 0-5-6l4-41q1-9 9-9z" fill="#1f2f5c"/><path d="M52 72l8 14 8-14z" fill="#fffcf6"/><path d="M58 86h4v40h-4z" fill="#142045" opacity=".5"/><circle cx="60" cy="98" r="1.6" fill="#ead9bc"/><circle cx="60" cy="110" r="1.6" fill="#ead9bc"/></symbol>
  <symbol id="m-strap" viewBox="0 0 120 170" overflow="visible"><path d="M43 72l6-2 44 50-6 4z" fill="#dfc9a4"/></symbol>
  <symbol id="m-bag" viewBox="0 0 120 170" overflow="visible"><rect x="80" y="104" width="30" height="24" rx="3" fill="#ead9bc"/><path d="M80 107q0-3 3-3h24q3 0 3 3v8l-15 5-15-5z" fill="#dfc9a4"/><circle cx="95" cy="118" r="2.4" fill="#c8402a"/></symbol>
  <symbol id="m-head" viewBox="0 0 120 170" overflow="visible"><rect x="55" y="62" width="10" height="12" rx="3" fill="#dfc9a4"/><circle cx="60" cy="46" r="22" fill="#ead9bc"/><path d="M38 44q2-14 22-16 20 2 22 16-6-6-22-6t-22 6z" fill="#3a3229"/><circle cx="52" cy="47" r="2.4" fill="#221d17"/><circle cx="68" cy="47" r="2.4" fill="#221d17"/><circle cx="47" cy="54" r="3.2" fill="#c8402a" opacity=".35"/><circle cx="73" cy="54" r="3.2" fill="#c8402a" opacity=".35"/><path d="M54 56q6 5 12 0" fill="none" stroke="#221d17" stroke-width="2" stroke-linecap="round"/></symbol>
  <symbol id="m-cap" viewBox="0 0 120 170" overflow="visible"><path d="M37 34q1-16 23-17 22 1 23 17z" fill="#1f2f5c"/><path d="M34 33h52q3 0 3 3t-3 3H34q-3 0-3-3t3-3z" fill="#142045"/><rect x="55" y="21" width="10" height="9" rx="1" fill="#fffcf6"/><rect x="57" y="23" width="6" height="5" fill="#c8402a"/></symbol>
  <symbol id="m-head34" viewBox="0 0 120 170" overflow="visible"><rect x="56" y="62" width="10" height="12" rx="3" fill="#dfc9a4"/><ellipse cx="61" cy="46" rx="20" ry="22" fill="#ead9bc"/><path d="M41 44q3-14 21-16 18 2 19 14-7-5-20-5t-20 7z" fill="#3a3229"/><circle cx="60" cy="47" r="2.4" fill="#221d17"/><circle cx="73" cy="47" r="2.2" fill="#221d17"/><circle cx="76" cy="54" r="3" fill="#c8402a" opacity=".35"/><path d="M62 56q5 4 10 0" fill="none" stroke="#221d17" stroke-width="2" stroke-linecap="round"/><path d="M80 44q4 3 0 8" fill="#dfc9a4"/></symbol>
  <symbol id="m-cap34" viewBox="0 0 120 170" overflow="visible"><path d="M40 34q1-16 22-17 21 1 21 17z" fill="#1f2f5c"/><path d="M42 33h48q6 0 6 3t-6 3H42q-3 0-3-3t3-3z" fill="#142045"/><rect x="62" y="21" width="9" height="9" rx="1" fill="#fffcf6"/><rect x="64" y="23" width="5" height="5" fill="#c8402a"/></symbol>
  <symbol id="m-letter" viewBox="-12 -8 24 16" overflow="visible"><rect x="-12" y="-8" width="24" height="16" rx="1.5" fill="#fffcf6"/><path d="M-11 -7l11 8 11-8" fill="none" stroke="#8a7e6b" stroke-width="1.2"/><rect x="5" y="-6" width="5" height="5" fill="#c8402a"/></symbol>
  <symbol id="m-slot" viewBox="0 0 60 80" overflow="visible"><rect x="0" y="10" width="60" height="70" rx="6" fill="#1f2f5c"/><path d="M0 16q0-14 30-14t30 14z" fill="#142045"/><rect x="12" y="26" width="36" height="6" rx="3" fill="#0b1330"/><rect x="18" y="44" width="24" height="16" rx="2" fill="#e8ecf5"/></symbol>
  <symbol id="m-box" viewBox="0 0 70 50" overflow="visible"><rect x="0" y="6" width="70" height="44" rx="2" fill="#dfc9a4"/><rect x="0" y="0" width="70" height="10" rx="2" fill="#ead9bc"/><rect x="30" y="0" width="10" height="50" fill="#c8b48e"/></symbol>
  <symbol id="m-q" viewBox="0 0 20 30" overflow="visible"><path d="M3 9q0-8 8-8t8 7q0 5-6 8-2 1-2 5h-5q0-6 4-8 4-2 4-5 0-3-3-3t-3 4z" fill="#1f2f5c"/><circle cx="9" cy="27" r="3" fill="#1f2f5c"/></symbol>
  <symbol id="m-lock" viewBox="0 0 30 34" overflow="visible"><path d="M7 14V9a8 8 0 0 1 16 0v5" fill="none" stroke="#1f2f5c" stroke-width="4"/><rect x="2" y="13" width="26" height="20" rx="3" fill="#1f2f5c"/><circle cx="15" cy="22" r="3" fill="#fffcf6"/><rect x="14" y="23" width="2" height="6" fill="#fffcf6"/></symbol>
</defs></svg>'''

U = lambda sym, extra='': f'<use href="#{sym}" filter="url(#pc)"{extra}/>'


def limb(sym, x, y, angle, w, h, cls=''):
    """A limb on its fastener at (x, y), turned by angle; cls names the group the animation turns."""
    c = f' class="{cls}"' if cls else ''
    box = f' x="{-w/2}" y="0" width="{w}" height="{h}"'
    # Outer group: the fastener's place. Inner group: the turn, which CSS can animate (rotate about the fastener, 0 0).
    return f'<g transform="translate({x} {y})"><g{c} style="--a: {angle}deg" transform="rotate({angle})">{U(sym, box)}</g></g>'


POSES = {
    #        left arm, right arm, left leg, right leg, head tilt, extras
    'stand': dict(la=8, ra=-8, ll=0, rl=0, tilt=0),
    'wave': dict(la=8, ra=-150, ll=0, rl=0, tilt=-4),
    'walk': dict(la=28, ra=-24, ll=18, rl=-16, tilt=3, bob=-2),
    'post': dict(la=10, ra=-82, ll=0, rl=6, tilt=6),
    'sit': dict(la=24, ra=-24, ll=0, rl=0, tilt=-6, sit=True),
    'puzzled': dict(la=10, ra=-160, ll=0, rl=0, tilt=12),
    'protect': dict(la=-40, ra=40, ll=0, rl=0, tilt=-3),
}


def figure(pose='stand', size=None, view='front', cls='mascot', extra_cls=''):
    """One figure as an inline <svg> (needs SHEET once on the page). size: width in px, or None to fill."""
    p = POSES[pose]
    head, cap = ('m-head34', 'm-cap34') if view == '34' else ('m-head', 'm-cap')
    dy = 4 if p.get('sit') else 0
    leg_h = 24 if p.get('sit') else 40  # sitting: thighs come towards you, so the legs read shorter
    parts = []
    if pose == 'post':
        parts.append(f'<use href="#m-slot" filter="url(#pc)" x="104" y="64" width="44" height="60"/>')
    if p.get('sit'):
        parts.append('<use href="#m-box" filter="url(#pc)" x="20" y="124" width="80" height="46"/>')
    body = []
    body.append(limb('m-leg', 53, 124 + dy, p['ll'], 14, leg_h, 'm-ll'))
    body.append(limb('m-leg', 67, 124 + dy, p['rl'], 14, leg_h, 'm-rl'))
    body.append(limb('m-arm', 34, 78 + dy, p['la'], 12, 40, 'm-la') if pose != 'protect' else '')
    body.append(U('m-body', f' y="{dy}" width="120" height="170"'))
    body.append(U('m-strap', f' y="{dy}" width="120" height="170"'))
    if pose not in ('protect',):
        body.append(U('m-bag', f' y="{dy}" width="120" height="170"'))
    hx, hy = 60, 64 + dy
    full = f' y="{dy}" width="120" height="170"'
    body.append(f'<g class="m-head" transform="rotate({p["tilt"]} {hx} {hy})">{U(head, full)}{U(cap, full)}</g>')
    arm = limb('m-arm', 86, 78 + dy, p['ra'], 12, 40, 'm-ra')
    if pose == 'post':
        arm = arm.replace('</g></g>', '<use href="#m-letter" filter="url(#pc)" x="-11" y="30" width="22" height="15"/></g></g>', 1)
    body.append(arm)
    if pose == 'protect':
        body.append(limb('m-arm', 34, 78 + dy, p['la'], 12, 40, 'm-la'))
        body.append('<use href="#m-letter" filter="url(#pc)" x="40" y="96" width="40" height="27"/><use href="#m-lock" filter="url(#pc)" x="52" y="88" width="18" height="21"/>')
    if pose == 'puzzled':
        body.append('<use href="#m-q" filter="url(#pc)" x="92" y="6" width="16" height="24"/>')
    bob = p.get('bob', 0)
    parts.append(f'<g class="m-body" transform="translate(0 {bob})">' + ''.join(body) + '</g>')
    vw = 165 if pose == 'post' else 150  # the slot stands to the right
    w = f' width="{size}" height="{round(size * 170 / vw)}"' if size else ''
    return f'<svg class="{cls} {extra_cls}" viewBox="-10 0 {vw} 170"{w} aria-hidden="true" focusable="false">{"".join(parts)}</svg>'


def gz(s):
    return len(gzip.compress(re.sub(r'\s+', ' ', s).encode(), 9))


if __name__ == '__main__':
    print('sheet', gz(SHEET), 'B gzip')
    for k in POSES:
        print(k, gz(figure(k)), 'B gzip')


# ---- standalone pose files (FE-4's delivery: one self-contained .svg per pose, shown as <img alt="">). Each carries the parts
# it uses, its own motion (finite, done within 5 s) and its own reduced-motion stop; ids are prefixed per file.
POSE_MOTION = {
    'wave': '.m-ra{animation:w 2.4s ease-in-out .3s both}@keyframes w{0%,100%{transform:rotate(-150deg)}20%,60%{transform:rotate(-118deg)}40%,80%{transform:rotate(-150deg)}}',
    'walk': '.m-ll{animation:s .8s linear 4}.m-rl{animation:s .8s linear 4 reverse}.m-la{animation:s .8s linear 4 reverse}.m-ra{animation:s .8s linear 4}'
            '@keyframes s{0%,50%,100%{transform:rotate(0)}25%{transform:rotate(18deg)}75%{transform:rotate(-18deg)}}',
    'post': '.m-ra{animation:p .9s cubic-bezier(.16,1,.3,1) .3s both}@keyframes p{from{transform:rotate(-150deg)}}',
}


def standalone(pose):
    import re as _re
    svg = figure(pose)
    used = set(_re.findall(r'href="#([\w-]+)"', svg))
    defs = _re.search(r'<defs>(.*)</defs>', SHEET, _re.S)[1]
    keep = _re.search(r'<filter id="pc".*?</filter>', defs, _re.S)[0] + ''.join(_re.findall(r'<symbol id="(?:' + '|'.join(sorted(used)) + r')".*?</symbol>', defs, _re.S))
    motion = POSE_MOTION.get(pose, '')
    style = f'<style>{motion}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>' if motion else ''
    body = svg.replace(' aria-hidden="true" focusable="false"', '').replace('class="mascot "', '').replace(' class="mascot  "', '')
    body = _re.sub(r'<svg[^>]*viewBox="([^"]+)"[^>]*>', lambda m: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{m[1]}">{style}<defs>{keep}</defs>', body, 1)
    p = pose
    body = body.replace('id="pc"', f'id="{p}-pc"').replace('url(#pc)', f'url(#{p}-pc)')
    body = _re.sub(r'(id="|href="#)m-', rf'\1{p}-m-', body)
    return _re.sub(r'\s+', ' ', body)


def write_poses(out):
    import os as _os
    _os.makedirs(out, exist_ok=True)
    sizes = {}
    for k in POSES:
        s = standalone(k)
        open(f'{out}/{k}.svg', 'w').write(s)
        sizes[k] = len(gzip.compress(s.encode(), 9))
        if k in POSE_MOTION:  # the still twin for <picture>: reduced motion inside an <img> isn't reliable (FE-142)
            still = re.sub(r'<style>.*?</style>', '', s)
            open(f'{out}/{k}-still.svg', 'w').write(still)
            sizes[k + '-still'] = len(gzip.compress(still.encode(), 9))
    return sizes
