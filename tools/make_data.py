import json
decks = [
 {"id":"classic","name":"Everyday Takes","desc":"Socks, mornings, small talk.","color":"0xFF5A36FF"},
 {"id":"food","name":"Food Fights","desc":"Pizza crimes and breakfast heresy.","color":"0xFFD23FFF"},
 {"id":"pop","name":"Pop Culture & Tech","desc":"Screens, sequels and spoilers.","color":"0x8B6CFFFF"},
 {"id":"life","name":"Life & Work","desc":"Meetings, money and adulting.","color":"0x2ED3A6FF"},
 {"id":"spicy","name":"Extra Spicy","desc":"Bolder takes for brave rooms.","color":"0xFF3D7FFF"},
]
raw = {
"classic":[("Socks with sandals is a perfectly valid look.",22),("Mornings are better than nights.",41),("Cats are better pets than dogs.",38),("It's fine to recline your seat on a plane.",47),("Texting is better than calling. Always.",72),("Board games are more fun than video games.",44),("Summer is the most overrated season.",33),("Making your bed every day is a waste of time.",36),("Beach vacations are boring.",28),("It's okay to leave a party without saying goodbye.",63),("Rain is the best weather.",39),("Being early is just as rude as being late.",24),("Birthdays stop mattering after 25.",31),("Cold showers beat hot showers.",14),("Bowling is the best group outing.",42),("Flip-flops are not real shoes.",45)],
"food":[("Pineapple belongs on pizza.",52),("Cereal is a soup.",18),("Ketchup on eggs is elite.",35),("Brunch is just an expensive breakfast.",58),("A hot dog is a sandwich.",27),("Coffee tastes bad and people just pretend.",23),("Well-done is the best way to eat a steak.",15),("Cilantro ruins every dish it touches.",37),("Leftover pizza is better cold.",54),("Breakfast for dinner beats dinner for dinner.",66),("Raisins in cookies are a betrayal.",61),("Candy corn is actually delicious.",34),("Sushi is overrated.",30),("Milk goes in the bowl before the cereal.",12),("Tipping should be replaced with higher menu prices.",57),("Fruit doesn't count as dessert.",49)],
"pop":[("The movie is often better than the book.",46),("Reality TV is better than scripted TV.",26),("Superhero movies have run their course.",55),("Spoilers don't actually ruin anything.",29),("Vinyl sounds no better than streaming.",48),("Award shows should be cancelled.",51),("Rewatching a show beats starting a new one.",62),("Phones were better with physical keyboards.",33),("Musicals are the best movie genre.",25),("Smart homes are more annoying than helpful.",44),("Group chats need a daily message limit.",38),("Most sequels are better than the original.",16),("Playing games on easy mode is the right way to play.",40),("Dark mode is overrated.",21),("Laugh tracks made sitcoms funnier.",13),("Movie theaters should allow talking.",11)],
"life":[("Working from home is less productive than the office.",36),("Meetings should never run longer than 15 minutes.",74),("A four-day work week would never work.",27),("Gym memberships are a waste of money.",41),("Renting is smarter than buying a home.",45),("Saying 'per my last email' is totally fine.",43),("You don't need a college degree to be successful.",71),("Weddings should be small or skipped entirely.",53),("Inbox zero is a myth.",64),("Morning routines are mostly hype.",48),("A daily nap is the sign of a great life.",69),("Small talk is actually important.",52),("Splitting the bill evenly is always fair.",37),("Retiring early sounds boring.",32),("Paper planners beat any app.",42),("Voicemail should be retired forever.",77)],
"spicy":[("Most people's pets are not as cute as they think.",39),("All baby photos look basically the same.",47),("Couples shouldn't have to share a bed.",19),("Destination weddings are selfish.",46),("It's okay to regift a gift.",68),("Kids' menus should be banned.",20),("Ghosting is kinder than an awkward goodbye.",26),("Throwing away a book is fine.",34),("Golf isn't a real sport.",49),("Cruises are just floating malls.",51),("Sharing a streaming password is fair game.",63),("Parents should stop posting their kids online.",58),("Matching couple outfits are cute.",22),("Talking to your plants is weird.",35),("Reading the last page of a book first is fine.",18),("Gift cards are a lazy present.",44)],
}
# Second batch: topics researched from r/unpopularopinion's top posts, written fresh (tools/reddit_takes.py).
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from reddit_takes import NEW
for d, items in NEW.items(): raw[d] = raw[d] + items
ops=[]
for d,items in raw.items():
    for i,(t,c) in enumerate(items):
        ops.append({"id":f"{d}-{i+1:02d}","deck":d,"text":t,"crowd":c})
json.dump({"version":1,"note":"crowd = editorial seed estimate of % who agree; blended with on-device votes at runtime","decks":decks,"opinions":ops},open("data/opinions.json","w"),indent=1)
print(len(ops))
