import sys, time
from film import render
INTRO = {
 "s1_phones": (["A TV or any browser is the big screen", "Everyone votes Agree or Disagree on their phone", "Points come from predicting how the room voted"], "How it scores", ["Accuracy: 1,000 for an exact guess of the room's agree %, 500 at 25 off, 0 at 50+ off", "Speed: up to +200 for answering early", "Your own vote never affects your score, so vote honestly"]),
 "s2_write": (["Make a deck at /create and get a deck code", "Turn on Players write takes for a live writing round", "Room takes are anonymous and never saved"], "", []),
 "s3_pitch": (["The game deals unpopular takes to presenters", "Presenters prep slides while everyone else plays", "Pitch, Q&A, then the room votes again"], "How pitches score", ["Presenter: points for every voter who switches toward the take", "Audience: points for predicting the after vote", "A voter who switches toward every presenter (2+ pitches) counts half, so friends can't farm points"]),
 "s4_scheduled": (["Sign in, save decks and schedule a game", "Guests get an invite page with a countdown", "Open the room at game time and play"], "", []),
 "s5_pass_remote": (["One Roku remote passed around the room", "Secret votes, then guess how many agree", "The smaller side scores"], "How it scores", ["Unpopular take (smaller side): +2", "Lone wolf (the only one on the smaller side, 3+ players): +1 more", "Mind Reader (exact count guess): +1", "Ties and unanimous votes: no unpopular bonus"]),
 "s6_solo": (["One player, no phones", "Vote on each take", "See how unpopular you are compared with the crowd"], "", []),
}
for s in sys.argv[1:]:
    t = time.time(); i, ot, ol = INTRO[s]
    render(f"/tmp/film/{s}", f"/tmp/film/out/{s}.mp4", i, ot, ol)
    print(s, "done", round(time.time() - t), "s", flush=True)
