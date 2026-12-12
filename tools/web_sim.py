# Plays a full live game in a headless browser: 1 browser host + N phones. Saves screenshots.
import asyncio, sys, os, json
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8090"
OUT = sys.argv[2] if len(sys.argv) > 2 else "websim"
os.makedirs(OUT, exist_ok=True)
NAMES = ["Sam", "Priya", "Jo"]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errors = []
        # deck creator
        cr = await b.new_page(viewport={"width": 900, "height": 1100})
        cr.on("pageerror", lambda e: errors.append(f"create: {e}"))
        await cr.goto(BASE + "/create")
        await cr.fill("#title", "Office Wars")
        tas = cr.locator("textarea")
        for i, t in enumerate(["Reply-all should be illegal.", "Standing meetings are the only good meetings.", "Casual Friday should be every day."]):
            await tas.nth(i).fill(t)
        await cr.screenshot(path=f"{OUT}/c1-creator.png", full_page=True)
        await cr.click("#save"); await cr.wait_for_selector(".saved .code")
        deck_code = await cr.inner_text(".saved .code")
        await cr.screenshot(path=f"{OUT}/c2-creator-saved.png", full_page=True)
        # host
        host = await b.new_page(viewport={"width": 1920, "height": 1080})
        host.on("pageerror", lambda e: errors.append(f"host: {e}"))
        await host.goto(BASE + "/host"); await host.wait_for_selector(".code")
        code = await host.inner_text(".code")
        await host.fill("input[placeholder='Deck code']", deck_code)
        await host.click("text=Add deck"); await host.wait_for_timeout(500)
        await host.click("text=Players write takes"); await host.wait_for_selector("button[aria-pressed=true]:has-text('Players write takes')", timeout=5000)
        await host.select_option("select >> nth=0", "5")
        phones = []
        for i, n in enumerate(NAMES):
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ph = await ctx.new_page(); ph.on("pageerror", lambda e, n=n: errors.append(f"{n}: {e}"))
            await ph.goto(f"{BASE}/?room={code}")
            if i == 0: await ph.screenshot(path=f"{OUT}/p1-join.png")
            await ph.fill("input[aria-label='Your name']", n)
            await ph.click(f".sw >> nth={i*2+1}")
            await ph.click("text=Join game"); await ph.wait_for_selector("text=You're in!")
            phones.append(ph)
        await phones[0].screenshot(path=f"{OUT}/p2-lobby.png")
        await host.wait_for_timeout(600); await host.screenshot(path=f"{OUT}/h1-lobby.png")
        await host.click("text=Start game")
        await phones[0].wait_for_selector("textarea")
        await phones[0].fill("textarea", "Cats should be allowed to vote.")
        await phones[0].screenshot(path=f"{OUT}/p3-write.png")
        await host.wait_for_timeout(400); await host.screenshot(path=f"{OUT}/h2-write.png")
        WRITE = [["Cats should be allowed to vote.", "Ketchup is a smoothie."],
                 ["Toast is just bread with a tan.", "Naps should be mandatory at work."],
                 ["Socks are a scam invented by Big Laundry.", "Every party needs a karaoke break."]]
        for i, ph in enumerate(phones):
            for t in WRITE[i]:
                await ph.wait_for_selector("textarea")
                await ph.fill("textarea", t)
                await ph.click("button:has-text('Submit')")
                await ph.wait_for_timeout(250)
        plans = [("agree","disagree","disagree"), ("agree","agree","agree"), ("disagree","agree","disagree"), ("agree","disagree","agree"), ("disagree","disagree","agree")]
        guesses = [(35,30,60),(100,80,90),(30,40,35),(65,70,50),(30,35,20)]
        for r in range(5):
            await phones[0].wait_for_selector("text=Lock it in", timeout=45000)
            if r == 0:
                await host.wait_for_timeout(1200); await host.screenshot(path=f"{OUT}/h3-question.png")
                await phones[0].screenshot(path=f"{OUT}/p4-vote-empty.png")
            for i, ph in enumerate(phones):
                await ph.wait_for_selector("text=Lock it in")
                await ph.click(f"button.vbtn.{'agr' if plans[r][i]=='agree' else 'dis'}")
                await ph.fill("input[type=range]", str(guesses[r][i]))
                await ph.dispatch_event("input[type=range]", "input")
                if r == 0 and i == 0: await ph.screenshot(path=f"{OUT}/p5-vote-chosen.png")
                await ph.click("text=Lock it in")
                if r == 0 and i == 0:
                    await ph.wait_for_selector("text=Ballot sealed"); await ph.screenshot(path=f"{OUT}/p6-locked.png")
                    await host.wait_for_timeout(400); await host.screenshot(path=f"{OUT}/h4-question-1-locked.png")
            await host.wait_for_selector(".stampimg"); await host.wait_for_timeout(2200)
            await host.screenshot(path=f"{OUT}/h5-reveal-r{r+1}.png")
            await phones[1].wait_for_selector(".big, h2"); await phones[1].screenshot(path=f"{OUT}/p7-result-r{r+1}.png")
            await host.keyboard.press("Enter"); await host.wait_for_timeout(900)
            await host.screenshot(path=f"{OUT}/h6-board-r{r+1}.png")
            if r < 4: await host.keyboard.press("Enter")
        await host.wait_for_selector(".podium"); await host.wait_for_timeout(1200)
        await host.screenshot(path=f"{OUT}/h7-podium.png")
        await phones[0].wait_for_timeout(500); await phones[0].screenshot(path=f"{OUT}/p8-podium.png")
        print("deck", deck_code, "room", code)
        print("ERRORS:", errors or "none")
        await b.close()
async def runner():
    try:
        await main()
    except Exception as e:
        print("FAILED:", repr(e)[:300]); raise
asyncio.run(runner())
