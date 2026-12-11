' THE TAKE: show the opinion to the whole room before secret voting
sub init()
    t = UO_Theme()
    m.t = t
    m.roundLbl = UO_Label(m.top, "", 30, t.muted, 150, 80, 0, 0, "left", "bold")
    m.deckPill = UO_Panel(m.top, 1470, 70, 300, 56, t.primary, "pkg:/images/rr16.9.png")
    m.deckLbl = UO_Label(m.top, "", 24, t.ink, 1470, 70, 300, 56, "center", "bold")
    m.deckLbl.vertAlign = "center"
    m.card = m.top.createChild("Group")
    m.card.id = "takeCard"
    m.card.translation = [210, 180]
    UO_Panel(m.card, 0, 0, 1500, 560, t.surface)
    UO_Icon(m.card, "pkg:/images/mic.png", 1325, 16, 100, 91, "0xFFFFFFFF")
    UO_Label(m.card, "THE TAKE", 28, t.primary, 0, 56, 1500, 0, "center", "bold")
    m.text = UO_Para(m.card, "", 80, t.text, 90, 110, 1320, 400, "center", "bold")
    UO_Label(m.top, "Read it out loud. Then pass the remote for secret votes.", 34, t.muted, 0, 790, 1920, 0, "center", "medium")
    b = UO_Button(m.top, "Start secret vote", 660, 880, 600, 96, "primary")
    b.isFocused = true
end sub

sub onData()
    d = m.top.data
    m.roundLbl.text = "ROUND " + d.round.ToStr() + " OF " + d.total.ToStr()
    m.text.text = Chr(8220) + d.text + Chr(8221)
    m.deckLbl.text = UCase(d.deckName)
    m.deckPill.blendColor = d.deckColor
    UO_Enter(m.top, "takeCard", 230, 180, 210, 0)
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "ok" })
        return true
    end if
    return false
end function
