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
