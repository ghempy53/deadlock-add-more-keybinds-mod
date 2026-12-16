-- Lua 5.1. Exercise the client entry point with in-memory files and an
-- isolated command registry. No game installation or player data needed.
local command, variable = "amk_jump_read_v32", "amk_jump_reply_v32"
local slotPath, userPath = "cfg/user_keys_0_slot0.vcfg", "cfg/user_keys.vcfg"
local jump = "+in_mantle"
local marker = "amk_jump_status_v32"
local defaultPath = "cfg/user_keys_default.vcfg"
local function equal(actual, expected, context)
    assert(actual == expected, (context or "value") .. " expected " .. tostring(expected) ..
        ", got " .. tostring(actual))
end

local function loadReader(options)
    local o = options or {}
    local m = { messages = {}, paths = {}, writes = {}, registrations = {}, values = o.values or {} }
    function Msg(text) table.insert(m.messages, text) end
    function IsServer() return o.server == true end
    function IsClient() return o.client ~= false end
    function LoadKeyValues(path)
        table.insert(m.paths, path)
        if o.throw == path then error("private read error") end
        if path == defaultPath then return o.defaults end
        if path == slotPath then return m.slot end
        if path == userPath then return m.user end
        error("unexpected file")
    end
    Convars = {}
    function Convars:GetStr(name) return m.values[name] end
    function Convars:GetInt(name) return tonumber(m.values[name]) end
    function Convars:RegisterConvar(name, value, help, flags)
        table.insert(m.registrations, {name, value, flags})
        if (o.rejectVariable and name == variable) or (o.rejectMarker and name == marker) then return end
        m.values[name] = value
    end
    function Convars:RegisterCommand(name, callback, help, flags)
        table.insert(m.registrations, {name, callback, flags})
        if o.throwCommand then error("private registration failure") end
        if o.rejectCommand then return false end
        m.callback = callback
    end
    function Convars:SetInt(name, value)
        table.insert(m.writes, {name, value})
        if not o.rejectWrite then m.values[name] = tostring(value) end
    end
    if o.missing then _G[o.missing] = nil end
    if o.missingMethod then Convars[o.missingMethod] = nil end
    dofile("src/jump_boot.lua")
    equal(table.remove(m.messages, 1), "[Jump] J32 lua=core-entry\n")
    equal(#m.registrations, 0, "early registration")
    dofile("src/jump_reader.lua")
    equal(table.remove(m.messages, 1), "[Jump] J32 lua=game-entry\n")
    equal(#m.paths, 0, "startup reads")
    equal(#m.writes, 0, "startup writes")
    function m:log(status)
        equal(table.remove(self.messages, 1), "[Jump] J32 lua=" .. status .. "\n", "status")
        equal(#self.messages, 0, "unexpected output")
    end
    return m
end

local function client(options)
    local m = loadReader(options)
    m:log("ready")
    equal(#m.registrations, 3)
    local reply, request, gate = unpack(m.registrations)
    equal(reply[1], variable)
    equal(reply[2], "0")
    equal(reply[3], 0, "reply flags")
    equal(request[1], command)
    equal(type(request[2]), "function")
    equal(request[3], 0, "command flags")
    equal(gate[1], marker, "last registration")
    equal(gate[2], "1731")
    equal(gate[3], 0, "status flags")
    return m
end

local function wrapped(keys) return {config = {bindings = keys}} end
local function flat(keys) return {bindings = keys} end
local function check(m, slot, user, code, a, b, first, second, nonce)
    m.slot, m.user = slot, user
    nonce = nonce or 1
    m.callback(command, tostring(nonce), tostring(first or 37), tostring(second or 10))
    equal(#m.paths, 3, "read count")
    equal(m.paths[1], defaultPath)
    equal(m.paths[2], slotPath)
    equal(m.paths[3], userPath)
    equal(#m.writes, 1, "write count")
    equal(m.writes[1][1], variable, "write destination")
    equal(m.writes[1][2], nonce * 2048 + code, "packed reply")
    -- Compare the entire output, including failures. No key names, unrelated
    -- commands, paths or error details should be copied to the console.
    m:log("posted slot=" .. a .. " user=" .. b .. " default=" .. (m.control or "missing"))
    m.paths, m.writes = {}, {}
end

local m = client()
local original = wrapped({L = jump, i = "  +IN_MANTLE\t", f12 = "echo private"})
local equivalent = flat({scancode12 = jump, SCANCODE15 = jump})
local pair = 9 * 44 + 12
check(m, original, nil, pair, "match", "missing")
check(m, nil, equivalent, pair, "missing", "match")
check(m, equivalent, original, pair, "match", "match", 37, 10, 4095)
check(m, wrapped({p = jump, ["7"] = jump}), {}, 16 * 44 + 33, "match", "no-data")
check(m, flat({spacebar = jump, J = jump, I = jump, L = jump}), equivalent, pair, "match", "match")
check(m, wrapped({scancode44 = jump, l = jump}), nil, 12 * 44, "match", "missing", 37, 0)
check(m, flat({space = jump, j = jump}), nil, 1, "empty", "missing")
check(m, nil, flat({}), 1, "missing", "empty")
check(m, {}, nil, 0, "no-data", "missing")
check(client({throw = slotPath}), nil, equivalent, pair, "read-error", "match")
check(client({throw = userPath}), nil, nil, 0, "missing", "read-error")

-- A working default file never supplies a player key. Probe errors
-- must not prevent a successful read of the actual user configuration.
for _, pairCase in ipairs({
    {{defaults = original}, "ok"}, {{defaults = {}}, "no-data"},
    {{defaults = {bindings = "bad"}}, "schema"}, {{throw = defaultPath}, "read-error"}
}) do
    local control = client(pairCase[1])
    control.control = pairCase[2]
    check(control, nil, nil, 0, "missing", "missing")
    check(control, nil, flat({r = jump}), 18 * 44, "missing", "match")
end
local bare = client()
bare.user = original
bare.callback("17", "37", "10")
bare:log("posted slot=missing user=match default=missing")
equal(bare.values[variable], tostring(17 * 2048 + pair))
equal(#bare.paths, 3)
check(client(), flat({i = "+jump", l = "+in_jump", p = "Mantle"}), nil, 1, "empty", "missing")

-- Pin each wire ID independently, including the SDL number row with 0 last.
m = client()
local names = {}
for i = 1, 26 do names[i] = string.char(64 + i) end
for i = 1, 10 do names[26 + i] = tostring(i % 10) end
for _, key in ipairs({"space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"}) do
    table.insert(names, key)
end
equal(#names, 43)
for id, name in ipairs(names) do
    local scan = id <= 36 and id + 3 or ({[37] = 44, [38] = 42})[id]
    local alias = scan and "scancode" .. scan or string.upper(name)
    check(m, wrapped({[name] = jump}), flat({[alias] = jump}), id * 44,
        "match", "match", id == 43 and 1 or 43, 0, id)
end

for _, malformed in ipairs({false, 5, "private", {config = false}, {bindings = "private"},
        {config = {}, bindings = {i = jump}}, wrapped({[12] = jump}), flat({i = {jump}})}) do
    check(m, malformed, nil, 2, "schema", "missing")
end
for _, name in ipairs({"f11", "mouse1", "mouse2", "shift+i", "i;", "scancode03",
        "scancode3", "scancode40", "scancode43", "scancode45", "scancode112"}) do
    check(m, nil, flat({i = jump, [name] = jump}), 3, "missing", "unsupported")
end
check(m, flat({i = jump, scancode12 = "private"}), nil, 3, "ambiguous", "missing")
check(m, flat({space = jump, SPACEBAR = jump}), nil, 3, "ambiguous", "missing")
check(m, flat({i = jump, l = jump, p = jump}), nil, 3, "overflow", "missing")
check(m, flat({i = jump, l = jump .. "; echo private"}), nil, 3, "compound", "missing")
check(m, original, flat({l = jump}), 4, "match", "match")
check(m, original, flat({}), 4, "match", "empty")
check(m, original, {bindings = false}, 4, "match", "schema")
check(m, original, flat({f11 = jump}), 4, "match", "unsupported")

-- Reusing this script's registry must preserve the command and last reply.
-- GetStr only models registered variables, not command-only collisions.
local callback, lastReply = m.callback, m.values[variable]
dofile("src/jump_reader.lua")
equal(table.remove(m.messages, 1), "[Jump] J32 lua=game-entry\n")
m:log("occupied")
equal(#m.registrations, 3, "duplicate load registrations")
equal(m.callback, callback)
equal(m.values[variable], lastReply)

-- A malformed request must leave the previous numeric response untouched.
local prior = m.values[variable]
for _, args in ipairs({{}, {"1"}, {"1","37"}, {"1","37","0","extra"},
        {"0","37","0"}, {"4096","37","0"}, {"01","37","0"}, {"1.0","37","0"},
        {"1e2","37","0"}, {"1;echo","37","0"}, {"1","0","10"}, {"1","44","0"},
        {"1","37","37"}, {"1","37","-1"}, {"1","37","44"}, {"1"," 37","0"},
        {"1","37","00"}, {1,"37","0"}, {"1",37,"0"}, {"1","37",false}}) do
    m.callback(command, unpack(args))
end
m.callback(command, "1", "37", "0", nil)
equal(#m.paths, 0, "invalid request reads")
equal(#m.writes, 0, "invalid request writes")
equal(m.values[variable], prior)
m:log("invalid-request")

for _, case in ipairs({
    {{server = true}, "server-skip"}, {{client = false}, "no-client"}, {{missing = "IsClient"}, "no-client-api"},
    {{missing = "Convars"}, "no-convars"}, {{missingMethod = "GetStr"}, "no-convars"},
    {{missingMethod = "RegisterConvar"}, "no-convars"}, {{values = {[marker] = "other"}}, "occupied"},
    {{values = {[command] = ""}}, "occupied"}, {{values = {[variable] = "123"}}, "occupied"}
}) do
    local idle = loadReader(case[1])
    equal(#idle.registrations, 0, "disabled or occupied")
    if case[2] then idle:log(case[2]) else equal(#idle.messages, 0) end
end
for _, case in ipairs({
    {{missing = "LoadKeyValues"}, "no-reader", "1732"}, {{missingMethod = "GetInt"}, "no-integers", "1734"},
    {{missingMethod = "SetInt"}, "no-integers", "1734"}, {{missingMethod = "RegisterCommand"}, "no-command", "1733"}
}) do
    local partial = loadReader(case[1])
    partial:log(case[2])
    equal(#partial.registrations, 1, "only status")
    equal(partial.values[marker], case[3])
    equal(partial.callback, nil)
end
local failed = loadReader({rejectVariable = true})
failed:log("no-variable")
equal(#failed.registrations, 2)
equal(failed.values[marker], "1735")
equal(failed.callback, nil)
local rejected = loadReader({rejectCommand = true})
rejected:log("no-command")
equal(rejected.values[marker], "1733")
equal(rejected.callback, nil)
local aborted = loadReader({throwCommand = true})
aborted:log("setup-failed")
equal(aborted.values[marker], nil)
local unavailable = loadReader({rejectMarker = true})
unavailable:log("no-status")
equal(unavailable.values[marker], nil)
unavailable.callback(command, "1", "37", "0")
unavailable:log("invalid-request")
equal(#unavailable.paths, 0)
equal(#unavailable.writes, 0)
local denied = client({rejectWrite = true})
denied.callback(command, "1", "37", "0")
denied:log("write-failed slot=missing user=missing default=missing")
equal(denied.values[variable], "0")

local messages, originalPrint, originalPcall = {}, print, pcall
Msg = nil
print = function(text) table.insert(messages, text) end
pcall = nil
dofile("src/jump_boot.lua")
dofile("src/jump_reader.lua")
print, pcall = originalPrint, originalPcall
equal(table.concat(messages), "[Jump] J32 lua=core-entry\n[Jump] J32 lua=game-entry\n[Jump] J32 lua=no-pcall\n")
equal(#denied.registrations, 3)
print("Jump client reader tests passed")
