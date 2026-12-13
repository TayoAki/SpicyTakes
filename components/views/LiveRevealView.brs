' LIVE REVEAL: how the room split, the room's average guess (gold line), the verdict and everyone's points.
sub init()
    m.t = UO_Theme()
end sub

sub onData()
    d = m.top.data
    r = d.results
    t = m.t
    UO_Label(m.top, "TAKE " + d.round.ToStr() + " OF " + d.total.ToStr() + "  ·  THE VERDICT", 28, t.primary, 150, 60, 0, 0, "left", "bold")
    UO_Para(m.top, Chr(8220) + d.take.text + Chr(8221), 42, t.text, 150, 100, 1620, 110, "left", "bold")
    UO_Label(m.top, "DISAGREE  " + r.disagree.ToStr(), 46, t.disagree, 150, 225, 800, 0, "left", "display")
    UO_Label(m.top, r.agree.ToStr() + "  AGREE  ·  " + r.actualPct.ToStr() + "%", 46, t.agree, 970, 225, 800, 0, "right", "display")
    W = 1620
    y = 300
    UO_Rect(m.top, 150, y, W, 80, t.surface2)
    agreePct = 0
    if r.voters > 0 then agreePct = r.agree * 100 / r.voters
    disW = W * (100 - agreePct) / 100
    agW = W - disW
    if r.voters = 0
        disW = 0
        agW = 0
    end if
    dis = UO_Rect(m.top, 150, y, 0, 80, t.disagree)
    dis.id = "disBar"
    ag = UO_Rect(m.top, 150 + W, y, 0, 80, t.agree)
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
    if r.avgPredict <> invalid
        ' the room's average guess, measured from the right like the agree bar
        UO_Rect(m.top, 150 + W - W * r.avgPredict / 100 - 4, y - 16, 8, 112, t.gold)
    end if

    if r.voters = 0
        UO_Label(m.top, "NO VOTES", 96, t.muted, 150, 430, 900, 0, "left", "display")
        UO_Icon(m.top, "pkg:/images/motion/deflated.png", 760, 410, 180, 180, "0xFFFFFFFF")
    else
        showStamp(r)
    end if
    finishReveal(d, r)
end sub

sub showStamp(r as Object)
    t = m.t
    ' verdict stamp lands as the drumroll ends
    stamp = UO_Icon(m.top, "pkg:/images/motion/" + UO_StampFor(r.verdict) + ".png", 150, 425, 543, 149, "0xFFFFFFFF")
    stamp.id = "verdictPrint"
    stamp.scaleRotateCenter = [271, 74]
    stamp.scale = [1.7, 1.7]
    stamp.opacity = 0
    m.stampAnim = UO_Motion(m.top, "verdictPrint", "scale", [0, 0.55, 0.78, 1], [[1.7, 1.7], [0.9, 0.9], [1.05, 1.05], [1, 1]], 0.34, 1.1)
    fade = m.top.createChild("Animation")
    fade.duration = 0.1
    fade.delay = 1.1
    fi = fade.createChild("FloatFieldInterpolator")
    fi.fieldToInterp = "verdictPrint.opacity"
    fi.key = [0.0, 1.0]
    fi.keyValue = [0.0, 1.0]
    fade.control = "start"
    pose = "shocked"
    if r.verdict = "HIVE MIND" then pose = "shrug"
    if r.verdict = "SPLIT DECISION" then pose = "thinking"
    UO_Icon(m.top, "pkg:/images/motion/" + pose + ".png", 760, 410, 180, 180, "0xFFFFFFFF")
    UO_Cue("drumroll")
    m.hitTimer = m.top.createChild("Timer")
    m.hitTimer.duration = 1.26
    m.hitTimer.observeField("fire", "stampSound")
    m.hitTimer.control = "start"
end sub

sub finishReveal(d as Object, r as Object)
    t = m.t
    UO_Panel(m.top, 1150, 420, 620, 230, t.surface)
    lines = []
    if r.avgPredict <> invalid then lines.push("Room guessed " + r.avgPredict.ToStr() + "% (gold line)")
    if r.closest.count() > 0
        extra = " · " + r.closestError.ToStr() + " off"
        if r.closestError = 0 then extra = " · perfect!"
        lines.push("Best read: " + UO_JoinNames(r.closest) + extra)
    end if
    if r.crowd <> invalid then lines.push("Everyone who's played: " + r.crowd.ToStr() + "% agree")
    if r.author <> invalid then lines.push(r.author)
    for i = 0 to lines.count() - 1
        UO_Label(m.top, lines[i], 28, t.muted, 1190, 450 + i * 48, 560, 0, "left", "medium")
    end for

    ' per-player rows, best score first
    rows = r.perPlayer
    sorted = []
    for each p in rows
        sorted.push(p)
    end for
    for i = 1 to sorted.count() - 1
        cur = sorted[i]
        j = i - 1
        while j >= 0 and sorted[j].points < cur.points
            sorted[j + 1] = sorted[j]
            j = j - 1
        end while
        sorted[j + 1] = cur
    end for
    for i = 0 to sorted.count() - 1
        if i < 12
            p = sorted[i]
            ry = 670 + (i mod 6) * 38
            rx = 150 + Int(i / 6) * 840
            av = ""
            if p.avatar <> invalid then av = p.avatar
            UO_Chip(m.top, p.name, UO_Hex(p.color), rx, ry, 32, false, av)
            UO_Label(m.top, p.name, 22, t.text, rx + 44, ry, 220, 0, "left", "bold")
            vt = "no answer"
            vc = t.dim
            if p.vote = "agree"
                vt = "AGREE"
                vc = t.agree
            else if p.vote = "disagree"
                vt = "DISAGREE"
                vc = t.disagree
            end if
            UO_Label(m.top, vt, 20, vc, rx + 280, ry, 140, 0, "left", "bold")
            if p.vote <> invalid then UO_Label(m.top, "guess " + p.predict.ToStr() + "%", 20, t.muted, rx + 430, ry, 150, 0, "left", "medium")
            if p.points > 0 then UO_Label(m.top, "+" + UO_Num(p.points), 22, t.gold, rx + 600, ry, 180, 0, "right", "display")
        end if
    end for
    label = "Leaderboard"
    if d.round >= d.total then label = "Final results"
    b = UO_Button(m.top, label, 1370, 900, 400, 92, "primary")
    b.isFocused = true
end sub

sub stampSound()
    UO_Cue("stamp-hit")
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "live", action: { type: "next" } })
        return true
    end if
    return false
end function
