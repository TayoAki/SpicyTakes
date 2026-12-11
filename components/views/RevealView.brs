' REVEAL: party = split bar + who voted where + verdict banner
'         solo  = crowd estimate bar + POPULAR / UNPOPULAR verdict
sub init()
    m.t = UO_Theme()
    m.roundLbl = UO_Label(m.top, "", 30, m.t.muted, 150, 70, 0, 0, "left", "bold")
    UO_Label(m.top, "THE VERDICT", 30, m.t.primary, 1270, 70, 500, 0, "right", "bold")
    m.take = UO_Para(m.top, "", 40, m.t.text, 150, 120, 1620, 120, "left", "bold")
end sub

sub onData()
    d = m.top.data
    m.roundLbl.text = "ROUND " + d.round.ToStr() + " OF " + d.total.ToStr()
    m.take.text = Chr(8220) + d.text + Chr(8221)
    if d.mode = "solo" then buildSolo(d) else buildParty(d)
end sub

' Animated split bar. Left (disagree) grows from the left, right (agree) from the right.
sub buildBar(y as Float, agreePct as Float)
    W = 1620
    UO_Rect(m.top, 150, y, W, 72, m.t.surface2)
    disW = W * (100 - agreePct) / 100
    agW = W - disW
    dis = UO_Rect(m.top, 150, y, 0, 72, m.t.disagree)
    dis.id = "disBar"
    ag = UO_Rect(m.top, 150 + W, y, 0, 72, m.t.agree)
    ag.id = "agBar"
    anim = m.top.createChild("Animation")
    anim.duration = 1.0
    anim.delay = 0.3
    anim.easeFunction = "outCubic"
    a1 = anim.createChild("FloatFieldInterpolator")
    a1.fieldToInterp = "disBar.width"
    a1.key = [0.0, 1.0]
    a1.keyValue = [0.0, disW]
    a2 = anim.createChild("FloatFieldInterpolator")
    a2.fieldToInterp = "agBar.width"
    a2.key = [0.0, 1.0]
    a2.keyValue = [0.0, agW]
    a3 = anim.createChild("Vector2DFieldInterpolator")
    a3.fieldToInterp = "agBar.translation"
    a3.key = [0.0, 1.0]
    a3.keyValue = [[150 + W, y], [150 + W - agW, y]]
    anim.control = "start"
end sub

sub buildParty(d as Object)
    n = d.agree.count() + d.disagree.count()
    agreePct = 0
    if n > 0 then agreePct = d.agree.count() * 100 / n
    UO_Label(m.top, "DISAGREE  " + d.disagree.count().ToStr(), 44, m.t.disagree, 150, 270, 800, 0, "left", "display")
    UO_Label(m.top, d.agree.count().ToStr() + "  AGREE", 44, m.t.agree, 970, 270, 800, 0, "right", "display")
    buildBar(340, agreePct)
    ' voters under each side (up to 4 per row)
    placeChips(d.disagree, 150, 450, d.minority = "disagree")
    placeChips(d.agree, 970, 450, d.minority = "agree")

    ' verdict banner
    bannerColor = m.t.gold
    if d.tone = "violet" then bannerColor = m.t.violet
    banner = m.top.createChild("Group")
    banner.id = "banner"
    banner.translation = [150, 770]
    UO_Panel(banner, 0, 0, 1180, 200, bannerColor)
    stampName = "unpopular"
    if d.headline = "HIVE MIND" then stampName = "hive-mind"
    if d.headline = "SPLIT DECISION" then stampName = "split-decision"
    if d.minority <> "" and n >= 3 and (d.agree.count() = 1 or d.disagree.count() = 1) then stampName = "lone-wolf"
    stamp = UO_Icon(banner, "pkg:/images/motion/" + stampName + ".png", 42, 7, 362, 99, "0xFFFFFFFF")
    stamp.id = "verdictPrint"
    stamp.scaleRotateCenter = [181, 49]
    UO_Motion(banner, "verdictPrint", "scale", [0, 0.55, 0.78, 1], [[1.7, 1.7], [0.9, 0.9], [1.05, 1.05], [1, 1]], 0.34, 1.1)
    UO_Cue("drumroll")
    m.hitTimer = m.top.createChild("Timer")
    m.hitTimer.duration = 1.26
    m.hitTimer.observeField("fire", "stampSound")
    m.hitTimer.control = "start"
    sub1 = d.sub
    if d.mindLine <> "" then sub1 = sub1 + "   " + d.mindLine
    s = UO_Label(banner, sub1, 28, m.t.ink, 50, 112, 1100, 70, "left", "bold")
    s.wrap = true
    UO_Enter(m.top, "banner", 820, 770, 150, 1.1)
    if d.crowd >= 0
        UO_Label(m.top, "Crowd estimate: " + d.crowd.ToStr() + "% agree", 26, m.t.muted, 150, 1000, 0, 0, "left", "medium")
    end if
    b = UO_Button(m.top, "See scores", 1390, 822, 380, 96, "primary")
    b.isFocused = true
end sub

sub stampSound()
    UO_Cue("stamp-hit")
end sub

sub placeChips(list as Object, x0 as Float, y0 as Float, highlight as Boolean)
    for i = 0 to list.count() - 1
        c = list[i]
        x = x0 + (i mod 4) * 200 + 40
        y = y0 + Int(i / 4) * 160
        if i < 8
            chip = UO_Chip(m.top, c.name, c.color, x, y, 96, true)
            if not highlight and list.count() > 0 then chip.opacity = 0.85
        end if
    end for
end sub

sub buildSolo(d as Object)
    youColor = m.t.agree
    youWord = "AGREE"
    if d.vote = "disagree"
        youColor = m.t.disagree
        youWord = "DISAGREE"
    end if
    UO_Label(m.top, "You said", 32, m.t.muted, 150, 280, 0, 0, "left", "medium")
    UO_Label(m.top, youWord, 44, youColor, 300, 270, 0, 0, "left", "display")
    UO_Label(m.top, "DISAGREE  " + (100 - d.crowd).ToStr() + "%", 36, m.t.disagree, 150, 360, 800, 0, "left", "display")
    UO_Label(m.top, d.crowd.ToStr() + "%  AGREE", 36, m.t.agree, 970, 360, 800, 0, "right", "display")
    buildBar(420, d.crowd)
    UO_Label(m.top, "CROWD ESTIMATE", 24, m.t.dim, 150, 506, 0, 0, "left", "bold")

    verdictColor = m.t.agree
    if d.verdict = "UNPOPULAR" then verdictColor = m.t.disagree
    if d.verdict = "DEAD EVEN" then verdictColor = m.t.violet
    v = m.top.createChild("Group")
    v.id = "verdict"
    v.translation = [0, 600]
    UO_Label(v, d.verdict, 150, verdictColor, 0, 0, 1920, 0, "center", "display")
    UO_Label(v, d.sub, 38, m.t.text, 0, 190, 1920, 0, "center", "medium")
    UO_Enter(m.top, "verdict", 650, 600, 0, 0.9)
    label = "Next take"
    if d.isLast then label = "See my results"
    b = UO_Button(m.top, label, 710, 900, 500, 96, "primary")
    b.isFocused = true
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "ok" })
        return true
    end if
    return false
end function
