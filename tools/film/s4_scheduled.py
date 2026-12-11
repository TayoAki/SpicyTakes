# Scenario 4: a scheduled game from the website. Host signs in, saves a deck, schedules a game, guests see the invite page,
# the host opens the room at game time, players join from phones and a computer, and the recap lands on the dashboard.
import asyncio, sys, re
from playwright.async_api import async_playwright
from common import *
DESK = dict(viewport={"width": 1180, "height": 760})

BASE, OUT = sys.argv[1], sys.argv[2]


async def main():
    rec = Recorder(OUT, "Scheduled Game Night", "Plan ahead on the website: save decks to your account, schedule a game, share an invite page, then play.")
    errs = Errs()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        g = await (await b.new_context(**DESK)).new_page(); errs.watch(g, "guest")
        await g.goto(BASE + "/"); await g.wait_for_selector(".site-nav .links a"); await g.wait_for_timeout(600)
        await rec.beat("The website", "The home page lets anyone join a game with a code, host one right away, or make a deck. Hosts can sign in to plan games.", g, kind="desk")
        h = await (await b.new_context(**DESK)).new_page(); errs.watch(h, "host")
        await h.goto(BASE + "/dashboard")
        await h.wait_for_selector("#f"); await h.click("text=Create an account")
        await h.fill("input[name=name]", "Tayo"); await h.fill("input[name=email]", "tayo@example.test")
        await h.fill("input[name=password]", "spicy-test-pass")
        await rec.beat("Create a host account", "Hosts sign up with a name, email and password. Players never need an account.", h, kind="desk")
        await h.click("#go")
        await h.wait_for_url(re.compile(r"/dashboard")); await h.wait_for_selector("text=Nothing scheduled"); await h.wait_for_timeout(400)
        await rec.beat("The host dashboard",
                       "After signing up, the dashboard lists their decks, upcoming games and past recaps.", h, kind="desk")
        await h.goto(BASE + "/create"); await h.wait_for_selector("text=Signed in")
        await h.fill("#title", "Office Wars"); await h.click("#add")
        tas = h.locator("textarea")
        for i, t in enumerate(["Reply-all should be illegal.", "Standing meetings are the only good meetings.", "Casual Friday should be every day.", "The office fridge needs a judge."]):
            await tas.nth(i).fill(t)
        await h.click("#save"); await h.wait_for_selector("text=Saved to your account"); await h.wait_for_timeout(300)
        await rec.beat("Save a deck to your account", "Decks made while signed in are saved to the account, so they show up when scheduling and in the TV lobby.", h, kind="desk")
        deck = await h.inner_text(".saved .code")
        await h.goto(BASE + "/schedule"); await h.wait_for_selector(f"input[name=custom][value='{deck}']")
        await h.fill("#title", "Friday Night Takes"); await h.fill("#note", "Bring snacks. Loser picks the next deck.")
        await h.check(f"input[name=custom][value='{deck}']"); await h.select_option("#rounds", "5")
        await h.check("input[name=preview][value=takes]")
        await rec.beat("Schedule the game", "Pick a title, date and time, the decks and number of takes, and a note for guests. The host can also choose to let guests preview the takes in advance.", h, kind="desk")
        await h.click("#save"); await h.wait_for_url(re.compile(r"/g/\w+\?new=1")); await h.wait_for_selector("text=Your game is scheduled")
        sid = re.search(r"/g/(\w+)", h.url).group(1)
        await g.goto(f"{BASE}/g/{sid}"); await g.wait_for_selector(".clock")
        await g.click("details >> nth=0"); await g.wait_for_timeout(300)
        await rec.beat("Share the invite page", "Guests get a link with a countdown, the host's note, an Add to calendar file and, if allowed, the takes to think about ahead of time. Link previews show the game title in chat apps.", g, kind="desk")
        await h.goto(f"{BASE}/g/{sid}"); await h.click("text=Open the room")
        await h.wait_for_url(re.compile(r"/host")); await h.wait_for_selector(".code")
        code = await h.inner_text(".code")
        await h.set_viewport_size({"width": 1920, "height": 1080})
        await g.reload(); await g.wait_for_selector(".livebox"); await g.wait_for_timeout(300)
        await rec.beat("Game time: open the room", f"At game time the host presses Open the room. The invite page goes live with the game code ({code}) and a Join button.", g, kind="desk")
        players = []
        for i, n in enumerate(["Sam", "Priya"]):
            players.append(await join(b, BASE, code, n, errs, swatch=i * 3))
        pc = await (await b.new_context(**DESK)).new_page(); errs.watch(pc, "computer")
        await pc.goto(f"{BASE}/g/{sid}"); await pc.click(".livebox a")
        await pc.fill("input[aria-label='Your name']", "Jo"); await pc.click("text=Join game"); await pc.wait_for_selector("text=You're in!")
        await h.wait_for_timeout(900)
        await rec.beat("Players join from phones or a computer", "The lobby shows the scheduled title and the chosen decks are already set. Jo joined from a laptop through the invite page.",
                       h, [(players[0], "Sam's phone"), (players[1], "Priya's phone")])
        await h.click("text=Start game")
        for rnd in range(5):
            await pc.wait_for_selector("text=Lock it in", timeout=20000)
            for i, ph in enumerate(players):
                await vote(ph, (rnd + i) % 2 == 0, 30 + 20 * i); await lock(ph)
            await pc.keyboard.press("d" if rnd % 2 == 0 else "a"); await pc.keyboard.press("6"); await pc.keyboard.press("ArrowUp")
            if rnd == 0:
                await pc.wait_for_timeout(300)
                await rec.beat("Playing on a computer", "On a computer, players can use the keyboard: A or D to vote, number keys and arrows to set the guess, Enter to lock in.", pc, kind="desk")
            await pc.keyboard.press("Enter"); await pc.wait_for_selector("text=Lock it in", state="detached")
            await h.wait_for_selector(".stampimg, .noverdict", timeout=15000); await h.wait_for_timeout(1800)
            if rnd == 0:
                await rec.beat("Same game, same scoring", "From here it plays exactly like Play with Phones: reveal, points for close guesses, leaderboard.", h,
                               [(players[0], "Sam's phone"), (players[1], "Priya's phone")])
            await h.keyboard.press("Enter"); await h.wait_for_timeout(700)
            if rnd < 4: await h.keyboard.press("Enter")
        await h.wait_for_selector(".podium"); await h.wait_for_timeout(1800)
        await h.set_viewport_size({"width": 1180, "height": 760})
        await h.goto(BASE + "/dashboard"); await h.wait_for_selector("text=Replay recap"); await h.wait_for_timeout(300)
        await rec.beat("Afterward: the recap", "The finished game moves to Past games on the dashboard with a Replay recap link anyone can watch.", h, kind="desk")
        rec.save()
        print("ERRORS:", errs or "none")
        await b.close()

asyncio.run(main())
