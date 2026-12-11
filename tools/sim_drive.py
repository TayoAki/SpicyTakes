# Drive the brs-engine Roku simulator: ECP keypresses + Ctrl+S snapshots via a pty.
import os, pty, sys, time, json, shutil, subprocess, urllib.request, select, re
APP=sys.argv[1]; SCRIPT=json.load(open(sys.argv[2])); OUT=sys.argv[3]
os.makedirs(OUT, exist_ok=True)
SNAP="/tmp/brs_snap.png"
pid, fd = pty.fork()
if pid == 0:
    pass
    os.execvp("npx", ["npx","brs-cli",APP,"-e","-s",SNAP,"-c","0","-y"])
log=open(OUT+"/console.log","w")
def pump(t):
    end=time.time()+t
    while time.time()<end:
        r,_,_=select.select([fd],[],[],0.1)
        if r:
            try: data=os.read(fd,65536).decode("utf8","replace")
            except OSError: return
            log.write(data); log.flush()
def key(k):
    try: urllib.request.urlopen(urllib.request.Request(f"http://localhost:8060/keypress/{k}",method="POST"),timeout=3).read()
    except Exception as e: log.write(f"\n[driver] key {k} failed {e}\n")
def shot(name):
    if os.path.exists(SNAP): os.remove(SNAP)
    os.write(fd,b"\x13"); pump(1.2)
    if os.path.exists(SNAP): shutil.copy(SNAP,f"{OUT}/{name}.png")
    else: log.write(f"\n[driver] no snapshot for {name}\n")
pump(10)
for step in SCRIPT:
    if "wait" in step: pump(step["wait"])
    for k in step.get("keys",[]):
        key(k); pump(step.get("gap",0.6))
    if "text" in step:
        for ch in step["text"]:
            key("Lit_"+urllib.parse.quote(ch)); pump(0.25)
    if "shot" in step: pump(step.get("settle",1.2)); shot(step["shot"])
    log.write(f"\n[driver] step {step}\n")
os.kill(pid,9); log.close()
