sub init()
    m.ring = m.top.createChild("Poster")
    m.ring.uri = "pkg:/images/ring_pill.9.png"
    m.bg = m.top.createChild("Poster")
    m.bg.uri = "pkg:/images/pill.9.png"
    m.lbl = m.top.createChild("Label")
    m.lbl.horizAlign = "center"
    m.lbl.vertAlign = "center"
    render()
end sub

sub render()
    t = UO_Theme()
    w = m.top.btnWidth
    h = m.top.btnHeight
    style = m.top.style
    focused = m.top.isFocused
    bgc = t.surface2
    fg = t.text
    if style = "primary"
        bgc = t.primary
        fg = t.ink
    else if style = "agree"
        bgc = t.agree
        fg = t.ink
    else if style = "disagree"
        bgc = t.disagree
        fg = t.ink
    else if style = "gold"
        bgc = t.gold
        fg = t.ink
    else if focused
        ' ghost button inverts when focused
        bgc = t.text
        fg = t.ink
    end if
    m.bg.width = w
    m.bg.height = h
    m.bg.blendColor = bgc
    m.ring.translation = [-12, -12]
    m.ring.width = w + 24
    m.ring.height = h + 24
    m.ring.blendColor = t.text
    m.ring.visible = focused
    fs = m.top.fontSize
    if fs = 0 then fs = Int(h * 0.34)
    m.lbl.font = UO_Font(fs, "bold")
    m.lbl.color = fg
    m.lbl.width = w
    m.lbl.height = h
    m.lbl.text = m.top.text
    m.top.scaleRotateCenter = [w / 2, h / 2]
    if focused then m.top.scale = [1.05, 1.05] else m.top.scale = [1.0, 1.0]
    if m.top.isEnabled then m.top.opacity = 1.0 else m.top.opacity = 0.35
    if focused and m.top.text <> ""
        speech = m.top.text
        if not m.top.isEnabled then speech = speech + ", unavailable"
        if m.lastSpeech <> speech
            UO_Speak(speech)
            m.lastSpeech = speech
        end if
    else
        m.lastSpeech = ""
    end if
end sub
