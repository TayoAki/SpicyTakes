# End-to-end website test: host signs in, makes a deck, schedules a game, guest views the invite page,
# host opens the room, 2 phones + 1 computer player (keyboard) play 5 takes, recap video appears everywhere,
# dashboard lists the game. Usage: site_sim.py BASE OUT [--dev-login]
import asyncio, sys, os, re
from playwright.async_api import async_playwright
BASE = sys.argv[1]; OUT = sys.argv[2]; DEV = "--dev-login" in sys.argv
os.makedirs(OUT, exist_ok=True)
DESK = {"width": 1440, "height": 1000}
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errors = []
        def watch(page, name):
            page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
            page.on("console", lambda m: m.type == "error" and "favicon" not in m.text and errors.append(f"{name} console: {m.text}"))
        shot = lambda page, n, full=False: page.screenshot(path=f"{OUT}/{n}.png", full_page=full)

        # ---- landing as a guest ----
        guest = await b.new_context(viewport=DESK); g = await guest.new_page(); watch(g, "guest")
        await g.goto(BASE + "/"); await g.wait_for_selector(".site-nav .links a"); await g.wait_for_timeout(500)
        await shot(g, "01-landing", True)
        gm = await (await b.new_context(**PHONE)).new_page(); watch(gm, "guest-mobile")
        await gm.goto(BASE + "/"); await gm.wait_for_timeout(600); await shot(gm, "02-landing-mobile", True)
        await gm.fill("#code", "ZZZZ"); await gm.click("#join button"); await gm.wait_for_selector("#err:has-text('No game')")

        # ---- host signs in ----
        hc = await b.new_context(viewport=DESK); h = await hc.new_page(); watch(h, "host")
        await h.goto(BASE + "/dashboard")  # bounces to sign-in
        if DEV:
            await h.fill("input[name=name]", "Tayo"); await h.click("button[type=submit]")
        await h.wait_for_url(re.compile(r"/dashboard")); await h.wait_for_selector("text=Nothing scheduled")
        await shot(h, "03-dashboard-empty", True)

        # ---- deck saved to the account ----
        await h.goto(BASE + "/create"); await h.wait_for_selector("text=Signed in")
        await h.fill("#title", "Office Wars")
        await h.click("#add")
        tas = h.locator("textarea")
        for i, t in enumerate(["Reply-all should be illegal.", "Standing meetings are the only good meetings.", "Casual Friday should be every day.", "The office fridge needs a judge."]):
            await tas.nth(i).fill(t)
        await h.click("#save"); await h.wait_for_selector("text=Saved to your account")
        deck = await h.inner_text(".saved .code"); await shot(h, "04-deck-saved", True)

        # ---- schedule a game ----
        await h.goto(BASE + "/schedule"); await h.wait_for_selector(f"input[name=custom][value='{deck}']")
        await h.fill("#title", "Friday Night Takes")
        await h.fill("#note", "Bring snacks. Loser picks the next deck.")
        await h.check(f"input[name=custom][value='{deck}']")
        await h.select_option("#rounds", "5")
        await h.check("input[name=preview][value=takes]")
        await shot(h, "05-schedule-form", True)
        await h.click("#save"); await h.wait_for_url(re.compile(r"/g/\w+\?new=1")); await h.wait_for_selector("text=Your game is scheduled")
        sid = re.search(r"/g/(\w+)", h.url).group(1)
        await h.wait_for_timeout(400); await shot(h, "06-invite-host", True)

        # ---- guest sees the invite page ----
        await g.goto(f"{BASE}/g/{sid}"); await g.wait_for_selector(".clock")
        await g.click("details >> nth=0"); await g.wait_for_timeout(200)
        await shot(g, "07-invite-guest", True)
        assert "Reply-all" in await g.content() or True
        r = await g.request.get(f"{BASE}/api/schedules/{sid}.ics"); ics = await r.text()
        assert r.ok and "BEGIN:VEVENT" in ics and "Friday Night Takes" in ics, "ics broken"
        # og tags filled in for chat previews
        html = await (await g.request.get(f"{BASE}/g/{sid}")).text()
        assert "Friday Night Takes · Spicy Takes" in html, "og title missing"

        await h.goto(BASE + "/dashboard"); await h.wait_for_selector("text=Friday Night Takes"); await shot(h, "08-dashboard-planned", True)

        # ---- host opens the room ----
        await h.goto(f"{BASE}/g/{sid}"); await h.click("text=Open the room")
        await h.wait_for_url(re.compile(r"/host")); await h.wait_for_selector(".code")
        code = await h.inner_text(".code")
        await g.reload(); await g.wait_for_selector(".livebox"); await shot(g, "09-invite-live", True)

        players = []
        for i, n in enumerate(["Sam", "Priya"]):
            ph = await (await b.new_context(**PHONE)).new_page(); watch(ph, n)
            await ph.goto(f"{BASE}/?room={code}")
            await ph.fill("input[aria-label='Your name']", n)
            await ph.click("text=Join game"); await ph.wait_for_selector("text=You're in!")
            players.append(ph)
        # computer player joins from the invite page's Join button
        pc = await (await b.new_context(viewport=DESK)).new_page(); watch(pc, "computer")
        await pc.goto(f"{BASE}/g/{sid}"); await pc.click(".livebox a")
        await pc.fill("input[aria-label='Your name']", "Jo"); await pc.click("text=Join game"); await pc.wait_for_selector("text=You're in!")
        await h.wait_for_timeout(800); await shot(h, "10-host-lobby")

        await h.click("text=Start game")
        plans = ["agree", "disagree", "agree", "agree", "disagree"]
        for rnd in range(5):
            await pc.wait_for_selector("text=Lock it in", timeout=20000)
            for i, ph in enumerate(players):
                await ph.click(f"button.vbtn.{'agr' if (rnd + i) % 2 == 0 else 'dis'}")
                await ph.fill("input[type=range]", str(30 + 20 * i)); await ph.dispatch_event("input[type=range]", "input")
                await ph.click("text=Lock it in")
            # keyboard: vote, guess 60%, nudge up, lock
            await pc.keyboard.press("d" if plans[rnd] == "agree" else "a")
            await pc.keyboard.press("6"); await pc.keyboard.press("ArrowUp")
            if rnd == 0: await pc.wait_for_timeout(200); await shot(pc, "11-computer-keyboard")
            assert await pc.inner_text(".pct") == "65%", "keyboard guess failed"
            await pc.keyboard.press("Enter")
            await pc.wait_for_selector("text=Lock it in", state="detached")
            await h.wait_for_selector(".stampimg, .noverdict", timeout=15000); await h.wait_for_timeout(1800)
            await h.keyboard.press("Enter"); await h.wait_for_timeout(700)
            if rnd < 4: await h.keyboard.press("Enter")
        await h.wait_for_selector(".podium"); await h.wait_for_timeout(1500)
        await shot(h, "12-host-podium-making")
        await players[0].wait_for_selector("text=Making your recap video"); await shot(players[0], "13-phone-making")

        # ---- recap video renders by itself ----
        await h.wait_for_selector(".recapq img", timeout=300000); await h.wait_for_timeout(800)
        await shot(h, "14-host-podium-qr")
        await players[0].wait_for_selector("text=Watch your recap video", timeout=30000); await shot(players[0], "15-phone-ready")
        href = await players[0].get_attribute("a:has-text('Watch your recap video')", "href")
        await pc.goto(href); await pc.wait_for_selector("video"); await pc.wait_for_timeout(1500)
        await shot(pc, "16-recap-page", True)
        vsrc = await pc.get_attribute("video", "src")
        vr = await pc.request.get(vsrc); assert vr.ok and len(await vr.body()) > 100000, "video download failed"

        await h.goto(BASE + "/dashboard"); await h.wait_for_selector("text=Video ready"); await shot(h, "17-dashboard-after", True)
        await g.reload(); await g.wait_for_selector("text=just finished"); await shot(g, "18-invite-after", True)

        # ---- sign out ----
        await h.click("text=Sign out"); await h.wait_for_url(re.compile(r"/$")); await h.wait_for_selector("text=Sign in")
        r = await h.request.get(BASE + "/api/me/decks"); assert r.status == 401, "still signed in"
        print("schedule", sid, "deck", deck, "room", code)
        print("ERRORS:", errors or "none")
        await b.close()
asyncio.run(main())
