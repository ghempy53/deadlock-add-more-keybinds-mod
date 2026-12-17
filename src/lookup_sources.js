// Verified action translations. No player key names or defaults belong here.
// Keep the native action until a reader needs a literal console command.
var jumpActions = { Mantle: "+in_mantle" };
function actionForCommand(command) {
    var exact = command.trim().toLowerCase();
    return Object.keys(jumpActions).find(function (action) { return jumpActions[action] === exact; });
}

// Experimental VPK only. Keep these reads independent of console delivery.
// A missing API, a translated sentence and an unexpanded token are all unknown.
function jumpSources(row, initial, keyName, removing, valid) {
    var pair = initial.split("|");
    var host, labels, notes, readReply, readPositions;
    var reports = [];
    var formats = [];
    var targetPaths = [];
    var surface = [];
    var readers = [];
    var consoleTargets = [];

    // Enumerate names only. Never invoke discovered methods, walk arbitrary
    // object values or print configuration, event payloads or console history.
    function describe(name, obj) {
        if (!obj) return;
        var names = [];
        try {
            for (var i = 0; i < 4 && obj && obj !== Object.prototype && obj !== Function.prototype; i++) {
                Object.getOwnPropertyNames(obj).forEach(function (k) {
                    if (!/^[a-zA-Z_$][\w$]{0,55}$/.test(k) || names.indexOf(k) !== -1) return;
                    if (k === "FindChildInLayoutFile" || k === "FindPanelInThisOrParentLayoutFile") return;
                    if (/^(?:set|write|remove|delete|register|unregister|clear|save|add|dispatch)/i.test(k)) return;
                    if (/^(Get|Read|Load|Lookup|Find|List|Query|Enumerate)\w*(Bind|Key|Config|ConVar|Console|Command|CVar|File)\w*$/i.test(k)) {
                        readers.push(name + "." + k);
                    }
                    if (/(bind|key|config|setting|input|command|console|convar|cvar|vcfg|storage|file|action|glyph)/i.test(k)) names.push(k);
                });
                obj = Object.getPrototypeOf(obj);
            }
            surface.push(name + "=" + (names.slice(0, 20).join(",") || "-") + (names.length > 20 ? ",..." : ""));
        } catch (_) { surface.push(name + "=unreadable"); }
    }
    describe("$", $);
    describe("root", root);
    describe("settings", panel);
    describe("binder", row);
    describe("binding", root.FindChildTraverse("AMKMantleMulti"));
    describe("keyboard", panel.FindChildTraverse("KeyboardBindingComponent"));
    describe("glyph", row.FindChildTraverse("keyboardMainGlyph"));
    if (typeof globalThis !== "undefined") {
        try {
            var apis = Object.getOwnPropertyNames(globalThis).filter(function (name) {
                return /^(?:panorama|[a-zA-Z]\w{0,36}API|(?:Game|Engine|Convars|Citadel|Input|Key|Binding|Console|Settings)\w{0,36})$/.test(name);
            });
            surface.push("globals=" + (apis.slice(0, 40).join(",") || "-"));
            apis.filter(function (name) {
                return /game|citadel|key|bind|input|console|convar|setting|panorama|config|engine/i.test(name);
            }).slice(0, 16).forEach(function (name) {
                var d = Object.getOwnPropertyDescriptor(globalThis, name);
                if (d && d.get) surface.push(name + "=accessor");
                else if (d) describe(name, d.value);
            });
        } catch (_) { surface.push("globals=unreadable"); }
    } else surface.push("globals=unavailable");

    // A popup and its owning layout can have different search scopes.
    // Only attach event listeners to existing panels. Never read their text.
    function target(path, get) {
        try {
            var p = get();
            if (!p || consoleTargets.indexOf(p) >= 0) return;
            consoleTargets.push(p);
            targetPaths.push(path);
        } catch (_) {}
    }
    var consoleIds = ["EngineConsole", "ConsoleLog", "ConsoleText"];
    consoleIds.forEach(function (id) {
        target("tree." + id, function () { return root.FindChildTraverse(id); });
        if (typeof $.FindChildInContext === "function") {
            target("context." + id, function () { return $.FindChildInContext("#" + id); });
        }
        if (typeof panel.FindPanelInThisOrParentLayoutFile === "function") {
            target("parent." + id, function () { return panel.FindPanelInThisOrParentLayoutFile(id); });
        }
        if (typeof panel.FindChildInLayoutFile === "function") {
            target("layout." + id, function () { return panel.FindChildInLayoutFile(id); });
        }
    });
    target("class", function () { return root.FindChildrenWithClassTraverse("ConsolePanel")[0]; });

    // The queue notifications on Windows have no payload. The event may
    // nevertheless run in a different layout, or after a panel was created.
    // Check just once, without accessing console history or launching F7.
    var queueContext = "none";
    function inspectQueue() {
        if (queueContext !== "none") return;
        queueContext = "unavailable";
        var before = consoleTargets.length;
        try {
            var context = $.GetContextPanel();
            if (context && context.IsValid()) {
                queueContext = context === panel ? "settings" : context === root ? "root" : "other";
                var top = context;
                for (var i = 0; i < 12; i++) {
                    var parent = top.GetParent();
                    if (!parent || parent === top) break;
                    top = parent;
                }
                consoleIds.forEach(function (id) {
                    target("queue." + id, function () {
                        return top.id === id ? top : top.FindChildTraverse(id);
                    });
                });
                target("queue.class", function () {
                    return top.BHasClass("ConsolePanel") ? top : top.FindChildrenWithClassTraverse("ConsolePanel")[0];
                });
            }
        } catch (_) {}
        if (typeof $.FindChildInContext === "function") {
            consoleIds.forEach(function (id) {
                target("queue.context." + id, function () { return $.FindChildInContext("#" + id); });
            });
        }
        formats.push("[Jump] J29 queueContext=" + queueContext + " newTargets=" + (consoleTargets.length - before));
    }

    function clear() {
        readPositions = readReply = null;
        if (host) {
            try { if (host.IsValid()) host.DeleteAsync(0); } catch (_) {}
        }
        host = null;
        labels = {};
    }

    // The stock hints give us controls at the player's actual language and
    // binding settings. Try standalone command tokens in the same renderer,
    // always alongside an unbound name. No panel participates in input or flow.
    function begin(phase, token) {
        clear();
        notes = ["pass=" + phase];
        reports.push(notes);
        try {
            host = $.CreatePanel("Panel", panel, token + "_Hints");
            host.visible = false;
            host.hittest = host.hittestchildren = false;
            if (host.style) {
                try {
                    host.style.ignoreParentFlow = "true";
                    host.style.opacity = "0";
                    host.style.width = "1px";
                    host.style.height = "1px";
                    host.visible = true;
                } catch (_) { notes.push("host=collapsed"); }
            }
            if (!removing) {
                try { readPositions = beginIndexedJump(host, pair, "Mantle"); }
                catch (_) { notes.push("ordinal=error"); }
                // Only the archived J32 tests include the client Lua transport.
                if (typeof requestJumpConfig === "function") {
                    readReply = requestJumpConfig(host, pair, function (owner) { return owner === host && valid(); });
                }
            }
            function add(name, text, localize) {
                try {
                    var label = $.CreatePanel("Label", host, "AMK_" + name);
                    label.html = true;
                    if (localize || text.charAt(0) === "#") {
                        var local = $.Localize(text, label);
                        if (typeof local !== "string") {
                            notes.push(name + "Loc=unreadable");
                            return;
                        }
                        var kind = local === text ? "literal" : !local ? "empty" :
                            /[<{}]/.test(local) ? "markup" : "text";
                        if (!/^local(Bare|Percent|Bracket)/.test(name)) notes.push(name + "Loc=" + kind);
                        label.text = local || (localize ? "" : text);
                    } else label.text = text;
                    labels[name] = { panel: label, input: text };
                } catch (_) { notes.push(name + "=error"); }
            }
            add("first", "#Sandbox_Tutorial_Controls_Jump");
            add("hint", "#citadel_hint_mantle");
            add("base", "#Sandbox_Tutorial_Zipline_desc");
            [jumpActions.Mantle, "+amk_unassigned_control"].forEach(function (command, i) {
                var suffix = i ? "Control" : "";
                add("percent" + suffix, "[%" + command + "%]");
                add("dollar" + suffix, "$" + "{" + command + "}");
                // Direct label assignment left even the working native token
                // literal on Windows. Try the localization step separately.
                add("localPercent" + suffix, "%" + command + "%", true);
                add("localBracket" + suffix, "[%" + command + "%]", true);
            });
            // Compare the same three inputs through direct assignment,
            // localization and a compiled XML label. The known action tests
            // whether each route interprets binding markup at all.
            try {
                if (typeof host.BLoadLayoutSnippet === "function") {
                    var snippet = $.CreatePanel("Panel", host, "AMKFormats");
                    snippet.BLoadLayoutSnippet("AMKBindingFormats");
                } else notes.push("xml=unavailable");
            } catch (_) { notes.push("xml=error"); }
            ["Mantle", jumpActions.Mantle, "+amk_unassigned_control", jumpActions.Mantle.slice(1), "in_amk_unassigned_control"].forEach(function (value, i) {
                var suffix = ["Native", "Command", "Control", "Bare", "BareControl"][i];
                var text = "{g:citadel_binding:'" + value + "'}";
                if (i < 3) add("direct" + suffix, text);
                add("local" + suffix, text, true);
                var xml = host.FindChildTraverse("AMKXml" + suffix);
                if (xml) labels["xml" + suffix] = { panel: xml, input: text };
                var prompt = host.FindChildTraverse("AMKPrompt" + suffix);
                if (prompt) labels["prompt" + suffix] = { panel: prompt, prompt: true };
            });
        } catch (_) { notes.push("hints=unavailable"); clear(); }
    }

    function config(map, name, reply) {
        try {
            if (!map) {
                notes.push(name + "=no-map");
                return;
            }
            var keys = [], seen = Object.create(null);
            var invalid = Object.keys(map).some(function (raw) {
                var d = Object.getOwnPropertyDescriptor(map, raw);
                if (!d || typeof d.value !== "string") return true;
                var key = keyName(raw);
                if (key && (seen[key] || /^scancode0/i.test(raw))) return true;
                if (key) seen[key] = true;
                if (actionForCommand(d.value) !== "Mantle") {
                    return d.value.toLowerCase().indexOf(jumpActions.Mantle) >= 0;
                }
                if (!key) return true;
                keys.push(key);
                return false;
            });
            if (invalid) {
                notes.push(name + "=unsupported");
                return reply(name, null);
            }
            reply(name, keys, false, true);
        } catch (_) { notes.push(name + "=error"); }
    }

    function sample(reply) {
        function record(line) { formats.push("[Jump] J32 " + line); }
        if (!removing) {
            if (typeof traceJumpPrompts === "function") {
                // Keep diagnostic output outside the console capture interval.
                traceJumpPrompts(row, labels, function (line) { formats.push("[Jump] J33 " + line); });
            }
            try { readJumpText(row, host, pair, reply, record); }
            catch (_) { record("text=unavailable"); }
            try { readJumpCommands(pair, reply, record); }
            catch (_) { record("reverse=unavailable"); }
        }
        var samples = {};
        Object.keys(labels).forEach(function (name) {
            try {
                var l = labels[name];
                var parent = l.prompt ? l.panel.FindChildTraverse("KeyboardBindingComponent") : l.panel;
                if (!parent) return;
                var glyphs = parent.FindChildrenWithClassTraverse("KeyboardGlyph");
                // Only the two stock positions can stand for empty fields.
                // Never compact a broken template or an unreadable glyph.
                if (l.prompt) {
                    if (!parent.visible || parent.BHasClass("Hide") || !l.panel.visible || l.panel.BHasClass("Hide")) return;
                    var main = parent.FindChildTraverse("MainBind");
                    var other = parent.FindChildTraverse("SecondaryBind");
                    if (!main || !other || glyphs.length !== 2 || glyphs.indexOf(main) < 0 ||
                            glyphs.indexOf(other) < 0 || !main.FindChildTraverse("MainGlyph") ||
                            !other.FindChildTraverse("MainGlyph")) return;
                    glyphs = read(other) ? [main, other] : read(main) ? [main] : [];
                }
                var keys = glyphs.map(function (g) { return promptKey(g, parent); }).filter(Boolean);
                var text = l.prompt ? "" : l.panel.text;
                var state = "empty";
                if (glyphs.length) state = "glyphs-" + glyphs.length;
                else if (typeof text !== "string") state = "unreadable";
                else if (text === l.input) state = "literal";
                else if (text) {
                    if ((name === "percent" || name === "localBracket") && /^\[[^\[\]]+\]$/.test(text)) text = text.slice(1, -1);
                    state = /[<{}]/.test(text) ? "markup" : "text";
                    // Never interpret localized prose as key names. A raw
                    // command expansion must be a whole list, not a substring.
                    if (name !== "hint" && name !== "base" &&
                            /^[a-z0-9]+(?:(?:\s*[,/|]\s*|\s+or\s+)[a-z0-9]+){0,3}$/i.test(text)) {
                        var parts = text.split(/\s*[,/|]\s*|\s+or\s+/i).map(keyName);
                        if (parts.every(Boolean)) keys = parts;
                    }
                }
                if (keys.some(function (k) { return !allowed(k); }) || keys.length > 4 ||
                        (glyphs.length && glyphs.length !== keys.length)) {
                    notes.push(name + "=" + state + "-partial");
                    return;
                }
                if (!/^(direct|local|xml|prompt)/.test(name)) {
                    notes.push(name + "=" + state + (keys.length ? "[" + keys.join(",") + "]" : ""));
                }
                samples[name] = { keys: keys, state: state };
            } catch (_) { notes.push(name + "=error"); }
        });
        function startsWithPair(keys) { return keys[0] === pair[0] && keys[1] === pair[1]; }
        function summary(name) {
            var item = samples[name];
            if (!item) return "unknown";
            return item.state + (item.keys.length ? "[" + item.keys.join(",") + "]" : "");
        }
        ["direct", "local", "xml"].forEach(function (route) {
            var fields = ["Native", "Command", "Control"].map(function (suffix) {
                return summary(route + suffix);
            });
            // JSConsoleOutput can echo our own diagnostics during a lookup.
            formats.push("[Jump] J24 format=" + route + " native=" + fields[0] +
                " command=" + fields[1] + " control=" + fields[2]);
        });
        // Require the same renderer to reproduce this player's native keys
        // and reject a fictitious command. Never turn a lone fallback key,
        // a native alias or a mixture of the two sources into an extra pair.
        var native = pair.filter(Boolean);
        function unassigned(item) {
            return item && /^(literal|empty)$/.test(item.state);
        }
        function check(route, suffix) {
            var id = route + suffix;
            var controlId = (suffix === "Command" ? route : id) + "Control";
            var positive = samples[route + "Native"], result = samples[id], control = samples[controlId];
            var reason;
            if (!positive || !/^glyphs-/.test(positive.state) || positive.keys.join("|") !== native.join("|")) {
                reason = "native-mismatch";
            } else if (!unassigned(control)) reason = "control-mismatch";
            // Compare the two command spellings only with both matching
            // controls present. An incomplete snippet cannot prove a pair.
            else if ((suffix === "Command" || suffix === "Bare") &&
                    (!unassigned(samples[route + "Control"]) || !unassigned(samples[route + "BareControl"]))) {
                reason = "control-mismatch";
            } else if (!result || result.keys.length < 2) reason = "no-pair";
            else if (result.keys.some(function (k) { return native.indexOf(k) >= 0; })) reason = "native-alias";
            else {
                reason = "candidate";
                reply(id, result.keys, false);
            }
            formats.push("[Jump] J28 " + id + " native=" + summary(route + "Native") +
                " command=" + summary(id) + " control=" + summary(controlId) + " result=" + reason);
        }
        check("prompt", "Command");
        check("prompt", "Bare");
        check("xml", "Command");
        check("xml", "Bare");
        check("local", "Command");
        check("local", "Bare");
        check("local", "Percent");
        check("local", "Bracket");
        // Default.Mantle and the explicitly first-only label are controls.
        // Only the current action can extend the native pair.
        var hint = samples.hint && samples.hint.keys;
        if (hint && hint.length > 2 && startsWithPair(hint)) reply("hint", hint, false);
        ["percent", "dollar", "direct"].forEach(function (name) {
            var result = samples[name === "direct" ? "directCommand" : name], control = samples[name + "Control"];
            if (!result || !control || !/^(literal|empty)$/.test(control.state)) return;
            // Many formatters return only the first key. Never infer a second
            // key or assume a single expansion is the complete engine list.
            var keys = result.keys;
            if (keys.length < 2) return;
            if (keys.some(function (k) { return pair.indexOf(k) >= 0; })) {
                if (!startsWithPair(keys) || keys.length === 2) return;
            }
            reply(name, keys, false);
        });
        try {
            if (readPositions) readPositions(reply, function (line) { formats.push(line); });
        } catch (_) { formats.push("[Jump] J31 ordinal=error"); }
        var status = "unavailable", parts = "";
        var count = visitJumpTables(function (map, name, malformed) {
            if (malformed) {
                notes.push(name + "=schema");
                return reply(name, null);
            }
            config(map, name, reply);
        });
        if (!count) notes.push("config=unavailable");
        try {
            if (readReply) status = readReply(reply, function (detail) { parts = detail; });
        } catch (_) { status = "unreadable"; }
        if (/^(?:ambiguous|disagreement|schema|invalid)$/.test(status)) reply("vcfg", null);
        if (typeof requestJumpConfig === "function") {
            formats.push("[Jump] J32 " + notes[0] + " jsReaders=" + count + " bridge=" + status + parts);
        } else {
            formats.push("[Jump] J33 " + notes[0] + " jsReaders=" + count);
        }
        clear();
    }

    function report(reason, brief) {
        clear();
        formats.forEach(function (line) {
            if (!brief || /^\[Jump\] J(29|31|32|33) /.test(line)) $.Msg(line);
        });
        $.Msg("[Jump] J32 result=" + reason + " passes=" + reports.length);
        if (brief) return;
        $.Msg("[Jump] J17 targets=" + (targetPaths.join(",") || "-") + " native=" + initial);
        surface.forEach(function (line) { $.Msg("[Jump] J17 api " + line); });
        reports.forEach(function (line) { $.Msg("[Jump] J17 " + line.join(" ")); });
        $.Msg("[Jump] J17 done=" + reason + " passes=" + reports.length);
    }
    return { targets: consoleTargets, inspectQueue: inspectQueue, readers: readers.slice(0, 12).join(",") || "-",
        begin: begin, sample: sample, report: report, clear: clear,
        note: function (text) { notes.push(text); } };
}
