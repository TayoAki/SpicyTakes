# Builds server/pitch_decks.json from tools/pitch_content.py: a 6-slide deck + speaker notes per dealable take.
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from pitch_content import P
ops = {o["id"]: o for o in json.load(open("data/opinions.json"))["opinions"]}
def deck(tid, x):
    take = ops[tid]["text"]
    return {"take": take, "slides": [
        {"layout": "title", "kicker": "I'm here to defend", "headline": take, "body": [x["h"]],
         "note": "Read the hook first, then the take, slowly. Let the groans happen."},
        {"layout": "statement", "kicker": "Here's the thing", "headline": x["c"], "body": [],
         "note": "Say this like it's obvious. Pause after it."},
        {"layout": "points", "kicker": "Three reasons", "headline": "Why I'm right", "body": x["r"],
         "note": "One reason at a time. If you have a real example from your own life, use it."},
        {"layout": "story", "kicker": "Picture this", "headline": "Picture this", "body": [x["s"]],
         "note": "Tell it like it happened to you. Slow down and look at people."},
        {"layout": "objection", "kicker": "But what about", "headline": x["o"], "body": [x["a"]],
         "note": "Say the objection fairly, as if you almost agree. Then hit back with the comeback."},
        {"layout": "ask", "kicker": "So vote with me", "headline": x["k"], "body": [take],
         "note": "Look around the room and ask people to change their vote. Name someone if you're brave."},
    ]}
out = {tid: deck(tid, x) for tid, x in P.items()}
missing = [o for o, v in ops.items() if v["crowd"] < 50 and o not in out]
assert not missing, missing
json.dump(out, open("server/pitch_decks.json", "w"), indent=1, ensure_ascii=False)
print(len(out), "decks;", sum(len(d["slides"]) for d in out.values()), "slides")
