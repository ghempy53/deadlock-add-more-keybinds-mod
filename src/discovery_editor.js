// UI experiment. Keep saved keys separate from the player's confirmed session
// cache. Both Bind Hotkey paths read the same preview from the Mantle row.
function uiLog(line) { $.Msg("[Jump] J45 ui " + line); }
var jumpReader = makeJumpReader(uiLog);
var previewName = "amk45_preview";

function previewKeys(row, first, second, state) {
    if (root.GetAttributeString(cache, "")) return state;
    var raw = row.GetAttributeString(previewName, "");
    if (!raw) return state;
    var data = raw.split("|"), keys = data.slice(2);
    if (first !== data[0] || second !== data[1] || !keys.length || keys.length > 2 ||
        keys.some(function (key, i) { return !allowed(key) || data.indexOf(key) !== i + 2; })) return state;
    var settings = row;
    while (settings) {
        if (settings.BHasClass("lookingAtUnitSpecificBinds")) return state;
        if (settings.BHasClass("SettingsPopupVisible")) break;
        settings = settings.GetParent();
    }
    if (!settings || !settings.visible || settings.BHasClass("Hidden")) return state;
    var used = nativeKeys(row).used;
    if (keys.some(function (k) { return used[k]; })) return state;
    state.keys = compact(keys);
    state.preview = true;
    return state;
}

function noteEditor(row) {
    if (row) row.SetAttributeString("amk45_edit", String(Number(row.GetAttributeString("amk45_edit", "0")) + 1));
}

// Read the actual child snippets back, not just the values passed to draw().
function reportFields(host, phase, state) {
    var shown = slots.map(function (slot) {
        var cap = host.FindChildTraverse((phase === "row" ? "AMKKey" : "AMKDisplay") + slot);
        if (!cap) return "?";
        if (phase === "row" && !cap.GetParent().BHasClass("AMKBound")) return "-";
        var text = cap.FindChild("AMKText"), icon = cap.FindChild("AMKMouse");
        var name = icon && icon.visible ? read(icon) : text && text.visible ? read(text) : "";
        return !name ? "-" : allowed(name) ? name : "?";
    });
    uiLog(phase + " preview=" + !!state.preview + " shown=" + shown.join(","));
}

function watchSavedKeys(row, layer, sync) {
    var visit = null;
    function alive() {
        return panel.IsValid() && root.IsValid() && row.IsValid() && layer.IsValid();
    }
    function nativePair() {
        if (!panel.visible || panel.BHasClass("Hidden") || !panel.BHasClass("SettingsPopupVisible") ||
            panel.BHasClass("lookingAtUnitSpecificBinds") || !row.enabled ||
            !row.BHasClass("hasPrimaryBinding") || !row.BHasClass("hasSecondaryBinding")) return "";
        var a = read(row.FindChildTraverse("keyboardMainGlyph"));
        var b = read(row.FindChildTraverse("keyboardSecondaryGlyph"));
        return allowed(a) && allowed(b) && a !== b ? a + "|" + b : "";
    }
    function editing() {
        if (layer.BHasClass("AMKEditing")) return true;
        var title = root.FindChildTraverse("BindingCommandName");
        for (var p = title; p && p !== root; p = p.GetParent()) {
            if (!p.visible || p.BHasClass("Hidden")) return false;
        }
        return !!title;
    }
    function current(v) {
        return alive() && visit === v && nativePair() === v.pair &&
            root.GetAttributeString("amk45_request", "") === v.ticket &&
            root.FindChildTraverse("MantleBinder") === row &&
            !root.GetAttributeString(cache, "") && !editing() &&
            row.GetAttributeString("amk45_edit", "") === v.edit;
    }
    function forget(v) {
        if (root.GetAttributeString("amk45_request", "") === v.ticket) {
            root.SetAttributeString("amk45_request", "");
            root.SetAttributeString("amk45_reply", "");
        }
    }
    function finish(v, local) {
        if (!current(v)) return;
        var reply = root.GetAttributeString("amk45_reply", "");
        var remote = reply.indexOf(v.ticket + ":") === 0 ? reply.slice(v.ticket.length + 1) : "";
        forget(v);
        // Reject missing validation, conflicting sources and mixed partial
        // pairs. A separate HUD tree is fine if Settings itself can read.
        var statuses = [local, remote].filter(function (s) { return s && s !== "no-reader" && s !== "no-table"; });
        var status = statuses.length === 2 && statuses[0] !== statuses[1] ? "disagreement" : statuses[0];
        var reason = !status ? "unavailable" :
            /^(disagreement|changed|limit|inconclusive|saved-none)$/.test(status) ? status : "invalid";
        var state = bindings(row);
        if (status && status.indexOf("saved-keys-") === 0) {
            var values = status.slice(11).split(","), native = v.pair.split("|");
            if (values.length > 2 || values.some(function (key, i) {
                return !allowed(key) || native.indexOf(key) >= 0 || values.indexOf(key) !== i;
            })) reason = "rejected";
            else if (state.observed) reason = "prompt";
            else {
                row.SetAttributeString(previewName, v.pair + "|" + values.join("|"));
                state = bindings(row);
                reason = state.preview ? "preview" : "rejected";
                if (!state.preview) row.SetAttributeString(previewName, "");
            }
        }
        v.done = true;
        sync();
        uiLog("local=" + local + " hud=" + (remote ? "replied" : "unavailable") + " result=" + reason);
        reportFields(row, "row", state);
    }
    function begin(pair) {
        var ticket = String(Number(root.GetAttributeString("amk45_sequence", "0")) + 1);
        var v = visit = {pair: pair, ticket: ticket, edit: row.GetAttributeString("amk45_edit", "")};
        root.SetAttributeString("amk45_sequence", ticket);
        root.SetAttributeString("amk45_reply", "");
        root.SetAttributeString("amk45_request", ticket);
        jumpReader.twice(function () { return current(v); }, function (local) {
            // Give the other layout time to complete its independent reads.
            $.Schedule(0.6, function () { finish(v, local); });
        });
    }
    function check() {
        if (!alive()) return;
        var pair = nativePair();
        if (visit && (pair !== visit.pair || (!visit.done && !current(visit)))) {
            forget(visit);
            visit = null;
            if (row.GetAttributeString(previewName, "")) {
                row.SetAttributeString(previewName, "");
                if (!editing()) sync();
            }
        }
        if (pair && !visit && !root.GetAttributeString(cache, "") && !editing()) begin(pair);
        // The Settings layout can remain alive across visits. Only watch
        // visibility and the pair here. File reads happen once per visit.
        $.Schedule(0.25, check);
    }
    check();
}
