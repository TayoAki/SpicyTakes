# Optional simulator regression: install brs-node 2.7.3 separately, then run with
# BRS_CLI=/absolute/path/to/brs-cli python3 tools/roku_game_smoke.py
# Creates test-only ZIPs and screenshots in ignored artifacts/, never in dist/.
from pathlib import Path
import zipfile,pty,os,select,time,urllib.request
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'artifacts'/'roku-smoke';OUT.mkdir(parents=True,exist_ok=True)
package=OUT/'legacy-save-test.zip'
with zipfile.ZipFile(ROOT/'dist'/'SpicyTakes.zip') as src,zipfile.ZipFile(package,'w',zipfile.ZIP_DEFLATED) as dst:
 for n in src.namelist():
  data=src.read(n)
  if n=='source/main.brs':
   s=data.decode().replace('    screen = CreateObject', '''    reg = CreateObject("roRegistrySection", "SpicyTakes")
    reg.Write("players", FormatJson(["Sam", "Jo"]))
    reg.Write("settings", FormatJson({ rounds: 5, mindReader: false, crowdInParty: false }))
    reg.Flush()
    screen = CreateObject''');data=s.encode()
  dst.writestr(n,data)
snap='/tmp/roku-smoke-snap.png';pid,fd=pty.fork()
if pid==0:os.execvp(os.environ.get("BRS_CLI", "brs-cli"),['brs-cli',str(package),'-e','-s',snap,'-c','0'])
log=[]
def pump(s):
 end=time.monotonic()+s
 while time.monotonic()<end:
  r,_,_=select.select([fd],[],[],.1)
  if r:
   try:log.append(os.read(fd,65536).decode('utf8','replace'))
   except OSError:return

def keys(*names):
 for name in names:
  urllib.request.urlopen(urllib.request.Request('http://localhost:8060/keypress/'+name,method='POST'),timeout=3).read();pump(.28)

def shot(name):
 os.write(fd,b'\x13');pump(.8)
 if Path(snap).exists():(OUT/(name+'.png')).write_bytes(Path(snap).read_bytes());Path(snap).unlink()
 else:raise RuntimeError('Missing '+name)
 print(name,flush=True)
try:
 pump(4);shot('home')
 keys('Down','Select');pump(.6);shot('migrated-roster')
 keys('Down','Select','Down','Select');pump(.5)
 for i in range(5):
  keys('Select','Select','Left','Select');pump(.3)
  if i==0:shot('two-player-mind-reader-required')
  keys('Select','Select','Right','Select','Select');pump(1.6)
  keys('Select');pump(.6)
  if i==4:shot('two-player-scoreboard')
  keys('Select');pump(.6)
 shot('two-player-tied-final')
 keys('Right','Select');pump(.3);shot('two-player-standings')
 keys('Back','Right','Select');pump(.5)
 keys('Down','Down','Select','Down','Select');pump(.5)
 for i in range(5):
  keys('Right','Select');pump(1.6)
  keys('Select');pump(.5)
 shot('solo-final')
finally:
 os.kill(pid,15);os.waitpid(pid,0);text=''.join(log);(OUT/'console.log').write_text(text);print(text[-5000:]);print(OUT)
