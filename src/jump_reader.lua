-- Experimental client module at the pinned, empty game.gameinit hook.
-- No access to player files until Settings requests a fresh sample.
local command, variable = "amk_jump_read_v32", "amk_jump_reply_v32"

local marker, ready = "amk_jump_status_v32", 1731
local function report(status)
    local emit = type(Msg) == "function" and Msg or print
    if type(emit) ~= "function" then return end
    local message = "[Jump] J32 lua=" .. status .. "\n"
    if type(pcall) == "function" then pcall(emit, message) else emit(message) end
end
report("game-entry")
if type(pcall) ~= "function" then return report("no-pcall") end

-- The ID order is shared with vcfg_reader.js. Zero is an absent key.
local row = "abcdefghijklmnopqrstuvwxyz1234567890"
local specials = {
    space = 37, spacebar = 37, backspace = 38, mouse3 = 39,
    mouse4 = 40, mouse5 = 41, mwheelup = 42, mwheeldown = 43
}
local function keyId(name)
    if type(name) ~= "string" then return end
    name = string.lower(name)
    if #name == 1 then
        local index = string.find(row, name, 1, true)
        return index
    end
    local scan = string.match(name, "^scancode([1-9]%d?)$")
    if scan then
        local n = tonumber(scan)
        if n >= 4 and n <= 39 then return n - 3 end
        if n == 42 then return 38 end
        if n == 44 then return 37 end
    end
    return specials[name]
end

-- Nil means the path wasn't available. Codes below 44 are statuses,
-- never assignments. Don't reduce an unsupported set to a plausible pair.
local function bindingTable(path)
    local ok, data = pcall(LoadKeyValues, path)
    if not ok then return nil, "read-error" end
    if data == nil then return nil, "missing" end
    if type(data) ~= "table" then return 2, "schema" end
    local config = rawget(data, "config")
    if config == nil then config = data end
    local bindings = type(config) == "table" and rawget(config, "bindings")
    if type(bindings) ~= "table" then
        if next(data) == nil then return nil, "no-data" end
        return 2, "schema"
    end
    return bindings, "ok"
end

local function sample(path, primary, secondary)
    local bindings, state = bindingTable(path)
    if state ~= "ok" then return bindings, state end
    local keys, seen = {}, {}
    for key, value in next, bindings do
        if type(value) ~= "string" or type(key) ~= "string" then return 2, "schema" end
        local text = string.lower(value)
        local id = keyId(key)
        if id and seen[id] then return 3, "ambiguous" end
        if id then seen[id] = true end
        if string.match(text, "^%s*%+in_mantle%s*$") then
            if not id then return 3, "unsupported" end
            if id ~= primary and id ~= secondary then
                if #keys == 2 then return 3, "overflow" end
                keys[#keys + 1] = id
            end
        elseif string.find(text, "+in_mantle", 1, true) then
            return 3, "compound"
        end
    end
    if #keys == 0 then return 1, "empty" end
    table.sort(keys)
    return keys[1] * 44 + (keys[2] or 0), "match"
end

local function integer(value, limit)
    if type(value) ~= "string" or not string.match(value, "^%d+$") then return end
    local n = tonumber(value)
    if n and n <= limit and tostring(n) == value then return n end
end

local function read(tag, first, second, ...)
    local nonce, primary, secondary = integer(tag, 4095), integer(first, 43), integer(second, 43)
    if not nonce or nonce == 0 or not primary or primary == 0 or not secondary
        or primary == secondary or select("#", ...) ~= 0 or Convars:GetInt(marker) ~= ready then return end

    -- Known game data distinguishes a working KV reader from visibility
    -- of the player files. Never pass defaults to the key parser.
    local _, control = bindingTable("cfg/user_keys_default.vcfg")
    local slot, a = sample("cfg/user_keys_0_slot0.vcfg", primary, secondary)
    local user, b = sample("cfg/user_keys.vcfg", primary, secondary)
    local result = slot or user or 0
    if slot and user and slot ~= user then result = 4 end
    -- One exact integer even through a float slider. No arbitrary strings
    -- cross into Settings. A late response cannot match the next request.
    local packed = nonce * 2048 + result
    Convars:SetInt(variable, packed)
    local status = Convars:GetInt(variable) == packed and "posted" or "write-failed"
    report(status .. " slot=" .. a .. " user=" .. b .. " default=" .. control)
    return true
end

local rejected = false
local function receive(first, ...)
    local ok, handled
    if first == command then
        ok, handled = pcall(read, ...)
    else
        -- Some hosts supply only the command arguments. The same strict
        -- three-string validation applies to both calling conventions.
        ok, handled = pcall(read, first, ...)
    end
    if not ok then report("read-failed")
    elseif not handled and not rejected then
        rejected = true
        report("invalid-request")
    end
end

-- A hidden Settings slider checks this numeric marker before sending a
-- request. Registration is local, non-archived, and does not set a value.
local function publish(code, status)
    local value = tostring(code)
    if Convars:RegisterConvar(marker, value, "Jump client reader status", 0) == false
        or Convars:GetStr(marker) ~= value then return report("no-status") end
    report(status)
end

local function setup()
    if type(IsServer) == "function" and IsServer() then return report("server-skip") end
    if type(IsClient) ~= "function" then return report("no-client-api") end
    if IsClient() ~= true then return report("no-client") end
    if not Convars or type(Convars.GetStr) ~= "function"
        or type(Convars.RegisterConvar) ~= "function" then return report("no-convars") end
    if Convars:GetStr(marker) ~= nil or Convars:GetStr(variable) ~= nil
        or Convars:GetStr(command) ~= nil then return report("occupied") end

    if type(LoadKeyValues) ~= "function" then return publish(1732, "no-reader") end
    if type(Convars.RegisterCommand) ~= "function" then return publish(1733, "no-command") end
    if type(Convars.GetInt) ~= "function" or type(Convars.SetInt) ~= "function" then
        return publish(1734, "no-integers")
    end
    if Convars:RegisterConvar(variable, "0", "Temporary Jump lookup reply", 0) == false
        or Convars:GetStr(variable) == nil or Convars:GetInt(variable) ~= 0 then
        return publish(1735, "no-variable")
    end
    -- RegisterCommand may have no return value. A failure or exception
    -- must not publish the ready marker.
    if Convars:RegisterCommand(command, receive, "Read saved Jump assignments for Settings", 0) == false then
        return publish(1733, "no-command")
    end
    publish(ready, "ready")
end

if not pcall(setup) then report("setup-failed") end
