' SETTINGS: option rows changed with LEFT/RIGHT; saved on every change
sub init()
    t = UO_Theme()
    m.t = t
    UO_Label(m.top, "Settings", 72, t.text, 260, 110, 0, 0, "left", "display")
    UO_Label(m.top, "LEFT / RIGHT to change    BACK to save and return", 28, t.muted, 260, 210, 0, 0, "left", "medium")
    m.rows = []
    m.idx = 0
    m.roundOpts = [5, 8, 10, 15, 20]
    m.resetDone = false
end sub

sub onData()
    m.s = m.top.data.settings
    defs = [
        { key: "rounds", title: "Takes per game", help: "How many opinions you'll argue about." }
        { key: "mindReader", title: "Mind Reader bonus", help: "Exact count guess = +1. Always on for two players." }
        { key: "crowdInParty", title: "Show crowd estimate in party mode", help: "Reveal estimates blended from seed values and votes on this TV." }
        { key: "reset", title: "Reset crowd history", help: "Forget votes cast on this TV. Seed estimates stay." }
    ]
    for i = 0 to defs.count() - 1
        d = defs[i]
        g = m.top.createChild("Group")
        g.translation = [260, 300 + i * 170]
        ring = UO_Panel(g, -12, -12, 1424, 164, m.t.text, "pkg:/images/ring_card.9.png")
        panel = UO_Panel(g, 0, 0, 1400, 140, m.t.surface)
        UO_Label(g, d.title, 38, m.t.text, 48, 26, 900, 0, "left", "bold")
        UO_Label(g, d.help, 26, m.t.muted, 48, 80, 900, 0, "left", "medium")
        left = UO_Icon(g, "pkg:/images/chev_left.png", 1030, 46, 48, 48, m.t.muted)
        val = UO_Label(g, "", 38, m.t.gold, 1080, 0, 240, 140, "center", "bold")
        val.vertAlign = "center"
        right = UO_Icon(g, "pkg:/images/chev_right.png", 1322, 46, 48, 48, m.t.muted)
        m.rows.push({ key: d.key, ring: ring, val: val, left: left, right: right })
    end for
    render()
end sub

sub render()
    for i = 0 to m.rows.count() - 1
        r = m.rows[i]
        r.ring.visible = (i = m.idx)
        isReset = (r.key = "reset")
        r.left.visible = not isReset
        r.right.visible = not isReset
        if r.key = "rounds"
            r.val.text = m.s.rounds.ToStr()
        else if isReset
            r.val.text = "Press OK"
            if m.resetDone then r.val.text = "Done"
        else
            if m.s[r.key] then r.val.text = "On" else r.val.text = "Off"
        end if
    end for
end sub

sub change(dir as Integer)
    key = m.rows[m.idx].key
    if key = "rounds"
        optPos = 0
        for i = 0 to m.roundOpts.count() - 1
            if m.roundOpts[i] = m.s.rounds then optPos = i
        end for
        optPos = optPos + dir
        if optPos < 0 then optPos = 0
        if optPos > m.roundOpts.count() - 1 then optPos = m.roundOpts.count() - 1
        m.s.rounds = m.roundOpts[optPos]
    else if key <> "reset"
        m.s[key] = not m.s[key]
    else
        return
    end if
    render()
    UO_Emit(m.top, { type: "change", settings: m.s })
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if key = "up" and m.idx > 0
        m.idx = m.idx - 1
    else if key = "down" and m.idx < m.rows.count() - 1
        m.idx = m.idx + 1
    else if key = "left"
        change(-1)
    else if key = "right"
        change(1)
    else if key = "OK"
        if m.rows[m.idx].key = "reset"
            m.resetDone = true
            UO_Emit(m.top, { type: "reset" })
        else
            change(1)
        end if
    else
        return false
    end if
    render()
    return true
end function
