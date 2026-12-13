' FINAL RESULTS: party = podium + awards; solo = unpopularity score + title
sub init()
    m.t = UO_Theme()
    m.idx = 0
    m.buttons = []
    m.showingStandings = false
end sub

sub onData()
    d = m.top.data
    confetti()
    UO_Cue("fanfare")
    m.resultLayer = m.top.createChild("Group")
    if d.mode = "solo"
        buildSolo(d)
        m.buttons.push(UO_Button(m.top, "Play again", 610, 940, 340, 80, "primary"))
        m.buttons.push(UO_Button(m.top, "Home", 970, 940, 340, 80, "ghost"))
    else
        buildParty(d)
        m.buttons.push(UO_Button(m.top, "Play again", 330, 940, 340, 80, "primary"))
        m.buttons.push(UO_Button(m.top, "Full standings", 710, 940, 500, 80, "ghost"))
        m.buttons.push(UO_Button(m.top, "Home", 1250, 940, 340, 80, "ghost"))
    end if
    updateFocus()
end sub

' Live mode: a QR code that opens the animated recap on players' phones.
sub onRecap()
    v = m.top.recap
    if v = invalid or v.status = invalid then return
    if m.recapStatus = v.status then return
    m.recapStatus = v.status
    if m.recapBox <> invalid then m.top.removeChild(m.recapBox)
    m.recapBox = invalid
    g = m.top.createChild("Group")
    g.id = "recapBox"
    g.translation = [1560, 220]
    m.recapBox = g
    g.visible = not m.showingStandings
    UO_Panel(g, 0, 0, 320, 380, m.t.surface, "pkg:/images/rr16.9.png")
    qr = g.createChild("Poster")
    qr.uri = v.qrUrl
    qr.width = 240
    qr.height = 240
    qr.translation = [40, 28]
    UO_Label(g, "Scan to replay", 26, m.t.text, 0, 284, 320, 0, "center", "bold")
    UO_Label(g, "the game", 26, m.t.gold, 0, 320, 320, 0, "center", "bold")
    g.scaleRotateCenter = [160, 190]
    UO_Motion(m.top, "recapBox", "scale", [0, 0.55, 0.8, 1], [[0.45, 0.45], [1.17, 1.17], [0.96, 0.96], [1, 1]], 0.4, 1.2)
end sub

sub confetti()
    colors = [m.t.primary, m.t.agree, m.t.gold, m.t.violet, m.t.disagree]
    for i = 0 to 40
        ' falls behind the content (created first), so it never covers names or scores
        x = Rnd(1820) + 40
        y = -Rnd(360)
        r = UO_Rect(m.top, x, y, 14, 28, colors[i mod 5])
        r.id = "confetti" + i.ToStr()
        UO_Motion(m.top, r.id, "translation", [0, 0.36, 0.7, 1], [[x, y], [x + 36, 280], [x - 20, 680], [x + 44, 1120]], 2.5 + Rnd(100) / 100.0, (i mod 6) * 0.08)
        r.rotation = Rnd(314) / 100.0
        r.opacity = 0.75
    end for
end sub

sub buildParty(d as Object)
    rows = UO_RankedRows(d.rows)
    UO_Label(m.resultLayer, "GAME OVER", 30, m.t.primary, 0, 60, 1920, 0, "center", "bold")
    headline = UO_WinnerHeadline(rows)
    if d.headline <> invalid then headline = d.headline
    UO_Label(m.resultLayer, headline, 52, m.t.text, 150, 104, 1620, 100, "center", "display")
    ' podium order: 2nd, 1st, 3rd
    slots = [{ rank: 2, x: 570, h: 180 }, { rank: 1, x: 840, h: 250 }, { rank: 3, x: 1110, h: 130 }]
    baseY = 650
    for each s in slots
        if s.rank <= rows.count()
            r = rows[s.rank - 1]
            height = 130
            if r.rank = 1 then height = 250
            if r.rank = 2 then height = 180
            g = m.resultLayer.createChild("Group")
            g.id = "pod" + s.rank.ToStr()
            colColor = m.t.surface2
            if r.rank = 1 then colColor = m.t.gold
            UO_Panel(g, 0, 0, 250, height, colColor, "pkg:/images/rr16.9.png")
            if r.rank = 1 then UO_Icon(g, "pkg:/images/trophy.png", 80, 152, 90, 90, "0xFFFFFFFF")
            fg = m.t.text
            if r.rank = 1 then fg = m.t.ink
            rankSize = 64
            rankY = 16
            scoreY = 104
            if height = 130
                rankSize = 48
                rankY = 8
                scoreY = 74
            end if
            UO_Label(g, r.rank.ToStr(), rankSize, fg, 0, rankY, 250, 76, "center", "display")
            UO_Label(g, UO_Num(r.score) + " pts", 26, fg, 0, scoreY, 250, 40, "center", "bold")
            av = ""
            if r.avatar <> invalid then av = r.avatar
            UO_Chip(m.resultLayer, r.name, r.color, s.x + 65, baseY - height - 180, 120, true, av)
            UO_Enter(m.resultLayer, g.id, baseY, baseY - height, s.x, (3 - s.rank) * 0.15)
        end if
    end for
    ' awards
    awards = d.awards
    cw = 500
    columns = awards.count()
    if columns > 3 then columns = 3
    x0 = 960 - (columns * (cw + 20) - 20) / 2
    for i = 0 to awards.count() - 1
        a = awards[i]
        x = x0 + (i mod 3) * (cw + 20)
        y = 680 + Int(i / 3) * 116
        UO_Panel(m.resultLayer, x, y, cw, 106, m.t.surface)
        UO_Label(m.resultLayer, UCase(a.title), 19, m.t.gold, x + 126, y + 8, cw - 150, 0, "left", "bold")
        UO_Icon(m.resultLayer, UO_AwardArt(a.title), x + 24, y + 15, 72, 72, "0xFFFFFFFF")
        UO_Label(m.resultLayer, a.name, 26, m.t.text, x + 126, y + 36, cw - 150, 0, "left", "bold")
        dl = UO_Label(m.resultLayer, a.detail, 20, m.t.muted, x + 126, y + 70, cw - 150, 32, "left", "medium")
        dl.wrap = true
    end for
end sub

sub buildSolo(d as Object)
    UO_Label(m.resultLayer, "YOUR UNPOPULARITY SCORE", 30, m.t.primary, 0, 110, 1920, 0, "center", "bold")
    big = m.resultLayer.createChild("Group")
    big.id = "bigPct"
    UO_Label(big, d.pct.ToStr() + "%", 220, m.t.text, 0, 0, 1920, 0, "center", "display")
    UO_Enter(m.resultLayer, "bigPct", 200, 160, 0, 0)
    UO_Label(m.resultLayer, d.unpop.ToStr() + " of your " + d.takeCount.ToStr() + " takes went against the crowd.", 34, m.t.muted, 0, 470, 1920, 0, "center", "medium")
    UO_Panel(m.resultLayer, 560, 560, 800, 300, m.t.surface)
    UO_Icon(m.resultLayer, "pkg:/images/trophy.png", 1298, 511, 128, 128, "0xFFFFFFFF")
    UO_Label(m.resultLayer, "YOU ARE A", 26, m.t.gold, 560, 600, 800, 0, "center", "bold")
    UO_Label(m.resultLayer, d.title, 60, m.t.text, 560, 650, 800, 0, "center", "display")
    desc = UO_Label(m.resultLayer, d.desc, 30, m.t.muted, 620, 745, 680, 110, "center", "medium")
    desc.wrap = true
end sub

sub updateFocus()
    for i = 0 to m.buttons.count() - 1
        m.buttons[i].isFocused = (i = m.idx)
    end for
end sub

sub toggleStandings()
    m.showingStandings = not m.showingStandings
    if m.standingsLayer = invalid
        m.standingsLayer = m.top.createChild("Group")
        UO_Label(m.standingsLayer, "Full standings", 64, m.t.text, 180, 90, 1560, 100, "left", "display")
        rows = UO_RankedRows(m.top.data.rows)
        for i = 0 to rows.count() - 1
            r = rows[i]
            x = 180 + Int(i / 6) * 800
            y = 250 + (i mod 6) * 100
            UO_Panel(m.standingsLayer, x, y, 760, 80, m.t.surface)
            UO_Label(m.standingsLayer, r.rank.ToStr(), 32, m.t.gold, x + 20, y, 60, 80, "center")
            UO_Label(m.standingsLayer, r.name, 30, m.t.text, x + 100, y, 440, 80)
            UO_Label(m.standingsLayer, UO_Num(r.score), 32, m.t.gold, x + 550, y, 180, 80, "right")
        end for
    end if
    m.resultLayer.visible = not m.showingStandings
    m.standingsLayer.visible = m.showingStandings
    if m.recapBox <> invalid then m.recapBox.visible = not m.showingStandings
    if m.showingStandings
        m.buttons[1].text = "Back to results"
        speech = "Full standings. "
        for each row in UO_RankedRows(m.top.data.rows)
            speech = speech + row.rank.ToStr() + ". " + row.name + ", " + UO_Num(row.score) + " points. "
        end for
        UO_Speak(speech)
    else
        m.buttons[1].text = "Full standings"
    end if
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if key = "back" and m.showingStandings
        toggleStandings()
        return true
    end if
    if key = "left"
        if m.idx > 0 then m.idx = m.idx - 1
    else if key = "right"
        if m.idx < m.buttons.count() - 1 then m.idx = m.idx + 1
    else if key = "OK"
        if m.idx = 0
            UO_Emit(m.top, { type: "again" })
        else if m.buttons.count() = 3 and m.idx = 1
            toggleStandings()
        else
            UO_Emit(m.top, { type: "home" })
        end if
    else
        return false
    end if
    updateFocus()
    return true
end function
