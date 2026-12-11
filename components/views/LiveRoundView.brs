' LIVE ROUND: the take on screen while phones vote (or the writing round), with timer and progress.
sub init()
    m.t = UO_Theme()
    m.built = false
    m.remaining = 0
    m.timer = m.top.createChild("Timer")
    m.timer.duration = 1
    m.timer.repeat = true
    m.timer.observeField("fire", "onTick")
end sub

sub build(d as Object)
    t = m.t
    if d.phase = "write"
        UO_Label(m.top, "WRITING ROUND", 28, t.primary, 150, 90, 0, 0, "left", "bold")
        UO_Label(m.top, "Write your hottest takes", 72, t.text, 150, 130, 1300, 0, "left", "display")
        UO_Para(m.top, "Write them on your phone. They go into the game anonymously, so nobody knows who wrote what.", 38, t.muted, 150, 260, 1300, 120, "left", "medium")
        UO_Icon(m.top, "pkg:/images/secret_ballot.png", 1470, 120, 260, 260, "0xFFFFFFFF")
        m.btn = UO_Button(m.top, "Start playing", 1270, 900, 500, 92, "primary")
    else
        m.roundLbl = UO_Label(m.top, "TAKE " + d.round.ToStr() + " OF " + d.total.ToStr(), 30, t.primary, 150, 70, 0, 0, "left", "bold")
        pillText = d.take.deckName
        if d.take.fromRoom then pillText = "Written in this room"
        UO_Panel(m.top, 1390, 60, 380, 56, UO_Hex(d.take.deckColor), "pkg:/images/rr16.9.png")
        pl = UO_Label(m.top, UCase(pillText), 22, t.ink, 1390, 60, 380, 56, "center", "bold")
        pl.vertAlign = "center"
        card = m.top.createChild("Group")
        card.id = "liveCard"
        card.translation = [150, 140]
        UO_Panel(card, 0, 0, 1620, 470, t.surface)
        UO_Icon(card, "pkg:/images/mic.png", 1460, 20, 136, 123, "0xFFFFFFFF")
        UO_Para(card, Chr(8220) + d.take.text + Chr(8221), 76, t.text, 110, 40, 1400, 390, "center", "bold")
        UO_Enter(m.top, "liveCard", 180, 140, 150, 0)
        m.btn = UO_Button(m.top, "End voting", 1370, 900, 400, 92, "primary")
    end if
    m.btn.isFocused = true
    ' timer dial
    UO_Icon(m.top, "pkg:/images/circle.png", 150, 650, 200, 200, t.primary)
    UO_Icon(m.top, "pkg:/images/circle.png", 166, 666, 168, 168, t.bg)
    m.secsLbl = UO_Label(m.top, "", 72, t.text, 150, 650, 200, 200, "center", "display")
    m.secsLbl.vertAlign = "center"
    m.progLbl = UO_Label(m.top, "", 44, t.text, 400, 660, 1300, 0, "left", "bold")
    m.chips = m.top.createChild("Group")
    m.built = true
end sub

sub onData()
    d = m.top.data
    if not m.built then build(d)
    ' timer from server clock
    if d.endsAt <> invalid and d.serverNow <> invalid
        m.remaining = Int((d.endsAt - d.serverNow) / 1000)
        if m.remaining < 0 then m.remaining = 0
        m.secsLbl.text = m.remaining.ToStr()
        m.timer.control = "start"
    end if
    n = d.players.count()
    if d.phase = "write"
        m.progLbl.text = d.writtenCount.ToStr() + " of " + d.writeTarget.ToStr() + " takes written"
    else
        m.progLbl.text = d.answeredCount.ToStr() + " of " + n.ToStr() + " locked in"
    end if
    m.top.removeChild(m.chips)
    m.chips = m.top.createChild("Group")
    for i = 0 to n - 1
        p = d.players[i]
        if i < 12
            done = (p.answered = true) or (p.written <> invalid and p.written > 0)
            c = UO_Chip(m.chips, p.name, UO_Hex(p.color), 400 + i * 110, 750, 80, false)
            if not done then c.opacity = 0.3
        end if
    end for
end sub

sub onTick()
    if m.remaining > 0 then m.remaining = m.remaining - 1
    m.secsLbl.text = m.remaining.ToStr()
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "live", action: { type: "next" } })
        return true
    end if
    return false
end function
