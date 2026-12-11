' DECK PICKER: five deck tiles (multi-select) + Start button
sub init()
    m.t = UO_Theme()
    m.zone = "grid"
    m.idx = 0
    m.sel = {}
    UO_Label(m.top, "Pick your decks", 72, m.t.text, 150, 90, 0, 0, "left", "display")
    m.subLbl = UO_Label(m.top, "", 30, m.t.muted, 150, 190, 0, 0, "left", "medium")
    m.gridLayer = m.top.createChild("Group")
    m.start = UO_Button(m.top, "Start", 150, 900, 560, 92, "primary")
    m.hint = UO_Label(m.top, "OK to select or deselect a deck.", 28, m.t.dim, 760, 900, 1000, 92, "left", "medium")
    m.hint.vertAlign = "center"
end sub

sub onData()
    d = m.top.data
    m.decks = d.decks
    m.rounds = d.rounds
    m.sel = {}
    for each id in d.selected
        m.sel[id] = true
    end for
    m.subLbl.text = d.modeLabel + "  ·  pick one or more"
    render()
end sub

function selectedIds() as Object
    out = []
    for each dk in m.decks
        if m.sel.DoesExist(dk.id) then out.push(dk.id)
    end for
    return out
end function

sub render()
    m.top.removeChild(m.gridLayer)
    m.gridLayer = m.top.createChild("Group")
    total = 0
    for i = 0 to m.decks.count() - 1
        dk = m.decks[i]
        x = 150 + i * 330
        y = 300
        picked = m.sel.DoesExist(dk.id)
        if picked then total = total + dk.takes
        if m.zone = "grid" and i = m.idx then UO_Panel(m.gridLayer, x - 14, y - 14, 328, 488, m.t.text, "pkg:/images/ring_card.9.png")
        UO_Panel(m.gridLayer, x, y, 300, 460, m.t.surface)
        if picked then UO_Panel(m.gridLayer, x, y, 300, 460, dk.color, "pkg:/images/ring_sel.9.png")
        UO_Panel(m.gridLayer, x + 32, y + 36, 140, 44, dk.color, "pkg:/images/rr16.9.png")
        badge = UO_Label(m.gridLayer, dk.takes.ToStr() + " TAKES", 20, m.t.ink, x + 32, y + 36, 140, 44, "center", "bold")
        badge.vertAlign = "center"
        if picked
            UO_Icon(m.gridLayer, "pkg:/images/circle.png", x + 212, y + 28, 60, 60, dk.color)
            UO_Icon(m.gridLayer, "pkg:/images/check.png", x + 218, y + 34, 48, 48, m.t.ink)
        else
            UO_Icon(m.gridLayer, "pkg:/images/circle.png", x + 212, y + 28, 60, 60, m.t.surface2)
        end if
        UO_Icon(m.gridLayer, "pkg:/images/deck_" + dk.id + ".png", x + 31, y + 88, 238, 156, "0xFFFFFFFF")
        title = UO_Label(m.gridLayer, dk.name, 30, m.t.text, x + 28, y + 236, 248, 124, "left", "bold")
        title.vertAlign = "bottom"
        title.wrap = true
        desc = UO_Label(m.gridLayer, dk.desc, 23, m.t.muted, x + 28, y + 362, 248, 96, "left", "medium")
        desc.wrap = true
    end for
    takes = m.rounds
    if takes > total then takes = total
    m.start.text = "Start  (" + takes.ToStr() + " takes)"
    m.start.isEnabled = (total > 0)
    m.start.isFocused = (m.zone = "start")
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if m.zone = "grid"
        if key = "left" and m.idx > 0
            m.idx = m.idx - 1
        else if key = "right" and m.idx < m.decks.count() - 1
            m.idx = m.idx + 1
        else if key = "down"
            m.zone = "start"
        else if key = "OK"
            id = m.decks[m.idx].id
            if m.sel.DoesExist(id) then m.sel.Delete(id) else m.sel[id] = true
        else
            return false
        end if
    else
        if key = "up"
            m.zone = "grid"
        else if key = "OK"
            ids = selectedIds()
            if ids.count() > 0 then UO_Emit(m.top, { type: "start", decks: ids })
        else
            return false
        end if
    end if
    render()
    return true
end function
