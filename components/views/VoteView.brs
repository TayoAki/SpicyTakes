' SECRET VOTE: LEFT = Disagree, RIGHT = Agree, OK locks in.
' Party mode with Mind Reader on adds a second step: guess how many players agree.
sub init()
    t = UO_Theme()
    m.t = t
    m.stage = "vote"
    m.choice = ""
    m.guess = 0
    m.header = m.top.createChild("Group")
    m.roundLbl = UO_Label(m.top, "", 30, t.muted, 1270, 80, 500, 0, "right", "bold")
    m.card = m.top.createChild("Group")
    m.card.id = "voteCard"
    m.card.translation = [210, 170]
    UO_Panel(m.card, 0, 0, 1500, 400, t.surface)
    m.text = UO_Para(m.card, "", 64, t.text, 90, 30, 1320, 340, "center", "bold")

    ' stage 1: vote
    m.voteGroup = m.top.createChild("Group")
    m.disBtn = UO_Button(m.voteGroup, "DISAGREE", 340, 650, 580, 170, "ghost")
    m.disBtn.fontSize = 52
    UO_Icon(m.disBtn, "pkg:/images/vote_disagree.png", 26, 30, 110, 110, "0xFFFFFFFF")
    m.agreeBtn = UO_Button(m.voteGroup, "AGREE", 1000, 650, 580, 170, "ghost")
    m.agreeBtn.fontSize = 52
    UO_Icon(m.agreeBtn, "pkg:/images/vote_agree.png", 26, 30, 110, 110, "0xFFFFFFFF")
    m.voteHint = UO_Label(m.voteGroup, "LEFT  Disagree        RIGHT  Agree        OK  Lock it in", 30, t.dim, 0, 900, 1920, 0, "center", "medium")

    ' stage 2: guess
    m.guessGroup = m.top.createChild("Group")
    m.guessGroup.visible = false
    m.guessQ = UO_Label(m.guessGroup, "", 40, t.text, 0, 620, 1920, 0, "center", "bold")
    UO_Panel(m.guessGroup, 810, 690, 300, 180, t.surface2)
    m.guessNum = UO_Label(m.guessGroup, "0", 120, t.gold, 810, 690, 300, 180, "center", "display")
    m.guessNum.vertAlign = "center"
    UO_Icon(m.guessGroup, "pkg:/images/chev_left.png", 700, 748, 64, 64, t.text)
    UO_Icon(m.guessGroup, "pkg:/images/chev_right.png", 1156, 748, 64, 64, t.text)
    UO_Label(m.guessGroup, "LEFT / RIGHT to change     OK to lock in     BACK to change your vote", 28, t.dim, 0, 920, 1920, 0, "center", "medium")
end sub

sub onData()
    d = m.top.data
    m.mode = d.mode
    m.text.text = Chr(8220) + d.text + Chr(8221)
    m.roundLbl.text = "ROUND " + d.round.ToStr() + " OF " + d.total.ToStr()
    if m.mode = "party"
        UO_Chip(m.header, d.name, d.color, 150, 56, 72, false)
        tmpLbl = UO_Label(m.header, UCase(d.name) + "'S SECRET VOTE", 34, d.color, 246, 56, 900, 72, "left", "bold")
        tmpLbl.vertAlign = "center"
        m.playerCount = d.playerCount
        m.mindReader = d.mindReader
        m.guess = Int(d.playerCount / 2)
        m.guessQ.text = "How many of the " + d.playerCount.ToStr() + " players agree? (count yourself)"
    else
        UO_Panel(m.header, 150, 66, 360, 56, d.deckColor, "pkg:/images/rr16.9.png")
        tmpLbl = UO_Label(m.header, "SOLO  ·  YOU VS. THE CROWD", 22, m.t.ink, 150, 66, 360, 56, "center", "bold")
        tmpLbl.vertAlign = "center"
        m.mindReader = false
    end if
    UO_Enter(m.top, "voteCard", 200, 170, 210, 0)
    render()
end sub

sub render()
    m.voteGroup.visible = (m.stage = "vote")
    m.guessGroup.visible = (m.stage = "guess")
    if m.choice = "agree"
        m.agreeBtn.style = "agree"
        m.agreeBtn.isFocused = true
        m.disBtn.style = "ghost"
        m.disBtn.isFocused = false
        m.disBtn.opacity = 0.5
        m.agreeBtn.opacity = 1
    else if m.choice = "disagree"
        m.disBtn.style = "disagree"
        m.disBtn.isFocused = true
        m.agreeBtn.style = "ghost"
        m.agreeBtn.isFocused = false
        m.agreeBtn.opacity = 0.5
        m.disBtn.opacity = 1
    end if
    m.guessNum.text = m.guess.ToStr()
end sub

sub finish()
    UO_Emit(m.top, { type: "done", vote: m.choice, guess: m.guess })
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if m.stage = "vote"
        if key = "left"
            m.choice = "disagree"
        else if key = "right"
            m.choice = "agree"
        else if key = "OK"
            if m.choice = "" then return true
            if m.mindReader
                m.stage = "guess"
            else
                m.guess = -1
                finish()
                return true
            end if
        else
            return false
        end if
    else
        if key = "left" and m.guess > 0
            m.guess = m.guess - 1
        else if key = "right" and m.guess < m.playerCount
            m.guess = m.guess + 1
        else if key = "OK"
            finish()
            return true
        else if key = "back"
            m.stage = "vote"
        else if key <> "left" and key <> "right"
            return false
        end if
    end if
    render()
    return true
end function
