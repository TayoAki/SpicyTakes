sub init()
    m.circle = m.top.createChild("Poster")
    m.circle.uri = "pkg:/images/circle.png"
    m.initial = m.top.createChild("Label")
    m.initial.horizAlign = "center"
    m.initial.vertAlign = "center"
    m.nameLbl = m.top.createChild("Label")
    m.nameLbl.horizAlign = "center"
    render()
end sub

sub render()
    s = m.top.size
    m.circle.width = s
    m.circle.height = s
    m.circle.blendColor = m.top.color
    hasAvatar = (m.top.avatar <> "")
    if hasAvatar
        m.circle.uri = "pkg:/images/avatars/" + m.top.avatar + ".png"
        m.circle.blendColor = "0xFFFFFFFF"
    else
        m.circle.uri = "pkg:/images/circle.png"
    end if
    initial = ""
    if Len(m.top.name) > 0 then initial = UCase(Left(m.top.name, 1))
    m.initial.font = UO_Font(Int(s * 0.46), "display")
    m.initial.color = UO_Theme().ink
    m.initial.width = s
    m.initial.height = s
    m.initial.text = initial
    m.initial.visible = not hasAvatar
    m.nameLbl.visible = m.top.showName
    nameSize = Int(s * 0.24)
    if nameSize < 24 then nameSize = 24
    if nameSize > 40 then nameSize = 40
    m.nameLbl.font = UO_Font(nameSize, "bold")
    m.nameLbl.color = m.top.nameColor
    m.nameLbl.width = s + 160
    m.nameLbl.translation = [-80, s + 10]
    m.nameLbl.text = m.top.name
end sub
