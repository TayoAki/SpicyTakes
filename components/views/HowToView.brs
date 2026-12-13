' HOW TO PLAY: three step cards + scoring strip
sub init()
    t = UO_Theme()
    UO_Label(m.top, "How to play", 72, t.text, 170, 90, 0, 0, "left", "display")
    steps = [
        { n: "1", title: "Read the take", body: "A hot take appears on the TV. Someone reads it out loud, dramatically.", color: t.primary }
        { n: "2", title: "Vote in secret", body: "Pass the remote. Each player picks Agree or Disagree while everyone else looks away.", color: t.violet }
        { n: "3", title: "Be the minority", body: "The reveal shows who stood where. The smaller side wins the points.", color: t.agree }
    ]
    for i = 0 to 2
        s = steps[i]
        x = 170 + i * 540
        UO_Panel(m.top, x, 230, 500, 440, t.surface)
        UO_Icon(m.top, "pkg:/images/circle.png", x + 48, 278, 110, 110, s.color)
        tmpLbl = UO_Label(m.top, s.n, 60, t.ink, x + 48, 278, 110, 110, "center", "display")
        tmpLbl.vertAlign = "center"
        UO_Label(m.top, s.title, 42, t.text, x + 48, 420, 420, 0, "left", "bold")
        lbl = UO_Label(m.top, s.body, 30, t.muted, x + 48, 486, 410, 170, "left", "medium")
        lbl.wrap = true
    end for
    UO_Panel(m.top, 170, 710, 1580, 190, t.surface2)
    UO_Label(m.top, "PASS THE REMOTE SCORING", 26, t.gold, 220, 740, 0, 0, "left", "bold")
    UO_Label(m.top, "+2  Unpopular take    +1  Lone wolf (only one on the small side)    +1  Mind reader (exact guess)", 32, t.text, 220, 788, 1500, 0, "left", "bold")
    UO_Label(m.top, "Two players: Mind Reader stays on; exact guesses are the only points.", 26, t.muted, 220, 850, 1500, 40)
    b = UO_Button(m.top, "Got it", 170, 920, 360, 92, "primary")
    b.isFocused = true
end sub

sub onData()
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        UO_Emit(m.top, { type: "done" })
        return true
    end if
    return false
end function
