// @guarded
function popupTargets(dialog, row) {
    var targets = [{id: "popup", obj: dialog}, {id: "window", obj: root}, {id: "binder", obj: row}];
    ["BindingsContainer", "PrimaryBindingContainer", "SecondaryBindingContainer",
        "PrimaryBinding", "SecondaryBinding", "PrimaryDisplayGlyph", "SecondaryDisplayGlyph",
        "PrimaryDupeDisplayGlyph", "SecondaryDupeDisplayGlyph", "ConfirmBinding"].forEach(function (id) {
        targets.push({id: id, obj: dialog.FindChildTraverse(id)});
    });
    return targets;
}
// @endguarded
// Probe live native controls only on the Jump path. The + editor is a
// different object and must never stand in for a PopupKeybind sample.
// @capture
function inspectNativePopup(content, row, original) {
    // Native ownership and lifecycle belong to PopupKeybind itself.
    var dialog = panel;
// @legacyCapture
function inspectNativePopup(dialog, row, original) {
// @endcapture
    function log(s) { $.Msg("[Jump] J46 popup " + s); }
// @guarded
    function targets() { return popupTargets(dialog, row); }
// @original
    function targets() {
        var targets = [{id: "popup", obj: dialog}, {id: "window", obj: root}, {id: "binder", obj: row}];
        ["BindingsContainer", "PrimaryBindingContainer", "SecondaryBindingContainer",
            "PrimaryBinding", "SecondaryBinding", "PrimaryDisplayGlyph", "SecondaryDisplayGlyph",
            "PrimaryDupeDisplayGlyph", "SecondaryDupeDisplayGlyph", "ConfirmBinding"].forEach(function (id) {
            targets.push({id: id, obj: dialog.FindChildTraverse(id)});
        });
        return targets;
    }
// @endguarded
    try {
        var session = row && row.GetAttributeString("amk46_visit", "");
        var edit = row && row.GetAttributeString("amk46_edit", "");
        var first = find("PrimaryBinding"), second = find("SecondaryBinding");
        function active() {
            return dialog.IsValid() && dialog.visible && !dialog.BHasClass("Hidden") && isJump() &&
                (!row || (row.IsValid() && row.GetAttributeString("amk46_edit", "") === edit));
        }
        function pristine() {
// @capture
            return !content.BHasClass("AMKRecording") && !root.GetAttributeString(cache, "") &&
// @legacyCapture
            return !dialog.BHasClass("AMKRecording") && !root.GetAttributeString(cache, "") &&
// @endcapture
                read(find("PrimaryDisplayGlyph")) === original[0] &&
                read(find("SecondaryDisplayGlyph")) === original[1];
        }
        function recording(field, id) {
            var group = find(id);
            return !!((field && field.BHasClass("ShowCursor")) || (group && group.BHasClass("Active")));
        }
        function cursor() {
            var a = recording(first, "PrimaryBindingContainer"), b = recording(second, "SecondaryBindingContainer");
            return a && b ? "both" : a ? 1 : b ? 2 : 0;
        }
        log("open kind=" + (dialog.paneltype === "PopupKeybind" ? "native" : "layout") +
            " cursor=" + cursor() + " linked=" + !!session + " glyphsMatch=" + pristine());
        function run() {
            if (!active()) return log("stop=closed-before-read");
            // A fast click can precede the first Settings visibility check.
            if (!session && row && pristine()) session = row.GetAttributeString("amk46_visit", "");
            makeJumpReader(log).twice(targets, original, active, finish);
        }
// @guarded
        function finish(status, map) {
            if (session && active()) rememberOwners(row, session, map);
// @original
        function finish(status) {
// @endguarded
            // No refresh of the current editor. A single reply may be read
            // back by the same Settings visit after the popup is dismissed.
            var linked = session && active() && pristine() && session === row.GetAttributeString("amk46_visit", "") &&
                read(row.FindChildTraverse("keyboardMainGlyph")) === original[0] &&
                read(row.FindChildTraverse("keyboardSecondaryGlyph")) === original[1];
            var payload = session + ":" + edit + ":" + status;
            if (linked) row.SetAttributeString("amk46_popup", payload);
            var queued = !!linked && row.GetAttributeString("amk46_popup", "") === payload;
            log("result=" + status + " queued=" + queued + (linked && !queued ? " failure=popup-storage" : "") +
                " cursor=" + cursor() + " glyphsMatch=" + pristine());
        }
        if (session || !row) run();
        else $.Schedule(0.3, run);
    } catch (_) { log("failure=open"); }
}

// No data from a previous visit is imported. A reply with a conflicting set,
// even from another valid reader, prevents the whole preview.
function watchSavedKeys(row, layer, sync) {
    var visit, lastSkip, blocked;
    function alive() {
// @unified
        return panel.IsValid() && root.IsValid() && row.IsValid();
// @legacyUnified
        return panel.IsValid() && root.IsValid() && row.IsValid() && layer.IsValid();
// @endunified
    }
    function nativePair() {
        if (!panel.visible || panel.BHasClass("Hidden") || !panel.BHasClass("SettingsPopupVisible")) return "";
        if (panel.BHasClass("lookingAtUnitSpecificBinds")) return "hero";
// @guarded
        // A manual session disables preview, but still needs fresh ownership checks.
// @original
        if (root.GetAttributeString(cache, "")) return "session";
// @endguarded
        if (panel.FindChildTraverse("MantleBinder") !== row) return "replaced";
        if (!row.enabled || !row.BHasClass("hasPrimaryBinding") || !row.BHasClass("hasSecondaryBinding")) return "incomplete";
        var a = read(row.FindChildTraverse("keyboardMainGlyph"));
        var b = read(row.FindChildTraverse("keyboardSecondaryGlyph"));
        return allowed(a) && allowed(b) && a !== b ? a + "|" + b : "glyphs";
    }
    function editing() {
// @unified
        if (pendingEntry(row)) return true;
// @legacyUnified
        if (layer.BHasClass("AMKEditing")) return true;
// @endunified
        return root.FindChildrenWithClassTraverse("AMKJump").some(function (popup) {
            if (!popup.FindChildTraverse("BindingCommandName")) return false;
            for (var p = popup; p && p !== root; p = p.GetParent()) {
                if (!p.visible || p.BHasClass("Hidden")) return false;
            }
            return true;
        });
    }
    function valid(v) {
        return alive() && visit === v && nativePair() === v.pair &&
            row.GetAttributeString("amk46_visit", "") === v.id;
    }
    function release(v) {
        if (root.GetAttributeString("amk46_request", "") !== v.request) return;
// @guarded
        ["request", "ack", "reply", "occupied"].forEach(function (attr) { root.SetAttributeString("amk46_" + attr, ""); });
// @original
        ["request", "ack", "reply"].forEach(function (attr) { root.SetAttributeString("amk46_" + attr, ""); });
// @endguarded
    }
    function render(v) {
        var status;
        [v.local, v.remote, v.popup].forEach(function (s) {
            if (!s || s === "no-reader" || s === "no-table") return;
            status = status && s !== status ? "disagreement" : s;
        });
        row.SetAttributeString(previewName, "");
        var reason = !status ? "unavailable" : /^(disagreement|changed|limit|inconclusive|saved-none)$/.test(status) ?
            status : "invalid";
        if (status && /^saved-keys-[a-z0-9]{1,10}(,[a-z0-9]{1,10})?$/.test(status)) {
            var values = status.slice(11).split(",");
            if (values.every(allowed)) row.SetAttributeString(previewName, v.pair + "|" + values.join("|"));
            reason = "rejected";
        }
        var state = bindings(row);
        if (state.preview) reason = "preview";
        else row.SetAttributeString(previewName, "");
        sync();
        uiLog("visit=" + v.id + " result=" + reason);
        reportFields(row, "row", state);
        v.dirty = false;
    }
    function begin(pair) {
        var id = String(Number(root.GetAttributeString("amk46_sequence", "0")) + 1);
        var v = visit = {id: id, pair: pair, request: id + ":" + pair, waits: 0};
        root.SetAttributeString("amk46_sequence", id);
        row.SetAttributeString("amk46_visit", id);
// @guarded
        row.SetAttributeString("amk48_occupied", "");
        root.SetAttributeString("amk48_occupied", "");
// @endguarded
        if (row.GetAttributeString("amk46_visit", "") !== id || root.GetAttributeString("amk46_sequence", "") !== id) {
            blocked = pair;
            visit = null;
            return uiLog("failure=visit-storage");
        }
        row.SetAttributeString("amk46_popup", "");
        root.SetAttributeString("amk46_reply", "");
        root.SetAttributeString("amk46_ack", "");
        root.SetAttributeString("amk46_request", v.request);
        uiLog("visit=" + id + " request=" + (root.GetAttributeString("amk46_request", "") === v.request) +
            " hudLive=" + (root.GetAttributeString("amk46_live", "") === "1"));
        function targets() {
            return [{id: "settings", obj: panel}, {id: "window", obj: root}, {id: "binder", obj: row},
                {id: "primary", obj: row.FindChildTraverse("keyboardMainGlyph")},
                {id: "secondary", obj: row.FindChildTraverse("keyboardSecondaryGlyph")}]
                .concat(jumpContext(panel, root, row, uiLog));
        }
// @guarded
        jumpReader.twice(targets, pair.split("|"), function () { return valid(v); }, function (result, map) {
            if (!valid(v)) return;
            rememberOwners(row, id, map);
            v.local = result;
// @original
        jumpReader.twice(targets, pair.split("|"), function () { return valid(v); }, function (result) {
            if (valid(v)) v.local = result;
// @endguarded
        });
    }
    function collect(v) {
        if (!v.finished) {
            var reply = root.GetAttributeString("amk46_reply", "");
            var ack = root.GetAttributeString("amk46_ack", "") === v.id;
            var current = root.GetAttributeString("amk46_request", "") === v.request;
            var matches = reply.indexOf(v.id + ":") === 0;
            // The HUD starts after two seconds. Leave one additional 250 ms
            // tick for its first acknowledgement even when Settings ran first.
            if (current && !(v.local && matches && ack) && ++v.waits < (ack ? 12 : 9)) return;
            if (!current) v.local = "inconclusive";
            if (!v.local) v.local = "inconclusive";
            var live = root.GetAttributeString("amk46_live", "") === "1";
            v.remote = current && matches && ack && live ? reply.slice(v.id.length + 1) : "";
            var channel = !current ? "replaced" : v.remote ? "replied" : matches && !live ? "inactive" :
                reply ? "mismatch" : ack ? "ack-only" : "no-ack";
            uiLog("visit=" + v.id + " local=" + v.local + " hud=" + channel +
                " hudLive=" + live);
            v.finished = v.dirty = true;
// @guarded
            if (v.remote) rememberOwners(row, v.id, hudOwners(row));
// @endguarded
            release(v);
        }
        var raw = row.GetAttributeString("amk46_popup", "");
        if (!raw && !v.dirty) return;
        if (editing()) return;
        if (raw) {
            var prefix = v.id + ":" + row.GetAttributeString("amk46_edit", "") + ":";
            row.SetAttributeString("amk46_popup", "");
            var fresh = raw.indexOf(prefix) === 0;
            uiLog("visit=" + v.id + " popup=" + (fresh ? "received" : "stale"));
            if (fresh) {
                var next = raw.slice(prefix.length);
                if (next !== "no-reader" && next !== "no-table") {
                    v.popup = v.popup && v.popup !== next ? "disagreement" : next;
                    v.dirty = true;
                }
            }
        }
        if (v.dirty) render(v);
    }
// @memory
    // Reuse the Settings watcher. Bind Hotkey can queue a save from another context.
    var memoryTick = memoryWatch(row, layer, sync, editing);
// @endmemory
    function check() {
        if (!alive()) return;
// @memory
        if (memoryTick) {
            try { memoryTick(); }
            catch (_) {
                memoryTick = null;
                $.Msg("[Jump] J53 memory=ERROR");
            }
        }
// @endmemory
        var pair = nativePair();
        if (blocked && blocked !== pair) blocked = "";
        if (visit && (pair !== visit.pair || row.GetAttributeString("amk46_visit", "") !== visit.id)) {
            if (pair === visit.pair) {
                blocked = pair;
                uiLog("failure=visit-lost");
            }
            release(visit);
            visit = null;
            row.SetAttributeString("amk46_visit", "");
// @guarded
            row.SetAttributeString("amk48_occupied", "");
// @endguarded
            row.SetAttributeString("amk46_popup", "");
            if (row.GetAttributeString(previewName, "")) {
                row.SetAttributeString(previewName, "");
                if (!editing()) sync();
            }
        }
        if (pair.indexOf("|") < 0) {
            if (pair && lastSkip !== pair) uiLog("skip=" + pair);
            lastSkip = pair;
        } else {
            lastSkip = "";
            if (visit) collect(visit);
            else if (!blocked) begin(pair);
        }
        $.Schedule(0.25, check);
    }
    uiLog("watch=ready");
    check();
}
