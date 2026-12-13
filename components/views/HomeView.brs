' HOME: logo, main menu (left), rotating "hot take" hero card (right)
sub init()
    t = UO_Theme()
    m.idx = 0
    m.samples = []
    m.sampleIdx = 0

    UO_Icon(m.top, "pkg:/images/brand.png", 173, 48, 555, 370, "0xFFFFFFFF")
    UO_Para(m.top, "The party game where the unpopular opinion wins.", 34, t.muted, 150, 420, 620, 115, "left", "medium")

    labels = ["Play with Phones", "Pass the Remote", "Solo: You vs. the Crowd", "How to Play", "Settings"]
    m.actions = ["phones", "party", "solo", "howto", "settings"]
    m.buttons = []
    for i = 0 to labels.count() - 1
        style = "ghost"
        if i = 0 then style = "primary"
        b = UO_Button(m.top, labels[i], 150, 552 + i * 94, 600, 80, style)
        b.fontSize = 30
        m.buttons.push(b)
    end for

    ' hero card
    m.hero = m.top.createChild("Group")
    m.hero.id = "hero"
    m.hero.translation = [870, 150]
    UO_Panel(m.hero, 0, 0, 900, 700, t.surface)
    m.host = UO_Icon(m.hero, "pkg:/images/motion/thinking.png", 716, 8, 148, 148, "0xFFFFFFFF")
    m.host.id = "pepperHost"
    m.hostBounce = UO_Motion(m.hero, "pepperHost", "translation", [0, 0.4, 0.7, 1], [[716, 8], [716, -5], [716, 11], [716, 8]], 0.46)
    m.poses = ["thinking", "shushing", "shocked", "shrug", "crowned", "deflated"]
    UO_Panel(m.hero, 50, 50, 270, 52, t.primary, "pkg:/images/rr16.9.png")
    tmpLbl = UO_Label(m.hero, "TODAY'S HOT TAKE", 24, t.ink, 50, 50, 270, 52, "center", "bold")
    tmpLbl.vertAlign = "center"
    m.heroText = UO_Para(m.hero, "", 62, t.text, 50, 140, 800, 330, "left", "bold")
    UO_Label(m.hero, "CROWD ESTIMATE", 24, t.muted, 50, 510, 0, 0, "left", "bold")
    m.barTrack = UO_Rect(m.hero, 50, 560, 800, 28, t.disagree)
    m.barAgree = UO_Rect(m.hero, 50, 560, 400, 28, t.agree)
    m.agreeLbl = UO_Label(m.hero, "", 30, t.agree, 50, 606, 400, 0, "left", "bold")
    m.disLbl = UO_Label(m.hero, "", 30, t.disagree, 450, 606, 400, 0, "right", "bold")


    m.timer = m.top.createChild("Timer")
    m.timer.duration = 6
    m.timer.repeat = true
    m.timer.observeField("fire", "nextSample")
    updateFocus()
    UO_Enter(m.top, "hero", 190, 150, 870, 0.1)
    m.top.enableRenderTracking = true
    m.top.observeField("renderTracking", "onHomeRendered")
    m.readyTimer = m.top.createChild("Timer")
    m.readyTimer.duration = 0.6
    m.readyTimer.observeField("fire", "onHomeAnimationDone")
    m.readyTimer.control = "start"
end sub

sub onData()
    m.samples = m.top.data.samples
    if m.samples = invalid then m.samples = []
    m.sampleIdx = 0
    showSample()
    m.timer.control = "start"
end sub

sub showSample()
    if m.samples.count() = 0 then return
    s = m.samples[m.sampleIdx]
    m.host.uri = "pkg:/images/motion/" + m.poses[m.sampleIdx mod m.poses.count()] + ".png"
    m.hostBounce.control = "stop"
    m.hostBounce.control = "start"
    m.heroText.text = Chr(8220) + s.text + Chr(8221)
    m.barAgree.width = 800 * s.crowd / 100
    m.agreeLbl.text = s.crowd.ToStr() + "% agree"
    m.disLbl.text = (100 - s.crowd).ToStr() + "% disagree"
end sub

sub nextSample()
    if m.samples.count() = 0 then return
    m.sampleIdx = (m.sampleIdx + 1) mod m.samples.count()
    showSample()
    UO_Enter(m.top, "hero", 170, 150, 870, 0)
end sub

sub updateFocus()
    for i = 0 to m.buttons.count() - 1
        m.buttons[i].isFocused = (i = m.idx)
    end for
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if key = "up" and m.idx > 0
        m.idx = m.idx - 1
        updateFocus()
        return true
    else if key = "down" and m.idx < m.buttons.count() - 1
        m.idx = m.idx + 1
        updateFocus()
        return true
    else if key = "OK"
        m.timer.control = "stop"
        UO_Emit(m.top, { type: m.actions[m.idx] })
        return true
    end if
    return false
end function

sub onHomeAnimationDone()
    m.animationDone = true
    m.readyTimer.duration = 0.1
    m.readyTimer.repeat = true
    m.readyTimer.control = "start"
    onHomeRendered()
end sub

sub onHomeRendered()
    if m.animationDone = true and m.top.renderTracking = "full"
        if homeImagesReady(m.top)
            m.readyTimer.control = "stop"
            m.top.ready = true
        end if
    end if
end sub

function homeImagesReady(node as Object) as Boolean
    if node.isSubtype("Poster")
        if node.uri <> "" and node.loadStatus <> "ready" then return false
    end if
    for each child in node.getChildren(-1, 0)
        if not homeImagesReady(child) then return false
    end for
    return true
end function
