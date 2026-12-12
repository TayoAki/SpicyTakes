# Listens back to every narrated line with local speech recognition (faster-whisper) and flags lines that don't
# match the script, the way family-migration-story checks its voice-over. Numbers are normalised loosely.
# Usage: python3 tools/stories/check_audio.py [story-id ...]   (pip install faster-whisper)
import json, os, re, sys, glob, difflib, subprocess
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
NUM = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "7": "seven", "18": "eighteen", "15": "fifteen", "40": "forty", "45": "forty five", "47": "forty seven", "200": "two hundred", "3000": "three thousand", "35000": "thirty five thousand"}


def norm(s):
    s = s.lower().replace("-", " ").replace("’", "'")
    s = re.sub(r"\b(\d+)\b", lambda m: NUM.get(m.group(1), m.group(1)), s)
    return re.sub(r"[^a-z ]", "", s).split()


def main(only):
    from faster_whisper import WhisperModel
    m = WhisperModel(os.environ.get("WHISPER_MODEL", "base.en"), device="cpu", compute_type="int8")
    flagged = 0
    for f in sorted(glob.glob(os.path.join(ROOT, "server", "stories", "*.json"))):
        d = json.load(open(f))
        if only and d["id"] not in only: continue
        mp3 = os.path.join(ROOT, "server", "public", d["audio"].lstrip("/"))
        raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", mp3, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"], capture_output=True, check=True).stdout
        pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
        scores = []
        for s in d["scenes"]:
            for l in s["lines"]:
                a, b = int(max(0, l["start"] - 0.15) * 16000), int((l["end"] + 0.15) * 16000)
                segs, _ = m.transcribe(pcm[a:b], beam_size=3, language="en")
                heard = " ".join(x.text for x in segs)
                r = difflib.SequenceMatcher(None, norm(l["text"]), norm(heard)).ratio()
                scores.append(r)
                if r < 0.8:
                    flagged += 1
                    print(f"  {d['id']} {r:.0%}\n    script: {l['text']}\n    heard:  {heard.strip()}")
        print(f"{d['id']}: {len(scores)} lines, average match {sum(scores) / len(scores):.0%}")
    print("lines to re-voice or reword:", flagged)


if __name__ == "__main__":
    main(set(sys.argv[1:]))
