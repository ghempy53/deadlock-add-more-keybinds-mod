// Test package only. Runs inside Settings. Never create,
// show, or alter the console, read its history, or listen for player input.
function checkExistingJumpKeys(row, layer, state, report) {
    if (row.GetAttributeString("amk_checked", "") || state.keys.some(Boolean)) return;
    // A prepared but hidden Settings layout can exist at startup. Only query
    // once the row is on screen or the player has actually hovered it.
    if (!report && !panel.BHasClass("SettingsPopupVisible")) return;
    function pair() {
        if (!root.IsValid() || !panel.IsValid() || !row.IsValid() || !layer.IsValid() ||
                panel.BHasClass("Hidden") || !panel.visible || !row.visible || !row.enabled ||
                layer.BHasClass("AMKEditing") || root.FindChildTraverse("BindingCommandName") ||
                root.GetAttributeString(cache, "") || root.FindChildTraverse("MantleBinder") !== row ||
                !row.BHasClass("hasPrimaryBinding") || !row.BHasClass("hasSecondaryBinding")) return "";
        var a = read(row.FindChildTraverse("keyboardMainGlyph"));
        var b = read(row.FindChildTraverse("keyboardSecondaryGlyph"));
        return allowed(a) && allowed(b) && a !== b ? a + "|" + b : "";
    }
    var initial = pair();
    if (!initial) return;
    row.SetAttributeString("amk_checked", "1");

    queryJump(row, initial, function () { return pair() === initial; }, function (reason, keys) {
        if (keys && pair() === initial && !bindings(row).keys.some(Boolean)) {
            var used = nativeKeys();
            if (keys.some(function (key) { return used[key]; })) reason = "native-conflict";
            else {
                // Only populate the existing session labels. No bind, unbind
                // or other change to the player's configuration.
                var values = compact(keys);
                root.SetAttributeString("amk_jump_detected", values.join("|"));
                root.SetAttributeString(cache, values.join("|"));
                refreshRow(values);
                reason = "found-" + keys.length;
            }
        }
        if (reason === "changed" || reason === "discarded") {
            if (row.IsValid()) row.SetAttributeString("amk_checked", "");
        }
        return reason;
    });
}

// A console key can change externally. Never remove a discovered key using
// only its cached label. Recheck the mapping and original draft on Confirm.
function checkJumpRemoval(row, opening, getDraft, confirm, activeDialog, commit) {
    if (!confirm.enabled || !activeDialog()) return;
    // Reset replaces the array. A delayed check must still refer to the
    // exact draft the player confirmed, even after a reset and a new edit.
    var draft = getDraft();
    var detected = root.GetAttributeString("amk_jump_detected", "").split("|");
    var removing = opening.keys.filter(function (key) {
        return key && detected.indexOf(key) >= 0 && draft.indexOf(key) < 0;
    });
    if (!removing.length) return commit();
    var original = draft.join("|");
    var main = read(row.FindChildTraverse("keyboardMainGlyph"));
    var alt = read(row.FindChildTraverse("keyboardSecondaryGlyph"));
    var id = String(Number(confirm.GetAttributeString("amk_check", "0")) + 1);
    confirm.SetAttributeString("amk_check", id);
    function unchanged() {
        return panel.IsValid() && row.IsValid() && confirm.IsValid() && !panel.BHasClass("Hidden") &&
            confirm.GetAttributeString("amk_check", "") === id && activeDialog() && confirm.enabled &&
            getDraft() === draft && draft.join("|") === original &&
            main === read(row.FindChildTraverse("keyboardMainGlyph")) &&
            alt === read(row.FindChildTraverse("keyboardSecondaryGlyph"));
    }
    queryJump(row, main + "|" + alt, unchanged, function (reason, keys) {
        if (!keys || !unchanged()) return reason;
        if (keys.join("|") !== opening.keys.filter(Boolean).sort().join("|")) return "changed";
        commit();
        return "rechecked";
    });
}

function queryJump(row, initial, valid, done) {
    // A failed lookup should tell us which read APIs this particular
    // Settings context offers. Inspect names only, never invoke getters.
    function readers() {
        var found = [];
        function inspect(name, obj) {
            try {
                for (var i = 0; i < 3 && obj && obj !== Object.prototype && obj !== Function.prototype; i++) {
                    Object.getOwnPropertyNames(obj).forEach(function (key) {
                        if (key === "FindChildInLayoutFile" || key === "FindPanelInThisOrParentLayoutFile") return;
                        if (/^(Get|Read|Load|Lookup|Find|List|Query|Enumerate)\w*(Bind|Key|Config|ConVar|Console|Command|CVar|File)\w*$/i.test(key) &&
                                key.length <= 56 && found.indexOf(name + "." + key) < 0) found.push(name + "." + key);
                    });
                    obj = Object.getPrototypeOf(obj);
                }
            } catch (_) {}
        }
        inspect("$", $);
        inspect("binder", row);
        inspect("keyboard", panel.FindChildTraverse("KeyboardBindingComponent"));
        if (typeof globalThis !== "undefined") {
            ["Game", "GameUI", "GameInterfaceAPI", "InputAPI", "Convars", "panorama"].forEach(function (name) {
                var descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
                if (descriptor) inspect(name, descriptor.value);
            });
        }
        return found.slice(0, 12).join(",") || "-";
    }

    function keyName(value) {
        var key = value.toLowerCase();
        var scan = /^scancode(\d+)$/.exec(key);
        if (scan) {
            var n = Number(scan[1]);
            key = n === 44 ? "space" : "abcdefghijklmnopqrstuvwxyz1234567890".charAt(n - 4);
        }
        return allowed(key) ? key : "";
    }

    var targets = ["EngineConsole", "ConsoleLog", "ConsoleText"].map(function (id) {
        return root.FindChildTraverse(id);
    }).filter(Boolean);
    var owner = root.FindChildrenWithClassTraverse("ConsolePanel")[0];
    if (owner && targets.indexOf(owner) < 0) targets.push(owner);
    var paths = targets.map(function (p) { return p.id || "panel"; }).join(",") || "-";
    var streams = [];
    var closed = false;
    var malformed = false;
    var token = "AMK_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    var phase = 0;
    var previous = "";
    var events = ["JSConsoleOutput", "PostConsoleText", "AddQueuedConsoleText"];
    // PR 14 saw four queue callbacks but no recognizable reply. Report only
    // argument types and counters, never payloads or arbitrary object fields.
    var shapes = [];
    var queueText = 0;
    var hits = [0, 0, 0];
    var parsed = [0, 0, 0];

    function describe(args) {
        if (shapes.length >= 4) return;
        var types = [];
        for (var i = 0; i < Math.min(args.length, 6); i++) {
            var arg = args[i];
            types.push(arg === null ? "null" : typeof arg);
        }
        if (args.length > 6) types.push("more");
        var shape = types.join("+") || "none";
        if (shapes.indexOf(shape) < 0) shapes.push(shape);
    }

    function messageField(obj, name) {
        try {
            var d = Object.getOwnPropertyDescriptor(obj, name);
            if (d && Object.prototype.hasOwnProperty.call(d, "value") && typeof d.value === "string") return d.value;
        } catch (_) {}
        return "";
    }

    // Some console transports decorate the edges with control bytes or ANSI
    // color codes. Never strip anything inside the key or command.
    function consoleLine(text) {
        var leading = /^(?:\x1b\[[0-9;]*m|[\s\x00-\x1f])+/;
        return text.replace(leading, "").replace(/^\[Console\]/, "").replace(leading, "")
            .replace(/(?:\x1b\[[0-9;]*m|[\s\x00-\x1f])+$/, "");
    }

    function finish(reason, keys) {
        if (closed) return;
        closed = true;
        streams.forEach(function (s) { try { s.off(); } catch (_) {} });
        reason = done(reason, keys);
        var counts = events.map(function (name) {
            var group = streams.filter(function (s) { return s.name === name; });
            return group.length + "/" + group.reduce(function (n, s) { return n + s.count; }, 0);
        });
        $.Msg("[Jump] Lookup " + reason + " panels=" + paths + " js,post,queue=" + counts.join(",") +
            " queueArgs=" + (shapes.join(",") || "-") + " queueText=" + queueText +
            " queueHits=" + hits.join("/") + " queueParsed=" + parsed.join("/") +
            " readers=" + (root.IsValid() && panel.IsValid() && row.IsValid() ? readers() : "-"));
    }

    // Each recipient must deliver a complete, fresh response by itself.
    // Never splice rows from different events, players or query windows.
    function listen(name, target) {
        var s = { name: name, count: 0, collecting: false, result: null, keys: [] };
        var queued = name === "AddQueuedConsoleText";
        function accept(raw, source) {
            if (!raw || malformed) return;
            if (raw.length > 8192) { malformed = true; return; }
            if (queued) queueText++;
            raw.split(/[\r\n]+/).forEach(function (text) {
                if (malformed) return;
                var line = consoleLine(text);
                var begin = line.indexOf(token + "_BEGIN") >= 0;
                var end = line.indexOf(token + "_END") >= 0;
                var binding = /\+in_mantle/i.test(line);
                if (queued) {
                    if (begin) hits[0]++;
                    if (binding) hits[1]++;
                    if (end) hits[2]++;
                }
                if (line === token + "_BEGIN") {
                    if (s.collecting || s.result !== null) { malformed = true; return; }
                    s.collecting = true;
                    s.source = source;
                    s.keys = [];
                    if (queued) parsed[0]++;
                } else if (s.collecting && line === token + "_END") {
                    if (s.source !== source) { malformed = true; return; }
                    s.collecting = false;
                    s.result = s.keys.sort().join("|");
                    if (queued) parsed[2]++;
                } else if (s.collecting) {
                    var match = /^\[Player 0\]\s*:\s*"([a-z0-9]+)"\s*=\s*"\+in_mantle"$/i.exec(line);
                    if (!match) {
                        if ((binding || /\[Player 0\]|key_findbinding/i.test(line)) &&
                                !/^>\s*key_findbinding \+in_mantle$/.test(line)) malformed = true;
                        return;
                    }
                    var key = keyName(match[1]);
                    if (s.source !== source || !key) { malformed = true; return; }
                    if (queued) parsed[1]++;
                    if (initial.split("|").indexOf(key) < 0 && s.keys.indexOf(key) < 0) {
                        s.keys.push(key);
                        if (s.keys.length > slots.length) malformed = true;
                    }
                }
            });
        }
        function receive() {
            if (closed) return;
            s.count++;
            if (queued) describe(arguments);
            if (s.count > 128 || arguments.length > 16) { malformed = true; return; }
            for (var i = 0; i < arguments.length; i++) {
                var raw = arguments[i];
                if (typeof raw === "string") accept(raw, i);
                else if (queued && raw && typeof raw === "object") {
                    accept(messageField(raw, "text"), i + ".text");
                    accept(messageField(raw, "message"), i + ".message");
                }
            }
        }
        try {
            var handle;
            if (target) {
                if (typeof $.RegisterEventHandler !== "function" || typeof $.UnregisterEventHandler !== "function") return;
                handle = $.RegisterEventHandler(name, target, receive);
                s.off = function () { $.UnregisterEventHandler(name, target, handle === undefined ? receive : handle); };
            } else {
                if (typeof $.RegisterForUnhandledEvent !== "function" || typeof $.UnregisterForUnhandledEvent !== "function") return;
                handle = $.RegisterForUnhandledEvent(name, receive);
                s.off = function () { $.UnregisterForUnhandledEvent(name, handle); };
            }
            streams.push(s);
        } catch (_) {}
    }

    function query() {
        if (!valid()) return finish("changed");
        token += "_" + (++phase);
        streams.forEach(function (s) { s.collecting = false; s.result = null; });
        try {
            $.DispatchEvent("CitadelConCommand", "echo " + token + "_BEGIN");
            $.DispatchEvent("CitadelConCommand", "key_findbinding +in_mantle");
            $.DispatchEvent("CitadelConCommand", "echo " + token + "_END");
        } catch (_) { return finish("unavailable"); }
        $.Schedule(0.4, function () {
            if (closed) return;
            if (malformed || streams.some(function (s) { return s.collecting; })) return finish("incomplete");
            var replies = streams.map(function (s) { return s.result; }).filter(function (r) { return r !== null; });
            if (!replies.length) return finish("no-reply");
            if (replies.some(function (r) { return r !== replies[0]; })) return finish("disagreement");
            if (!replies[0]) return finish("empty");
            if (phase === 2) {
                if (previous !== replies[0]) return finish("changed");
                return finish("discarded", previous.split("|"));
            }
            previous = replies[0];
            query();
        });
    }
    events.forEach(function (name) {
        listen(name, null);
        targets.forEach(function (target) { listen(name, target); });
    });
    if (!streams.length) return finish("no-listener");
    query();
}
