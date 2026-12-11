# Monte Carlo of the party scoring rules: how often rounds produce an unpopular bonus.
import json, random, os
ops=json.load(open(os.path.join(os.path.dirname(__file__),"../data/opinions.json")))["opinions"]
R=20000
for n in range(2,9):
    c={"unpop":0,"tie":0,"hive":0}; lone=0
    for _ in range(R):
        cr=random.choice(ops)["crowd"]/100
        a=sum(random.random()<cr for _ in range(n)); d=n-a
        if 0<a<d or 0<d<a:
            c["unpop"]+=1; lone+= (min(a,d)==1 and n>=3)
        elif a in (0,n): c["hive"]+=1
        else: c["tie"]+=1
    print(f"{n} players: no-bonus {100*(c['tie']+c['hive'])/R:.0f}%  tie {100*c['tie']/R:.0f}%  hive {100*c['hive']/R:.0f}%  lone-wolf {100*lone/max(c['unpop'],1):.0f}%")
