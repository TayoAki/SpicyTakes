# Builds Story Round films from tools/stories/scripts.py:
#   1. voices every line locally with Piper (public-domain voices: "norman" narrates, "kristin" is the skeptic)
#   2. joins the lines into one MP3 per story with timed pauses
#   3. writes the timing + scenes + research JSON the TV player reads
#   4. checks: length, every fact line points at a sourced finding, hedged wording matches each grade
# Usage: python3 tools/stories/build.py [story-id ...]      (needs: pip install piper-tts, ffmpeg)
import json, os, sys, wave, subprocess, tempfile, urllib.request, re
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from scripts import STORIES

VOICES = {"narrator": ("norman", "en_US-norman-medium"), "crowd": ("kristin", "en_US-kristin-medium")}
VDIR = os.environ.get("PIPER_VOICES", os.path.join(HERE, ".voices"))
OUT_AUDIO = os.path.join(ROOT, "server", "public", "stories")
OUT_DATA = os.path.join(ROOT, "server", "stories")
GAP_LINE, GAP_SCENE, LEAD, TAIL = 0.45, 1.1, 0.8, 1.5
HEDGES = {"likely": r"\b(likely|suggest|points? (this way|to)|historians say|experts say|doctors say|from what|probably|tends?|research)\b",
          "guess": r"\b(i'd bet|maybe|might|probably|perhaps|i bet)\b"}


def voice_path(key):
    name, base = VOICES[key]
    os.makedirs(VDIR, exist_ok=True)
    p = os.path.join(VDIR, base + ".onnx")
    for ext in ("", ".json"):
        if not os.path.exists(p + ext):
            url = f"https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/{name}/medium/{base}.onnx{ext}"
            print("  downloading", url); urllib.request.urlretrieve(url, p + ext)
    return p


def main(only):
    from piper import PiperVoice, SynthesisConfig
    voices = {k: PiperVoice.load(voice_path(k)) for k in VOICES}
    cfg = {"narrator": SynthesisConfig(length_scale=1.02, noise_scale=0.45, noise_w_scale=0.6), "crowd": SynthesisConfig(length_scale=1.0, noise_scale=0.45, noise_w_scale=0.6)}
    os.makedirs(OUT_AUDIO, exist_ok=True); os.makedirs(OUT_DATA, exist_ok=True)
    report = []
    for st in STORIES:
        if only and st["id"] not in only: continue
        tmp = tempfile.mkdtemp()
        rate = None; parts = []; t = LEAD; scenes = []; problems = []
        research = {r["id"]: r for r in st["research"]}
        for si, sc in enumerate(st["scenes"]):
            s0 = t; lines = []
            for li, ln in enumerate(sc["lines"]):
                v = ln.get("voice", "narrator")
                f = os.path.join(tmp, f"{si:02d}-{li:02d}.wav")
                with wave.open(f, "wb") as w: voices[v].synthesize_wav(ln["text"], w, syn_config=cfg[v])
                with wave.open(f, "rb") as w: n, rate = w.getnframes(), w.getframerate()
                d = n / rate
                parts.append((f, t));
                uses = ln.get("uses", [])
                srcs = [research[u] for u in uses if u in research]
                grade = ln.get("grade")
                if grade in ("documented", "likely") and not all(r.get("source") for r in srcs): problems.append(f"no source: {ln['text'][:50]}")
                if grade in ("documented", "likely") and not srcs: problems.append(f"fact line without a finding: {ln['text'][:50]}")
                if grade in HEDGES and not re.search(HEDGES[grade], ln["text"], re.I): problems.append(f"{grade} line not hedged: {ln['text'][:50]}")
                lines.append({"text": ln["text"], "voice": v, "grade": grade, "start": round(t, 2), "end": round(t + d, 2),
                              "sources": [{"title": r["source"]["title"], "url": r["source"]["url"], "grade": r["grade"]} for r in srcs if r.get("source")]})
                t += d + GAP_LINE
            t += GAP_SCENE - GAP_LINE
            scenes.append({"kind": sc["kind"], "kicker": sc["kicker"], "title": sc["title"], "visual": sc["visual"], "start": round(s0, 2), "end": round(t, 2), "lines": lines})
        total = t - GAP_SCENE + TAIL
        scenes[-1]["end"] = round(total, 2)
        # one track: silence base + each line overlaid at its start time
        inputs, filt = ["-f", "lavfi", "-t", f"{total:.2f}", "-i", f"anullsrc=r={rate}:cl=mono"], []
        for k, (f, at) in enumerate(parts):
            inputs += ["-i", f]; filt.append(f"[{k+1}]adelay={int(at*1000)}:all=1[a{k}]")
        mix = "".join(f"[a{k}]" for k in range(len(parts)))
        filt.append(f"[0]{mix}amix=inputs={len(parts)+1}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[out]")
        mp3 = os.path.join(OUT_AUDIO, st["id"] + ".mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(filt), "-map", "[out]",
                        "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "64k", mp3 + ".tmp.mp3"], check=True)
        os.replace(mp3 + ".tmp.mp3", mp3)
        words = sum(len(l["text"].split()) for s in scenes for l in s["lines"])
        if not 95 <= total <= 150: problems.append(f"length {total:.0f}s is outside 95-150s")
        data = {"id": st["id"], "take": st["take"], "duration": round(total, 2), "audio": f"/stories/{st['id']}.mp3", "words": words,
                "formula": st["formula"], "research": st["research"], "scenes": scenes,
                "credits": {"voices": "Piper TTS voices 'norman' and 'kristin' (trained on public-domain LibriVox recordings)"}}
        json.dump(data, open(os.path.join(OUT_DATA, st["id"] + ".json"), "w"), indent=1)
        report.append((st["id"], round(total), words, problems))
        print(f"{st['id']}: {total:.0f}s, {words} words, {len(scenes)} scenes" + ("" if not problems else "  PROBLEMS: " + "; ".join(problems)))
    return report


if __name__ == "__main__":
    main(set(sys.argv[1:]))
