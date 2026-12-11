# Scenario 1: Play with Phones, the main game (Predict the room).
import asyncio, sys
from playwright.async_api import async_playwright
from common import *

BASE, OUT = sys.argv[1], sys.argv[2]
NAMES = ["Sam", "Priya", "Jo"]


async def main():
    rec = Recorder(OUT, "Play with Phones", "The main game: the TV shows the take, everyone votes on their phone and predicts how the room voted.")
    errs = Errs()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        host, code = await new_host(b, BASE, errs)
        await host.wait_for_timeout(800)
        await rec.beat("1. The TV opens a room",
                       f"Open Spicy Takes on a Roku or go to the site's /host page on any big screen. It shows a game code ({code}) and a QR code.", host)
        await host.select_option("label:has-text('Takes') select", "5")
        sam = await join(b, BASE, code, "Sam", errs, swatch=1, stop_before_join=True)
        await rec.beat("2. Players join on their phones",
                       "Scan the QR code or type the code at the site. Pick a name, an avatar and a color. No app or account needed.", host, [(sam, "Sam's phone")])
        await sam.click("text=Join game"); await sam.wait_for_selector("text=You're in!")
        priya = await join(b, BASE, code, "Priya", errs, swatch=3)
        jo = await join(b, BASE, code, "Jo", errs, swatch=5)
        await host.wait_for_timeout(900)
        await rec.beat("3. The lobby fills up",
                       "Names pop onto the TV as people join. The host picks decks, how many takes (5 to 15) and the timer, then presses Start. Two players is the minimum.",
                       host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
        await host.click("#startBtn")
        await sam.wait_for_selector("text=Lock it in", timeout=20000); await host.wait_for_timeout(1500)
        await rec.beat("4. A spicy take appears",
                       "The TV shows the take and a countdown. Every phone gets the same take with two buttons: Agree or Disagree.",
                       host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
        await vote(sam, True, 35); await vote(priya, False, 40)
        await rec.beat("5. Vote, then predict the room",
                       "Each player votes their honest opinion, then drags the slider to guess what % of the room agrees. The guess is where the points come from.",
                       host, [(sam, "Sam · agree · 35%"), (priya, "Priya · disagree · 40%")])
        await lock(sam); await sam.wait_for_selector("text=Ballot sealed"); await host.wait_for_timeout(500)
        await rec.beat("6. Lock it in",
                       "Votes stay secret. The TV only shows who has locked in, so nobody can copy anyone. The round ends when everyone locks in or the timer runs out.",
                       host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
        await lock(priya); await vote(jo, False, 60); await lock(jo)
        await host.wait_for_selector(".stampimg, .noverdict", timeout=15000); await host.wait_for_timeout(2600)
        await sam.wait_for_timeout(300)
        await rec.beat("7. The reveal",
                       "Only Sam agreed (33%), so the TV stamps LONE WOLF. Points come from the guess, not the vote: Sam guessed 35%, just 2 off, for +1,148. Exact is 1,000, 25 off is 500, 50+ off is 0, plus up to 200 for answering fast.",
                       host, [(sam, "Sam's phone"), (jo, "Jo's phone")])
        await host.keyboard.press("Enter"); await host.wait_for_timeout(1200)
        await rec.beat("8. The leaderboard",
                       "Sam leads after round 1. Your own vote never changes your score, so there is no reason to lie about your opinion.",
                       host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
        await host.keyboard.press("Enter")
        # round 2: everyone agrees
        plan = [(sam, True, 70), (priya, True, 90), (jo, True, 50)]
        for ph, a, g in plan: await vote(ph, a, g); await lock(ph)
        await host.wait_for_selector(".stampimg, .noverdict", timeout=15000); await host.wait_for_timeout(2600)
        await rec.beat("9. Round 2: everyone agrees",
                       "A unanimous vote gets the HIVE MIND stamp. It still scores, because points come from predicting it: Priya guessed 90% and wins the round. Standing alone earns no points, but it counts toward Most Unpopular.",
                       host, [(priya, "Priya's phone"), (jo, "Jo's phone")])
        await host.keyboard.press("Enter"); await host.wait_for_timeout(700); await host.keyboard.press("Enter")
        rounds = [[(sam, False, 30), (priya, True, 50), (jo, False, 20)],
                  [(sam, True, 60), (priya, True, 70), (jo, True, 80)],
                  [(sam, False, 40), (priya, False, 30), (jo, True, 35)]]
        for r in rounds:
            for ph, a, g in r: await vote(ph, a, g); await lock(ph)
            await host.wait_for_selector(".stampimg, .noverdict", timeout=15000); await host.wait_for_timeout(1500)
            await host.keyboard.press("Enter"); await host.wait_for_timeout(700)
            if r is not rounds[-1]: await host.keyboard.press("Enter")
        await host.wait_for_selector(".podium", timeout=15000); await host.wait_for_timeout(2200)
        await rec.beat("10. Rounds 3 to 5, then the podium",
                       "The other rounds play the same way. After the last take the top three take the podium and awards go out: Mind Reader (closest guess), Most Unpopular, Quick Draw (fastest).",
                       host, [(sam, "Sam's phone"), (jo, "Jo's phone")])
        href = await host.get_attribute("a:has-text('Play the recap')", "href")
        if href:
            rc = await (await b.new_context(viewport={"width": 1280, "height": 720})).new_page(); errs.watch(rc, "recap")
            await rc.goto(href if href.startswith("http") else BASE + href)
            await rc.wait_for_selector(".scene"); await rc.wait_for_timeout(3000)
            await rec.beat("11. The animated recap",
                           "Play the recap from the podium screen. It replays every take, the splits and the winners in the browser, and the link can be shared afterward.", rc)
            await rc.keyboard.press("ArrowRight"); await rc.wait_for_timeout(3500)
            await rec.beat("12. Every round, replayed", "Arrow keys or taps step through the rounds. Anyone with the link can watch it later.", rc)
        rec.save()
        print("ERRORS:", errs or "none")
        await b.close()

asyncio.run(main())
