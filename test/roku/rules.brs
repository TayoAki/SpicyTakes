sub Main()
    m.failed = 0
    rows = [{ name: "Sam", score: 5 }, { name: "Priya", score: 9 }, { name: "Jo", score: 9 }, { name: "Alex", score: 2 }]
    ranked = UO_RankedRows(rows)
    check(ranked[0].name = "Priya" and ranked[1].name = "Jo", "stable descending order")
    check(ranked[0].rank = 1 and ranked[1].rank = 1 and ranked[2].rank = 3 and ranked[3].rank = 4, "competition ranks")
    check(rows[0].name = "Sam" and rows[0].rank = invalid, "ranking does not mutate source")
    check(UO_WinnerHeadline(ranked) = "Priya & Jo tie for the win!", "shared offline winner")
    zero = UO_RankedRows([{ name: "A", score: 0 }, { name: "B", score: 0 }, { name: "C", score: 0 }])
    check(zero[2].rank = 1 and UO_WinnerHeadline(zero) = "3 players tie for the win!", "all tied, including zero")
    for count = 2 to 12
        layout = UO_ScoreLayout(count)
        bottom = 240 + (count - 1) * (layout.height + layout.gap) + layout.height
        check(bottom <= 1026, "all scoreboard rows within title safe area")
        check(layout.chip <= layout.height, "avatars within row")
    end for
    check(UO_MindReaderEnabled(2, false), "two-player scoring cannot be disabled")
    check(not UO_MindReaderEnabled(3, false), "larger groups respect setting")
    roster = UO_NormalizePlayers(["Sam", "Jo", "Priya"])
    oldColor = roster[2].colorIndex
    roster.Delete(1)
    check(roster[1].name = "Priya" and roster[1].colorIndex = oldColor, "removing player preserves survivor color")
    check(UO_FreePlayerColor(roster) = 1, "reuse first unused color")
    reloaded = UO_NormalizePlayers(roster)
    check(reloaded[1].colorIndex = oldColor, "color survives registry round trip")
    repaired = UO_NormalizePlayers([{ name: "A", colorIndex: 3 }, { name: "B", colorIndex: 3 }])
    check(repaired[0].colorIndex <> repaired[1].colorIndex, "duplicate color repaired")
    names = [{ name: "Christopher1", colorIndex: 0 }, { name: "Christophe 2", colorIndex: 1 }]
    unique = UO_UniquePlayerName("Christopher1", names)
    check(Len(unique) <= 12 and unique <> names[0].name and unique <> names[1].name, "duplicate suffix stays inside keyboard limit")
    check(UO_UniquePlayerName("Christopher1", names, 0) = "Christopher1", "rename excludes same player")
    pool = [{ id: "c" }, { id: "a" }, { id: "b" }, { id: "d" }]
    q = UO_TakeQueue(pool, ["a", "b"])
    check(q.count() = 4 and q[0].id = "c" and q[1].id = "d", "unseen takes before repeats")
    check(q[2].id = "a" and q[3].id = "b", "oldest seen first at deck exhaustion")
    history = UO_RememberTake(["a", "b", "c"], "a", 3)
    q = UO_TakeQueue([{ id: "a" }, { id: "b" }, { id: "c" }], history)
    check(q[0].id = "b" and q[2].id = "a", "exhausted deck avoids immediate repeat")
    check(history.count() = 3, "history bounded and unique")
    q = UO_TakeQueue(pool, ["gone", "a"])
    check(q.count() = 4, "stale or other-deck history does not lose takes")
    if m.failed = 0 then print "ROKU_RULES_PASSED" else print "ROKU_RULES_FAILED"
end sub

sub check(ok as Boolean, message as String)
    if not ok
        print "FAIL: " + message
        m.failed = m.failed + 1
    end if
end sub
