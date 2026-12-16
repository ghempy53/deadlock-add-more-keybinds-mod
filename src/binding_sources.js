// A Panorama string variable can be scoped to the panel that owns a label.
// Read just the binding tokens. Never parse sentences, assign text to a
// stock panel, or use what a label says as permission to unbind a key.
function readJumpText(row, host, pair, reply, record) {
    var bare = jumpActions.Mantle.slice(1);
    var native = pair.filter(Boolean);
    var scopes = [
        ["row", row], ["primary", row.FindChildTraverse("keyboardMainGlyph")],
        ["secondary", row.FindChildTraverse("keyboardSecondaryGlyph")],
        ["prompt", root.FindChildTraverse("AMKMantleMulti")], ["settings", panel]
    ];
    function parse(text, token) {
        if (typeof text !== "string") return { state: "missing" };
        if (!text) return { state: "empty" };
        if (text === token) return { state: "literal" };
        if (text.length > 100) return { state: "other" };
        var value = text.trim();
        if (!/^[a-z0-9]+(?:(?:\s*[,/|]\s*|\s+or\s+)[a-z0-9]+){0,3}$/i.test(value)) return { state: "other" };
        var keys = value.split(/\s*[,/|]\s*|\s+or\s+/i).map(function (name) {
            return /^scancode0/i.test(name) ? "" : keyName(name);
        });
        if (keys.some(function (key, i) { return !key || keys.indexOf(key) !== i; })) return { state: "invalid" };
        return { state: keys.join("|") === native.join("|") ? "native" : "keys-" + keys.length, keys: keys };
    }
    function probe(id, enabled, token, read) {
        function get(name) {
            var input = token(name);
            try { return parse(read(input), input); }
            catch (_) { return { state: "error" }; }
        }
        var result = get(bare), alias = get("mantle"), jump = get("jump");
        // Include the entire command in a nonexistent longer name. A
        // formatter that simply matches substrings must fail this check.
        var control = get(bare + "_amk_unassigned_control");
        var keys = result.keys || [];
        var extras = keys.slice();
        if (keys.length === native.length + 2 && native.every(function (key, i) { return key === keys[i]; })) {
            extras = keys.slice(native.length);
        }
        var reason = "no-pair";
        if (!enabled) reason = "uncalibrated";
        else if (!/^(empty|literal)$/.test(control.state)) reason = "control";
        else if (extras.length === 2 && extras.every(function (k) { return native.indexOf(k) < 0; })) {
            // The UI action and +jump are controls, never alternate spellings
            // of this console command. Reject a renderer's generic fallback.
            if ([jump, alias].some(function (other) {
                return other.keys ? other.keys.some(function (k) { return extras.indexOf(k) >= 0; }) :
                    !/^(empty|literal)$/.test(other.state);
            })) reason = "alias";
            else {
                reason = "candidate";
                reply("text-" + id, extras, false);
            }
        }
        return id + "=" + [result.state, alias.state, jump.state, control.state, reason].join("/");
    }

    // Calibrate raw interpolation separately from a real localization ID.
    // The shipped subtitle consists solely of {s:command}. Only the
    // temporary, noninteractive host receives our private marker.
    var marker = "amk32-ok", raw = false, subtitle = false, direct = false;
    function variable(name) { return "bind_" + name; }
    function token(name) { return "{s:" + variable(name) + "}"; }
    if (host && typeof host.SetDialogVariable === "function") {
        try { host.SetDialogVariable("command", marker); } catch (_) {}
        try { raw = $.Localize("{s:command}", host) === marker; } catch (_) {}
        try { subtitle = $.Localize("#citadel_keybind_popup_subtitle", host) === marker; } catch (_) {}
        try { direct = host.GetDialogVariable("command") === marker; } catch (_) {}
    }
    var notes = [];
    scopes.forEach(function (entry) {
        var name = entry[0], owner = entry[1];
        if (!owner || !owner.IsValid()) return;
        notes.push(probe(name, raw, token, function (input) { return $.Localize(input, owner); }));
        if (direct) notes.push(probe(name + "-var", true, variable, function (input) {
            return owner.GetDialogVariable(input);
        }));
    });
    var attribute = row.GetAttributeString("bind", "") === "Mantle";
    notes.push(probe("attribute", attribute, variable, function (input) { return row.GetAttributeString(input, ""); }));
    // Older Source hints drop the '+' in percent tokens. Other Valve
    // strings keep it inside braces. Compare localized results directly,
    // without interpreting returned text as HTML or creating more labels.
    function local(input) { return $.Localize(input, row); }
    notes.push(probe("percent", true, function (key) { return "%" + key + "%"; }, local));
    notes.push(probe("dollar", true, function (key) { return "$" + "{+" + key + "}"; }, local));
    record("text raw=" + Number(raw) + " subtitle=" + Number(subtitle) + " direct=" + Number(direct) +
        " bind=" + Number(attribute) + " " + notes.join(" "));
}

// Look in the opposite direction from key_findbinding. Only call these
// explicit key-to-command readers when exposed as data methods. Avoid
// numeric action/slot APIs, property getters and searching arbitrary objects.
function visitJumpCommandReaders(callback) {
    var seen = [];
    function visit(name, owner) {
        if (!owner) return;
        ["GetCommandForKey", "GetBindingForKey"].forEach(function (method) {
            var reader = jumpData(owner, method);
            if (typeof reader !== "function" || seen.indexOf(reader) !== -1) return;
            seen.push(reader);
            callback(name + "." + method, owner, reader);
        });
    }
    visit("$", $);
    if (typeof globalThis !== "undefined") {
        visit("global", globalThis);
        ["panorama", "Game", "GameUI", "GameInterfaceAPI", "Input", "InputAPI"].forEach(function (name) {
            visit(name, jumpData(globalThis, name));
        });
    }
}

// Feed the editor's existing conflict and unbind checks only the keys
// involved in this edit. Polling all supported keys here would be wasteful.
function visitJumpOwners(keys, visit) {
    visitJumpTables(visit);
    visitJumpCommandReaders(function (_, owner, reader) {
        var map = Object.create(null);
        keys.forEach(function (key, index) {
            if (!allowed(key) || keys.indexOf(key) !== index) return;
            try {
                var command = reader.call(owner, key);
                if (typeof command === "string" && command) map[key] = command;
            } catch (_) {}
        });
        visit(map);
    });
}

function readJumpCommands(pair, reply, record) {
    var notes = [];
    function scan(name, owner, reader) {
        var keys = [];
        for (var i = 1; i < jumpKeyIds.length; i++) {
            var key = jumpKeyIds[i], command;
            try { command = reader.call(owner, key); }
            catch (_) { reply(name, null); return "error"; }
            if (command === null) continue;
            if (typeof command !== "string" || command.length > 512) {
                reply(name, null);
                return "partial";
            }
            if (actionForCommand(command) !== "Mantle") {
                if (command.toLowerCase().indexOf(jumpActions.Mantle) >= 0) {
                    reply(name, null);
                    return "compound";
                }
                continue;
            }
            if (pair.indexOf(key) >= 0) continue;
            keys.push(key);
            if (keys.length > slots.length) {
                reply(name, null);
                return "overflow";
            }
        }
        // A complete negative scan must veto conflicting label answers.
        // It cannot clear a session cache without live confirmation.
        reply("reverse-" + name, keys, false);
        return keys.length ? "candidate-" + keys.length : "empty";
    }
    visitJumpCommandReaders(function (id, owner, reader) {
        notes.push(id + "=" + scan(id, owner, reader));
    });
    record("reverse=" + (notes.join(" ") || "unavailable"));
}
