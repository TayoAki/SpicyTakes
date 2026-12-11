sub init()
    m.top.functionName = "runLoop"
end sub

function newXfer(url as String, port as Object) as Object
    x = CreateObject("roUrlTransfer")
    x.SetUrl(url)
    x.SetPort(port)
    if LCase(Left(url, 5)) = "https"
        x.SetCertificatesFile("common:/certs/ca-bundle.crt")
        x.InitClientCertificates()
    end if
    x.AddHeader("Content-Type", "application/json")
    x.RetainBodyOnError(true)
    return x
end function

sub fail(message as String)
    m.top.problem = { message: message, t: Rnd(1000000) }
end sub

sub runLoop()
    m.base = m.top.apiBase
    m.port = CreateObject("roMessagePort")
    m.top.observeField("command", m.port)
    m.actions = {}
    m.version = 0

    ' 1. create the room (synchronous, own port)
    p2 = CreateObject("roMessagePort")
    x = newXfer(m.base + "/api/rooms", p2)
    body = { hostType: "roku", settings: m.top.settings }
    if not x.AsyncPostFromString(FormatJson(body))
        fail("Couldn't reach the game server.")
        m.top.roomState = { phase: "closed", reason: "offline" }
        return
    end if
    msg = wait(15000, p2)
    if type(msg) <> "roUrlEvent" or msg.GetResponseCode() <> 200
        fail("Couldn't reach the game server. Check your internet connection.")
        m.top.roomState = { phase: "closed", reason: "offline" }
        return
    end if
    created = ParseJson(msg.GetString())
    m.code = created.code
    m.token = created.hostToken
    m.version = created.state.version
    m.top.roomState = created.state
    print "[live] room " + m.code

    ' 2. poll loop + host actions. Each poll is a quick request on its own port (the server
    '    answers immediately); between polls we wait ~0.9 s for host commands and action replies.
    '    Keeps the TV within about a second of the phones and copes with flaky home Wi-Fi.
    failures = 0
    while true
        result = pollOnce()
        if result = "closed" then return
        if result = "ok"
            failures = 0
            pause = 900
        else
            failures = failures + 1
            if failures = 4 then fail("Connection is shaky. Still trying...")
            pause = 2000
        end if
        clock = CreateObject("roTimespan")
        while clock.TotalMilliseconds() < pause
            ev = wait(pause - clock.TotalMilliseconds(), m.port)
            if ev = invalid then exit while
            t = type(ev)
            if t = "roUrlEvent"
                id = ev.GetSourceIdentity().ToStr()
                if m.actions.DoesExist(id)
                    rc = ev.GetResponseCode()
                    if rc >= 400 or rc < 0
                        data = ParseJson(ev.GetString())
                        if data <> invalid and data.error <> invalid then fail(data.error) else fail("That didn't go through. Try again.")
                    end if
                    m.actions.Delete(id)
                end if
            else if t = "roSGNodeEvent"
                cmd = ev.getData()
                if cmd <> invalid
                    if cmd.op = "stop"
                        sendAction({ type: "end" })
                        sleep(300)
                        return
                    else if cmd.op = "action"
                        sendAction(cmd.action)
                        ' poll again soon so the TV reflects the action quickly
                        pause = clock.TotalMilliseconds() + 250
                    end if
                end if
            end if
        end while
    end while
end sub

' Returns "ok", "error" or "closed". Publishes the room state when it has changed.
function pollOnce() as String
    pport = CreateObject("roMessagePort")
    x = newXfer(m.base + "/api/rooms/" + m.code + "/state", pport)
    if not x.AsyncPostFromString(FormatJson({ token: m.token, since: m.version, wait: 0 })) then return "error"
    ev = wait(10000, pport)
    if ev = invalid
        x.AsyncCancel()
        return "error"
    end if
    rc = ev.GetResponseCode()
    if rc = 404 or rc = 403
        m.top.roomState = { phase: "closed", reason: "ended" }
        return "closed"
    end if
    if rc <> 200 then return "error"
    data = ParseJson(ev.GetString())
    if data = invalid or data.version = invalid then return "error"
    if data.version <> m.version
        m.version = data.version
        m.top.roomState = data
        if data.phase = "closed" then return "closed"
    end if
    return "ok"
end function

sub sendAction(action as Object)
    x = newXfer(m.base + "/api/rooms/" + m.code + "/action", m.port)
    action.token = m.token
    x.AsyncPostFromString(FormatJson(action))
    m.actions[x.GetIdentity().ToStr()] = x
end sub
