// J50. Loaded only by PopupKeybindMap. All state dies with this bounded
// observation. No hooks, input, UI writes, shared cache or editor callbacks.
(function () {
    "use strict";
    var popup, session, previous, total = 0, stage = "init", ticks = 0, idle = 0, lines = 0, epochs = 0;
    var jumps, right, empty, space, subtitle, errors = 0, stopped = false;
    var fields = ["command", "bind_key_command", "bind_name", "bind", "action", "setting", "command_name"];
    var identities = ["buttoncode", "scancode", "key_name", "key"];
    var roles = ["Group", "Row", "Command", "Setting", "Scopes", "ScopeIcon", "HeroCount", "Chord"];
    var labels = ["KeyLabel", "SecondaryLabel", "KeyImage", "ChordModifiers", "KeyboardLetter", "KeyboardButtonImage"];
    var methods = ["GetBindingForKey", "GetCommandForKey"];

    function log(line) {
        if (lines++ < 36) $.Msg("[Jump] J50 map " + line);
    }
    function finish(reason) {
        var summary = session ? checkLabel(session) : "";
        stopped = true;
        session = previous = popup = null;
        $.Msg("[Jump] J50 map end=" + reason + " ticks=" + ticks + " reports=" + total +
            " errors=" + errors + " cleanup=stopped" + summary);
    }
    function clean(s) { return typeof s === "string" ? s.trim().toLowerCase() : ""; }
    function localized(token, node) {
        try {
            var v = clean(node ? $.Localize(token, node) : $.Localize(token));
            return v !== token && v.indexOf("#") !== 0 && v.indexOf("{") < 0 ? v : "";
        } catch (_) { errors++; return ""; }
    }
    function scan(n) {
        if (n === 44) return "space";
        if (n === 42) return "backspace";
        return n >= 4 && n <= 39 ? "abcdefghijklmnopqrstuvwxyz1234567890".charAt(n - 4) : "";
    }
    function keyName(value) {
        var s = clean(value), code = /^scancode(\d+)$/.exec(s);
        if (code) return scan(+code[1]);
        if (s === "spacebar" || (s && s === space)) return "space";
        return /^(?:[a-z0-9]|space|backspace)$/.test(s) ? s : "";
    }
    function flag(p, name) { return !!p && p.BHasClass(name); }
    function find(p, id) { return p && p.FindChildTraverse(id); }
    function visible(p) {
        return p && p.IsValid() && p.visible === true && !flag(p, "Hidden") && !flag(p, "Hide");
    }
    function path(p, end, shown) {
        for (var depth = 0; p && depth < 24; depth++, p = p.GetParent()) {
            if (!p.IsValid() || (shown && !visible(p))) return false;
            if (p === end) return true;
        }
        return false;
    }
    function glyph(p) {
        var main = find(p, "MainGlyph"), letter = find(main, "KeyboardLetter");
        return letter && path(letter, p, true) && !flag(p, "HasModifierKey") ? keyName(letter.text) : "";
    }

    // Native panel primitives above are the same ones used by the editor.
    // For optional fields/methods require a data descriptor. Never execute
    // an accessor, stringify a native object or print a value from a panel.
    function member(p, name, data) {
        try {
            for (var i = 0; p && p !== Object.prototype && i < 6; i++, p = Object.getPrototypeOf(p)) {
                var d = Object.getOwnPropertyDescriptor(p, name);
                if (!d) continue;
                if (Object.prototype.hasOwnProperty.call(d, "value")) return d.value;
                data.blocked++;
                return;
            }
        } catch (_) { data.failed++; errors++; }
    }
    function read(fn, p, args, data) {
        if (typeof fn !== "function") return;
        try { return fn.apply(p, args); }
        catch (_) { data.failed++; errors++; }
    }
    function evidence() {
        return {nodes: [], trace: [], hits: [], idTrace: [], numberSites: 0, numberReads: 0, numberIssues: 0, flags: {}, names: [], codes: [], blocked: 0, failed: 0,
            clipped: false, attrs: 0, props: 0, vars: 0, readers: 0, bad: 0, blanks: 0, hidden: 0,
            rows: 0, commands: 0, chord: false, scoped: false, mixed: false, noBinds: false};
    }
    function classify(s) {
        if (s === "+in_mantle") return "exact";
        if (s === "mantle" || s === "#citadel_keybind_mantle" || (s && s === jumps)) return "jump";
        if (s === "moveright" || s === "#citadel_keybind_right" || (s && s === right)) return "right";
        if (s && (s === empty || s === "#citadel_keybind_map_no_command_bound")) return "empty-label";
        if (s.indexOf("+in_mantle") >= 0) return "compound";
        if (/^[+-][a-z0-9_]+$/.test(s)) return "other-cmd";
        return s ? "other" : "";
    }
    function record(data, source, value, hidden) {
        if (value == null) return;
        if (typeof value !== "string" && typeof value !== "number") { data.bad++; return; }
        var s = String(value);
        if (s.length > 256 || /[\x00-\x1f]/.test(s)) { data.bad++; return; }
        s = clean(s);
        if (!s) { data.blanks++; return; }
        var kind = classify(s);
        data.trace.push([source, s, hidden]);
        data.hits.push({kind: kind, source: (hidden ? "hidden." : "") + source});
    }
    function role(p) {
        if (labels.indexOf(p.id) >= 0) return p.id;
        if (p.id === "KeybindMapTooltipCaption") return "Caption";
        if (p.id === "ModifierCombinerLabel") return "Combiner";
        if (/^ChordMod(Shift|Alt|Ctrl)$/.test(p.id)) return "Modifier";
        if (p.id === "KeyGlyph") return "Glyph";
        if (p.id === "KeybindMapTooltipGroups") return "Groups";
        if (flag(p, "KeybindMapKey")) return "Key";
        for (var i = 0; i < roles.length; i++) {
            if (flag(p, "KeybindMapTooltip" + roles[i])) return roles[i];
        }
        return "child";
    }
    function identity(d, name, value) {
        if (typeof value !== "string" && typeof value !== "number") return;
        var v = String(value).trim();
        if (!v || v.length > 40) return;
        var key = name === "scancode" ? (/^(?:scancode)?\d+$/i.test(v) ? scan(+v.replace(/^scancode/i, "")) : "") :
            name === "buttoncode" && /^\d+$/.test(v) ? "" : keyName(v);
        d.trace.push([name, v]);
        if (name === "buttoncode") d.flags.button = true;
        if (name === "scancode" || /^scancode\d+$/i.test(v)) {
            d.flags.scan = true;
            if (!key) d.flags.unknownScan = true;
        }
        if (key) d.codes.push(key);
    }
    // Settings Share uses numeric action IDs. A reader that always returns
    // zero (or a supplied default) must not appear to have found one.
    function actionIDs(p, d, source, hidden) {
        if (!/^(Key|Groups|Group|Row|Command|Setting)$/.test(source)) return;
        d.numberSites++;
        var state = evidence(), fn = member(p, "GetAttributeInt", state);
        if (typeof fn === "function") {
            var absent = read(fn, p, ["amk50_missing", 173], state);
            if (absent === 173 && !state.failed) {
                d.numberReads++;
                ["command", "bind", "action", "setting"].forEach(function (field) {
                    if (state.failed || state.bad) return;
                    var v = read(fn, p, [field, 173], state);
                    if (v === 173 || state.failed) return;
                    if (!Number.isInteger(v) || v < -2147483648 || v > 4294967295) {
                        state.bad++;
                        return;
                    }
                    if (!v) return;
                    if (read(fn, p, [field, 179], state) !== v) { state.bad++; return; }
                    d.idTrace.push([(hidden ? "hidden." : "") + source + "." + field, v]);
                });
            } else state.bad++;
        }
        if (state.failed || state.blocked || state.bad) d.numberIssues++;
    }
    function actionLabel(d) {
        if (!d.numberSites) return "no-sites";
        var found = [];
        d.idTrace.forEach(function (pair) {
            var kind = pair[1] === 0x7d225076 ? "jump" : pair[1] === 0x67b0b028 ? "right" : "";
            if (kind) found.push(kind + "@" + pair[0]);
        });
        var label = found.length ? found.slice(0, 2).join("+") + (found.length > 2 ? "+more" : "") :
            d.idTrace.length ? "other" : d.numberReads ? "none" : "unsupported";
        return label + (d.numberIssues ? "+limited" : "");
    }
    function inspect(p, d, hidden, tip) {
        var r = role(p), type = p.paneltype, id = p.id;
        d.nodes.push(p);
        actionIDs(p, d, r, hidden);
        d.trace.push([r, type, id, hidden]);
        d.flags[r] = true;
        if (hidden) d.hidden++;
        if (r === "Row") d.rows++;
        if (r === "Command") d.commands++;
        if (r === "Chord" || flag(p, "HasModifierKey") || (r === "ChordModifiers" && flag(p, "Shown")) ||
            (!hidden && flag(p, "ChordModifier") && flag(p, "Used") && flag(p.GetParent(), "Shown"))) d.chord = true;
        if (!hidden && (r === "HeroCount" || (r === "ScopeIcon" && !flag(p, "DefaultHeroIcon")))) d.scoped = true;
        if (flag(p, "Legend") || flag(p, "OtherKeys") || flag(p, "MissingBinds")) d.mixed = true;
        if (flag(p, "NoBinds") && !hidden) d.noBinds = true;
        var text = type === "Label" || /^(Command|Setting|Caption|KeyLabel|KeyboardLetter|SecondaryLabel)$/.test(r) ?
            p.text : undefined;
        if (!tip && !hidden && (r === "KeyLabel" || (r === "KeyboardLetter" &&
            p.GetParent() && p.GetParent().GetParent() && p.GetParent().GetParent().id === "MainGlyph"))) {
            var name = keyName(text);
            if (name) d.names.push(name);
        }
        if (r === "SecondaryLabel" || r === "KeyboardLetter" || r === "KeyLabel" || id === "OtherKeysTitle")
            d.trace.push(clean(text));
        else if (text) record(d, r + ".text", text, hidden);
        var attr = member(p, "GetAttributeString", d), variable = member(p, "GetDialogVariable", d);
        if (typeof attr === "function") d.attrs++;
        if (typeof variable === "function") d.vars++;
        fields.forEach(function (field) {
            var v = member(p, field, d);
            if (v !== undefined && typeof v !== "function") {
                d.props++;
                record(d, r + ".prop." + field, v, hidden);
            }
            var a = read(attr, p, [field, "amk50_missing"], d);
            if (a !== "amk50_missing") record(d, r + ".attr." + field, a, hidden);
            record(d, r + ".var." + field, read(variable, p, [field], d), hidden);
        });
        if (!tip && (r === "Key" || r === "KeyLabel" || r === "KeyboardLetter" || r === "KeyImage" ||
            flag(p, "KeyboardGlyph"))) {
            identities.forEach(function (field) {
                identity(d, field, member(p, field, d));
                identity(d, field, read(attr, p, [field, ""], d));
            });
            var integer = member(p, "GetAttributeInt", d);
            ["scancode", "buttoncode"].forEach(function (field) {
                var v = read(integer, p, [field, -1], d);
                if (typeof v === "number" && v > 0) identity(d, field, v);
            });
            var mod = read(attr, p, ["modifierbuttoncode", ""], d);
            if (mod && mod !== "0") d.chord = true;
        }
        if (/^(Key|Row|Command|Setting|Caption|Groups)$/.test(r)) {
            var local = localized("#citadel_keybind_popup_subtitle", p);
            if (local && local !== subtitle) record(d, r + ".subtitle", local, hidden);
        }
    }
    function visit(p, d, hidden, tip, depth) {
        var limit = tip ? 96 : 24;
        if (depth > 10 || d.nodes.length >= limit) { d.clipped = true; return; }
        if (!p || !p.IsValid()) { d.failed++; errors++; d.clipped = true; return; }
        hidden = hidden || !visible(p);
        inspect(p, d, hidden, tip);
        var children = typeof p.Children === "function" ? p.Children() : null;
        var count = children ? children.length : p.GetChildCount();
        if (!(count >= 0)) { d.failed++; errors++; return; }
        for (var i = 0; i < count; i++) {
            if (d.nodes.length >= limit || d.clipped) { d.clipped = true; break; }
            visit(children ? children[i] : p.GetChild(i), d, hidden, tip, depth + 1);
        }
    }
    function probeReaders(d, key) {
        if (!key) return;
        d.nodes.forEach(function (p) {
            methods.forEach(function (name) {
                var fn = member(p, name, d);
                if (typeof fn !== "function") return;
                if (++d.readers > 6) { d.clipped = true; return; }
                var before = d.failed;
                var sentinel = read(fn, p, ["amk50_missing"], d);
                if (before !== d.failed || (sentinel != null && sentinel !== "" && sentinel !== false)) {
                    d.bad++;
                    return;
                }
                record(d, role(p) + "." + name, read(fn, p, [key], d), !path(p, d.nodes[0], true));
            });
        });
    }
    // GetAttributeString can exist even when a bind declared in the XML
    // is consumed by native code. Never promote this to a command check.
    function attributeControl(panel, field, expected) {
        if (!panel) return "missing";
        var d = evidence(), fn = member(panel, "GetAttributeString", d);
        if (d.failed) return "inaccessible";
        if (d.blocked) return "accessor";
        if (typeof fn !== "function") return "unsupported";
        var v = read(fn, panel, [field, "amk50_absent"], d);
        var absent = read(fn, panel, ["amk50_missing", "amk50_absent"], d);
        if (d.failed) return "inaccessible";
        if (absent !== "amk50_absent") return "rejected";
        return v === expected ? "ok" : v === "amk50_absent" ? "unreadable" : "different";
    }

    // The two leaf lookups are also hypotheses on the three *live owners*.
    // Compare the caller's legend with a US-position spelling. A guessed
    // scancode never overrides a legend or establishes a physical key.
    function positionAlias(key) {
        if (key === "space") return "scancode44";
        if (key === "backspace") return "scancode42";
        var n = "abcdefghijklmnopqrstuvwxyz1234567890".indexOf(key);
        return n < 0 ? "" : "scancode" + (n + 4);
    }
    function queryHost(panel, fn, key, d, trace) {
        function query(name) {
            if (d.failed || d.bad) return;
            var v = read(fn, panel, [name], d);
            if (v == null || v === false) return;
            if (typeof v !== "string" || v.length > 256 || /[\x00-\x1f]/.test(v)) {
                d.bad++;
                return;
            }
            return clean(v);
        }
        var conflict = false;
        function both(name) {
            var lower = query(name), upper = name.toUpperCase() === name ? lower : query(name.toUpperCase());
            if (lower && upper && lower !== upper) conflict = true;
            trace.push([lower, upper]);
            return lower || upper || (lower === "" || upper === "" ? "" : undefined);
        }
        var missing = both("amk50_missing");
        if (d.failed) return "inaccessible";
        if (d.bad || missing) return "rejected";
        var up = both("uparrow"), left = both("leftarrow");
        var named = both(key), coded = both(positionAlias(key));
        if (d.failed) return "inaccessible";
        if (d.bad) return "invalid";
        if (conflict) return "case-conflict";
        var check = up === "+turnup" && left === "+turnleft" ? "arrows-ok" : "arrows-unverified";
        if (named && coded && named !== coded) return check + ".conflict";
        if (!named && !coded) return check + (named === "" || coded === "" ? ".blank" : ".unanswered");
        return check + "." + (named && coded ? "both" : named ? "name" : "position") +
            "." + classify(named || coded);
    }
    function hostSample(s, key) {
        var results = [], trace = [];
        [popup, s.board.view, s.board.keyboard].forEach(function (panel, i) {
            var role = ["popup", "view", "keyboard"][i];
            methods.forEach(function (method, j) {
                var d = evidence(), fn = member(panel, method, d);
                var status = d.failed ? "inaccessible" : d.blocked ? "accessor" : "";
                if (typeof fn === "function") status = key ? queryHost(panel, fn, key, d, trace) : "present";
                if (status) results.push(role + (j ? ".command." : ".binding.") + status);
            });
        });
        return {label: results.join(",") || "no-reader", trace: JSON.stringify(trace)};
    }

    function compareHost(a, b) {
        if (!a || !b) return "unsampled";
        return a.label === b.label && a.trace === b.trace ? "same" : "changed";
    }
    function keySample(p) {
        var d = evidence();
        d.bound = flag(p, "Bound");
        d.reserved = flag(p, "Reserved");
        d.textKey = flag(p, "KeybindMapTextKey");
        d.type = /^(Panel|Button|CitadelKeyboardGlyph|Label|KeybindMapKey)$/.test(p.paneltype) ? p.paneltype : "other";
        d.hasId = !!p.id;
        try {
            visit(p, d, false, false, 0);
            var id = keyName(p.id);
            if (id) d.names.push(id);
            var key = d.codes[0] || d.names[0];
            var conflict = d.names.concat(d.codes).some(function (name) { return name !== key; });
            d.identity = conflict ? "conflict" : !key ? "unknown" : d.flags.unknownScan ? "unsupported-scan" :
                d.flags.scan ? "scan" : d.codes.length ? "named" : "legend";
            if (!conflict && visible(p) && !d.flags.unknownScan && p.id !== "OtherKeys") d.key = key;
            probeReaders(d, d.key);
        } catch (_) { d.failed++; errors++; }
        return d;
    }

    function sameNodes(a, b) {
        return a.length === b.length && a.every(function (p, i) { return p === b[i]; });
    }
    // Across visits the cached, hidden "no command" caption can fill in
    // behind an unchanged command row. Preserve every other hidden clue.
    function cachedCaption(item) {
        return item[0] === "Caption.text" && item[2] && classify(item[1]) === "empty-label";
    }
    function traceOf(d, repeat) {
        return JSON.stringify(repeat ? d.trace.filter(function (v) { return !cachedCaption(v); }) : d.trace);
    }
    function stable(a, b, regenerated) {
        return a && b && (regenerated || sameNodes(a.nodes, b.nodes)) && a.key === b.key && a.bound === b.bound &&
            a.reserved === b.reserved && a.chord === b.chord && a.scoped === b.scoped &&
            a.noBinds === b.noBinds && a.mixed === b.mixed && a.failed === b.failed &&
            a.blocked === b.blocked && a.bad === b.bad && a.clipped === b.clipped &&
            a.flags.visibleEmpty === b.flags.visibleEmpty && a.readers === b.readers && a.blanks === b.blanks &&
            a.attrs === b.attrs && a.props === b.props && a.vars === b.vars &&
            a.numberReads === b.numberReads && a.numberIssues === b.numberIssues &&
            JSON.stringify(a.idTrace) === JSON.stringify(b.idTrace) &&
            traceOf(a, regenerated) === traceOf(b, regenerated);
    }
    function has(d, kind) { return d && d.hits.some(function (h) { return h.kind === kind; }); }
    function limited(d) { return !d || d.failed || d.bad || d.clipped || d.blocked; }
    function clue(d) {
        if (!d) return "unsampled";
        if (!d.nodes.length) return d.failed ? "inaccessible" : "unsampled";
        var order = ["exact", "compound", "other-cmd", "jump", "right", "empty-label", "other"];
        var hits = [];
        order.forEach(function (kind) {
            var h = d.hits.find(function (hit) { return hit.kind === kind; });
            if (h) hits.push(kind + "@" + h.source);
        });
        if (hits.length) return hits.slice(0, 2).join("+") + (hits.length > 2 ? "+more" : "");
        return d.failed ? "inaccessible" : d.blocked ? "accessor" : d.bad ? "rejected" :
            d.clipped ? "partial" : d.blanks ? "blank" : d.readers ? "unanswered" :
            !d.attrs && !d.vars && !d.props ? "unsupported" : "no-reader";
    }
    function coverage(d) {
        return d.nodes.length + "/" + d.attrs + "/" + d.props + "/" + d.vars + "/" + d.readers +
            " blocked=" + d.blocked + " bad=" + d.bad + " errors=" + d.failed + " cut=" + +d.clipped;
    }
    function occupancy(d) { return d ? (d.bound ? "bound" : "no-flag") + (d.reserved ? "+reserved" : "") : "?"; }

    function owner() {
        if (!popup || !popup.IsValid()) return {reason: "destroyed"};
        if (popup.paneltype === "PopupSettingsSharePreview" || find(popup, "PreviewKeybindMap"))
            return {reason: "share"};
        if (popup.paneltype !== "PopupKeybindMap") return {reason: "wrong-popup"};
        var manager, p = popup, depth = 0;
        while (p && depth++ < 24) {
            if (!visible(p)) return {reason: "hidden"};
            if (p.paneltype === "PopupSettingsSharePreview") return {reason: "share"};
            if (p.id === "PopupManager") manager = p;
            p = p.GetParent();
        }
        if (p) return {reason: "ancestry-limit"};
        var view = find(popup, "KeybindMapView"), keyboard = find(view, "KeybindMapKeyboard");
        if (!view || !find(popup, "KeybindMapFooter")) return {reason: "missing-view-or-footer"};
        if (view.paneltype !== "CitadelKeybindMapView" || flag(view, "NotClickable")) return {reason: "wrong-view"};
        if (!keyboard) return {reason: "missing-keyboard"};
        if (!path(keyboard, view, true) || !path(view, popup, true)) return {reason: "hidden-or-stale"};
        if (typeof keyboard.FindChildrenWithClassTraverse !== "function") return {reason: "unsupported-keyboard"};
        var keys = keyboard.FindChildrenWithClassTraverse("KeybindMapKey");
        if (!keys || typeof keys.length !== "number") return {reason: "inaccessible-keyboard"};
        if (!keys.length) return {reason: "uninitialized"};
        if (keys.length > 160) return {reason: "key-limit"};
        var windowPanel = manager && manager.GetParent();
        var tips = windowPanel && windowPanel.FindChild("TooltipManager");
        if (tips && (tips.GetParent() !== windowPanel || !tips.IsValid())) tips = null;
        var icon = find(popup, "ScopeIcon");
        var scope = flag(popup, "HeroSettingsEnabled") ? flag(icon, "DefaultHeroIcon") ? "default-icon" : "hero" : "base-hint";
        return {keyboard: keyboard, view: view, keys: keys, manager: manager, tips: tips,
            scope: scope, chord: flag(popup, "ShowingChords")};
    }
    function sameBoard(a, b) {
        return a && b && a.keyboard === b.keyboard && a.view === b.view && a.manager === b.manager &&
            a.tips === b.tips && a.scope === b.scope && a.chord === b.chord && sameNodes(a.keys, b.keys);
    }
    function controls(manager) {
        if (!manager || manager.FindChildrenWithClassTraverse("PopupPanel").some(function (other) {
            return other !== popup && other.paneltype === "PopupKeybindMap" && path(other, manager, true);
        })) return [];
        var row = find(manager, "MantleBinder"), other = find(manager, "MoveRightBinder");
        var settings = row;
        for (var i = 0; settings && settings.paneltype !== "PopupSettings" && i < 16; i++)
            settings = settings.GetParent();
        if (!settings || settings.paneltype !== "PopupSettings" || !path(settings, manager, true) ||
            !flag(settings, "SettingsPopupVisible") || flag(settings, "lookingAtUnitSpecificBinds") ||
            !other || !path(other, settings, false) || !flag(row, "hasPrimaryBinding") ||
            !flag(row, "hasSecondaryBinding") || !flag(other, "hasPrimaryBinding")) return [];
        var names = [glyph(find(row, "keyboardMainGlyph")), glyph(find(row, "keyboardSecondaryGlyph")),
            glyph(find(other, "keyboardMainGlyph"))];
        return names.every(function (k, n) { return k && names.indexOf(k) === n; }) ? names : [];
    }
    function wrappers(s) {
        var list = s.board.tips && s.board.tips.FindChildrenWithClassTraverse("TooltipContainer");
        if (!list) return {state: s.board.tips ? "unsupported" : "missing-manager"};
        if (list.length > 32) return {state: "limit"};
        var active = [], cached = false;
        list.forEach(function (p) {
            if (!find(p, "KeybindMapTooltipBody")) return;
            if (flag(p, "TooltipVisible") && path(p, s.board.tips, true)) active.push(p);
            else cached = true;
        });
        if (active.length !== 1) return {state: active.length ? "multiple" : cached ? "cached" : "missing"};
        var box = active[0], contents = find(box, "Contents"), body = find(contents, "KeybindMapTooltipBody");
        var cap = find(body, "KeyGlyph"), groups = find(body, "KeybindMapTooltipGroups");
        var info = {box: box, body: body, contents: contents, groups: groups, cap: cap, name: glyph(cap)};
        if (!body || !cap || !groups || !path(body, box, true) || !path(cap, body, true)) info.state = "partial";
        else if ([box, contents, body].some(function (p) {
            return ["Legend", "MissingBinds", "OtherKeys", "BindKeyTooltip", "MissingBindsTooltip"].some(function (c) {
                return flag(p, c);
            });
        })) info.state = "unrelated";
        else info.state = "visible";
        return info;
    }
    function tipSample(t, key) {
        var d = evidence();
        if (t.body) {
            try {
                inspect(t.box, d, false, true);
                inspect(t.contents, d, false, true);
                visit(t.body, d, false, true, 0);
                probeReaders(d, key);
                // A caption or hidden attribute cannot calibrate the visible
                // assignment. Require the native hierarchy and live text.
                var caption = find(t.body, "KeybindMapTooltipCaption");
                d.flags.visibleEmpty = [t.box, t.contents, t.body].some(function (p) { return flag(p, "HasCaption"); }) &&
                    path(caption, t.body, true) && classify(clean(caption.text)) === "empty-label";
                d.nodes.forEach(function (node) {
                    if (role(node) !== "Command" || !path(node, t.groups, true)) return;
                    for (var parent = node.GetParent(); parent && parent !== t.groups; parent = parent.GetParent()) {
                        if (role(parent) === "Row") {
                            var kind = classify(clean(node.text));
                            if (kind === "jump" || kind === "right") d.flags[kind] = true;
                            break;
                        }
                    }
                });
            } catch (_) { d.failed++; errors++; }
        }
        return d;
    }
    function hovered(s, t) {
        var found = [], off = [], count = 0, d = evidence(), target, mismatch = false;
        s.board.keys.forEach(function (k) {
            var fn = member(k, "BHasHoverStyle", d);
            var on = read(fn, k, [], d);
            if (typeof on === "boolean") count++;
            if (on === true) found.push(k);
            if (on === false) off.push(k);
        });
        if (t.box) {
            [t.box, t.contents].forEach(function (p) {
                if (!p) return;
                var result = read(member(p, "GetTooltipTarget", d), p, [], d);
                if (result == null) return;
                var key = s.board.keys.find(function (k) {
                    return k === result || (typeof result.IsValid === "function" && path(result, k, true));
                });
                if (!key || (target && target !== key)) mismatch = true;
                else target = key;
            });
        }
        var complete = count === s.board.keys.length;
        if (off.indexOf(target) >= 0) mismatch = true;
        var node = found.length === 1 ? found[0] : !found.length ? target : null;
        var mode = complete && found.length ? "hover" : target ? "target" : count ? "partial" : "unsupported";
        if (!node && t.state === "visible" && t.name && s.byName[t.name] && !mismatch) {
            node = s.byName[t.name];
            mode = "glyph-only";
        }
        if (node && !path(node, s.board.keyboard, true)) node = null;
        return {node: node, mode: mode, target: target && target === node ? "match" : "unknown",
            blocked: d.blocked, failed: d.failed, count: count, multiple: found.length > 1,
            mismatch: mismatch || !!(target && node !== target), inactive: !found.length && (t.state === "missing" || t.state === "cached")};
    }

    // Two bounded passes capture the same generated children before a player
    // dwells on a key. Keep sample data local, logging aggregate coverage only.
    function begin(board) {
        var s = {board: board, retries: 0, before: [], byName: Object.create(null), at: 0, quiet: true,
            history: new Map(),
            checks: ["pending", "pending", "pending"], last: {}, native: controls(board.manager)};
        session = s;
        log("epoch=" + (++epochs) + " popup=live view=CitadelKeybindMapView keyboard=instantiated keys=" +
            board.keys.length + " manager=" + (board.manager ? "ancestor" : "missing") + " tips=" +
            (board.tips ? "sibling" : "missing") + " scope=" + board.scope + " chords=" + +board.chord);
    }
    function eligible(s, key) {
        var node = s.byName[key], pre = s.before[s.board.keys.indexOf(node)];
        return !!(node && pre && pre.stable && pre.shown && !limited(pre) && !pre.reserved &&
            !pre.chord && !pre.scoped && !pre.mixed && path(node, s.board.keyboard, true));
    }
    // A keyboard layout change can relabel existing nodes without changing
    // panel identity. Recheck visible main legends, without probing readers.
    function legend(node, keyboard) {
        if (!path(node, keyboard, true)) return "";
        var label = find(node, "KeyLabel"), letter = find(node, "KeyboardLetter");
        var parent = letter && letter.GetParent();
        return [keyName(node.id), path(label, node, true) ? keyName(label.text) : "",
            parent && parent.GetParent() && parent.GetParent().id === "MainGlyph" &&
            path(letter, node, true) ? keyName(letter.text) : ""].join("/");
    }
    function controlStatus(s) {
        if (s.board.chord || s.board.scope === "hero") return "scope";
        if (s.native.length !== 3 || s.native.join() !== controls(s.board.manager).join()) return "settings";
        if (!s.native.every(function (key) { return eligible(s, key); })) return "control-key";
        if (s.usable < 26) return "coverage";
        if (s.board.keys.some(function (node, i) {
            return legend(node, s.board.keyboard) !== s.before[i].legend;
        })) return "layout-changed";
        return "ready";
    }
    function baseline(s, h) {
        var keys = s.board.keys, size = keys.length;
        if (!h.inactive || h.count !== size || h.failed || h.multiple) s.quiet = false;
        var end = Math.min(s.at + 32, size * (s.at < size ? 1 : 2));
        for (; s.at < end; s.at++) {
            var i = s.at % size, k = keys[i], d = keySample(k);
            d.legend = legend(k, s.board.keyboard);
            d.shown = !!d.legend;
            if (s.at < size) s.before.push(d);
            else {
                d.stable = !!stable(s.before[i], d) && s.before[i].shown === d.shown;
                s.before[i] = d;
                if (d.key) s.byName[d.key] = d.key in s.byName ? null : k;
            }
        }
        if (s.at !== size * 2) return;
        var named = 0, valid = 0, bound = 0, reserved = 0, exact = 0, limitedKeys = 0;
        var clues = {}, types = {}, textKeys = 0, ids = 0, scans = 0, buttons = 0;
        s.before.forEach(function (d, i) {
            if (d.key && s.byName[d.key] === keys[i]) named++;
            if (d.stable) valid++;
            if (d.bound) bound++;
            if (d.reserved) reserved++;
            if (d.hasId) ids++;
            if (d.textKey) textKeys++;
            if (d.flags.scan) scans++;
            if (d.flags.button) buttons++;
            if (has(d, "exact")) exact++;
            if (limited(d)) limitedKeys++;
            types[d.type] = true;
            labels.forEach(function (label) { if (d.flags[label]) clues[label] = true; });
        });
        s.ready = true;
        s.retryAt = ticks + 5;
        // An off-layout panel keeps whole-board coverage partial. It need
        // not disqualify a different stable, visible, uniquely named key.
        var excluded = s.before.filter(function (d) { return !d.shown; }).length;
        s.usable = Object.keys(s.byName).filter(function (key) { return eligible(s, key); }).length;
        s.full = s.usable >= 26 && valid === size && !excluded && !limitedKeys;
        s.quiet = s.quiet && h.count === size;
        s.neutral = h.inactive && !h.failed && !h.blocked;
        s.crossing = s.neutral ? 0 : 4;
        var status = controlStatus(s);
        s.cal = status === "ready";
        log("keyboard=" + (s.full ? "populated" : "partial") + " unique=" + named + "/" + size +
            " stable=" + valid + " bound=" + bound + " reserved=" + reserved + " exactClues=" + exact +
            " limited=" + limitedKeys + " pre=" + (s.quiet ? "quiet" : "timing-unknown") +
            " hoverAPI=" + h.count + " blocked=" + h.blocked + " errors=" + h.failed +
            " controls=" + (s.cal ? "located" : "failed") + " reason=" + status +
            " excluded=" + excluded + " usable=" + s.usable + " emptyControl=unavailable");
        log("types=" + Object.keys(types).join(",") + " ids=" + ids + " textKeys=" + textKeys +
            " scan=" + scans + " button=" + buttons + " children=" + (Object.keys(clues).join(",") || "missing") +
            " fields=nodes/attrs/props/vars/readers");
        if (s.cal) {
            log("hosts=" + hostSample(s).label + " attrsJump/Right/Back=" +
                attributeControl(find(s.board.manager, "MantleBinder"), "bind", "Mantle") + "/" +
                attributeControl(find(s.board.manager, "MoveRightBinder"), "bind", "MoveRight") + "/" +
                attributeControl(find(popup, "EscapeButton"), "action", "MenuBack"));
        }
    }

    // Native code can fill existing labels after mounting the whole keyboard.
    // Never replace the baseline after a dwell, even when calibration failed.
    function retry(s, h) {
        if (s.cal || s.started || s.retries >= 2 || ticks < s.retryAt || !h.inactive ||
            s.board.keys.length < 26 || s.board.chord || s.board.scope === "hero") return false;
        s.retries++;
        s.retryAt = ticks + 5;
        var names = controls(s.board.manager);
        if (s.full && !s.native.length && !names.length) return false;
        s.native = names;
        s.at = 0;
        s.before = [];
        s.byName = Object.create(null);
        s.ready = false;
        s.quiet = true;
        log("retry=" + s.retries + " reason=partial-or-controls");
        return true;
    }

    function checkLabel(s) {
        return " controls=" + (s.cal ? s.checks.join("/") : "failed");
    }
    function detail(d) {
        return (d.chord ? "chord+" : "") + (d.scoped ? "scope+" : "") + clue(d);
    }
    function report(s, a) {
        if (s.cal) {
            var status = controlStatus(s);
            if (status !== "ready") {
                s.cal = false;
                log("controls=failed reason=" + status);
            }
        }
        var d = a.d, t = a.t, h = a.h, key = d.key, pre = s.before[s.board.keys.indexOf(a.node)];
        var unique = key && s.byName[key] === a.node && pre.key === key;
        var shape = sameNodes(pre.nodes, d.nodes), prior = s.last[key];
        var id = unique ? d.identity : d.key ? "ambiguous" : d.identity || "unknown";
        var link = a.state, cached = s.history.get(a.box);
        var transit = a.crossed && a.state === "visible" && h.mode === "hover" && h.target === "match" && a.name === key;
        var fresh = a.fresh || transit;
        var identified = s.cal && unique && shape && eligible(s, key) && !d.reserved && !d.mixed &&
            !d.chord && !d.scoped && !limited(d) && h.mode !== "partial" && h.mode !== "glyph-only" &&
            !h.multiple && !h.failed && !h.blocked && !h.mismatch;
        var trusted = identified && fresh;
        var pooled = cached && cached.key !== key && a.rows.length && a.payload === cached.payload &&
            a.rows.some(function (row) { return cached.rows.indexOf(row) >= 0; });
        if (link === "visible") {
            if (!unique || !a.name) link = "unidentified";
            else if (h.mismatch || a.name !== key) link = "mismatch";
            else if (t.mixed || t.chord || t.scoped) link = "scope-or-chord";
            else if (!fresh || s.stale || pooled) link = "stale-risk";
            else if (!trusted || limited(t)) link = "unverified";
            else link = "matched";
        }
        var linked = link === "matched";
        var display = t.flags.jump && t.flags.right ? "mixed" : t.flags.jump ? "jump" :
            t.flags.right ? "right" : t.commands ? "other-or-hidden" : "no-command-node";
        var uiEmpty = linked && t.noBinds && t.flags.visibleEmpty && !t.commands && !t.rows &&
            !has(t, "exact") && !has(t, "other-cmd") && !has(t, "compound");
        var exact = has(d, "exact") || (linked && has(t, "exact"));
        var foreign = has(d, "other-cmd") || (linked && has(t, "other-cmd"));
        var conflict = (exact && foreign) || (linked && ((exact && t.flags.right) || (foreign && t.flags.jump))) ||
            has(d, "compound") || (linked && has(t, "compound")) ||
            (t.noBinds && linked && (exact || foreign || t.commands || t.rows));
        var result = !trusted ? "ambiguous" : conflict ? "inconsistent" : exact ? "exact-candidate" :
            foreign ? "other-candidate" : d.bound ? "occupied-unknown" : "unknown";
        var captionChanged = prior && prior.t.trace.some(cachedCaption) !== t.trace.some(cachedCaption);
        var repeat = !prior ? "first" : stable(prior.d, d) && stable(prior.t, t, true) ?
            "same" : "changed";
        if (repeat === "changed") result = "inconsistent";
        // A direct key lookup can still be informative when movement to
        // this key spoiled the quiet interval. Label that case separately.
        if (identified && (linked || (link === "stale-risk" && !pooled && !s.stale && !limited(t))) &&
            h.target === "match" && h.mode === "hover") a.host = hostSample(s, key);
        var hostDwell = !prior ? "first" : compareHost(prior.host, a.host);
        if (unique) s.last[key] = {d: d, t: t, link: link, host: a.host};
        var index = s.native.indexOf(key);
        var control = index < 0 ? "test" : ["first", "second", "right"][index];
        if (s.cal && index >= 0) {
            var want = index === 2 ? "right" : "jump";
            var ok = linked && t.flags[want] && !t.flags[index === 2 ? "jump" : "right"] &&
                !t.noBinds && d.bound && result !== "inconsistent" && !(index === 2 && exact);
            if (!ok || s.checks[index] === "fail") s.checks[index] = "fail";
            else s.checks[index] = "ok";
        }
        a.reported = true;
        a.number = ++total;
        var name = unique ? key : "?";
        log("sample=" + a.number + " key=" + name + " id=" + id + " role=" + control + " hover=" + h.mode +
            " state=" + occupancy(d) + " pre=" + (pre.stable && shape && s.quiet ? "" : "uncertain.") +
            occupancy(pre) + "." + detail(pre) + " during=" + detail(d) + " keyFields=" + coverage(d) +
            " idsPre/Key/Tip=" + actionLabel(pre) + "/" + actionLabel(d) + "/" + actionLabel(t) +
            " hosts=" + (a.host ? a.host.label : "unsampled") + " hostDwell=" + hostDwell +
            (a.host && !linked ? " hostTiming=unverified" : ""));
        log("sample=" + a.number + " tip=" + link + " target=" + (h.mismatch ? "mismatch" : h.target) +
            " glyph=" + (!a.name ? "unknown" : a.name === key ? "same" : "different") +
            " rows=" + t.rows + " commands=" + t.commands + " hiddenNodes=" + t.hidden +
            " shown=" + display + " scopes=" + +!!t.flags.Scopes + " chords=" + +t.chord +
            " noBinds=" + +t.noBinds + " ui=" + (uiEmpty ? "empty-caption+flag" : detail(t)) +
            " tipFields=" + coverage(t) + " owner=" + result + " stable=2 repeat=" + repeat + checkLabel(s) +
            (captionChanged ? " hiddenCaption=changed" : "") + (prior && prior.link !== link ? " link=changed" : "") +
            " entry=" + (a.fresh ? "quiet" : transit ? "crossing" : "unverified"));
        if (a.box) s.history.set(a.box, {key: key, rows: a.rows, payload: a.payload});
    }
    function post(s, h) {
        var a = s.pending;
        if (!a) return;
        // Wait through short crossings on the way out. Require two
        // consecutive quiet ticks before reporting a released key.
        if (!h.inactive || h.count !== s.board.keys.length || h.blocked || h.failed) {
            a.after = null;
            if (ticks - a.left < 7 && (!s.active || s.active.age < 3)) return;
            log("post=" + a.number + " timing=unverified");
        } else if (!path(a.node, s.board.keyboard, true)) {
            log("post=" + a.number + " hidden-or-detached");
        } else {
            var d = keySample(a.node);
            if (!a.after) { a.after = d; return; }
            var match = stable(a.after, d) && sameNodes(a.d.nodes, d.nodes) && a.d.key === d.key;
            var hosts = "unsampled";
            if (a.host && match && !limited(d) && !d.chord && !d.reserved && !d.scoped && !d.mixed &&
                eligible(s, d.key) && controlStatus(s) === "ready") {
                var next = hostSample(s, d.key);
                hosts = compareHost(a.host, next) === "same" ?
                    "same" : "changed." + next.label;
            }
            log("post=" + a.number + " " + (match ? occupancy(d) + "." + detail(d) : "changed-or-replaced") +
                " ids=" + (match ? actionLabel(d) : "unsampled") + " hostRepeat=" + hosts);
        }
        s.pending = null;
    }
    function observe(s, t, h) {
        if (s.active && s.active.node !== h.node) {
            if (s.active.reported) {
                s.pending = s.active;
                s.pending.left = ticks;
            } else if (s.active.age >= 3) log("hover=unstable timing=insufficient");
            s.active = null;
        }
        post(s, h);
        if (!h.node) {
            s.neutral = h.inactive && !h.failed && !h.blocked;
            s.crossing = s.neutral ? 0 : 4;
            s.stale = !!t.box;
            if ((t.box || h.multiple) && !s.unlinked) {
                s.unlinked = true;
                var u = tipSample(t);
                log("unlinked=" + (h.multiple ? "multiple-hover" : t.state) + " rows=" + u.rows +
                    " clue=" + clue(u) + " owner=unknown");
            }
            return;
        }
        var a = s.active;
        if (!a) {
            s.started = true;
            a = s.active = {node: h.node, age: 0, fresh: !!s.neutral,
                crossed: s.crossing > 0 && s.crossing <= 3};
            s.neutral = false;
        }
        // Allow at most three quiet-to-key transit ticks, with complete
        // hover coverage and no intervening tooltip. The destination must
        // independently match the native target and glyph on both reads.
        if (s.crossing <= 3) {
            if (h.mode !== "hover" || h.multiple || h.mismatch || h.failed || h.blocked ||
                (t.state !== "missing" && t.state !== "cached")) s.crossing = 4;
            else s.crossing++;
        }
        if (++a.age < 4 || a.reported) return;
        var d = keySample(a.node), tip = tipSample(t, t.name);
        var same = stable(a.d, d) && stable(a.t, tip) && a.box === t.box && a.state === t.state &&
            a.name === t.name && a.h.mode === h.mode && a.h.mismatch === h.mismatch && a.h.target === h.target &&
            a.h.count === h.count && a.h.failed === h.failed && a.h.blocked === h.blocked && a.h.multiple === h.multiple;
        a.d = d;
        a.t = tip;
        a.box = t.box;
        a.state = t.state;
        a.name = t.name;
        a.h = h;
        // Compare row contents separately from the header glyph. A tooltip
        // recycled for a different key may still carry the old command.
        a.rows = tip.nodes.filter(function (p) { return role(p) === "Row" || role(p) === "Command"; });
        a.payload = JSON.stringify(tip.trace.filter(function (v) { return /^(Command|Setting|Row)\./.test(v[0]); }));
        if (same && ((t.state === "visible" && (tip.commands || tip.noBinds)) || a.age >= 8)) report(s, a);
    }
    function sample() {
        var board;
        try { board = owner(); }
        catch (_) { errors++; return finish("inaccessible-map-or-keyboard"); }
        if (board.reason) {
            if (session) log("reset=" + board.reason + checkLabel(session));
            session = previous = null;
            if (stage !== board.reason) log("waiting=" + board.reason);
            stage = board.reason;
            if (/^(destroyed|share|wrong-popup|wrong-view|key-limit|ancestry-limit)$/.test(stage)) return finish(stage);
            if (++idle >= (epochs ? 15 : 50)) return finish("timeout-" + stage);
            return;
        }
        idle = 0;
        if (!sameBoard(previous, board)) {
            if (session) log("reset=replaced-or-scope" + checkLabel(session));
            session = null;
            previous = board;
            stage = "settling";
            return;
        }
        stage = "sampling";
        if (!session) begin(board);
        var s = session, t;
        try { t = wrappers(s); }
        catch (_) { errors++; t = {state: "inaccessible"}; }
        var h = hovered(s, t);
        if (!s.ready || retry(s, h)) baseline(s, h);
        else observe(s, t, h);
    }
    function tick() {
        try {
            ticks++;
            sample();
            if (stopped) return;
            if (ticks >= 450 || lines >= 34 || epochs > 5) return finish("budget-" + stage);
            $.Schedule(0.2, tick);
        } catch (_) {
            errors++;
            finish("inaccessible-" + stage);
        }
    }
    try {
        popup = $.GetContextPanel();
        jumps = localized("#citadel_keybind_mantle");
        right = localized("#citadel_keybind_right");
        empty = localized("#citadel_keybind_map_no_command_bound");
        space = localized("#UI_Spacebar");
        subtitle = localized("#citadel_keybind_popup_subtitle", popup);
        if (jumps === right || jumps === empty || right === empty) jumps = right = empty = "";
        var test = evidence(), fake = {command: "+in_mantle"};
        record(test, "command", member(fake, "command", test), false);
        var ids = evidence();
        actionIDs({GetAttributeInt: function (name, fallback) {
            return name === "action" ? 0x7d225076 : fallback;
        }}, ids, "Key", false);
        var control = queryHost(fake, function (name) {
            return {UPARROW: "+turnup", LEFTARROW: "+turnleft", scancode5: "+in_mantle"}[name];
        }, "b", test, []);
        if (actionLabel(ids) !== "jump@Key.action" || control !== "arrows-ok.position.exact" ||
            queryHost(fake, function () { return "+in_mantle"; }, "b", test, []) !== "rejected" ||
            !has(test, "exact") || classify("+in_mantle;other") !== "compound" ||
            keyName("scancode5") !== "b" || keyName("amk50_missing") || stable(test, evidence()))
            return finish("self-failed");
        log("init=ok self=pass localization=" + (jumps && right && empty ? "distinct" : "partial") +
            " engine=unverified empty=unverified");
        tick();
    } catch (_) {
        errors++;
        finish("init-failed");
    }
})();
