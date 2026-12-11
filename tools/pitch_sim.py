# Plays a full game with pitch rounds in real browsers: browser host + 4 phones, 2 presenters.
# Presenter A uses "Make it mine", presenter B swaps their take. Screenshots every screen.
# Usage: pitch_sim.py BASE OUT
import asyncio, sys, os, re
from playwright.async_api import async_playwright
BASE = sys.argv[1]; OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
NAMES = ["Sam", "Priya", "Jo", "Marcus"]
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errors = []
        def watch(pg, n):
            pg.on("pageerror", lambda e: errors.append(f"{n}: {e}"))
        shot = lambda pg, n, full=False: pg.screenshot(path=f"{OUT}/{n}.png", full_page=full)
        host = await (await b.new_context(viewport={"width": 1920, "height": 1080})).new_page(); watch(host, "host")
        await host.goto(BASE + "/host"); await host.wait_for_selector(".code")
        code = await host.inner_text(".code")
        await host.click("text=🎤 Pitch rounds"); await host.wait_for_selector("button[aria-pressed]:has-text('Pitch rounds')")
        await host.select_option("label:has-text('Presenters') select", "2")
        await host.select_option("label:has-text('Prep') select", "60")
        await host.select_option("label:has-text('Pitch') select >> nth=0", "60")
        await host.select_option("label:has-text('Q&A') select", "30")
        phones = {}
        for i, n in enumerate(NAMES):
            ph = await (await b.new_context(**PHONE)).new_page(); watch(ph, n)
            await ph.goto(f"{BASE}/?room={code}")
            await ph.fill("input[aria-label='Your name']", n)
            await ph.click("text=Join game"); await ph.wait_for_selector("text=You're in!")
            phones[n] = ph
        await phones["Sam"].wait_for_selector("text=Pitch rounds are on"); await shot(phones["Sam"], "p01-lobby", True)
        await host.wait_for_timeout(600); await shot(host, "h01-lobby")
        await host.click("#startBtn")
        await host.wait_for_selector("text=Dealing the takes"); await host.wait_for_timeout(1800); await shot(host, "h02-deal")
        # who got dealt a take?
        await host.wait_for_timeout(1500)
        presenters = [n for n, ph in phones.items() if await ph.locator("text=You're defending").count()]
        audience = [n for n in NAMES if n not in presenters]
        print("presenters", presenters, "audience", audience)
        assert len(presenters) == 2, presenters
        A, B = presenters
        await shot(phones[A], "p02-presenter-dealt", True)
        # B swaps their take
        before = await phones[B].inner_text(".take")
        await phones[B].click("text=Swap for another take")
        await phones[B].wait_for_function("t => !document.querySelector('.take') || document.querySelector('.take').innerText !== t", arg=before)
        # A makes it theirs
        await phones[A].click("text=Make it mine")
        await phones[A].fill("textarea[aria-label='Your best reason']", "It saves me ten minutes every single morning")
        await phones[A].fill("textarea[aria-label='A story or example']", "My roommate tried it for a week and never went back")
        await phones[A].click("button:has-text('serious')")
        await shot(phones[A], "p03-make-it-mine", True)
        await phones[A].click("text=Make my slides")
        await phones[A].wait_for_selector("text=Your slides", timeout=30000)
        await shot(phones[A], "p04-my-slides", True)
        # the deal is over: quick normal round for the audience
        await host.wait_for_selector(".take", timeout=15000)
        await host.wait_for_timeout(800); await shot(host, "h03-normal-round-prep-banner")
        for n in audience:
            await phones[n].wait_for_selector("text=Lock it in")
            await phones[n].click("button.vbtn.agr"); await phones[n].click("text=Lock it in")
        await phones[A].click("text=I'm ready"); await phones[B].click("text=I'm ready")
        await host.wait_for_selector(".stampimg, .split", timeout=15000); await host.wait_for_timeout(1500)
        await host.keyboard.press("Enter"); await host.wait_for_timeout(800); await shot(host, "h04-leaderboard-before-pitches")
        await host.keyboard.press("Enter")
        for k in range(2):
            await host.wait_for_selector("text=vote before the pitch", timeout=15000); await host.wait_for_timeout(600)
            cur = None
            for n in presenters:
                if await phones[n].locator("text=You're up!").count(): cur = n
            voters = [n for n in NAMES if n != cur]
            if k == 0: await shot(host, "h05-before-vote"); await shot(phones[cur], "p05-presenter-up")
            for i, n in enumerate(voters):
                ph = phones[n]
                await ph.wait_for_selector("text=Lock it in")
                await ph.click("button.vbtn." + ("agr" if i == 0 else "dis"))
                await ph.fill("input[type=range]", str(40 + 10 * i)); await ph.dispatch_event("input[type=range]", "input")
                if k == 0 and i == 0: await shot(ph, "p06-audience-before-vote", True)
                await ph.click("text=Lock it in")
            # the pitch
            await host.wait_for_selector("#pslide", timeout=15000); await host.wait_for_timeout(500)
            await phones[cur].wait_for_selector("text=Speaker note")
            await phones[cur].click("text=Next ▶"); await phones[cur].wait_for_timeout(400); await phones[cur].click("text=Next ▶")
            await host.wait_for_timeout(500)
            if k == 0: await shot(host, "h06-pitch-slide"); await shot(phones[cur], "p07-presenter-remote", True)
            q = phones[voters[1]]
            await q.wait_for_selector("input[aria-label='Your question']")
            await phones[voters[0]].click("button[aria-label=fire]"); await phones[voters[2]].click("button[aria-label=laugh]")
            await q.fill("input[aria-label='Your question']", "But what about people who hate it?"); await q.click("button:has-text('Send')")
            await phones[voters[0]].wait_for_selector("text=But what about people who hate it?")
            await phones[voters[0]].click("button:has-text('▲ 0')")
            await host.wait_for_timeout(500)
            if k == 0: await shot(host, "h07-pitch-reactions"); await shot(phones[voters[0]], "p08-audience-pitch", True)
            await phones[cur].click("text=I'm done: go to Q&A")
            await host.wait_for_selector("text=Q&A ·"); await phones[cur].wait_for_selector("text=Tap a question")
            await phones[cur].click("text=But what about people who hate it?")
            await host.wait_for_timeout(600)
            if k == 0: await shot(host, "h08-qa"); await shot(phones[cur], "p09-presenter-qa", True)
            await host.keyboard.press("Enter")
            await host.wait_for_selector("text=vote again", timeout=10000)
            for n in voters:
                ph = phones[n]; await ph.wait_for_selector("text=Lock it in")
                if k == 0 and n == voters[1]: await shot(ph, "p10-audience-vote-again", True)
                await ph.click("button.vbtn.agr"); await ph.click("text=Lock it in")
            await host.wait_for_selector(".pstamp", timeout=10000); await host.wait_for_timeout(3200)
            if k == 0: await shot(host, "h09-swing"); await shot(phones[cur], "p11-presenter-swing", True); await shot(phones[voters[1]], "p12-audience-swing", True)
            await host.keyboard.press("Enter"); await host.wait_for_timeout(900)
            if k == 0: await shot(host, "h10-leaderboard-after-pitch")
            await host.keyboard.press("Enter")
        await host.wait_for_selector(".podium", timeout=10000); await host.wait_for_timeout(1500)
        await shot(host, "h11-podium"); await shot(phones[A], "p13-podium", True)
        href = await host.get_attribute("a:has-text('Play the recap')", "href")
        rc = await (await b.new_context(viewport={"width": 1280, "height": 720})).new_page(); watch(rc, "recap")
        await rc.goto(BASE + href.replace(re.match(r"https?://[^/]+", href).group(0), "") if href.startswith("http") else href)
        await rc.wait_for_selector(".scene")
        await rc.keyboard.press("ArrowRight"); await rc.keyboard.press("ArrowRight"); await rc.wait_for_timeout(4200)
        await shot(rc, "r01-recap-pitch-scene")
        await rc.goto(rc.url.split("?")[0]); await rc.wait_for_selector(".rnd"); await shot(rc, "r02-recap-summary", True)
        print("code", code)
        print("ERRORS:", errors or "none")
        await b.close()
asyncio.run(main())
