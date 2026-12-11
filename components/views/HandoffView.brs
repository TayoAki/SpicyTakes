' HANDOFF: privacy screen between voters ("Pass the remote to ...")
sub init()
    t = UO_Theme()
    m.t = t
    m.progress = UO_Label(m.top, "", 30, t.muted, 150, 80, 0, 0, "left", "bold")
    m.dots = m.top.createChild("Group")
    m.group = m.top.createChild("Group")
    m.group.id = "handoff"
    m.chip = UO_Chip(m.group, "", t.primary, 830, 0, 260, false)
    UO_Icon(m.group, "pkg:/images/secret_ballot.png", 1014, 173, 125, 125, "0xFFFFFFFF")
    UO_Label(m.group, "Pass the remote to", 44, t.muted, 0, 300, 1920, 0, "center", "medium")
    m.nameLbl = UO_Label(m.group, "", 130, t.text, 0, 360, 1920, 0, "center", "display")
    UO_Label(m.group, "Everyone else: eyes off the screen.", 34, t.muted, 0, 560, 1920, 0, "center", "medium")
    b = UO_Button(m.top, "", 610, 880, 700, 96, "primary")
    b.isFocused = true
    m.btn = b
end sub

sub onData()
    d = m.top.data
    m.chip.color = d.color
    m.chip.name = d.name
    m.nameLbl.text = d.name
    m.nameLbl.color = d.color
    m.btn.text = "I'm " + d.name + ", show my vote"
    m.progress.text = "ROUND " + d.round.ToStr() + " OF " + d.total.ToStr() + "  ·  VOTE " + d.index.ToStr() + " OF " + d.voters.ToStr()
    ' progress dots: one per voter
    w = d.voters * 44
    x0 = 1770 - w
    for i = 0 to d.voters - 1
        c = m.t.surface2
        if i < d.index - 1 then c = m.t.agree
        if i = d.index - 1 then c = d.color
        UO_Icon(m.dots, "pkg:/images/circle.png", x0 + i * 44, 84, 28, 28, c)
    end for
    UO_Enter(m.top, "handoff", 210, 170, 0, 0)
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "ok" })
        return true
    end if
    return false
end function
