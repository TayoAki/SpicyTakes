' ============================================================
' MainScene: navigation, game state, scoring, persistence
' ============================================================
sub init()
    m.top.backgroundURI = ""
    m.top.backgroundColor = UO_Theme().bg
    m.bg = m.top.createChild("Poster")
    m.bg.uri = "pkg:/images/bg.jpg"
    m.bg.width = 1920
    m.bg.height = 1080
    m.layer = m.top.createChild("Group")
    m.current = invalid
    m.currentName = ""
    m.mode = "party"
    m.game = invalid
    m.fade = invalid

    loadContent()
    m.reg = CreateObject("roRegistrySection", "SpicyTakes")
    m.settings = loadJson("settings", { rounds: 8, mindReader: true, crowdInParty: false })
    m.players = UO_NormalizePlayers(loadJson("players", []))
    m.seenTakes = loadJson("seenTakes", [])
    m.launchComplete = false
    m.bg.observeField("loadStatus", "onHomeReady")
    m.localVotes = loadJson("votes", {})
    m.selectedDecks = loadJson("decks", ["classic", "food"])
    m.config = ParseJson(ReadAsciiFile("pkg:/data/config.json"))
    if m.config = invalid then m.config = { apiBase: "" }
    m.live = invalid
    go("HomeView", { samples: pickSamples(8) })
end sub

' ---------- content + persistence ----------
sub loadContent()
    raw = ReadAsciiFile("pkg:/data/opinions.json")
    json = ParseJson(raw)
    m.decks = json.decks
    m.opinions = json.opinions
    m.deckById = {}
    for each d in m.decks
        d.takes = 0
        m.deckById[d.id] = d
    end for
    for each op in m.opinions
        m.deckById[op.deck].takes = m.deckById[op.deck].takes + 1
    end for
end sub

function loadJson(key as String, fallback as Object) as Object
    if m.reg.Exists(key)
        v = ParseJson(m.reg.Read(key))
        if v <> invalid then return v
    end if
    return fallback
end function

sub saveJson(key as String, value as Object)
    m.reg.Write(key, FormatJson(value))
    m.reg.Flush()
end sub

' Crowd estimate = editorial seed blended with votes cast on this device.
' The seed counts as SEED_WEIGHT virtual votes so early local votes don't swing it wildly.
function crowdPct(op as Object) as Integer
    SEED_WEIGHT = 50
    a = 0
    total = 0
    lv = m.localVotes[op.id]
    if lv <> invalid
        a = lv.a
        total = lv.a + lv.d
    end if
    return Int((op.crowd * SEED_WEIGHT + a * 100) / (SEED_WEIGHT + total) + 0.5)
end function

sub recordVote(op as Object, vote as String)
    lv = m.localVotes[op.id]
    if lv = invalid then lv = { a: 0, d: 0 }
    if vote = "agree" then lv.a = lv.a + 1 else lv.d = lv.d + 1
    m.localVotes[op.id] = lv
end sub

function pickSamples(n as Integer) as Object
    pool = []
    for each op in m.opinions
        pool.push(op)
    end for
    shuffle(pool)
    out = []
    for i = 0 to n - 1
        if i < pool.count() then out.push({ text: pool[i].text, crowd: crowdPct(pool[i]) })
    end for
    return out
end function

sub shuffle(arr as Object)
    for i = arr.count() - 1 to 1 step -1
        j = Rnd(i + 1) - 1
        tmp = arr[i]
        arr[i] = arr[j]
        arr[j] = tmp
    end for
end sub

' ---------- navigation ----------
sub go(name as String, data as Object)
    if m.current <> invalid
        m.current.unobserveField("action")
        m.layer.removeChild(m.current)
    end if
    view = CreateObject("roSGNode", name)
    view.id = "currentView"
    view.opacity = 0
    m.layer.appendChild(view)
    m.current = view
    m.currentName = name
    view.observeField("action", "onAction")
    view.data = data
    view.setFocus(true)
    ' Fresh animation per view: a reused interpolator stays bound to the first
    ' node it resolved, which left every view after Home stuck at opacity 0.
    if m.fade <> invalid then m.layer.removeChild(m.fade)
    m.fade = m.layer.createChild("Animation")
    m.fade.duration = 0.25
    fadeInterp = m.fade.createChild("FloatFieldInterpolator")
    fadeInterp.fieldToInterp = "currentView.opacity"
    fadeInterp.key = [0.0, 1.0]
    fadeInterp.keyValue = [0.0, 1.0]
    m.fade.control = "start"
    if name = "HomeView" and not m.launchComplete
        view.observeField("ready", "onHomeReady")
    end if
end sub

sub onHomeReady()
    if m.launchComplete then return
    if m.current = invalid then return
    if m.currentName <> "HomeView" then return
    if m.current.ready <> true or m.bg.loadStatus <> "ready" then return
    m.launchComplete = true
    m.top.signalBeacon("AppLaunchComplete")
end sub

sub goHome()
    stopLive()
    m.game = invalid
    go("HomeView", { samples: pickSamples(8) })
end sub

sub goDecks()
    decks = []
    for each d in m.decks
        decks.push(d)
    end for
    sub1 = "Solo: you vs. the crowd"
    if m.mode = "party" then sub1 = "Pass the remote: " + m.players.count().ToStr() + " players"
    if m.mode = "live" then sub1 = "Play with phones: players join on the next screen"
    go("DeckView", { mode: m.mode, modeLabel: sub1, decks: decks, selected: m.selectedDecks, rounds: m.settings.rounds })
end sub

sub onAction(evt as Object)
    a = evt.getData()
    if a = invalid then return
    name = m.currentName
    t = a.type
    if t = "live"
        liveAction(a.action)
        return
    end if
    if m.mode = "live" and name = "ScoreView"
        liveAction({ type: "next" })
        return
    end if
    if m.mode = "live" and name = "FinalView"
        if t = "again" then liveAction({ type: "again" })
        if t = "home" then goHome()
        return
    end if
    if name = "HomeView"
        if t = "phones"
            m.mode = "live"
            goDecks()
        else if t = "party"
            m.mode = "party"
            go("SetupView", { players: m.players })
        else if t = "solo"
            m.mode = "solo"
            goDecks()
        else if t = "howto"
            go("HowToView", {})
        else if t = "settings"
            go("SettingsView", { settings: m.settings })
        end if
    else if name = "SetupView"
        if t = "players"
            m.players = a.players
            saveJson("players", m.players)
        else if t = "next"
            goDecks()
        end if
    else if name = "DeckView"
        if t = "start"
            m.selectedDecks = a.decks
            saveJson("decks", m.selectedDecks)
            if m.mode = "live" then startLive() else startGame()
        end if
    else if name = "SettingsView"
        if t = "change"
            m.settings = a.settings
            saveJson("settings", m.settings)
        else if t = "reset"
            m.localVotes = {}
            saveJson("votes", m.localVotes)
        end if
    else if name = "HowToView"
        if t = "done" then goHome()
    else if name = "TakeView"
        if t = "ok"
            m.game.idx = 0
            showHandoff()
        end if
    else if name = "HandoffView"
        if t = "ok" then showVote()
    else if name = "VoteView"
        if t = "done" then onVoteDone(a)
    else if name = "RevealView"
        if t = "ok"
            if m.mode = "party" then showScores() else nextRound()
        end if
    else if name = "ScoreView"
        if t = "ok" then nextRound()
    else if name = "FinalView"
        if t = "exportRecap"
            if m.mode = "party" then exportRecap()
        else if t = "again"
            startGame()
        else if t = "home"
            goHome()
        end if
    end if
end sub

' ---------- game flow ----------
sub startGame()
    pool = []
    sel = {}
    for each id in m.selectedDecks
        sel[id] = true
    end for
    for each op in m.opinions
        if sel.DoesExist(op.deck) then pool.push(op)
    end for
    shuffle(pool)
    pool = UO_TakeQueue(pool, m.seenTakes)
    total = m.settings.rounds
    if total > pool.count() then total = pool.count()
    players = []
    if m.mode = "party"
        colors = UO_PlayerColors()
        for i = 0 to m.players.count() - 1
            players.push({ name: m.players[i].name, color: colors[m.players[i].colorIndex], score: 0, delta: 0, minority: 0, mind: 0, majority: 0 })
        end for
    end if
    m.game = { queue: pool, round: 0, total: total, players: players, idx: 0, votes: [], recapRounds: [], mindReader: UO_MindReaderEnabled(players.count(), m.settings.mindReader), soloUnpop: 0, soloCount: 0, op: invalid }
    startRound()
end sub

sub startRound()
    g = m.game
    g.op = g.queue[g.round]
    m.seenTakes = UO_RememberTake(m.seenTakes, g.op.id, m.opinions.count())
    saveJson("seenTakes", m.seenTakes)
    g.votes = []
    g.idx = 0
    deck = m.deckById[g.op.deck]
    if m.mode = "party"
        go("TakeView", { text: g.op.text, round: g.round + 1, total: g.total, deckName: deck.name, deckColor: deck.color })
    else
        go("VoteView", { mode: "solo", text: g.op.text, round: g.round + 1, total: g.total, deckName: deck.name, deckColor: deck.color })
    end if
end sub

sub showHandoff()
    g = m.game
    p = g.players[g.idx]
    go("HandoffView", { name: p.name, color: p.color, index: g.idx + 1, voters: g.players.count(), round: g.round + 1, total: g.total })
end sub

sub showVote()
    g = m.game
    p = g.players[g.idx]
    deck = m.deckById[g.op.deck]
    go("VoteView", { mode: "party", text: g.op.text, round: g.round + 1, total: g.total, name: p.name, color: p.color, playerCount: g.players.count(), mindReader: g.mindReader, deckName: deck.name, deckColor: deck.color })
end sub

sub onVoteDone(a as Object)
    UO_Cue("lock-in")
    g = m.game
    if m.mode = "solo"
        crowd = crowdPct(g.op)
        recordVote(g.op, a.vote)
        saveJson("votes", m.localVotes)
        unpop = (a.vote = "agree" and crowd < 50) or (a.vote = "disagree" and crowd > 50)
        g.soloCount = g.soloCount + 1
        if unpop then g.soloUnpop = g.soloUnpop + 1
        side = crowd
        if a.vote = "disagree" then side = 100 - crowd
        verdict = "POPULAR"
        sub1 = side.ToStr() + "% of the crowd is with you."
        if crowd = 50
            verdict = "DEAD EVEN"
            sub1 = "The crowd is split right down the middle."
        else if unpop
            verdict = "UNPOPULAR"
            sub1 = "Only " + side.ToStr() + "% of the crowd agrees with you."
        end if
        go("RevealView", { mode: "solo", text: g.op.text, vote: a.vote, crowd: crowd, verdict: verdict, sub: sub1, round: g.round + 1, total: g.total, isLast: (g.round + 1 >= g.total) })
        return
    end if
    g.votes.push({ vote: a.vote, guess: a.guess })
    g.idx = g.idx + 1
    if g.idx < g.players.count()
        showHandoff()
    else
        showReveal()
    end if
end sub

' Scoring:
'   +2 Unpopular take  - you voted with the smaller side (no bonus on ties / unanimous)
'   +1 Lone wolf       - you were the ONLY one on the smaller side (3+ players)
'   +1 Mind reader     - you guessed exactly how many players agreed (optional setting)
sub showReveal()
    g = m.game
    ' remember the order before scoring so the scoreboard can slide rows to their new rank
    previous = sortedPlayers()
    for i = 0 to previous.count() - 1
        previous[i].previousRank = i
    end for
    ' ballots for the Remotion recap export (pass-the-remote rules)
    record = { take: g.op.text, votes: [] }
    for i = 0 to g.votes.count() - 1
        record.votes.push({ id: "p" + i.ToStr(), choice: g.votes[i].vote, guess: g.votes[i].guess })
    end for
    g.recapRounds.push(record)
    n = g.players.count()
    agreeN = 0
    for each v in g.votes
        if v.vote = "agree" then agreeN = agreeN + 1
    end for
    disN = n - agreeN
    minority = ""
    if agreeN < disN and agreeN > 0 then minority = "agree"
    if disN < agreeN and disN > 0 then minority = "disagree"
    minSize = agreeN
    if minority = "disagree" then minSize = disN

    agreeList = []
    disList = []
    unpopNames = []
    loneName = ""
    mindNames = []
    for i = 0 to n - 1
        p = g.players[i]
        v = g.votes[i]
        p.delta = 0
        chip = { name: p.name, color: p.color }
        if v.vote = "agree" then agreeList.push(chip) else disList.push(chip)
        if minority <> "" and v.vote = minority
            p.delta = p.delta + 2
            p.minority = p.minority + 1
            unpopNames.push(p.name)
            if minSize = 1 and n >= 3
                p.delta = p.delta + 1
                loneName = p.name
            end if
        else if minority <> "" or agreeN = 0 or disN = 0
            p.majority = p.majority + 1
        end if
        if g.mindReader and v.guess = agreeN
            p.delta = p.delta + 1
            p.mind = p.mind + 1
            mindNames.push(p.name)
        end if
        p.score = p.score + p.delta
        recordVote(g.op, v.vote)
    end for
    saveJson("votes", m.localVotes)

    headline = ""
    sub1 = ""
    tone = "gold"
    if minority <> ""
        headline = "UNPOPULAR TAKE!"
        sub1 = UO_JoinNames(unpopNames) + " +2 for siding with the minority."
        if loneName <> "" then sub1 = loneName + " is a lone wolf: +3 total."
    else if agreeN = 0 or disN = 0
        headline = "HIVE MIND"
        word = "agreed"
        if agreeN = 0 then word = "disagreed"
        sub1 = "Everyone " + word + ". Nobody's unpopular this round."
        tone = "violet"
    else
        headline = "SPLIT DECISION"
        sub1 = "A perfect tie. No unpopular bonus this round."
        tone = "violet"
    end if
    if n = 2
        sub1 = "Two-player game: exact Mind Reader guesses score +1."
    end if
    mindLine = ""
    if mindNames.count() > 0 then mindLine = "Mind reader +1: " + UO_JoinNames(mindNames)
    crowd = -1
    if m.settings.crowdInParty then crowd = crowdPct(g.op)
    go("RevealView", { mode: "party", text: g.op.text, agree: agreeList, disagree: disList, minority: minority, headline: headline, sub: sub1, tone: tone, mindLine: mindLine, crowd: crowd, round: g.round + 1, total: g.total })
end sub

function sortedPlayers() as Object
    arr = []
    for each p in m.game.players
        arr.push(p)
    end for
    ' insertion sort, highest score first (stable for ties)
    for i = 1 to arr.count() - 1
        cur = arr[i]
        j = i - 1
        while j >= 0 and arr[j].score < cur.score
            arr[j + 1] = arr[j]
            j = j - 1
        end while
        arr[j + 1] = cur
    end for
    return arr
end function

' Developer export: press * on the pass-the-remote podium with the debug console attached (port 8085).
' Feed the SPICY_RECAP line to remotion/extract-recap.mjs. Live games export from the server instead.
sub exportRecap()
    g = m.game
    result = { demo: false, mode: "remote", players: [], rounds: g.recapRounds }
    for i = 0 to g.players.count() - 1
        result.players.push({ id: "p" + i.ToStr(), name: g.players[i].name })
    end for
    print "SPICY_RECAP " + FormatJson(result)
end sub

sub showScores()
    g = m.game
    rows = []
    for each p in sortedPlayers()
        rows.push({ name: p.name, color: p.color, score: p.score, delta: p.delta, previousRank: p.previousRank })
    end for
    go("ScoreView", { rows: rows, round: g.round + 1, total: g.total, isLast: (g.round + 1 >= g.total) })
end sub

sub nextRound()
    g = m.game
    g.round = g.round + 1
    if g.round >= g.total
        showFinal()
    else
        startRound()
    end if
end sub

function awardFor(field as String, title as String, unit as String) as Object
    best = invalid
    for each p in m.game.players
        if p[field] > 0 and (best = invalid or p[field] > best[field]) then best = p
    end for
    if best = invalid then return invalid
    return { title: title, name: best.name, color: best.color, detail: best[field].ToStr() + " " + unit }
end function

sub showFinal()
    g = m.game
    if m.mode = "solo"
        pct = 0
        if g.soloCount > 0 then pct = Int(g.soloUnpop * 100 / g.soloCount + 0.5)
        title = "Mainstream Machine"
        desc = "You and the crowd are basically the same person."
        if pct >= 80
            title = "Chaos Agent"
            desc = "You disagree with the crowd on principle. Respect."
        else if pct >= 60
            title = "Certified Contrarian"
            desc = "Most people would argue with you. You'd win."
        else if pct >= 40
            title = "Healthy Skeptic"
            desc = "Half normal, half hot takes. Perfectly balanced."
        else if pct >= 20
            title = "Pretty Normal, Honestly"
            desc = "A few spicy moments, but you mostly go with the flow."
        end if
        go("FinalView", { mode: "solo", pct: pct, unpop: g.soloUnpop, takeCount: g.soloCount, title: title, desc: desc })
        return
    end if
    rows = []
    for each p in sortedPlayers()
        rows.push({ name: p.name, color: p.color, score: p.score })
    end for
    awards = []
    aw = awardFor("minority", "Certified Contrarian", "unpopular takes")
    if aw <> invalid then awards.push(aw)
    aw = awardFor("mind", "Mind Reader", "exact guesses")
    if aw <> invalid then awards.push(aw)
    aw = awardFor("majority", "Mainstream Machine", "times with the majority")
    if aw <> invalid then awards.push(aw)
    go("FinalView", { mode: "party", rows: rows, awards: awards, headline: UO_WinnerHeadline(rows) })
end sub

' ---------- back key + quit dialog ----------
function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if key <> "back" then return false
    name = m.currentName
    if name = "HomeView"
        return false ' let the channel exit
    else if name = "SetupView" or name = "SettingsView" or name = "HowToView" or name = "FinalView"
        goHome()
    else if name = "DeckView"
        if m.mode = "party" then go("SetupView", { players: m.players }) else goHome()
    else if name = "LiveLobbyView"
        goHome()
    else
        showQuitDialog()
    end if
    return true
end function

sub showQuitDialog()
    dlg = CreateObject("roSGNode", "StandardMessageDialog")
    dlg.title = "Quit this game?"
    message = "Scores for this game will be lost."
    if m.mode = "solo" then message = "Your progress in this game will be lost."
    dlg.message = [message]
    dlg.buttons = ["Keep playing", "Quit to home"]
    dlg.observeField("buttonSelected", "onQuitButton")
    dlg.observeField("wasClosed", "onDialogClosed")
    m.top.dialog = dlg
end sub

sub onQuitButton(evt as Object)
    idx = evt.getData()
    dlg = evt.getRoSGNode()
    dlg.close = true
    if idx = 1 then goHome()
end sub

sub onDialogClosed(evt as Object)
    current = m.top.dialog
    if current <> invalid and not current.isSameNode(evt.getRoSGNode()) then return
    if m.current <> invalid then m.current.setFocus(true)
end sub

' ============================================================
' Live mode ("Play with Phones"): the Roku is the host screen,
' players join on their phones. Game state lives on the server.
' ============================================================
function avatarOf(p as Object) as String
    if p.avatar = invalid then return ""
    return p.avatar
end function

sub startLive()
    stopLive()
    m.liveOrder = invalid
    m.live = CreateObject("roSGNode", "LiveTask")
    m.live.apiBase = m.config.apiBase
    m.live.settings = { rounds: m.settings.rounds, timer: 30, decks: m.selectedDecks }
    m.live.observeField("roomState", "onLiveState")
    m.live.observeField("problem", "onLiveError")
    m.liveKey = ""
    m.live.control = "RUN"
    go("LiveLobbyView", { connecting: true })
end sub

sub stopLive()
    if m.live = invalid then return
    m.live.unobserveField("roomState")
    m.live.unobserveField("problem")
    m.live.command = { op: "stop", t: Rnd(1000000) }
    m.live = invalid
end sub

sub liveAction(action as Object)
    if m.live = invalid then return
    m.live.command = { op: "action", action: action, t: Rnd(1000000) }
end sub

sub onLiveError(evt as Object)
    e = evt.getData()
    if e = invalid or e.message = invalid then return
    dlg = CreateObject("roSGNode", "StandardMessageDialog")
    dlg.title = "Heads up"
    dlg.message = [e.message]
    dlg.buttons = ["OK"]
    dlg.observeField("buttonSelected", "onInfoButton")
    dlg.observeField("wasClosed", "onDialogClosed")
    m.top.dialog = dlg
end sub

sub onInfoButton(evt as Object)
    evt.getRoSGNode().close = true
end sub

sub onLiveState(evt as Object)
    s = evt.getData()
    if s = invalid then return
    phase = s.phase
    if phase = "closed"
        goHome()
        return
    end if
    if phase = "lobby"
        name = "LiveLobbyView"
        data = s
    else if phase = "write" or phase = "question"
        name = "LiveRoundView"
        data = s
    else if phase = "reveal"
        name = "LiveRevealView"
        data = s
    else if phase = "leaderboard"
        name = "ScoreView"
        rows = []
        prevOrder = m.liveOrder
        if prevOrder = invalid then prevOrder = []
        order = []
        for i = 0 to s.players.count() - 1
            p = s.players[i]
            prev = i
            for j = 0 to prevOrder.count() - 1
                if prevOrder[j] = p.id then prev = j
            end for
            rows.push({ name: p.name, color: UO_Hex(p.color), score: p.score, delta: p.lastPoints, previousRank: prev, avatar: avatarOf(p) })
            order.push(p.id)
        end for
        if s.phase = "leaderboard" and m.liveKey <> "leaderboard|" + s.round.ToStr() then m.liveOrder = order
        data = { rows: rows, round: s.round, total: s.total, isLast: (s.round >= s.total) }
    else if phase = "podium"
        name = "FinalView"
        rows = []
        for each p in s.players
            rows.push({ name: p.name, color: UO_Hex(p.color), score: p.score, avatar: avatarOf(p) })
        end for
        awards = []
        for each a in s.awards
            awards.push({ title: a.title, name: a.name, color: UO_Hex(a.color), detail: a.detail })
        end for
        headline = UO_WinnerHeadline(rows, true)
        data = { mode: "party", rows: rows, awards: awards, headline: headline }
    else
        return
    end if
    key = phase + "|" + s.round.ToStr()
    if key <> m.liveKey or m.currentName <> name
        m.liveKey = key
        go(name, data)
    else if name = "LiveLobbyView" or name = "LiveRoundView"
        ' live updates (players joining, votes coming in) without rebuilding the screen
        m.current.data = data
    end if
    if name = "FinalView" and s.recapVideo <> invalid then m.current.recap = s.recapVideo
end sub
