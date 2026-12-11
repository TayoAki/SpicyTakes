# Scenario 3: Pitch rounds. Two players are dealt a take to defend, prep slides while the others play, then pitch.
import asyncio, sys
from playwright.async_api import async_playwright
from common import *

BASE, OUT = sys.argv[1], sys.argv[2]
NAMES = ["Sam", "Priya", "Jo", "Marcus"]


async def main():
    rec = Recorder(OUT, "Pitch Rounds", "Some players are dealt a take they must defend with slides. Score by changing the room's mind.")
    errs = Errs()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        host, code = await new_host(b, BASE, errs)
        await host.click("text=🎤 Pitch rounds"); await host.wait_for_selector("button[aria-pressed]:has-text('Pitch rounds')")
        await host.select_option("label:has-text('Presenters') select", "2")
        await host.select_option("label:has-text('Prep') select", "60")
        await host.select_option("label:has-text('Pitch') select >> nth=0", "60")
        await host.select_option("label:has-text('Q&A') select", "30")
        phones = {}
        for i, n in enumerate(NAMES):
            phones[n] = await join(b, BASE, code, n, errs, swatch=i * 2)
        await phones["Sam"].wait_for_selector("text=Pitch rounds are on"); await host.wait_for_timeout(700)
        await rec.beat("Turn on pitch rounds",
                       "In the lobby the host turns on Pitch rounds and picks how many presenters (1 to 6), prep time, pitch length and Q&A time. Pitch games need at least 3 players.",
                       host, [(phones["Sam"], "Sam's phone"), (phones["Priya"], "Priya's phone")])
        await host.click("#startBtn")
        await host.wait_for_selector("text=Dealing the takes"); await host.wait_for_timeout(2500)
        presenters = [n for n, ph in phones.items() if await ph.locator("text=You're defending").count()]
        audience = [n for n in NAMES if n not in presenters]
        A, B = presenters
        await rec.beat("The deal",
                       f"The game deals a take to each presenter: {A} and {B}. They are takes most people disagree with, so there is a mind to change. Presenters can swap once in the first 20 seconds.",
                       host, [(phones[A], f"{A}: presenter"), (phones[audience[0]], f"{audience[0]}: audience")])
        before = await phones[B].inner_text(".take")
        await phones[B].click("text=Swap for another take")
        await phones[B].wait_for_function("t => !document.querySelector('.take') || document.querySelector('.take').innerText !== t", arg=before)
        await phones[A].click("text=Make it mine")
        await phones[A].fill("textarea[aria-label='Your best reason']", "It saves me ten minutes every single morning")
        await phones[A].fill("textarea[aria-label='A story or example']", "My roommate tried it for a week and never went back")
        await phones[A].click("button:has-text('serious')")
        await rec.beat("Prep: use the ready-made deck or make it yours",
                       f"Every take comes with a 6-slide deck and speaker notes. {A} taps Make it mine, adds a reason, a story and a tone, and gets personal slides ({B} swapped and keeps the ready-made deck).",
                       None, [(phones[A], f"{A}: making it mine"), (phones[B], f"{B}: swapped take")])
        await phones[A].click("text=Make my slides")
        await phones[A].wait_for_selector("text=Your slides", timeout=30000)
        await host.wait_for_selector(".take", timeout=15000); await host.wait_for_timeout(1000)
        await rec.beat("Everyone else keeps playing",
                       "While the presenters prep on their phones, the rest of the room plays normal rounds on the TV, so nobody waits around.",
                       host, [(phones[A], f"{A}: slides ready"), (phones[audience[0]], f"{audience[0]}: playing a round")])
        for n in audience:
            await phones[n].wait_for_selector("text=Lock it in")
            await phones[n].click("button.vbtn.agr"); await phones[n].click("text=Lock it in")
        await phones[A].click("text=I'm ready"); await phones[B].click("text=I'm ready")
        await host.wait_for_selector(".stampimg, .split", timeout=15000); await host.wait_for_timeout(1500)
        await host.keyboard.press("Enter"); await host.wait_for_timeout(800)
        await host.keyboard.press("Enter")
        for k in range(2):
            await host.wait_for_selector("text=vote before the pitch", timeout=15000); await host.wait_for_timeout(700)
            cur = None
            for n in presenters:
                if await phones[n].locator("text=You're up!").count(): cur = n
            voters = [n for n in NAMES if n != cur]
            if k == 0:
                await rec.beat("Vote before the pitch",
                               f"{cur} is up. First everyone else votes on the take and predicts how the room will vote after the pitch. This is the before picture.",
                               host, [(phones[cur], f"{cur}: presenter"), (phones[voters[0]], f"{voters[0]}: audience")])
            for i, n in enumerate(voters):
                ph = phones[n]; await ph.wait_for_selector("text=Lock it in")
                await ph.click("button.vbtn." + ("agr" if i == 0 else "dis"))
                await ph.fill("input[type=range]", str(40 + 10 * i)); await ph.dispatch_event("input[type=range]", "input")
                await ph.click("text=Lock it in")
            await host.wait_for_selector("#pslide", timeout=15000); await host.wait_for_timeout(500)
            await phones[cur].wait_for_selector("text=Speaker note")
            await phones[cur].click("text=Next ▶"); await phones[cur].wait_for_timeout(400); await phones[cur].click("text=Next ▶")
            await host.wait_for_timeout(600)
            if k == 0:
                await rec.beat("The pitch",
                               f"The slides go up on the TV. {cur}'s phone becomes the clicker, with the speaker note for each slide. The pitch has a timer (60 seconds here).",
                               host, [(phones[cur], f"{cur}: clicker + notes"), (phones[voters[0]], f"{voters[0]}: audience")])
            q = phones[voters[1]]
            await q.wait_for_selector("input[aria-label='Your question']")
            await phones[voters[0]].click("button[aria-label=fire]"); await phones[voters[2]].click("button[aria-label=laugh]")
            await q.fill("input[aria-label='Your question']", "But what about people who hate it?"); await q.click("button:has-text('Send')")
            await phones[voters[0]].wait_for_selector("text=But what about people who hate it?")
            await phones[voters[0]].click("button:has-text('▲ 0')")
            await host.wait_for_timeout(500)
            if k == 0:
                await rec.beat("The audience reacts and asks",
                               "During the pitch the audience sends emoji reactions that float up on the TV, writes questions, and upvotes the best ones.",
                               host, [(phones[voters[0]], f"{voters[0]}: upvoting"), (q, f"{voters[1]}: asked a question")])
            await phones[cur].click("text=I'm done: go to Q&A")
            await host.wait_for_selector("text=Q&A ·"); await phones[cur].wait_for_selector("text=Tap a question")
            await phones[cur].click("text=But what about people who hate it?")
            await host.wait_for_timeout(700)
            if k == 0:
                await rec.beat("Q&A",
                               f"{cur} picks a question from the list on their phone. It goes up on the TV and {cur} answers it out loud.",
                               host, [(phones[cur], f"{cur}: picking a question"), (q, f"{voters[1]}'s phone")])
            await host.keyboard.press("Enter")
            await host.wait_for_selector("text=vote again", timeout=10000)
            for n in voters:
                ph = phones[n]; await ph.wait_for_selector("text=Lock it in")
                await ph.click("button.vbtn.agr")
                if k == 0 and n == voters[1]:
                    await rec.beat("Vote again",
                                   f"Everyone votes on the same take again. {voters[1]} disagreed before and now agrees: that is one mind changed.",
                                   host, [(ph, f"{voters[1]}: switching to agree"), (phones[cur], f"{cur}: waiting")])
                await ph.click("text=Lock it in")
            await host.wait_for_selector(".pstamp", timeout=10000); await host.wait_for_timeout(3400)
            if k == 0:
                await rec.beat("The swing",
                               f"The TV shows the before and after. {cur} scores for every voter who switched toward the take (400 each in a small room, or 50 per point of swing in a bigger one). Voters who predicted the after vote well score too.",
                               host, [(phones[cur], f"{cur}: presenter"), (phones[voters[1]], f"{voters[1]}: audience")])
            await host.keyboard.press("Enter"); await host.wait_for_timeout(900)
            if k == 0:
                await rec.beat("Leaderboard, then the next presenter",
                               f"Scores update and the next presenter is up: {B} goes through the same vote, pitch, Q&A and re-vote.",
                               host, [(phones[cur], f"{cur}'s phone"), (phones[B], f"{B}: up next")])
            await host.keyboard.press("Enter")
        await host.wait_for_selector(".podium", timeout=10000); await host.wait_for_timeout(2200)
        await rec.beat("Podium and pitch awards",
                       "Pitch games add their own awards: Silver Tongue (most minds changed), Devil's Advocate (least popular take), Open Mind (switched most) and Fortune Teller (best swing guess).",
                       host, [(phones[A], f"{A}'s phone"), (phones[audience[0]], f"{audience[0]}'s phone")])
        href = await host.get_attribute("a:has-text('Play the recap')", "href")
        if href:
            rc = await (await b.new_context(viewport={"width": 1280, "height": 720})).new_page(); errs.watch(rc, "recap")
            await rc.goto(href if href.startswith("http") else BASE + href); await rc.wait_for_selector(".scene")
            await rc.keyboard.press("ArrowRight"); await rc.keyboard.press("ArrowRight"); await rc.wait_for_timeout(4200)
            await rec.beat("Pitches in the recap", "The animated recap includes each pitch: the take, the before and after, and the verdict.", rc)
        rec.save()
        print("ERRORS:", errs or "none")
        await b.close()

asyncio.run(main())
