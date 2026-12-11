' SCOREBOARD: ranked rows with this round's points
sub init()
    m.t = UO_Theme()
    UO_Icon(m.top, "pkg:/images/trophy.png", 138, 72, 106, 106, "0xFFFFFFFF")
    UO_Label(m.top, "Scoreboard", 72, m.t.text, 260, 70, 0, 0, "left", "display")
    m.subLbl = UO_Label(m.top, "", 30, m.t.muted, 260, 168, 0, 0, "left", "medium")
    m.btn = UO_Button(m.top, "Next round", 1260, 80, 400, 92, "primary")
    m.btn.isFocused = true
end sub

sub onData()
    d = m.top.data
    m.subLbl.text = "After round " + d.round.ToStr() + " of " + d.total.ToStr()
    if d.isLast then m.btn.text = "Final results"
    rows = d.rows
    rowH = 84
    gap = 10
    for i = 0 to rows.count() - 1
        r = rows[i]
        g = m.top.createChild("Group")
        g.id = "row" + i.ToStr()
        y = 240 + i * (rowH + gap)
        g.translation = [260, y]
        bgc = m.t.surface
        if i = 0 and r.score > 0 then bgc = m.t.surface2
        UO_Panel(g, 0, 0, 1400, rowH, bgc, "pkg:/images/rr16.9.png")
        if i = 0 and r.score > 0 then UO_Panel(g, 0, 0, 1400, rowH, m.t.gold, "pkg:/images/ring_sel.9.png")
        rank = UO_Label(g, (i + 1).ToStr(), 40, m.t.muted, 30, 0, 60, rowH, "center", "display")
        rank.vertAlign = "center"
        av = ""
        if r.avatar <> invalid then av = r.avatar
        UO_Chip(g, r.name, r.color, 120, 12, 60, false, av)
        nm = UO_Label(g, r.name, 38, m.t.text, 210, 0, 700, rowH, "left", "bold")
        nm.vertAlign = "center"
        if r.delta > 0
            UO_Panel(g, 960, 18, 160, 48, m.t.gold, "pkg:/images/rr16.9.png")
            dl = UO_Label(g, "+" + UO_Num(r.delta), 28, m.t.ink, 960, 18, 160, 48, "center", "bold")
            dl.vertAlign = "center"
        end if
        sc = UO_Label(g, UO_Num(r.score), 48, m.t.text, 1140, 0, 220, rowH, "right", "display")
        sc.vertAlign = "center"
        if r.previousRank <> invalid
            startY = 240 + r.previousRank * (rowH + gap)
            UO_Motion(m.top, g.id, "translation", [0, 0.15, 0.85, 1], [[260, startY], [260, startY], [260, y], [260, y]], 0.72)
        else
            UO_Enter(m.top, g.id, y + 30, y, 260, i * 0.06)
        end if
    end for
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "ok" })
        return true
    end if
    return false
end function
