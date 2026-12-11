' LIVE ROUND: the take on screen while phones vote (or the writing round), with timer and progress.
sub init()
    m.t = UO_Theme()
    m.built = false
    m.remaining = 0
    m.lastAnswered = 0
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
        UO_Icon(m.top, "pkg:/images/motion/shushing.png", 1470, 110, 280, 280, "0xFFFFFFFF")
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
        UO_Icon(card, "pkg:/images/motion/thinking.png", 1450, 10, 160, 160, "0xFFFFFFFF")
        UO_Para(card, Chr(8220) + d.take.text + Chr(8221), 76, t.text, 110, 40, 1400, 390, "center", "bold")
        UO_Enter(m.top, "liveCard", 180, 140, 150, 0)
        m.btn = UO_Button(m.top, "End voting", 1370, 900, 400, 92, "primary")
    end if
    m.btn.isFocused = true
    ' countdown dial artwork from the motion kit: the ring shows the last ten seconds and pulses on 5..1
    m.face = m.top.createChild("Group")
    m.face.id = "dialFace"
    m.face.translation = [140, 640]
    m.face.scaleRotateCenter = [110, 110]
    UO_Icon(m.face, "pkg:/images/circle.png", 14, 14, 192, 192, t.bg)
    m.ring = UO_Icon(m.face, "pkg:/images/motion/dial-10.png", 0, 0, 220, 220, "0xFFFFFFFF")
    m.secsLbl = UO_Label(m.face, "", 72, t.text, 0, 0, 220, 220, "center", "display")
    m.secsLbl.vertAlign = "center"
    m.pulse = UO_Motion(m.top, "dialFace", "scale", [0, 0.32, 1], [[1, 1], [1.11, 1.11], [1, 1]], 0.65)
    m.pulse.control = "stop"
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
        showDial()
        m.timer.control = "start"
    end if
    n = d.players.count()
    if d.phase = "write"
        m.progLbl.text = d.writtenCount.ToStr() + " of " + d.writeTarget.ToStr() + " takes written"
        if d.writtenCount > m.lastAnswered then UO_Cue("lock-in")
        m.lastAnswered = d.writtenCount
    else
        m.progLbl.text = d.answeredCount.ToStr() + " of " + n.ToStr() + " locked in"
        if d.answeredCount > m.lastAnswered then UO_Cue("lock-in")
        m.lastAnswered = d.answeredCount
    end if
    m.top.removeChild(m.chips)
    m.chips = m.top.createChild("Group")
    for i = 0 to n - 1
        p = d.players[i]
        if i < 12
            done = (p.answered = true) or (p.written <> invalid and p.written > 0)
            av = ""
            if p.avatar <> invalid then av = p.avatar
            c = UO_Chip(m.chips, p.name, UO_Hex(p.color), 400 + i * 110, 750, 80, false, av)
            if not done then c.opacity = 0.3
        end if
    end for
end sub

sub onTick()
    if m.remaining > 0 then m.remaining = m.remaining - 1
    showDial()
    if m.remaining <= 5 and m.remaining > 0 then m.pulse.control = "start"
end sub

sub showDial()
    m.secsLbl.text = m.remaining.ToStr()
    ring = m.remaining
    if ring > 10 then ring = 10
    m.ring.uri = "pkg:/images/motion/dial-" + ring.ToStr() + ".png"
    if m.remaining <= 5 then m.secsLbl.color = m.t.gold else m.secsLbl.color = m.t.text
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "live", action: { type: "next" } })
        return true
    end if
    return false
end function
