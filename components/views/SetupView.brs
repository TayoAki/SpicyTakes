' PLAYER SETUP: 2x4 grid of player tiles + "Add player" tile, Next button.
' OK on "Add" opens the on-screen keyboard; OK on a player offers Rename / Remove.
sub init()
    m.t = UO_Theme()
    m.players = []
    m.zone = "grid"
    m.idx = 0
    m.editIdx = -1
    m.newBadge = -1
    UO_Label(m.top, "Who's playing?", 72, m.t.text, 220, 90, 0, 0, "left", "display")
    UO_Label(m.top, "2 to 8 players. One remote, passed around the room.", 30, m.t.muted, 220, 190, 0, 0, "left", "medium")
    m.gridLayer = m.top.createChild("Group")
    m.next = UO_Button(m.top, "Next: Pick decks", 220, 920, 520, 92, "primary")
    m.hint = UO_Label(m.top, "", 28, m.t.dim, 790, 920, 1000, 92, "left", "medium")
    m.hint.vertAlign = "center"
end sub

sub onData()
    m.players = []
    src = m.top.data.players
    if src <> invalid
        for each n in src
            m.players.push(n)
        end for
    end if
    if m.players.count() = 0 then m.idx = 0
    render()
end sub

function tileCount() as Integer
    n = m.players.count()
    if n < 8 then return n + 1
    return n
end function

sub render()
    m.top.removeChild(m.gridLayer)
    m.gridLayer = m.top.createChild("Group")
    colors = UO_PlayerColors()
    count = tileCount()
    if m.idx > count - 1 then m.idx = count - 1
    for i = 0 to count - 1
        col = i mod 4
        row = Int(i / 4)
        x = 220 + col * 380
        y = 290 + row * 300
        focused = (m.zone = "grid" and i = m.idx)
        if focused then UO_Panel(m.gridLayer, x - 12, y - 12, 364, 284, m.t.text, "pkg:/images/ring_card.9.png")
        if i < m.players.count()
            UO_Panel(m.gridLayer, x, y, 340, 260, m.t.surface)
            badge = UO_Chip(m.gridLayer, m.players[i], colors[i mod 8], x + 110, y + 36, 120, true)
            if i = m.newBadge
                badge.id = "joinedBadge"
                UO_Pop(m.gridLayer, badge, 120)
                m.newBadge = -1
            end if
        else
            bgc = m.t.surface2
            if focused then bgc = m.t.text
            UO_Panel(m.gridLayer, x, y, 340, 260, bgc)
            fg = m.t.muted
            if focused then fg = m.t.ink
            UO_Label(m.gridLayer, "+", 110, fg, x, y + 20, 340, 0, "center", "display")
            UO_Label(m.gridLayer, "Add player", 34, fg, x, y + 170, 340, 0, "center", "bold")
        end if
    end for
    enough = m.players.count() >= 2
    m.next.isEnabled = enough
    m.next.isFocused = (m.zone = "next")
    if not enough
        m.hint.text = "Add at least 2 players to continue."
    else if m.zone = "grid" and m.idx < m.players.count()
        m.hint.text = "OK on a player to rename or remove them."
    else
        m.hint.text = ""
    end if
end sub

sub emitPlayers()
    UO_Emit(m.top, { type: "players", players: m.players })
end sub

' ---------- dialogs ----------
sub openKeyboard(title as String, initial as String)
    dlg = CreateObject("roSGNode", "StandardKeyboardDialog")
    dlg.title = title
    dlg.message = ["Up to 12 characters."]
    dlg.text = initial
    dlg.buttons = ["Save", "Cancel"]
    dlg.observeField("buttonSelected", "onKeyboardButton")
    dlg.observeField("wasClosed", "onDialogClosed")
    m.top.getScene().dialog = dlg
end sub

sub onKeyboardButton(evt as Object)
    dlg = evt.getRoSGNode()
    idx = evt.getData()
    name = dlg.text.Trim()
    dlg.close = true
    if idx <> 0 or name = "" then return
    if Len(name) > 12 then name = Left(name, 12)
    if m.editIdx >= 0
        m.players[m.editIdx] = name
    else
        m.newBadge = m.players.count()
        m.players.push(uniqueName(name))
        m.idx = m.players.count()
        if m.players.count() = 8 then m.idx = 7
    end if
    render()
    emitPlayers()
end sub

function uniqueName(name as String) as String
    candidate = name
    n = 2
    taken = true
    while taken
        taken = false
        for each p in m.players
            if LCase(p) = LCase(candidate) then taken = true
        end for
        if taken
            candidate = name + " " + n.ToStr()
            n = n + 1
        end if
    end while
    return candidate
end function

sub openPlayerMenu(i as Integer)
    m.editIdx = i
    dlg = CreateObject("roSGNode", "StandardMessageDialog")
    dlg.title = m.players[i]
    dlg.message = ["What do you want to do?"]
    dlg.buttons = ["Rename", "Remove", "Cancel"]
    dlg.observeField("buttonSelected", "onPlayerMenuButton")
    dlg.observeField("wasClosed", "onDialogClosed")
    m.top.getScene().dialog = dlg
end sub

sub onPlayerMenuButton(evt as Object)
    dlg = evt.getRoSGNode()
    idx = evt.getData()
    dlg.close = true
    if idx = 0
        openKeyboard("Rename player", m.players[m.editIdx])
    else if idx = 1
        m.players.delete(m.editIdx)
        m.editIdx = -1
        render()
        emitPlayers()
    end if
end sub

sub onDialogClosed(evt as Object)
    ' Only take focus back if no other dialog replaced the one that closed
    ' (Rename opens the keyboard right after the menu dialog closes).
    current = m.top.getScene().dialog
    if current = invalid or current.isSameNode(evt.getRoSGNode()) then m.top.setFocus(true)
end sub

' ---------- keys ----------
function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    count = tileCount()
    if m.zone = "grid"
        if key = "left" and m.idx mod 4 > 0
            m.idx = m.idx - 1
        else if key = "right" and m.idx mod 4 < 3 and m.idx < count - 1
            m.idx = m.idx + 1
        else if key = "up" and m.idx >= 4
            m.idx = m.idx - 4
        else if key = "down"
            if m.idx + 4 <= count - 1
                m.idx = m.idx + 4
            else if Int(m.idx / 4) = Int((count - 1) / 4)
                m.zone = "next"
            else
                m.idx = count - 1
            end if
        else if key = "OK"
            if m.idx < m.players.count()
                openPlayerMenu(m.idx)
            else
                m.editIdx = -1
                openKeyboard("Add a player", "")
            end if
        else
            return false
        end if
    else
        if key = "up"
            m.zone = "grid"
        else if key = "OK"
            if m.players.count() >= 2 then UO_Emit(m.top, { type: "next" })
        else
            return false
        end if
    end if
    render()
    return true
end function
