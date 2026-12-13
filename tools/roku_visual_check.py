# Optional simulator regression: install brs-node 2.7.3 separately, then run with
# BRS_CLI=/absolute/path/to/brs-cli python3 tools/roku_visual_check.py
# Creates test-only ZIPs and screenshots in ignored artifacts/, never in dist/.
from pathlib import Path
import json, zipfile, pty, os, select, time, urllib.request, subprocess, sys
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts'/'roku-visual';OUT.mkdir(parents=True,exist_ok=True)
rows=[{'name':f'Player {i+1:02}', 'score':9000-(i//2)*500, 'color':'0xFFCC54FF', 'delta':1000, 'previousRank':11-i, 'avatar':''} for i in range(12)]
players=[dict(r,id=str(i),vote='agree' if i%2 else 'disagree',predict=50,points=1000,error=0) for i,r in enumerate(rows)]
scenarios=[{'view':'ScoreView','data':{'rows':rows,'round':3,'total':3,'isLast':True}},
{'view':'FinalView','data':{'mode':'party','rows':rows,'awards':[{'title':'Mind Reader','name':'Player 01','color':'0xFFCC54FF','detail':'3 exact guesses'}] * 6}},
{'view':'LiveRevealView','data':{'take':{'text':'Pineapple belongs on pizza.'},'round':1,'total':3,'results':{'agree':6,'disagree':6,'actualPct':50,'voters':12,'verdict':'SPLIT DECISION','avgPredict':50,'closest':['Player 01'],'closestError':0,'crowd':50,'perPlayer':players}}},
{'view':'SetupView','data':{'players':[{'name':'Christopher','colorIndex':0},{'name':'Alexandria','colorIndex':5}]}}]
xml='''<?xml version="1.0" encoding="utf-8"?><component name="ReleaseHarness" extends="Scene"><script type="text/brightscript" uri="pkg:/components/common/Utils.brs"/><script type="text/brightscript" uri="pkg:/components/ReleaseHarness.brs"/></component>'''
brs='''sub init()
 m.top.backgroundColor = "0x240C20FF"
 m.scenarios = ParseJson(ReadAsciiFile("pkg:/scenarios.json"))
 m.idx = -1
 nextView()
end sub
sub nextView()
 if m.view <> invalid then m.top.removeChild(m.view)
 m.idx = (m.idx + 1) mod m.scenarios.count()
 s = m.scenarios[m.idx]
 m.view = m.top.createChild(s.view)
 m.view.data = s.data
 m.view.setFocus(true)
end sub
function onKeyEvent(key as String, press as Boolean) as Boolean
 if press and key = "play"
  nextView()
  return true
 end if
 return false
end function
'''
main='''sub Main()
 screen = CreateObject("roSGScreen")
 port = CreateObject("roMessagePort")
 screen.setMessagePort(port)
 scene = screen.CreateScene("ReleaseHarness")
 screen.show()
 while true
  msg = wait(0, port)
  if type(msg) = "roSGScreenEvent"
   if msg.isScreenClosed() then return
  end if
 end while
end sub
'''
harness=OUT/'harness.zip'
with zipfile.ZipFile(ROOT/'dist'/'SpicyTakes.zip') as src,zipfile.ZipFile(harness,'w',zipfile.ZIP_DEFLATED) as dst:
 for n in src.namelist():
  if n!='source/main.brs':dst.writestr(n,src.read(n))
 dst.writestr('source/main.brs',main);dst.writestr('components/ReleaseHarness.xml',xml);dst.writestr('components/ReleaseHarness.brs',brs);dst.writestr('scenarios.json',json.dumps(scenarios))
snap='/tmp/roku-release-snap.png'
pid,fd=pty.fork()
if pid==0:
 os.execvp(os.environ.get("BRS_CLI", "brs-cli"),['brs-cli',str(harness),'-e','-s',snap,'-c','0'])
log=[]
def pump(seconds):
 end=time.monotonic()+seconds
 while time.monotonic()<end:
  r,_,_=select.select([fd],[],[],0.1)
  if r:
   try:log.append(os.read(fd,65536).decode('utf8','replace'))
   except OSError:return

def key(name):
 urllib.request.urlopen(urllib.request.Request('http://localhost:8060/keypress/'+name,method='POST'),timeout=3).read();pump(0.3)

def shot(name):
 os.write(fd,b'\x13');pump(1)
 if Path(snap).exists(): (OUT/(name+'.png')).write_bytes(Path(snap).read_bytes());Path(snap).unlink()
 else: print('MISSING '+name)
try:
 pump(6);shot('score-12-players')
 key('Play');pump(3);shot('tied-podium')
 key('Right');key('Select');pump(1);shot('full-standings')
 key('Back');key('Play');pump(3);shot('reveal-12-players')
 key('Play');pump(1);shot('player-setup')
finally:
 os.kill(pid,15);os.waitpid(pid,0);(OUT/'console.log').write_text(''.join(log));print(''.join(log)[-5000:]);print(OUT)
