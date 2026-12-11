# Renders 1920x1080 mockups of each Roku screen with the same coordinates, fonts
# and colors used in components/views/*.brs. Output: docs/mockups/*.jpg
import os, asyncio, html
from playwright.async_api import async_playwright
ROOT=os.path.abspath(os.path.dirname(__file__)+"/..")
T=dict(bg="#140B22",surface="#22163A",surface2="#2E1F4C",primary="#FF5A36",agree="#2ED3A6",disagree="#FF3D7F",gold="#FFD23F",violet="#8B6CFF",text="#FFFFFF",muted="#B9AED6",dim="#6F6390",ink="#140B22")
PC=["#FF5A36","#2ED3A6","#FFD23F","#8B6CFF","#FF3D7F","#3DB2FF","#A6E22E","#FF9F1C"]
FONT={"display":"Archivo","bold":"PopB","medium":"PopM"}
def L(t,size,color,x,y,w=None,h=None,align="left",kind="bold",valign="top",wrap=False,extra=""):
    st=f"left:{x}px;top:{y}px;font-size:{size}px;color:{color};font-family:{FONT[kind]};text-align:{align};"
    if w: st+=f"width:{w}px;"
    if h: st+=f"height:{h}px;"
    st+="white-space:normal;" if wrap else "white-space:pre;"
    if valign=="center" and h: st+=f"display:flex;align-items:center;justify-content:{ {'left':'flex-start','center':'center','right':'flex-end'}[align]};"
    return f'<div class="a" style="{st}{extra}">{html.escape(t)}</div>'
def P(x,y,w,h,c,r=32,extra=""): return f'<div class="a" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;background:{c};border-radius:{r}px;{extra}"></div>'
def R(x,y,w,h,c,r=40,s=6): return f'<div class="a" style="left:{x}px;top:{y}px;width:{w-2*s}px;height:{h-2*s}px;border:{s}px solid {c};border-radius:{r}px"></div>'
def C(x,y,s,c): return P(x,y,s,s,c,s/2)
def CHIP(name,color,x,y,s,show=True):
    o=C(x,y,s,color)+L(name[0].upper(),int(s*.46),T["ink"],x,y,s,s,"center","display","center")
    if show: o+=L(name,max(24,min(40,int(s*.24))),T["text"],x-80,y+s+10,s+160,None,"center")
    return o
def B(t,x,y,w,h,style="ghost",focus=False,fs=None,enabled=True,opacity=1):
    bg,fg=T["surface2"],T["text"]
    if style=="primary": bg=T["primary"]
    elif style=="agree": bg,fg=T["agree"],T["ink"]
    elif style=="disagree": bg=T["disagree"]
    elif style=="gold": bg,fg=T["gold"],T["ink"]
    elif focus: bg,fg=T["text"],T["ink"]
    fs=fs or int(h*.34); sc=1.05 if focus else 1
    op=opacity if enabled else .35
    o=f'<div class="a" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;transform:scale({sc});opacity:{op}">'
    if focus: o+=R(-12,-12,w+24,h+24,T["text"],48)
    o+=P(0,0,w,h,bg,40)+L(t,fs,fg,0,0,w,h,"center","bold","center")+'</div>'
    return o
def CHEV(d,x,y,s,op=1):
    return f'<img class="a" src="file://{ROOT}/images/chev_{d}.png" style="left:{x}px;top:{y}px;width:{s}px;height:{s}px;opacity:{op}">'
def page(body):
    f=lambda n:"file://"+ROOT+"/fonts/"+n
    return f'''<html><head><style>
@font-face{{font-family:Archivo;src:url({f("ArchivoBlack-Regular.ttf")})}}
@font-face{{font-family:PopB;src:url({f("Poppins-Bold.ttf")})}}
@font-face{{font-family:PopM;src:url({f("Poppins-Medium.ttf")})}}
body{{margin:0;width:1920px;height:1080px;position:relative;overflow:hidden;background:url(file://{ROOT}/images/bg.jpg)}}
.a{{position:absolute;line-height:1.25;box-sizing:content-box}}
</style></head><body>{body}</body></html>'''
Q=lambda s:"“"+s+"”"
S={}
# HOME
h=L("SPICY",132,T["primary"],150,120,kind="display")+L("TAKES",132,T["text"],150,268,kind="display")
h+=L("The party game where the unpopular opinion wins.",34,T["muted"],150,420,620,90,kind="medium",wrap=True)
for i,t in enumerate(["Party Game","Solo: You vs. the Crowd","How to Play","Settings"]):
    h+=B(t,150,545+i*110,600,92,"primary" if i==0 else "ghost",i==0,32)
h+=P(870,150,900,700,T["surface"])+P(920,200,270,52,T["primary"],16)+L("TODAY'S HOT TAKE",24,T["text"],920,200,270,52,"center","bold","center")
h+=L(Q("Pineapple belongs on pizza."),62,T["text"],920,290,800,330,"left","bold","center",True)
h+=L("CROWD ESTIMATE",24,T["muted"],920,660)+P(920,710,800,28,T["disagree"],0)+P(920,710,416,28,T["agree"],0)
h+=L("52% agree",30,T["agree"],920,756,400)+L("48% disagree",30,T["disagree"],1320,756,400,None,"right")
h+=L("UP / DOWN to move    OK to select",26,T["dim"],150,1000,kind="medium")
S["01-home"]=h
# SETUP
names=["Sam","Priya","Jo","Marcus","Ana"]
h=L("Who's playing?",72,T["text"],220,90,kind="display")+L("2 to 8 players. One remote, passed around the room.",30,T["muted"],220,190,kind="medium")
for i in range(6):
    x=220+(i%4)*380; y=290+(i//4)*300; foc=(i==5)
    if foc: h+=R(x-12,y-12,364,284,T["text"])
    if i<5: h+=P(x,y,340,260,T["surface"])+CHIP(names[i],PC[i],x+110,y+36,120)
    else:
        bg=T["text"] if foc else T["surface2"]; fg=T["ink"] if foc else T["muted"]
        h+=P(x,y,340,260,bg)+L("+",110,fg,x,y+20,340,None,"center","display")+L("Add player",34,fg,x,y+170,340,None,"center")
h+=B("Next: Pick decks",220,920,520,92,"primary")
S["02-player-setup"]=h
# KEYBOARD overlay (illustrative: Roku StandardKeyboardDialog)
k=h+'<div class="a" style="left:0;top:0;width:1920px;height:1080px;background:rgba(10,5,20,.7)"></div>'
k+=P(460,140,1000,800,"#ECECF1",12)+L("Add a player",44,"#1a1a1a",520,180)+L("Up to 12 characters.",28,"#555",520,245,kind="medium")
k+=P(520,300,880,80,"#fff",6,"border:2px solid #999")+L("Lena|",40,"#111",545,312)
keys="abcdefghijklmnopqrstuvwxyz"
for i,c in enumerate(keys):
    x=520+(i%9)*98; y=410+(i//9)*90
    k+=P(x,y,86,78,"#2b2b2b" if c=="a" else "#d9d9e0",6)+L(c,36,"#fff" if c=="a" else "#222",x,y,86,78,"center","bold","center")
k+=B("Save",520,700,420,84,"ghost",True,30)+B("Cancel",980,700,420,84,"ghost",False,30)
k+=L("(System StandardKeyboardDialog — styled by Roku OS)",24,"#777",520,850,kind="medium")
S["02b-add-player-keyboard"]=k
# DECKS
decks=[("Everyday Takes","Socks, mornings, small talk. The classics.",T["primary"],True),("Food Fights","Pizza crimes and breakfast heresy.",T["gold"],True),("Pop Culture & Tech","Screens, sequels and spoilers.",T["violet"],False),("Life & Work","Meetings, money and adulting.",T["agree"],False),("Extra Spicy","Bolder takes for brave rooms.",T["disagree"],False)]
h=L("Pick your decks",72,T["text"],150,90,kind="display")+L("Party: 5 players  ·  pick one or more",30,T["muted"],150,190,kind="medium")
for i,(n,d,c,sel) in enumerate(decks):
    x=150+i*330; y=300
    if i==2: h+=R(x-14,y-14,328,488,T["text"])
    h+=P(x,y,300,460,T["surface"])
    if sel: h+=R(x,y,300,460,c,32)
    h+=P(x+32,y+36,140,44,c,16)+L("16 TAKES",20,T["ink"],x+32,y+36,140,44,"center","bold","center")
    h+=C(x+212,y+28,60,c if sel else T["surface2"])
    if sel: h+=L("✓",40,T["ink"],x+212,y+28,60,60,"center","bold","center")
    h+=L(n,40,T["text"],x+32,y+120,240,150,wrap=True)+L(d,26,T["muted"],x+32,y+290,240,140,kind="medium",wrap=True)
h+=B("Start  (8 takes)",150,900,560,92,"primary")+L("OK to select or deselect a deck.",28,T["dim"],760,900,1000,92,"left","medium","center")
S["03-deck-picker"]=h
# HOW TO
h=L("How to play",72,T["text"],170,90,kind="display")
for i,(n,t,b,c) in enumerate([("1","Read the take","A hot take appears on the TV. Someone reads it out loud, dramatically.",T["primary"]),("2","Vote in secret","Pass the remote. Each player picks Agree or Disagree while everyone else looks away.",T["violet"]),("3","Be the minority","The reveal shows who stood where. The smaller side wins the points.",T["agree"])]):
    x=170+i*540
    h+=P(x,230,500,440,T["surface"])+C(x+48,278,110,c)+L(n,60,T["ink"],x+48,278,110,110,"center","display","center")
    h+=L(t,42,T["text"],x+48,420,420)+L(b,30,T["muted"],x+48,486,410,170,kind="medium",wrap=True)
h+=P(170,710,1580,150,T["surface2"])+L("SCORING",26,T["gold"],220,740)+L("+2  Unpopular take    +1  Lone wolf (only one on the small side)    +1  Mind reader (exact guess)",32,T["text"],220,788,1500)
h+=B("Got it",170,920,360,92,"primary",True)
S["04-how-to-play"]=h
# SETTINGS
h=L("Settings",72,T["text"],260,110,kind="display")+L("LEFT / RIGHT to change    BACK to save and return",28,T["muted"],260,210,kind="medium")
rows=[("Takes per game","How many opinions you'll argue about.","8"),("Mind Reader bonus","After voting, guess how many players agree. Exact guess = +1.","On"),("Show crowd estimate in party mode","Reveal how the wider crowd voted after each round.","Off"),("Reset crowd history","Forget votes cast on this TV. Seed estimates stay.","Press OK")]
for i,(a,b,v) in enumerate(rows):
    y=300+i*170
    if i==0: h+=R(248,y-12,1424,164,T["text"])
    h+=P(260,y,1400,140,T["surface"])+L(a,38,T["text"],308,y+26)+L(b,26,T["muted"],308,y+80,kind="medium")
    if i<3: h+=CHEV("left",1290,y+46,48,.7)+CHEV("right",1582,y+46,48,.7)
    h+=L(v,38,T["gold"],1340,y,240,140,"center","bold","center")
S["05-settings"]=h
# TAKE
h=L("ROUND 3 OF 8",30,T["muted"],150,80)+P(1470,70,300,56,T["gold"],16)+L("FOOD FIGHTS",24,T["ink"],1470,70,300,56,"center","bold","center")
h+=P(210,180,1500,560,T["surface"])+L("THE TAKE",28,T["primary"],210,236,1500,None,"center")
h+=L(Q("Cereal is a soup."),80,T["text"],300,290,1320,400,"center","bold","center",True)
h+=L("Read it out loud. Then pass the remote for secret votes.",34,T["muted"],0,790,1920,None,"center","medium")+B("Start secret vote",660,880,600,96,"primary",True)
S["06-the-take"]=h
# HANDOFF
h=L("ROUND 3 OF 8  ·  VOTE 2 OF 5",30,T["muted"],150,80)
for i in range(5): h+=C(1770-5*44+i*44,84,28,[T["agree"],PC[1],T["surface2"],T["surface2"],T["surface2"]][i])
h+=CHIP("Priya",PC[1],830,170,260,False)+L("Pass the remote to",44,T["muted"],0,470,1920,None,"center","medium")
h+=L("Priya",130,PC[1],0,530,1920,None,"center","display")+L("Everyone else: eyes off the screen.",34,T["muted"],0,730,1920,None,"center","medium")
h+=B("I'm Priya, show my vote",610,880,700,96,"primary",True)
S["07-handoff"]=h
# VOTE
def vote(choice):
    h=CHIP("Priya",PC[1],150,56,72,False)+L("PRIYA'S SECRET VOTE",34,PC[1],246,56,900,72,"left","bold","center")+L("ROUND 3 OF 8",30,T["muted"],1270,80,500,None,"right")
    h+=P(210,170,1500,400,T["surface"])+L(Q("Cereal is a soup."),64,T["text"],300,200,1320,340,"center","bold","center",True)
    h+=B("DISAGREE",340,650,580,170,"disagree" if choice=="d" else "ghost",choice=="d",52,opacity=.5 if choice=="a" else 1)
    h+=B("AGREE",1000,650,580,170,"agree" if choice=="a" else "ghost",choice=="a",52,opacity=.5 if choice=="d" else 1)
    h+=L("LEFT  Disagree        RIGHT  Agree        OK  Lock it in",30,T["dim"],0,900,1920,None,"center","medium")
    return h
S["08a-vote-empty"]=vote(None); S["08b-vote-agree"]=vote("a")
g=vote(None).split('<div class="a" style="left:340px')[0]
g+=L("How many of the 5 players agree? (count yourself)",40,T["text"],0,620,1920,None,"center")+P(810,690,300,180,T["surface2"])
g+=L("2",120,T["gold"],810,690,300,180,"center","display","center")+CHEV("left",700,748,64)+CHEV("right",1156,748,64)
g+=L("LEFT / RIGHT to change     OK to lock in     BACK to change your vote",28,T["dim"],0,920,1920,None,"center","medium")
S["08c-mind-reader-guess"]=g
# REVEAL PARTY
h=L("ROUND 3 OF 8",30,T["muted"],150,70)+L("THE VERDICT",30,T["primary"],1270,70,500,None,"right")+L(Q("Cereal is a soup."),40,T["text"],150,120,1620,120,"left","bold","center",True)
h+=L("DISAGREE  4",44,T["disagree"],150,270,800,kind="display")+L("1  AGREE",44,T["agree"],970,270,800,None,"right","display")
h+=P(150,340,1620,72,T["disagree"],0)+P(150+1296,340,324,72,T["agree"],0)
for i,(n,c) in enumerate([("Sam",PC[0]),("Jo",PC[2]),("Marcus",PC[3]),("Ana",PC[4])]): h+=CHIP(n,c,150+i*200+40,450,96)
h+=CHIP("Priya",PC[1],970+40,450,96)
h+=P(150,770,1180,200,T["gold"])+L("UNPOPULAR TAKE!",56,T["ink"],200,798,kind="display")+L("Priya is a lone wolf: +3 total.   Mind reader +1: Jo",28,T["ink"],200,882,1100,70,wrap=True)
h+=B("See scores",1390,822,380,96,"primary",True)
S["09-reveal-party"]=h
# SCORES
h=L("Scoreboard",72,T["text"],260,70,kind="display")+L("After round 3 of 8",30,T["muted"],260,168,kind="medium")+B("Next round",1260,80,400,92,"primary",True)
sc=[("Priya",PC[1],7,3),("Jo",PC[2],5,1),("Sam",PC[0],4,0),("Ana",PC[4],2,0),("Marcus",PC[3],2,0)]
for i,(n,c,s,d) in enumerate(sc):
    y=240+i*94
    h+=P(260,y,1400,84,T["surface2"] if i==0 else T["surface"],16)
    if i==0: h+=R(260,y,1400,84,T["gold"],16)
    h+=L(str(i+1),40,T["muted"],290,y,60,84,"center","display","center")+CHIP(n,c,380,y+12,60,False)+L(n,38,T["text"],470,y,700,84,"left","bold","center")
    if d: h+=P(1260,y+18,120,48,T["gold"],16)+L(f"+{d}",30,T["ink"],1260,y+18,120,48,"center","bold","center")
    h+=L(str(s),48,T["text"],1410,y,210,84,"right","display","center")
S["10-scoreboard"]=h
# FINAL PARTY
import random; random.seed(4)
conf="".join(f'<div class="a" style="left:{random.randint(40,1860)}px;top:{random.randint(20,400)}px;width:14px;height:28px;background:{random.choice([T["primary"],T["agree"],T["gold"],T["violet"],T["disagree"]])};opacity:.75;transform:rotate({random.randint(0,180)}deg)"></div>' for _ in range(41))
h=conf+L("GAME OVER",30,T["primary"],0,60,1920,None,"center")+L("Priya is the most unpopular!",64,T["text"],0,104,1920,None,"center","display")
for rank,x,hh,(n,c,s) in [(2,570,180,("Jo",PC[2],11)),(1,840,250,("Priya",PC[1],15)),(3,1110,130,("Sam",PC[0],9))]:
    top=650-hh; col=T["gold"] if rank==1 else T["surface2"]; fg=T["ink"] if rank==1 else T["text"]
    h+=P(x,top,250,hh,col,16)+L(str(rank),64,fg,x,top+16,250,None,"center","display")+L(f"{s} pts",30,fg,x,top+104,250,None,"center")+CHIP(n,c,x+65,top-180,120)
for i,(t,n,c,d) in enumerate([("CERTIFIED CONTRARIAN","Priya",PC[1],"5 unpopular takes"),("MIND READER","Jo",PC[2],"3 exact guesses"),("MAINSTREAM MACHINE","Marcus",PC[3],"7 times with the majority")]):
    x=960-(3*520-20)/2+i*520
    h+=P(x,680,500,220,T["surface"])+L(t,24,T["gold"],x+36,710)+CHIP(n,c,x+36,762,72,False)+L(n,36,T["text"],x+126,760)+L(d,26,T["muted"],x+126,810,kind="medium")
h+=B("Play again",610,940,340,92,"primary",True)+B("Home",970,940,340,92)
S["11-final-party"]=h
# SOLO
v=L("ROUND 4 OF 8",30,T["muted"],1270,80,500,None,"right")+P(150,66,360,56,T["primary"],16)+L("SOLO  ·  YOU VS. THE CROWD",22,T["ink"],150,66,360,56,"center","bold","center")
v+=P(210,170,1500,400,T["surface"])+L(Q("Being early is just as rude as being late."),64,T["text"],300,200,1320,340,"center","bold","center",True)
v+=B("DISAGREE",340,650,580,170,"ghost",False,52,opacity=.5)+B("AGREE",1000,650,580,170,"agree",True,52)+L("LEFT  Disagree        RIGHT  Agree        OK  Lock it in",30,T["dim"],0,900,1920,None,"center","medium")
S["12a-solo-vote"]=v
h=L("ROUND 4 OF 8",30,T["muted"],150,70)+L("THE VERDICT",30,T["primary"],1270,70,500,None,"right")+L(Q("Being early is just as rude as being late."),40,T["text"],150,120,1620,120,"left","bold","center",True)
h+=L("You said",32,T["muted"],150,280,kind="medium")+L("AGREE",44,T["agree"],300,270,kind="display")
h+=L("DISAGREE  76%",36,T["disagree"],150,360,800,kind="display")+L("24%  AGREE",36,T["agree"],970,360,800,None,"right","display")
h+=P(150,420,1231,72,T["disagree"],0)+P(1381,420,389,72,T["agree"],0)+L("CROWD ESTIMATE",24,T["dim"],150,506)
h+=L("UNPOPULAR",150,T["disagree"],0,600,1920,None,"center","display")+L("Only 24% of the crowd agrees with you.",38,T["text"],0,790,1920,None,"center","medium")
h+=B("Next take",710,900,500,96,"primary",True)
S["12b-solo-reveal"]=h
h=conf+L("YOUR UNPOPULARITY SCORE",30,T["primary"],0,110,1920,None,"center")+L("63%",220,T["text"],0,160,1920,None,"center","display")
h+=L("5 of your 8 takes went against the crowd.",34,T["muted"],0,470,1920,None,"center","medium")+P(560,560,800,300,T["surface"])
h+=L("YOU ARE A",26,T["gold"],560,600,800,None,"center")+L("Certified Contrarian",60,T["text"],560,650,800,None,"center","display")
h+=L("Most people would argue with you. You'd win.",30,T["muted"],620,760,680,80,"center","medium",wrap=True)
h+=B("Play again",610,940,340,92,"primary",True)+B("Home",970,940,340,92)
S["12c-solo-final"]=h
# QUIT DIALOG
q=S["08a-vote-empty"]+'<div class="a" style="left:0;top:0;width:1920px;height:1080px;background:rgba(10,5,20,.7)"></div>'
q+=P(560,330,800,420,"#ECECF1",12)+L("Quit this game?",44,"#1a1a1a",620,370)+L("Scores for this game will be lost.",30,"#444",620,440,kind="medium")
q+=B("Keep playing",620,530,680,80,"ghost",True,30)+B("Quit to home",620,630,680,80,"ghost",False,30)
S["13-quit-dialog"]=q
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={"width":1920,"height":1080})
        for k,v in S.items():
            f=f"/tmp/mock_{k}.html"; open(f,"w").write(page(v))
            await pg.goto("file://"+f); await pg.wait_for_timeout(150)
            await pg.screenshot(path=f"{ROOT}/docs/mockups/{k}.jpg", type="jpeg", quality=86)
        await b.close()
asyncio.run(main()); print(len(S))
