import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from film import Recorder, render  # noqa

PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
TV = dict(viewport={"width": 1920, "height": 1080})
DESK = dict(viewport={"width": 1440, "height": 1000})


class Errs(list):
    def watch(self, page, name):
        page.on("pageerror", lambda e: self.append(f"{name}: {e}"))
        page.on("console", lambda m: m.type == "error" and "favicon" not in m.text and "404" not in m.text and "401" not in m.text and self.append(f"{name} console: {m.text}"))


async def new_host(b, base, errs):
    host = await (await b.new_context(**TV)).new_page(); errs.watch(host, "host")
    await host.goto(base + "/host"); await host.wait_for_selector(".code")
    return host, await host.inner_text(".code")


async def join(b, base, code, name, errs, swatch=None, stop_before_join=False):
    ph = await (await b.new_context(**PHONE)).new_page(); errs.watch(ph, name)
    await ph.goto(f"{base}/?room={code}")
    await ph.fill("input[aria-label='Your name']", name)
    if swatch is not None: await ph.click(f".sw >> nth={swatch}")
    if stop_before_join: return ph
    await ph.click("text=Join game"); await ph.wait_for_selector("text=You're in!")
    return ph


async def vote(ph, agree, guess):
    await ph.wait_for_selector("text=Lock it in", timeout=45000)
    await ph.click("button.vbtn." + ("agr" if agree else "dis"))
    await ph.fill("input[type=range]", str(guess)); await ph.dispatch_event("input[type=range]", "input")


async def lock(ph):
    await ph.click("text=Lock it in")
