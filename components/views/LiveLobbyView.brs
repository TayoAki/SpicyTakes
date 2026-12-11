' LIVE LOBBY: QR + room code, players joining from their phones, host controls.
sub init()
    m.t = UO_Theme()
    m.idx = 0
    ' QR sits in the white square of the frame artwork (80..688 of 768 -> 44..376 of 420)
    UO_Icon(m.top, "pkg:/images/lobby/qr-frame.png", 130, 40, 420, 420, "0xFFFFFFFF")
    m.qr = m.top.createChild("Poster")
    m.qr.translation = [174, 84]
    m.qr.width = 332
    m.qr.height = 332
    m.qr.loadDisplayMode = "scaleToFit"
    scan = UO_Icon(m.top, "pkg:/images/lobby/scan-me.png", 220, 430, 240, 71, "0xFFFFFFFF")
    scan.rotation = 0.05
    UO_Icon(m.top, "pkg:/images/brand.png", 600, 60, 300, 200, "0xFFFFFFFF")
    UO_Label(m.top, "JOIN ON YOUR PHONE", 28, m.t.primary, 610, 275, 0, 0, "left", "bold")
    m.hostLbl = UO_Label(m.top, "", 44, m.t.text, 610, 315, 1160, 0, "left", "bold")
    UO_Label(m.top, "Game code", 34, m.t.muted, 610, 422, 0, 0, "left", "medium")
    m.codeLbl = UO_Label(m.top, "...", 120, m.t.gold, 820, 360, 0, 0, "left", "display")
    m.host = UO_Icon(m.top, "pkg:/images/motion/shushing.png", 1600, 250, 170, 170, "0xFFFFFFFF")
    m.known = {}
    m.countLbl = UO_Label(m.top, "", 28, m.t.primary, 150, 530, 1000, 0, "left", "bold")
    m.chips = m.top.createChild("Group")
    m.card = m.top.createChild("Group")
    m.card.translation = [1230, 520]
    UO_Panel(m.card, 0, 0, 540, 330, m.t.surface)
    UO_Label(m.card, "THIS GAME", 24, m.t.gold, 40, 34, 0, 0, "left", "bold")
    m.deckLbl = UO_Label(m.card, "", 30, m.t.text, 40, 80, 460, 150, "left", "bold")
    m.deckLbl.wrap = true
    m.ruleLbl = UO_Label(m.card, "", 26, m.t.muted, 40, 250, 460, 0, "left", "medium")
    m.buttons = []
    m.buttons.push(UO_Button(m.top, "Start game", 150, 920, 480, 92, "primary"))
    m.buttons.push(UO_Button(m.top, "", 670, 920, 560, 92, "ghost"))
    m.buttons.push(UO_Button(m.top, "Add deck code", 1270, 920, 500, 92, "ghost"))
    for each b in m.buttons
        b.fontSize = 30
    end for
    m.ready = false
    m.players = []
    m.writeOn = false
end sub

sub onData()
    d = m.top.data
    if d.connecting = true
        m.codeLbl.text = "..."
        m.countLbl.text = "CONNECTING TO THE GAME SERVER..."
        render()
        return
    end if
    m.ready = true
    if m.qr.uri <> d.qrUrl then m.qr.uri = d.qrUrl
    m.hostLbl.text = d.joinHost
    m.codeLbl.text = d.code
    m.players = d.players
    n = d.players.count()
    if n = 0
        m.countLbl.text = "WAITING FOR PLAYERS: SCAN THE CODE TO JOIN"
    else if n = 1
        m.countLbl.text = "1 PLAYER IN · NEED AT LEAST 2"
    else
        m.countLbl.text = n.ToStr() + " PLAYERS IN"
    end if
    m.top.removeChild(m.chips)
    m.chips = m.top.createChild("Group")
    for i = 0 to n - 1
        p = d.players[i]
        if i < 12
            av = ""
            if p.avatar <> invalid then av = p.avatar
            c = UO_Chip(m.chips, p.name, UO_Hex(p.color), 150 + (i mod 6) * 170 + 25, 580 + Int(i / 6) * 165, 90, true, av)
            if not p.connected then c.opacity = 0.4
            if not m.known.DoesExist(p.id)
                ' a new phone just joined: pop its badge in and play the lock-in cue
                m.known[p.id] = true
                c.id = "join" + p.id
                UO_Pop(m.chips, c, 90)
                UO_Cue("lock-in")
            end if
        end if
    end for
    names = ""
    for each id in d.settings.decks
        names = names + deckName(id) + ", "
    end for
    for each cd in d.customDecks
        names = names + cd.title + " (" + cd.takes.ToStr() + "), "
    end for
    if Len(names) > 2 then names = Left(names, Len(names) - 2) else names = "No decks picked"
    m.deckLbl.text = names
    m.ruleLbl.text = d.settings.rounds.ToStr() + " takes · " + d.settings.timer.ToStr() + "s to vote"
    m.writeOn = d.settings.writeRound
    render()
end sub

function deckName(id as String) as String
    names = { classic: "Everyday Takes", food: "Food Fights", pop: "Pop Culture & Tech", life: "Life & Work", spicy: "Extra Spicy" }
    if names.DoesExist(id) then return names[id]
    return id
end function

sub render()
    enough = false
    if m.ready then enough = (m.players.count() >= 2)
    m.buttons[0].isEnabled = enough
    if m.writeOn then m.buttons[1].text = "Players write takes: On" else m.buttons[1].text = "Players write takes: Off"
    for i = 0 to m.buttons.count() - 1
        m.buttons[i].isFocused = (i = m.idx)
    end for
end sub

sub openDeckKeyboard()
    dlg = CreateObject("roSGNode", "StandardKeyboardDialog")
    dlg.title = "Add a deck"
    dlg.message = ["Type the 6-character code from the deck creator."]
    dlg.buttons = ["Add", "Cancel"]
    dlg.observeField("buttonSelected", "onDeckKeyboard")
    dlg.observeField("wasClosed", "onDialogClosed")
    m.top.getScene().dialog = dlg
end sub

sub onDeckKeyboard(evt as Object)
    dlg = evt.getRoSGNode()
    code = UCase(dlg.text.Trim())
    dlg.close = true
    if evt.getData() = 0 and Len(code) > 0 then UO_Emit(m.top, { type: "live", action: { type: "addDeck", code: code } })
end sub

sub onDialogClosed(evt as Object)
    current = m.top.getScene().dialog
    if current = invalid or current.isSameNode(evt.getRoSGNode()) then m.top.setFocus(true)
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if key = "left" and m.idx > 0
        m.idx = m.idx - 1
    else if key = "right" and m.idx < m.buttons.count() - 1
        m.idx = m.idx + 1
    else if key = "OK"
        if not m.ready then return true
        if m.idx = 0
            if m.players.count() >= 2 then UO_Emit(m.top, { type: "live", action: { type: "start" } })
        else if m.idx = 1
            UO_Emit(m.top, { type: "live", action: { type: "settings", settings: { writeRound: not m.writeOn } } })
        else
            openDeckKeyboard()
        end if
    else
        return false
    end if
    render()
    return true
end function
