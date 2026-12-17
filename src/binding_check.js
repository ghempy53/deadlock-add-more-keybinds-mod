// Test package only. Runs inside Settings. Never create,
// show, or alter the console, read its history, or listen for player input.
function reportJumpRow(row, phase, keys, observed) {
    if (!row || !row.IsValid()) return;
    function list(values) { return values.filter(allowed).slice(0, 2).join(",") || "-"; }
    function stored(name) { return list(root.GetAttributeString(name, "").split("|")); }
    var session = stored(cache);
    $.Msg("[Jump] J24 " + phase + " promptExtras=" + list(observed.split("|")) +
        " session=" + session + " priorLookup=" + stored("amk_jump_detected") + " shown=" + list(keys));
    // Measure the keycap boxes after flow, once per observation. Hidden
    // or unmeasured fields are unknown. No layout changes or forced reflow.
    $.Schedule(0.1, function () {
        if (!root.IsValid() || !row.IsValid() || root.FindChildTraverse("MantleBinder") !== row ||
                session !== stored(cache)) return;
        var widths = ["BindingLabelContainer", "BindingLabelContainer2", "AMKKey3", "AMKKey4"].map(function (id, i) {
            var face = row.FindChildTraverse(id);
            if (!face || (i >= 2 && !face.GetParent().BHasClass("AMKBound"))) return "-";
            var width = face.actuallayoutwidth;
            return typeof width === "number" && width > 0 ? Math.round(width) : "?";
        });
        var native = ["keyboardMainGlyph", "keyboardSecondaryGlyph"].map(function (id) {
            var glyph = row.FindChildTraverse(id);
            if (!glyph || !glyph.BHasClass("customBinding")) return "stock";
            var face = glyph.FindChildrenWithClassTraverse("KeyboardKeyGlyphContainer")[0] ||
                glyph.FindChildrenWithClassTraverse("MouseGlyphBackground")[0];
            return !face ? "missing" : face.style ? "custom" : "no-style";
        });
        $.Msg("[Jump] J24 " + phase + " widthsPx=" + widths.join(",") +
            " scale=" + (Number(row.actualuiscale_x) || "?") + " native=" + native.join(","));
    });
}

var cancelJumpDraft;

// Both layouts share root attributes. Invalidate delayed replies even if
// the editor opened and closed entirely between two reads.
function advanceJumpEdit() {
    root.SetAttributeString("amk_jump_edit", String(Number(root.GetAttributeString("amk_jump_edit", "0")) + 1));
}

// Settings can reuse its panel. Keep one lookup per visible visit,
// including visits that start with manually saved or discovered keys.
function watchJumpSettings(row, layer, sync) {
    var visit, pending = false, count = 0;
    function alive() {
        return panel.IsValid() && root.IsValid() && row.IsValid() && layer.IsValid();
    }
    function shown() {
        return alive() && panel.BHasClass("SettingsPopupVisible") && !panel.BHasClass("Hidden");
    }
    function leave() {
        if (!visit) return;
        var old = visit;
        visit = null;
        if (root.IsValid()) advanceJumpEdit();
        if (alive() && cancelJumpDraft) cancelJumpDraft();
        if (old.cancel) old.cancel();
    }
    function watch(open, attempts) {
        // Only watch for a close while open. Hidden Settings can still have
        // visibility:visible during its fade. Never use geometry as a signal.
        if (visit !== open) return;
        if (!shown()) return leave();
        // Reused layouts can regain focus before the native glyphs load.
        // Wait briefly for readiness, never retry a completed lookup here.
        if (attempts > 0 && attempts <= 15 && !open.checked && jumpNativePair(row)) sync();
        $.Schedule(0.1, function () { watch(open, attempts + 1); });
    }
    function signal() {
        if (!shown()) leave();
        else if (visit && !visit.watching) {
            visit.watching = true;
            watch(visit, 0);
        }
        if (pending) return;
        pending = true;
        $.Schedule(0.05, function () {
            pending = false;
            if (!shown()) return leave();
            if (!visit || !visit.watching || !visit.checked || visit.pair !== jumpNativePair(row)) sync();
        });
    }
    // A focus change is only a wakeup. Switching tabs or returning from a
    // key editor must not count as another Settings open.
    var container = find("SettingsContainer"), body = find("SettingsBody");
    if (container) {
        container.SetPanelEvent("onmouseover", signal);
        container.SetPanelEvent("onmouseout", signal);
    }
    if (body) body.SetPanelEvent("onfocus", signal);
    try {
        panel.SetPanelEvent("ondescendantfocus", signal);
        panel.SetPanelEvent("ondescendantblur", signal);
    } catch (_) {}
    try {
        // Panel-scoped hint. The pinned client names the event but does
        // not document its arguments or guarantee delivery to script.
        $.RegisterEventHandler("CitadelSettingsVisibilityChanged", panel, signal);
    } catch (_) {}

    return function (state, report) {
        var visible = shown();
        if (!visible && (!report || panel.BHasClass("Hidden"))) return;
        if (!visit) visit = { number: ++count, checked: false };
        if (visible && !visit.watching) {
            visit.watching = true;
            watch(visit, 0);
        }
        var open = visit;
        open.pair = jumpNativePair(row);
        if (report) {
            if (!report.length && jumpNativePair(row)) {
                report.push(read(row.FindChildTraverse("keyboardMainGlyph")) + ",-", "-", "-");
            }
            if (report.length) reportJumpRow(row, "hover", state.keys, state.observed);
        }
        if (open.checked) return;
        var cached = root.GetAttributeString(cache, "");
        if (!visible && (cached || state.keys.some(Boolean))) return;
        var detected = root.GetAttributeString("amk_jump_detected", "");
        var edit = root.GetAttributeString("amk_jump_edit", "");
        var initial = open.pair;
        function valid() {
            return visit === open && alive() && (!open.watching || shown()) && !panel.BHasClass("Hidden") &&
                panel.visible && row.visible && row.enabled && !layer.BHasClass("AMKEditing") &&
                !root.FindChildTraverse("BindingCommandName") && root.FindChildTraverse("MantleBinder") === row &&
                root.GetAttributeString(cache, "") === cached &&
                root.GetAttributeString("amk_jump_detected", "") === detected &&
                root.GetAttributeString("amk_jump_edit", "") === edit && jumpNativePair(row) === initial;
        }
        if (!initial || !valid()) return;
        open.checked = true;
        if (typeof traceJumpPrompts === "function") {
            $.Msg("[Jump] J33 open=" + open.number + " native=" + initial +
                " cached=" + Number(!!cached) + " extras=" + state.keys.filter(allowed).length);
        }
        $.Msg("[Jump] J29 open=" + open.number + " entry=" + (report ? "hover" : "settings") +
            " native=" + initial + " cached=" + state.keys.filter(Boolean).length);
        // Only another saved lookup may refresh labels seeded entirely by
        // a file. A player edit or live result retires this permission.
        var snapshot = !!cached && !state.observed &&
            root.GetAttributeString("amk_jump_snapshot", "") === cached;
        open.cancel = queryJump(row, initial, false, valid, function (reason, keys, savedOnly) {
            if (keys && valid()) {
                if (bindings(row).observed !== state.observed) reason = "changed";
                else reason = applyJumpLookup(row, state, keys, detected, savedOnly);
            }
            $.Msg("[Jump] J29 open=" + open.number + " discovery=" + reason);
            return reason;
        }, !!cached || !!state.observed, open.number > 1, snapshot);
    };
}

// Exclude the Jump row's own extra labels from the conflict scan. The query
// already removes the native pair. Keep surviving keys in the player's order.
function applyJumpLookup(row, state, keys, detected, savedOnly) {
    var used = nativeKeys(row).used;
    if (keys.some(function (key) { return used[key]; })) return "native-conflict";
    var saved = root.GetAttributeString(cache, "").split("|");
    var kept = state.keys.filter(function (key) { return keys.indexOf(key) >= 0; });
    var values = compact(kept.concat(keys));
    var imported = values.filter(function (key) {
        return key && (saved.indexOf(key) < 0 || detected.split("|").indexOf(key) >= 0);
    });
    // Apply the same stale-prompt guard as a confirmed edit so a later
    // hover or popup cannot resurrect the pre-refresh labels.
    if (state.observed) root.SetAttributeString(beforeSave, state.observed);
    root.SetAttributeString(cache, values.join("|"));
    root.SetAttributeString("amk_jump_snapshot", savedOnly ? values.join("|") : "");
    root.SetAttributeString("amk_jump_detected", imported.join("|"));
    refreshRow(values);
    reportJumpRow(row, "lookup", values, state.observed);
    return "found-" + keys.length;
}

function rememberJumpSave(values) {
    root.SetAttributeString("amk_jump_snapshot", "");
    var detected = root.GetAttributeString("amk_jump_detected", "").split("|");
    root.SetAttributeString("amk_jump_detected", detected.filter(function (key) {
        return key && values.indexOf(key) >= 0;
    }).join("|"));
}

function excludeJumpNative(row, keys) {
    if (!row || !row.IsValid()) return keys;
    var primary = row.BHasClass("hasPrimaryBinding") && read(row.FindChildTraverse("keyboardMainGlyph"));
    var secondary = row.BHasClass("hasSecondaryBinding") && read(row.FindChildTraverse("keyboardSecondaryGlyph"));
    return compact(keys.filter(function (key) { return key !== primary && key !== secondary; }));
}

function jumpNativePair(row) {
    if (!row || !row.IsValid() || !row.BHasClass("hasPrimaryBinding")) return "";
    var a = read(row.FindChildTraverse("keyboardMainGlyph"));
    if (!allowed(a)) return "";
    // Leave an unassigned slot empty even if its old glyph still exists.
    // Wait if an assigned key's glyph hasn't loaded.
    if (!row.BHasClass("hasSecondaryBinding")) return a + "|";
    var b = read(row.FindChildTraverse("keyboardSecondaryGlyph"));
    return allowed(b) && a !== b ? a + "|" + b : "";
}

// A console key can change externally. Never remove a discovered key using
// only its cached label. Recheck the mapping and original draft on Confirm.
function checkJumpRemoval(row, opening, getDraft, confirm, activeDialog, commit) {
    if (!confirm.enabled || !activeDialog()) return;
    // Reset replaces the array. A delayed check must still refer to the
    // exact draft the player confirmed, even after a reset and a new edit.
    var draft = getDraft();
    var detected = root.GetAttributeString("amk_jump_detected", "").split("|");
    var saved = root.GetAttributeString(cache, "").split("|");
    var removing = opening.keys.filter(function (key) {
        return key && draft.indexOf(key) < 0 && (detected.indexOf(key) >= 0 || saved.indexOf(key) < 0);
    });
    if (!removing.length) return commit();
    var original = draft.join("|");
    var edit = root.GetAttributeString("amk_jump_edit", "");
    var initial = jumpNativePair(row);
    if (!initial) return;
    // The native popup is a separate layout. Its own Hidden class does
    // not tell us that the parent Settings visit has ended.
    var settings = row;
    while (settings && !settings.BHasClass("SettingsPopupVisible")) settings = settings.GetParent();
    var id = String(Number(confirm.GetAttributeString("amk_check", "0")) + 1);
    confirm.SetAttributeString("amk_check", id);
    function unchanged() {
        return panel.IsValid() && row.IsValid() && confirm.IsValid() && !panel.BHasClass("Hidden") &&
            (!settings || (settings.IsValid() && settings.BHasClass("SettingsPopupVisible") && !settings.BHasClass("Hidden"))) &&
            confirm.GetAttributeString("amk_check", "") === id && activeDialog() && confirm.enabled &&
            getDraft() === draft && draft.join("|") === original &&
            root.IsValid() && root.GetAttributeString("amk_jump_edit", "") === edit &&
            root.FindChildTraverse("MantleBinder") === row && jumpNativePair(row) === initial;
    }
    queryJump(row, initial, true, unchanged, function (reason, keys) {
        if (!keys || !unchanged()) return reason;
        if (keys.join("|") !== opening.keys.filter(Boolean).sort().join("|")) return "changed";
        commit();
        return "rechecked";
    });
}

function queryJump(row, initial, removing, valid, done, refreshing, brief, snapshot) {
    var sources = jumpSources(row, initial, keyName, removing, valid);
    var targets = sources.targets;
    var initialTargets = targets.length;
    var streams = [];
    var closed = false;
    var malformed = false;
    var token = "AMK_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    var phase = 0;
    var previous = null;
    var needsLive = removing || refreshing;
    var previousSources = [];
    var savedOnly = false, sawLive = false;
    var events = ["JSConsoleOutput", "PostConsoleText", "AddQueuedConsoleText"];
    // PR 14 saw four queue callbacks but no recognizable reply. Report only
    // argument types and counters, never payloads or arbitrary object fields.
    var shapes = [];
    var receivers = [];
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
        sources.clear();
        reason = done(reason, keys, savedOnly);
        var paths = targets.map(function (p) {
            try { return p.IsValid() && p.id || "panel"; } catch (_) { return "gone"; }
        }).join(",") || "-";
        var counts = events.map(function (name) {
            var group = streams.filter(function (s) { return s.name === name; });
            return group.length + "/" + group.reduce(function (n, s) { return n + s.count; }, 0);
        });
        if (typeof traceJumpPrompts === "function") {
            $.Msg("[Jump] J33 result=" + reason + " passes=" + phase + " queue=" + counts[2] +
                " queueText=" + queueText + " readers=" + sources.readers);
        }
        $.Msg("[Jump] Lookup " + reason + " panels=" + paths + " js,post,queue=" + counts.join(",") +
            " queueArgs=" + (shapes.join(",") || "-") + " queueText=" + queueText +
            " queueHits=" + hits.join("/") + " queueParsed=" + parsed.join("/") +
            " readers=" + sources.readers + " queueThis=" + (receivers.join(",") || "-"));
        sources.report(reason, brief);
    }

    function bindingLine(line) {
        var match = /^\[Player 0\]\s*:\s*"([a-z0-9]+)"\s*=\s*"([+][a-z0-9_]+)"$/i.exec(line);
        return match && actionForCommand(match[2]) === "Mantle" ? match : null;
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
                var binding = line.toLowerCase().indexOf(jumpActions.Mantle) >= 0;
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
                    s.unknown = false;
                    if (queued) parsed[0]++;
                } else if (s.collecting && line === token + "_END") {
                    if (s.source !== source || (s.unknown && !s.keys.length)) { malformed = true; return; }
                    s.collecting = false;
                    s.result = s.keys.sort().join("|");
                    if (queued) parsed[2]++;
                } else if (s.collecting) {
                    var match = bindingLine(line);
                    if (!match) {
                        var echoed = line.charAt(0) === ">" &&
                            line.slice(1).replace(/^\s+/, "") === "key_findbinding " + jumpActions.Mantle;
                        if (line && !echoed) s.unknown = true;
                        if (!echoed && (binding || /\[Player 0\]|key_findbinding/i.test(line))) malformed = true;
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
            if (queued) {
                describe(arguments);
                if (phase === 1) sources.inspectQueue();
            }
            if (s.count > 128 || arguments.length > 16) { malformed = true; return; }
            // On #16 the queue callback had no arguments. Check whether the
            // event delivered a message as its receiver instead. Never walk
            // a panel, the global object, or a prototype for message text.
            if (queued && !arguments.length) {
                var kind = this === null ? "null" : typeof this;
                if (typeof globalThis !== "undefined" && this === globalThis) kind = "global";
                else if (this === panel || this === row || this === root || targets.indexOf(this) >= 0) kind = "panel";
                else if (this && typeof this === "object" && this !== $) {
                    accept(messageField(this, "text"), "receiver.text");
                    accept(messageField(this, "message"), "receiver.message");
                }
                if (receivers.indexOf(kind) < 0) receivers.push(kind);
            }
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
                if (!target.IsValid()) return;
                if (typeof $.RegisterEventHandler !== "function" || typeof $.UnregisterEventHandler !== "function") return;
                handle = $.RegisterEventHandler(name, target, receive);
                if (handle === false || handle === null) return;
                s.off = function () { $.UnregisterEventHandler(name, target, handle === undefined ? receive : handle); };
            } else {
                if (typeof $.RegisterForUnhandledEvent !== "function" || typeof $.UnregisterForUnhandledEvent !== "function") return;
                handle = $.RegisterForUnhandledEvent(name, receive);
                s.off = function () { $.UnregisterForUnhandledEvent(name, handle); };
            }
            streams.push(s);
        } catch (_) {}
    }

    // A return value is a different channel from an event. Only accept
    // literal Player 0 assignment lines returned by this exact invocation.
    function direct(result, reply) {
        sources.note("dispatch=" + (result === null ? "null" : typeof result));
        if (typeof result !== "string" || !result || result.length > 8192) return;
        var lines = result.trim().split(/[\r\n]+/);
        var keys = [];
        for (var i = 0; i < lines.length; i++) {
            var match = bindingLine(consoleLine(lines[i]));
            if (!match) return;
            keys.push(keyName(match[1]));
        }
        reply("return", keys, true);
    }

    function query() {
        if (!valid()) return finish("changed");
        token += "_" + (++phase);
        sources.begin(phase, token);
        streams.forEach(function (s) { s.collecting = false; s.result = null; });
        var replies = [], ids = [], files = [], live = false;
        function reply(id, keys, current, file) {
            if (!keys) { malformed = true; return; }
            if (keys.some(function (k, i) { return !allowed(k) || keys.indexOf(k) !== i; })) {
                sources.note(id + "=invalid");
                malformed = true;
                return;
            }
            var extra = keys.filter(function (k) { return initial.split("|").indexOf(k) < 0; }).sort();
            if (extra.length > slots.length) {
                sources.note(id + "=overflow");
                malformed = true;
                return;
            }
            sources.note(id + "=count-" + extra.length);
            replies.push(extra.join("|"));
            if (file && extra.length) files.push(id);
            if (!needsLive || current || (snapshot && file && extra.length)) ids.push(id);
            if (current) live = true;
        }
        if (streams.length) {
            if (phase === 1 && !removing) {
                // Bare name only. Ask the engine to print the current input
                // mode to F7, never toggle this archived setting.
                try { $.DispatchEvent("CitadelConCommand", "citadel_use_ui_keybindings"); }
                catch (_) { sources.note("mode=unavailable"); }
            }
            try {
                $.DispatchEvent("CitadelConCommand", "echo " + token + "_BEGIN");
                direct($.DispatchEvent("CitadelConCommand", "key_findbinding " + jumpActions.Mantle), reply);
                $.DispatchEvent("CitadelConCommand", "echo " + token + "_END");
            } catch (_) { sources.note("dispatch=error"); }
        } else sources.note("dispatch=no-listener");
        $.Schedule(0.4, function () {
            if (closed) return;
            if (!valid()) return finish("changed");
            try { sources.sample(reply); }
            catch (_) { return finish("source-error"); }
            streams.forEach(function (s, i) {
                if (s.result !== null) reply(s.name + i, s.result ? s.result.split("|") : [], true);
            });
            if (malformed || streams.some(function (s) { return s.collecting; })) return finish("incomplete");
            // A newly reachable console panel missed the original markers.
            // Attach after that window and require two *new* complete reads.
            if (!replies.length && phase === 1 && targets.length > initialTargets) {
                var oldCount = streams.length;
                targets.slice(initialTargets).forEach(function (target) {
                    events.forEach(function (name) { listen(name, target); });
                });
                sources.note("newListeners=" + (streams.length - oldCount));
                if (streams.length > oldCount) return query();
            }
            if (!replies.length) return finish(streams.length ? "no-reply" : "no-listener");
            if (replies.some(function (r) { return r !== replies[0]; })) return finish("disagreement");
            if (!replies[0] && !refreshing) return finish("empty");
            // Manual or live keys require the same live source twice.
            // A file may refresh its own labels. Silence never means unbound.
            sawLive = sawLive || live;
            if (needsLive && !live && !(snapshot && files.length)) return finish("no-live-confirmation");
            if (previous !== null) {
                var common = ids.filter(function (id) { return previousSources.indexOf(id) !== -1; });
                if (previous !== replies[0] || !common.length) return finish("changed");
                savedOnly = !sawLive && common.some(function (id) { return files.indexOf(id) >= 0; });
                return finish("discarded", previous ? previous.split("|") : []);
            }
            previous = replies[0];
            previousSources = ids;
            query();
        });
    }
    $.Msg("[Jump] J17 start=" + (removing ? "recheck" : "discover") + " native=" + initial);
    events.forEach(function (name) {
        listen(name, null);
        targets.forEach(function (target) { listen(name, target); });
    });
    query();
    return function () { finish("closed"); };
}
