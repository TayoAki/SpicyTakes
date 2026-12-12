# Plays a Story Round in real browsers: TV + 3 phones; vote, story (screenshots), vote again, reveal. Usage: story_sim.py BASE
import asyncio, sys
from playwright.async_api import async_playwright
B=sys.argv[1] if len(sys.argv)>1 else "http://localhost:8090"
PHONE=dict(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"]); errs=[]
        host=await (await b.new_context(viewport={"width":1920,"height":1080})).new_page(); host.on("pageerror",lambda e: errs.append("host "+str(e)))
        await host.goto(B+"/host"); await host.wait_for_selector(".code"); code=await host.inner_text(".code")
        await host.click("text=🎬 Story Rounds"); await host.wait_for_selector("text=watch a 2-minute animated story")
        await host.select_option("label:has-text('Takes') select","5")
        ph=[]
        for i,n in enumerate(["Sam","Priya","Jo"]):
            pg=await (await b.new_context(**PHONE)).new_page(); pg.on("pageerror",lambda e,n=n: errs.append(n+" "+str(e)))
            await pg.goto(f"{B}/?room={code}"); await pg.fill("input[aria-label='Your name']",n); await pg.click("text=Join game"); await pg.wait_for_selector("text=You're in!"); ph.append(pg)
        await host.wait_for_timeout(500); await host.screenshot(path="/tmp/story/h0-lobby.jpg",type="jpeg",quality=80)
        await host.click("#startBtn"); await ph[0].wait_for_selector("text=Lock it in")
        await ph[0].screenshot(path="/tmp/story/p1-question.jpg",type="jpeg",quality=80)
        for i,(v,g) in enumerate([("dis",60),("dis",40),("agr",50)]):
            await ph[i].click(f"button.vbtn.{v}"); await ph[i].fill("input[type=range]",str(g)); await ph[i].dispatch_event("input[type=range]","input"); await ph[i].click("text=Lock it in")
        await host.wait_for_selector(".sp"); prev=0
        for k,t in enumerate([3,12,34,58,80]):
            await host.wait_for_timeout((t-prev)*1000); prev=t
            await host.screenshot(path=f"/tmp/story/h1-story-{k}.jpg",type="jpeg",quality=80)
        await ph[1].screenshot(path="/tmp/story/p2-story.jpg",type="jpeg",quality=80)
        await host.keyboard.press("Enter"); await host.wait_for_selector("text=Vote again"); await host.wait_for_timeout(500)
        await host.screenshot(path="/tmp/story/h2-vote2.jpg",type="jpeg",quality=80)
        await ph[0].wait_for_selector("text=Did it change your mind?"); await ph[0].screenshot(path="/tmp/story/p3-vote2.jpg",type="jpeg",quality=80)
        await ph[0].click("button.vbtn.agr"); await ph[1].click("button.vbtn.dis"); await ph[2].click("button.vbtn.agr")
        await host.wait_for_selector(".stampimg"); await host.wait_for_timeout(2200)
        await host.screenshot(path="/tmp/story/h3-reveal.jpg",type="jpeg",quality=80); await ph[0].screenshot(path="/tmp/story/p4-result.jpg",type="jpeg",quality=80)
        print("errors", errs or "none")
        await b.close()
asyncio.run(main())
