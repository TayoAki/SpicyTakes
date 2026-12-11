# Builds beats for the Roku-only modes from brs-engine simulator snapshots (tools/sim_drive.py output).
import sys, os, shutil
from common import Recorder

party, solo, out = sys.argv[1], sys.argv[2], sys.argv[3]


def jpg(src, dst):
    from PIL import Image
    Image.open(src).convert("RGB").save(dst, quality=92)
    return dst


def build(name, title, sub, items, srcdir):
    rec = Recorder(f"{out}/{name}", title, sub)
    for shot, t, txt in items:
        p = f"{srcdir}/{shot}.png"
        if not os.path.exists(p): print("missing", p); continue
        rec.add(t, txt, jpg(p, f"{out}/{name}/shots/{shot}.jpg"), kind="roku")
    rec.save()


build("s5_pass_remote", "Pass the Remote", "No phones needed: one Roku remote goes around the room, everyone votes in secret, and the smaller side scores.", [
    ("p00-home", "Start on the Roku", "Pass the Remote is the offline party mode on the Roku channel. It needs no phones and no internet game server."),
    ("p01-setup-filled", "Who's playing?", "Add 2 to 8 names with the remote (or voice and the Roku phone app keyboard). Names are remembered for next time."),
    ("p03-decks", "Pick decks", "Choose one or more decks. A game is 8 takes by default; Settings can change it."),
    ("r1-a-take", "Read the take out loud", "Each round starts with a take on screen. Someone reads it out, then presses Start secret vote."),
    ("r1-b-handoff", "Pass the remote", "The screen tells you whose turn it is. Everyone else looks away while that player votes."),
    ("r1-d-vote-chosen", "Secret vote", "Left for Disagree, Right for Agree, OK to lock it in. The vote is hidden before the remote moves on."),
    ("r1-e-guess", "Mind Reader guess", "Then guess how many of the players agree, counting yourself. Guessing the exact number earns a Mind Reader point. (Mind Reader can be turned off in Settings.)"),
    ("r1-f-reveal", "The verdict", "After the last voter, everyone sees the split and who voted where. A 2-2 tie is a Split Decision: no unpopular bonus, but Marcus guessed the count exactly for +1."),
    ("r1-g-score", "Scoreboard", "The scoreboard shows this round's points. Then Next round."),
    ("r2-f-reveal", "Hive mind", "Everyone disagreed, so nobody was unpopular. Only the Mind Reader point is up for grabs."),
    ("r3-f-reveal", "Lone wolf", "Priya alone agreed. Voting with the smaller side is worth +2, and being the only one is +1 more: +3 total."),
    ("r7-f-reveal", "Everyone agrees", "4 of 4 agreed: another Hive Mind, so no unpopular bonus. Nobody guessed 4, so no Mind Reader point either."),
    ("r8-g-score", "After the last round", "Scores after 8 takes. In this mode being unpopular is the point: the smaller side scores."),
    ("z-final", "Final results", "Sam is the most unpopular and wins. Awards go out: Certified Contrarian (most unpopular takes), Mind Reader (most exact guesses), Mainstream Machine (sided with the majority most). Play again keeps the same players."),
], party)

build("s6_solo", "Solo: You vs. the Crowd", "One player on the Roku: vote on each take and see whether the crowd agrees with you.", [
    ("s00-home", "Pick Solo", "Solo is on the Roku home screen. It's one person, so there are no handoffs or guesses."),
    ("s01-decks", "Pick decks", "Choose the decks to play. A solo game is 5 takes here."),
    ("s02-vote", "Vote", "The take appears. Left for Disagree, Right for Agree, OK to lock it in."),
    ("s1-c-reveal", "Popular or unpopular?", "You see what the crowd thinks. Only 37% agree with you here, so it's UNPOPULAR. The crowd number is an estimate that starts from our editorial guess and shifts with every vote cast on this TV."),
    ("s4-c-reveal", "Sometimes you're with the crowd", "56% of the crowd disagree too, so this one is POPULAR."),
    ("z-final", "Your unpopularity score", "At the end you get the share of takes where you went against the crowd, and a title: 4 of 5 makes you a Chaos Agent. Titles range from Mainstream Machine to Chaos Agent."),
], solo)
