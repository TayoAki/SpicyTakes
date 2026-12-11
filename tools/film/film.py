# Films a simulated game as a captioned walkthrough video.
# Recorder: during a Playwright run, beat() screenshots the big screen and up to two phones at the same moment
# and stores a caption. render(): composes one 1920x1080 frame per beat and encodes it with a short crossfade.
import asyncio, json, os, subprocess, textwrap, shutil
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = lambda f, s: ImageFont.truetype(os.path.join(ROOT, "fonts", f), s)
BG, SURF, SURF2 = (36, 12, 32), (57, 29, 54), (83, 48, 78)
TEXT, MUTED, DIM = (255, 241, 214), (232, 202, 215), (201, 170, 194)
PRIMARY, GOLD, AGREE, DIS, VIOLET = (255, 121, 72), (255, 204, 84), (130, 224, 169), (255, 102, 144), (187, 149, 255)
W, H, FPS = 1920, 1080, 30


class Recorder:
    def __init__(self, out, title, subtitle):
        self.out = out; os.makedirs(out + "/shots", exist_ok=True)
        self.beats = []; self.title = title; self.subtitle = subtitle; self.n = 0

    async def _shot(self, page, name, full=False):
        p = f"{self.out}/shots/{name}.jpg"
        await page.screenshot(path=p, type="jpeg", quality=92, full_page=full)
        return p

    async def beat(self, title, text, screen=None, phones=(), kind="tv", dur=None, full=False, wait=0):
        """screen: the big-screen page (or None). phones: [(page, label)] up to 2. kind: tv | desk | roku."""
        if wait: await asyncio.sleep(wait / 1000)
        self.n += 1; k = self.n
        jobs = []
        if screen is not None: jobs.append(self._shot(screen, f"{k:02d}-screen", full))
        for i, (pg, _) in enumerate(phones): jobs.append(self._shot(pg, f"{k:02d}-phone{i}"))
        paths = await asyncio.gather(*jobs)
        sp = paths.pop(0) if screen is not None else None
        self.add(title, text, sp, [(p, lab) for p, (_, lab) in zip(paths, phones)], kind, dur)

    def add(self, title, text, screen, phones=(), kind="tv", dur=None):
        self.beats.append(dict(title=title, text=text, screen=screen, phones=list(phones), kind=kind, dur=dur))
        print(f"  beat {len(self.beats)}: {title}", flush=True)

    def save(self):
        json.dump(dict(title=self.title, subtitle=self.subtitle, beats=self.beats), open(f"{self.out}/beats.json", "w"), indent=1)


# ---------------- drawing ----------------
def rounded(img, r):
    big = Image.new("L", (img.width * 3, img.height * 3), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, big.width - 1, big.height - 1), r * 3, fill=255)
    m = big.resize(img.size, Image.LANCZOS)
    out = Image.new("RGBA", img.size); out.paste(img.convert("RGB"), (0, 0), m); return out


def paste_shadowed(canvas, img, xy, r=18, border=None):
    x, y = xy
    sh = Image.new("RGBA", (img.width + 60, img.height + 60), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((30, 36, 30 + img.width, 36 + img.height), r, fill=(0, 0, 0, 150))
    sh = sh.filter(ImageFilter.GaussianBlur(14)); canvas.alpha_composite(sh, (x - 30, y - 30))
    if border:
        d = ImageDraw.Draw(canvas); d.rounded_rectangle((x - 4, y - 4, x + img.width + 3, y + img.height + 3), r + 4, fill=border)
    canvas.alpha_composite(rounded(img, r), (x, y))


def fit(img, bw, bh):
    s = min(bw / img.width, bh / img.height)
    return img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)


def fitfont(d, text, width, size):
    while size > 14 and d.textlength(text, font=FONT("Poppins-Bold.ttf", size)) > width: size -= 1
    return FONT("Poppins-Bold.ttf", size)


def wrap(d, text, font, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=font) <= width: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines


def base(title, step, total):
    c = Image.new("RGBA", (W, H), BG + (255,))
    g = Image.new("RGBA", (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
    gd.ellipse((-300, -400, 900, 500), fill=(255, 121, 72, 38)); gd.ellipse((1300, 600, 2300, 1500), fill=(187, 149, 255, 30))
    c.alpha_composite(g.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(40)).resize((W, H)))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "SPICY TAKES", font=FONT("ArchivoBlack-Regular.ttf", 30), fill=PRIMARY)
    d.text((300, 34), title, font=FONT("Poppins-Bold.ttf", 28), fill=TEXT)
    if total:
        s = f"Step {step} of {total}"; f = FONT("Poppins-Medium.ttf", 24)
        d.text((W - 48 - d.textlength(s, font=f), 36), s, font=f, fill=DIM)
        d.rounded_rectangle((48, 84, W - 48, 90), 3, fill=SURF2)
        d.rounded_rectangle((48, 84, 48 + (W - 96) * step / total, 90), 3, fill=PRIMARY)
    return c


def caption(c, box, title, text, size=34):
    x0, y0, x1, y1 = box; d = ImageDraw.Draw(c)
    d.rounded_rectangle(box, 22, fill=SURF + (235,))
    d.rounded_rectangle((x0, y0 + 26, x0 + 8, y1 - 26), 4, fill=GOLD)
    while True:
        tf, bf = FONT("Poppins-Bold.ttf", size + 6), FONT("Poppins-Medium.ttf", size - 4)
        tl = wrap(d, title, tf, x1 - x0 - 72); bl = wrap(d, text, bf, x1 - x0 - 72)
        lh_t, lh_b = size + 16, size + 8
        total = len(tl) * lh_t + 10 + len(bl) * lh_b
        if total <= y1 - y0 - 36 or size <= 22: break
        size -= 1
    y = y0 + max(22, (y1 - y0 - total) // 2)
    for l in tl: d.text((x0 + 36, y), l, font=tf, fill=GOLD); y += lh_t
    y += 10
    for l in bl: d.text((x0 + 36, y), l, font=bf, fill=TEXT); y += lh_b


def compose(b, title, step, total):
    import re
    b = dict(b, title=f"{step}. " + re.sub(r"^\d+\.\s*", "", b["title"]))
    c = base(title, step, total); d = ImageDraw.Draw(c)
    phones = b["phones"]; scr = b["screen"]
    lab = FONT("Poppins-Bold.ttf", 24)
    if scr and phones:
        sw = 1150 if len(phones) == 2 else 1300
        s = fit(Image.open(scr), sw, 700 if b["kind"] != "desk" else 650)
        paste_shadowed(c, s, (48, 128), 14)
        d.text((48, 128 + s.height + 14), {"tv": "TV / BIG SCREEN", "desk": "COMPUTER", "roku": "ROKU TV"}[b["kind"]], font=FONT("Poppins-Bold.ttf", 20), fill=DIM)
        caption(c, (48, 128 + s.height + 54, 48 + sw, H - 36), b["title"], b["text"], 32)
        px0 = 48 + sw + 50; pw = (W - 48 - px0 - 30 * (len(phones) - 1)) // len(phones)
        pw = min(pw, 340)
        x = px0 + ((W - 48 - px0) - (pw * len(phones) + 30 * (len(phones) - 1))) // 2
        for p, label in phones:
            im = fit(Image.open(p), pw, 860)
            lf = fitfont(d, label, pw + 24, 24)
            d.text((x + (pw - d.textlength(label, font=lf)) // 2, 124), label, font=lf, fill=GOLD)
            paste_shadowed(c, im, (x, 170), 26, border=(20, 6, 18, 255)); x += pw + 30
    elif scr:
        full = Image.open(scr)
        if full.height > full.width * 1.1:  # tall page: show the top
            full = full.crop((0, 0, full.width, int(full.width * 0.62)))
        s = fit(full, 1400, 700)
        paste_shadowed(c, s, ((W - s.width) // 2, 122), 14)
        caption(c, (260, 122 + s.height + 40, W - 260, H - 36), b["title"], b["text"], 32)
    else:  # phones only
        pw = 360; n = len(phones); x = (W - (pw * n + 40 * (n - 1))) // 2 if n else 0
        cap_x = 48
        if n:
            x = 820 if n == 1 else 760
            for p, label in phones:
                im = fit(Image.open(p), pw, 860)
                d.text((x + (pw - d.textlength(label, font=lab)) // 2, 124), label, font=lab, fill=GOLD)
                paste_shadowed(c, im, (x, 170), 26, border=(20, 6, 18, 255)); x += pw + 40
        caption(c, (48, 300, 700, 780), b["title"], b["text"], 32)
    return c.convert("RGB")


def card(title, sub, lines=(), foot=""):
    c = base("", 0, 0); d = ImageDraw.Draw(c)
    tf = FONT("ArchivoBlack-Regular.ttf", 84); y = 250
    for l in wrap(d, title, tf, 1600):
        d.text(((W - d.textlength(l, font=tf)) // 2, y), l, font=tf, fill=TEXT); y += 104
    sf = FONT("Poppins-Medium.ttf", 36); y += 16
    for l in wrap(d, sub, sf, 1400):
        d.text(((W - d.textlength(l, font=sf)) // 2, y), l, font=sf, fill=MUTED); y += 52
    y += 40; bf = FONT("Poppins-Medium.ttf", 32)
    for i, l in enumerate(lines):
        col = [PRIMARY, AGREE, VIOLET, GOLD, DIS][i % 5]
        ws = wrap(d, l, bf, 1260)
        d.ellipse((310, y + 14, 326, y + 30), fill=col)
        for w in ws: d.text((350, y), w, font=bf, fill=TEXT); y += 46
        y += 12
    if foot:
        ff = FONT("Poppins-Medium.ttf", 26); d.text(((W - d.textlength(foot, font=ff)) // 2, H - 90), foot, font=ff, fill=DIM)
    return c.convert("RGB")


# ---------------- encoding ----------------
def dur_for(b):
    if b.get("dur"): return b["dur"]
    words = len((b["title"] + " " + b["text"]).split())
    return max(4.0, min(9.5, 2.2 + words * 0.27))


def encode(prev, cur, d, out):
    tmp = out[:-4] + ".tmp.mp4"
    fx = 0.4
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", prev, "-framerate", str(FPS), "-i", cur,
           "-filter_complex",
           f"[0]loop=-1:1,trim=duration={d:.2f},setpts=PTS-STARTPTS,format=yuv420p[a];[1]loop=-1:1,trim=duration={d:.2f},setpts=PTS-STARTPTS,format=yuv420p[b];"
           f"[a][b]xfade=transition=fade:duration={fx}:offset=0,trim=duration={d:.2f},format=yuv420p[v]",
           "-map", "[v]", "-r", str(FPS), "-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p", tmp]
    subprocess.run(cmd, check=True); os.replace(tmp, out)


def render(out_dir, video_path, intro_lines=(), outro_title="", outro_lines=(), stills_only=False):
    m = json.load(open(f"{out_dir}/beats.json")); beats = m["beats"]
    fr = f"{out_dir}/frames"; os.makedirs(fr, exist_ok=True)
    frames = []
    black = f"{fr}/black.png"; Image.new("RGB", (W, H), BG).save(black)
    card(m["title"], m["subtitle"], intro_lines, "Simulated with real browsers against the live game server").save(f"{fr}/000.png")
    frames.append((f"{fr}/000.png", 7.5 + 0.9 * len(intro_lines)))
    for i, b in enumerate(beats, 1):
        p = f"{fr}/{i:03d}.png"; compose(b, m["title"], i, len(beats)).save(p); frames.append((p, dur_for(b)))
    if outro_title:
        card(outro_title, "", outro_lines).save(f"{fr}/999.png"); frames.append((f"{fr}/999.png", 6 + 1.2 * len(outro_lines)))
    if stills_only: return [f for f, _ in frames]
    parts = []; prev = black
    for j, (p, d) in enumerate(frames):
        o = f"{fr}/part{j:03d}.mp4"; encode(prev, p, d, o); parts.append(o); prev = p
    open(f"{fr}/list.txt", "w").write("".join(f"file '{os.path.abspath(x)}'\n" for x in parts))
    tmp = video_path[:-4] + ".tmp.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{fr}/list.txt", "-c", "copy", "-movflags", "+faststart", tmp], check=True)
    os.replace(tmp, video_path)
    return video_path
