-- The pinned core.coreinit contains comments only. A marker here can
-- distinguish early loading from reaching the later game.gameinit hook.
-- No engine calls beyond logging, including when loaded on a server.
local emit = type(Msg) == "function" and Msg or print
if type(emit) == "function" then
    if type(pcall) == "function" then
        pcall(emit, "[Jump] J31 lua=core-entry\n")
    else
        emit("[Jump] J31 lua=core-entry\n")
    end
end
