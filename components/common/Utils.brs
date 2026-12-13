' Shared design tokens and node helpers. Included by every component.
' Layout is authored for 1920x1080 (FHD). Keep text inside the title-safe
' area: x 96..1824, y 54..1026.

function UO_Theme() as Object
    return {
        bg: "0x240C20FF"
        surface: "0x391D36FF"
        surface2: "0x53304EFF"
        primary: "0xFF7948FF"
        agree: "0x82E0A9FF"
        disagree: "0xFF6690FF"
        gold: "0xFFCC54FF"
        violet: "0xBB95FFFF"
        text: "0xFFF1D6FF"
        muted: "0xE8CAD7FF"
        dim: "0xC9AAC2FF"
        ink: "0x250E23FF"
    }
end function

function UO_PlayerColors() as Object
    return ["0xFF5A36FF", "0x2ED3A6FF", "0xFFD23FFF", "0x8B6CFFFF", "0xFF3D7FFF", "0x3DB2FFFF", "0xA6E22EFF", "0xFF9F1CFF"]
end function

' kind: "display" (Archivo Black), "bold" (Poppins Bold), "medium" (Poppins Medium)
function UO_Font(size as Integer, kind = "bold" as String) as Object
    f = CreateObject("roSGNode", "Font")
    if kind = "display"
        f.uri = "pkg:/fonts/ArchivoBlack-Regular.ttf"
    else if kind = "medium"
        f.uri = "pkg:/fonts/Poppins-Medium.ttf"
    else
        f.uri = "pkg:/fonts/Poppins-Bold.ttf"
    end if
    f.size = size
    return f
end function

function UO_Label(parent as Object, text as String, size as Integer, color as String, x as Float, y as Float, w = 0 as Float, h = 0 as Float, align = "left" as String, kind = "bold" as String) as Object
    lbl = parent.createChild("Label")
    lbl.font = UO_Font(size, kind)
    lbl.color = color
    lbl.translation = [x, y]
    if w > 0 then lbl.width = w
    if h > 0 then lbl.height = h
    lbl.horizAlign = align
    lbl.text = text
    return lbl
end function

' Wrapping, vertically-centred label (used for opinion text)
function UO_Para(parent as Object, text as String, size as Integer, color as String, x as Float, y as Float, w as Float, h as Float, align = "center" as String, kind = "bold" as String) as Object
    lbl = UO_Label(parent, text, size, color, x, y, w, h, align, kind)
    lbl.wrap = true
    lbl.vertAlign = "center"
    lbl.lineSpacing = 6
    return lbl
end function

' Rounded panel from a white 9-patch tinted with blendColor
function UO_Panel(parent as Object, x as Float, y as Float, w as Float, h as Float, color as String, uri = "pkg:/images/rr32.9.png" as String) as Object
    p = parent.createChild("Poster")
    p.uri = uri
    p.translation = [x, y]
    p.width = w
    p.height = h
    p.blendColor = color
    return p
end function

function UO_Rect(parent as Object, x as Float, y as Float, w as Float, h as Float, color as String) as Object
    r = parent.createChild("Rectangle")
    r.translation = [x, y]
    r.width = w
    r.height = h
    r.color = color
    return r
end function

function UO_Icon(parent as Object, uri as String, x as Float, y as Float, w as Float, h as Float, color as String) as Object
    p = parent.createChild("Poster")
    p.uri = uri
    p.translation = [x, y]
    p.width = w
    p.height = h
    p.blendColor = color
    return p
end function

function UO_Button(parent as Object, text as String, x as Float, y as Float, w as Float, h as Float, style = "ghost" as String) as Object
    b = parent.createChild("UOButton")
    b.translation = [x, y]
    b.btnWidth = w
    b.btnHeight = h
    b.style = style
    b.text = text
    return b
end function

function UO_Chip(parent as Object, name as String, color as String, x as Float, y as Float, size as Float, showName = true as Boolean, avatar = "" as String) as Object
    c = parent.createChild("PlayerChip")
    c.avatar = avatar
    c.translation = [x, y]
    c.size = size
    c.color = color
    c.showName = showName
    c.name = name
    return c
end function

' Fire an action to MainScene. "t" makes every emit unique so observers always fire.
sub UO_Emit(top as Object, action as Object)
    action.t = CreateObject("roDateTime").AsSeconds().ToStr() + Rnd(100000).ToStr()
    top.action = action
end sub

' Fade + slide-up entrance for a node that has an id set.
sub UO_Enter(parent as Object, nodeId as String, fromY as Float, toY as Float, x as Float, delay = 0.0 as Float)
    node = parent.findNode(nodeId)
    if node <> invalid
        node.opacity = 0
        node.translation = [x, fromY]
    end if
    anim = parent.createChild("Animation")
    anim.duration = 0.45
    anim.delay = delay
    anim.easeFunction = "outCubic"
    tr = anim.createChild("Vector2DFieldInterpolator")
    tr.fieldToInterp = nodeId + ".translation"
    tr.key = [0.0, 1.0]
    tr.keyValue = [[x, fromY], [x, toY]]
    op = anim.createChild("FloatFieldInterpolator")
    op.fieldToInterp = nodeId + ".opacity"
    op.key = [0.0, 1.0]
    op.keyValue = [0.0, 1.0]
    anim.control = "start"
end sub

function UO_JoinNames(names as Object) as String
    n = names.count()
    if n = 0 then return ""
    if n = 1 then return names[0]
    out = ""
    for i = 0 to n - 1
        if i = n - 1
            out = out + " & " + names[i]
        else if i = 0
            out = names[i]
        else
            out = out + ", " + names[i]
        end if
    end for
    return out
end function

' "#RRGGBB" (server / web) -> "0xRRGGBBFF" (Roku)
function UO_Hex(c as Dynamic) as String
    if c = invalid then return "0xFF7948FF"
    s = c.ToStr()
    if Left(s, 1) = "#" and Len(s) = 7 then return "0x" + Mid(s, 2) + "FF"
    if Left(s, 2) = "0x" then return s
    return "0xFF7948FF"
end function

' Thousands separator for scores: 12345 -> "12,345"
function UO_Num(n as Dynamic) as String
    if n = invalid then return "0"
    s = Int(n).ToStr()
    out = ""
    while Len(s) > 3
        out = "," + Right(s, 3) + out
        s = Left(s, Len(s) - 3)
    end while
    return s + out
end function

' ---------- Motion kit helpers ----------
' Native transform keyframes for reusable artwork layers.
function UO_Motion(parent as Object, target as String, field as String, keys as Object, values as Object, seconds as Float, delay = 0 as Float) as Object
    a = parent.createChild("Animation")
    a.duration = seconds
    a.delay = delay
    a.easeFunction = "linear"
    track = a.createChild("Vector2DFieldInterpolator")
    track.fieldToInterp = target + "." + field
    track.key = keys
    track.keyValue = values
    a.control = "start"
    return a
end function

' Scale-up, overshoot and settle (badge arrivals, stickers)
sub UO_Pop(parent as Object, target as Object, size as Float)
    target.scaleRotateCenter = [size / 2, size / 2]
    UO_Motion(parent, target.id, "scale", [0, 0.55, 0.8, 1], [[0.45, 0.45], [1.17, 1.17], [0.96, 0.96], [1, 1]], 0.4)
end sub

' Short sound cue from pkg:/sounds (lock-in, drumroll, stamp-hit, fanfare). Silent if audio is unavailable.
sub UO_Cue(asset as String)
    if m.motionSounds = invalid then m.motionSounds = {}
    if not m.motionSounds.DoesExist(asset)
        m.motionSounds[asset] = CreateObject("roAudioResource", "pkg:/sounds/" + asset + ".wav")
    end if
    cue = m.motionSounds[asset]
    if cue <> invalid then cue.Trigger(55)
end sub

' Verdict text -> stamp artwork name in pkg:/images/motion
function UO_StampFor(verdict as String) as String
    v = UCase(verdict)
    if v = "HIVE MIND" then return "hive-mind"
    if v = "SPLIT DECISION" then return "split-decision"
    if v = "LONE WOLF" then return "lone-wolf"
    return "unpopular"
end function

' Award title -> award artwork in pkg:/images/awards
function UO_AwardArt(title as String) as String
    t = LCase(title)
    if t = "mind reader" then return "pkg:/images/awards/mind-reader.png"
    if t = "quick draw" then return "pkg:/images/awards/quick-draw.png"
    if t = "mainstream machine" then return "pkg:/images/awards/mainstream-machine.png"
    return "pkg:/images/awards/most-unpopular.png"
end function

' Competition ranks (1, 2, 2, 4). Copy rows so display fields do not mutate game state.
function UO_RankedRows(rows as Object) as Object
    out = []
    for each row in rows
        copy = {}
        copy.Append(row)
        out.push(copy)
    end for
    for i = 1 to out.count() - 1
        current = out[i]
        j = i - 1
        while j >= 0
            if out[j].score >= current.score then exit while
            out[j + 1] = out[j]
            j = j - 1
        end while
        out[j + 1] = current
    end for
    rank = 1
    for i = 0 to out.count() - 1
        if i > 0
            if out[i].score <> out[i - 1].score then rank = i + 1
        end if
        out[i].rank = rank
    end for
    return out
end function

function UO_WinnerHeadline(rows as Object, live = false as Boolean) as String
    if rows.count() = 0 then return "Game over"
    names = []
    for each row in rows
        if row.score = rows[0].score then names.push(row.name)
    end for
    if names.count() > 2 then return names.count().ToStr() + " players tie for the win!"
    if names.count() = 2 then return UO_JoinNames(names) + " tie for the win!"
    if live then return names[0] + " reads the room best!"
    return names[0] + " wins!"
end function

function UO_ScoreLayout(count as Integer) as Object
    if count > 8 then return { height: 58, gap: 6, chip: 42, font: 28 }
    return { height: 84, gap: 10, chip: 60, font: 38 }
end function

function UO_MindReaderEnabled(count as Integer, requested as Boolean) as Boolean
    ' With two voters there can be no minority, so exact guesses are the scoring rule.
    return count = 2 or requested
end function

function UO_FreePlayerColor(players as Object) as Integer
    used = {}
    for each player in players
        used[player.colorIndex.ToStr()] = true
    end for
    for i = 0 to 7
        if not used.DoesExist(i.ToStr()) then return i
    end for
    return 0
end function

' Migrate the original array of names without discarding saved rosters.
function UO_NormalizePlayers(saved as Object) as Object
    players = []
    for each entry in saved
        name = ""
        ci = -1
        if type(entry) = "String" or type(entry) = "roString"
            name = entry
        else if type(entry) = "roAssociativeArray"
            if entry.name <> invalid then name = entry.name
            if entry.colorIndex <> invalid then ci = entry.colorIndex
        end if
        name = Left(name.Trim(), 12)
        if name <> "" and players.count() < 8
            for each player in players
                if player.colorIndex = ci then ci = -1
            end for
            if ci < 0 or ci > 7 then ci = UO_FreePlayerColor(players)
            players.push({ name: name, colorIndex: ci })
        end if
    end for
    return players
end function

function UO_UniquePlayerName(name as String, players as Object, exceptIndex = -1 as Integer) as String
    base = Left(name.Trim(), 12)
    candidate = base
    suffixNumber = 2
    while true
        taken = false
        for i = 0 to players.count() - 1
            if i <> exceptIndex
                if LCase(players[i].name) = LCase(candidate) then taken = true
            end if
        end for
        if not taken then return candidate
        suffix = " " + suffixNumber.ToStr()
        candidate = Left(base, 12 - Len(suffix)) + suffix
        suffixNumber = suffixNumber + 1
    end while
end function

' Unseen takes first, then least-recently-seen takes when a deck is exhausted.
' Input pool is already shuffled. History stores only takes actually displayed.
function UO_TakeQueue(pool as Object, history as Object) as Object
    known = {}
    byId = {}
    for each id in history
        known[id] = true
    end for
    queue = []
    for each take in pool
        byId[take.id] = take
        if not known.DoesExist(take.id) then queue.push(take)
    end for
    for each id in history
        if byId.DoesExist(id)
            queue.push(byId[id])
            byId.Delete(id)
        end if
    end for
    return queue
end function

function UO_RememberTake(history as Object, id as String, limit as Integer) as Object
    out = []
    for each oldId in history
        if oldId <> id then out.push(oldId)
    end for
    out.push(id)
    while out.count() > limit
        out.shift()
    end while
    return out
end function

' roAudioGuide respects the user's global Screen Reader setting.
sub UO_Speak(text as String)
    if m.audioGuide = invalid then m.audioGuide = CreateObject("roAudioGuide")
    if m.audioGuide <> invalid then m.audioGuide.Say(text, true, true)
end sub
