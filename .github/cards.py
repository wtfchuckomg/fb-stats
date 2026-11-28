"""Draws the picture a game's link shows on social media: the two schools, their logos and the score.

previews.py calls draw_card() with the one-line card the site saves with each game — "Augusta 28,
Independence 14" and "Final · Fri, Sep 11" — which is all a score card needs. Logos come from the repo's own
logos folder; a school without one simply has no logo on its card.
"""
import json, os, re, unicodedata
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGOS = os.path.join(ROOT, 'logos')
W, H = 1200, 630
INK, MUTE, LINE, WIN, BLUE = (29, 29, 31), (110, 110, 118), (226, 228, 233), (13, 116, 63), (31, 78, 156)

# Arial on a Mac, DejaVu on the Ubuntu runner; whichever is there.
FACES = {
    'bold': ['/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'],
    'black': ['/System/Library/Fonts/Supplemental/Arial Black.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'],
    'reg': ['/System/Library/Fonts/Supplemental/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'],
}

def font(kind, size):
    for p in FACES[kind]:
        if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def slug(s):
    s = unicodedata.normalize('NFKD', str(s)).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

_idx = None
def logo_file(name):
    global _idx
    if _idx is None:
        _idx = {}
        path = os.path.join(LOGOS, 'teams.json')
        rows = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else []
        for t in rows:
            for key in [t.get('name'), t.get('slug'), *(t.get('aliases') or [])]:
                if key: _idx.setdefault(slug(key), t.get('file'))
    f = _idx.get(slug(name))
    p = os.path.join(LOGOS, f) if f else None
    return p if p and os.path.exists(p) else None

def logo(name, box):
    p = logo_file(name)
    if not p: return None
    im = Image.open(p).convert('RGBA')
    im.thumbnail((box, box), Image.LANCZOS)
    return im

def fit(d, text, kind, size, width):
    while size > 20:
        f = font(kind, size)
        if d.textlength(text, font=f) <= width: return f
        size -= 2
    return font(kind, size)

# "Augusta 28, Independence 14" -> [("Augusta", 28), ("Independence", 14)], the winner first.
def sides_of(title):
    out = []
    for part in str(title).split(','):
        m = re.match(r'^\s*(.+?)\s+(\d{1,3})\s*$', part)
        if m: out.append((m.group(1).strip(), int(m.group(2))))
    return out if len(out) == 2 else None

def draw_card(title, sub, out_path):
    sides = sides_of(title)
    if not sides: return False
    cls = state_class(sides[0][0], sides[1][0], sub)
    if cls: return draw_state_card(cls, sides, sub, out_path)
    im = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 8], fill=BLUE)
    d.text((60, 54), 'KANSAS MEDIA STATS', font=font('bold', 26), fill=MUTE)
    top = sides[0][1] > sides[1][1]
    y = 170
    for i, (name, score) in enumerate(sides):
        won = top and i == 0
        lg = logo(name, 96)
        if lg: im.paste(lg, (60 + (96 - lg.width) // 2, y + (96 - lg.height) // 2), lg)
        d.text((190, y + 48), name, font=fit(d, name, 'bold', 58, 620), fill=INK if won else MUTE, anchor='lm')
        d.text((W - 70, y + 48), str(score), font=font('black', 76), fill=INK if won else MUTE, anchor='rm')
        if won: d.polygon([(W - 46, y + 38), (W - 46, y + 58), (W - 30, y + 48)], fill=WIN)
        y += 150
    d.line([(60, 152), (W - 60, 152)], fill=LINE, width=2)
    d.line([(60, y - 22), (W - 60, y - 22)], fill=LINE, width=2)
    if sub: d.text((60, H - 70), sub, font=font('bold', 32), fill=INK)
    d.text((W - 60, H - 66), 'stats.kansasmediarankings.com', font=font('reg', 26), fill=MUTE, anchor='rm')
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    im.save(out_path, optimize=True)
    return True


# State championship games get their own card (Chuck, 2026-11-28): the gold of the site's title-game bracket box,
# the KSHSAA state logo, the class, and the winner marked as the champion. Before kickoff it shows the matchup
# and the kickoff time instead of a score.
GOLD, GOLD_INK, GOLD_TINT = (201, 162, 59), (138, 106, 18), (248, 241, 222)
STATE_ART = {2026: os.path.join(ROOT, 'art', 'kshsaa-state-2026.png')}
# The year's title games: the two schools (sorted slugs) -> class label. Replaced each year, like the bracket.
STATE_FINALS = {2026: {
    ('derby', 'mill-valley'): 'Class 6A', ('bishop-carroll', 'blue-valley'): 'Class 5A',
    ('bishop-miege', 'buhler'): 'Class 4A', ('andale', 'jefferson-west'): 'Class 3A',
    ('marysville', 'silver-lake'): 'Class 2A', ('rossville', 'sterling'): 'Class 1A',
    ('lincoln', 'oswego'): '8-Man Division I', ('hanover', 'little-river'): '8-Man Division II',
    ('tescott', 'weskan'): '6-Man'}}
STATE_DAYS = {2026: ('Nov 27', 'Nov 28')}


def state_class(a, b, sub, year=2026):
    """The class of a state title game, or '' — the pair has to match and the day has to be title weekend."""
    if not any(dd in (sub or '') for dd in STATE_DAYS.get(year, ())): return ''
    return STATE_FINALS.get(year, {}).get(tuple(sorted((slug(a), slug(b)))), '')


def draw_state_card(cls, sides, sub, out_path, year=2026):
    """sides: [(name, score or None)] in the order to show; the winner is the higher score."""
    im = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 12], fill=GOLD)
    art = STATE_ART.get(year)
    if art and os.path.exists(art):
        a = Image.open(art).convert('RGBA'); a.thumbnail((150, 118), Image.LANCZOS)
        im.paste(a, (W - 60 - a.width, 30), a)
    d.text((60, 46), 'KANSAS MEDIA STATS', font=font('bold', 24), fill=MUTE)
    d.text((60, 80), f'{cls.upper()} STATE CHAMPIONSHIP', font=fit(d, f'{cls.upper()} STATE CHAMPIONSHIP', 'black', 40, W - 300), fill=GOLD_INK)
    scored = all(s is not None for _, s in sides)
    hi = max(s for _, s in sides) if scored else None
    won = [scored and s == hi and sides[0][1] != sides[1][1] for _, s in sides]
    d.line([(60, 168), (W - 60, 168)], fill=LINE, width=2)
    y = 186
    for i, (name, score) in enumerate(sides):
        if won[i]: d.rounded_rectangle([40, y - 8, W - 40, y + 140], radius=14, fill=GOLD_TINT, outline=GOLD, width=3)
        lg = logo(name, 104)
        if lg: im.paste(lg, (70 + (104 - lg.width) // 2, y + 66 - lg.height // 2), lg)
        dim = scored and not won[i]
        if won[i]:
            d.text((200, y + 46), name, font=fit(d, name, 'bold', 56, 640), fill=INK, anchor='lm')
            d.text((202, y + 100), 'STATE CHAMPIONS', font=font('black', 24), fill=GOLD_INK, anchor='lm')
        else:
            d.text((200, y + 66), name, font=fit(d, name, 'bold', 56, 640), fill=MUTE if dim else INK, anchor='lm')
        if scored: d.text((W - 80, y + 66), str(score), font=font('black', 80), fill=MUTE if dim else INK, anchor='rm')
        y += 160
    if sub: d.text((60, H - 56), sub, font=font('bold', 30), fill=INK, anchor='lm')
    d.text((W - 60, H - 56), 'stats.kansasmediarankings.com', font=font('reg', 24), fill=MUTE, anchor='rm')
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    im.save(out_path, optimize=True)
    return True
