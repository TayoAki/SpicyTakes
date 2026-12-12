# Scenario 2: your own takes. A custom deck from the deck maker, plus a writing round where players write takes live.
import asyncio, sys
from playwright.async_api import async_playwright
from common import *

BASE, OUT = sys.argv[1], sys.argv[2]


async def main():
    rec = Recorder(OUT, "Write Your Own Takes", "Bring your own takes: build a deck on the web before the party, and let players write takes live during the game.")
    errs = Errs()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        cr = await (await b.new_context(viewport={"width": 1280, "height": 900})).new_page(); errs.watch(cr, "creator")
        await cr.goto(BASE + "/create")
        await cr.fill("#title", "Office Wars")
        tas = cr.locator("textarea")
        for i, t in enumerate(["Reply-all should be illegal.", "Standing meetings are the only good meetings.", "Casual Friday should be every day."]):
            await tas.nth(i).fill(t)
        await rec.beat("1. Build a deck on the web",
                       "Anyone can open the deck maker at /create, give the deck a name and type takes. No sign-in is needed (signing in saves decks to your account).", cr, kind="desk")
        await cr.click("#save"); await cr.wait_for_selector(".saved .code")
        deck = await cr.inner_text(".saved .code"); await cr.wait_for_timeout(400)
        await rec.beat("2. Get a deck code",
                       f"Saving gives the deck a short code ({deck}). Share it, or type it on the TV, to play those takes.", cr, kind="desk")
        host, code = await new_host(b, BASE, errs)
        await host.fill("input[placeholder='Deck code']", deck); await host.click("text=Add deck"); await host.wait_for_timeout(500)
        await host.click("text=Players write takes"); await host.wait_for_selector("button[aria-pressed=true]:has-text('Players write takes')")
        sam = await join(b, BASE, code, "Sam", errs, swatch=0)
        priya = await join(b, BASE, code, "Priya", errs, swatch=2)
        jo = await join(b, BASE, code, "Jo", errs, swatch=4)
        await host.wait_for_timeout(900)
        await rec.beat("3. Add the deck and turn on the writing round",
                       f"On the TV the host types {deck} and presses Add deck, then turns on Players write takes. Room takes get mixed in with the deck's takes.",
                       host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
        await host.click("#startBtn")
        await sam.wait_for_selector("textarea")
        await sam.fill("textarea", "Cats should be allowed to vote.")
        await host.wait_for_timeout(600)
        await rec.beat("4. Everyone writes takes",
                       "Before the first take, each phone becomes a writing pad. Players write up to 2 takes (the host can set 1 to 3) in 75 seconds. The TV counts who has finished.",
                       host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
        WRITE = {sam: ["Cats should be allowed to vote.", "Ketchup is a smoothie."],
                 priya: ["Toast is just bread with a tan.", "Naps should be mandatory at work."],
                 jo: ["Socks are a scam invented by Big Laundry.", "Every party needs a karaoke break."]}
        for ph, ts in WRITE.items():
            for t in ts:
                await ph.wait_for_selector("textarea"); await ph.fill("textarea", t)
                await ph.click("button:has-text('Submit')"); await ph.wait_for_timeout(250)
        await sam.wait_for_selector("text=Lock it in", timeout=30000); await host.wait_for_timeout(1400)
        seen_room = False; seen_deck = False
        r = 0
        while True:
            await sam.wait_for_selector("text=Lock it in", timeout=45000); await host.wait_for_timeout(1200)
            room = await host.locator("text=Written in this room").count() > 0
            txt = await host.inner_text("body")
            office = any(t in txt for t in ["Reply-all", "Standing meetings", "Casual Friday"])
            if room and not seen_room:
                await rec.beat("5. A take from the room",
                               "Room takes are marked Written in this room, and the author stays anonymous. They are never saved anywhere after the game.",
                               host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
            if office and not seen_deck:
                await rec.beat("6. A take from the custom deck", "Takes from the Office Wars deck show the deck's name. Voting and predicting work exactly like the main game.",
                               host, [(sam, "Sam's phone"), (jo, "Jo's phone")])
            plan = [(sam, r % 2 == 0, 50), (priya, True, 65), (jo, r % 3 == 0, 40)]
            for ph, a, g in plan: await vote(ph, a, g); await lock(ph)
            await host.wait_for_selector(".stampimg, .noverdict", timeout=15000); await host.wait_for_timeout(2400)
            if room and not seen_room:
                await rec.beat("7. The reveal", "The reveal works like any round. The TV notes the take was written by someone in the room without saying who, and points come from how close each guess was.",
                               host, [(sam, "Sam's phone"), (priya, "Priya's phone")])
            seen_room |= room; seen_deck |= office
            import re as _re
            mm = _re.search(r"TAKE (\d+) OF (\d+)", (await host.inner_text("body")).upper())
            await host.keyboard.press("Enter"); await host.wait_for_timeout(700)
            r += 1
            if mm and mm.group(1) == mm.group(2): break
            await host.keyboard.press("Enter")
        await host.wait_for_selector(".podium", timeout=15000); await host.wait_for_timeout(2200)
        await rec.beat("8. Final results", "The game ends with the same podium and awards as the main game.", host, [(sam, "Sam's phone"), (jo, "Jo's phone")])
        print("room take filmed:", seen_room, "deck take filmed:", seen_deck)
        rec.save()
        print("ERRORS:", errs or "none")
        await b.close()

asyncio.run(main())
