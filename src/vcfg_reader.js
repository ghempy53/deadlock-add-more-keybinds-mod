// Experimental client-side VScript reply. Keep the ID order in sync with
// jump_reader.lua. A zero ID can only stand for an empty second field.
var jumpKeyIds = [""].concat("abcdefghijklmnopqrstuvwxyz1234567890".split(""),
    ["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
var jumpNonce = Math.floor(Math.random() * 4095);

// Native wrappers can put methods on their prototype. Stop at accessors
// and the built-in roots without invoking getters.
function jumpData(owner, name) {
    try {
        for (var n = 0; owner && n < 3 && owner !== Object.prototype && owner !== Function.prototype; n++) {
            var d = Object.getOwnPropertyDescriptor(owner, name);
            if (d) return d.value;
            owner = Object.getPrototypeOf(owner);
        }
    } catch (_) {}
}

// The J17 global inventory was filtered by prefix. Check these specific
// names and use the same maps for owner checks.
function visitJumpTables(visit) {
    var readers = [];
    function probe(owner, method, prefix) {
        var fn = jumpData(owner, method);
        if (typeof fn !== "function" || readers.indexOf(fn) >= 0) return;
        readers.push(fn);
        function load(path, name) {
            var data, map, malformed = false;
            try {
                data = fn.call(owner, path);
                map = bindingTable(data);
                malformed = !!data && !map && (typeof data !== "object" ||
                    Array.isArray(data) || Object.keys(data).length > 0);
            } catch (_) { malformed = !!data; }
            visit(map, prefix + name, malformed);
        }
        load("cfg/user_keys.vcfg", "user");
        load("cfg/user_keys_0_slot0.vcfg", "slot");
    }
    probe($, "LoadKeyValuesFile", "");
    probe($, "LoadKeyValues", "kv-");
    if (typeof globalThis !== "undefined") {
        probe(globalThis, "LoadKeyValuesFile", "global-");
        probe(globalThis, "LoadKeyValues", "global-kv-");
        var panorama = jumpData(globalThis, "panorama");
        probe(panorama, "LoadKeyValuesFile", "panorama-");
        probe(panorama, "LoadKeyValues", "panorama-kv-");
    }
    return readers.length;
}

function requestJumpConfig(host, pair, active) {
    var first = jumpKeyIds.indexOf(pair[0]), second = jumpKeyIds.indexOf(pair[1]);
    if (!host || first < 1 || second < 0 || first === second) return;
    var tag, statusProbe, gate = "pending";
    function current() {
        try { return active(host) && host.IsValid() && !!host.GetParent(); }
        catch (_) { return false; }
    }

    // #30 collapsed snippet failures and missing controls into one result.
    // Check the marker independently, then look again after layout settles.
    var probe, fallback, snippet = "pending", factory = "unused";
    function shape(control) {
        if (!control || !control.IsValid()) return "missing";
        return (control.FindChildTraverse("Value") ? "V" : "-") +
            (control.FindChildTraverse("Slider") ? "S" : "-");
    }
    function disableFocus(control) {
        if (!control || !control.IsValid()) return;
        [control, control.FindChildTraverse("Value"), control.FindChildTraverse("Slider")].forEach(function (p) {
            if (p && typeof p.SetAcceptsFocus === "function") p.SetAcceptsFocus(false);
        });
    }
    function numberPart(control, id) {
        try {
            var child = control.FindChildTraverse(id);
            if (!child) return "absent";
            var raw = id === "Value" ? child.text : child.value;
            if (raw == null || raw === "") return "absent";
            if (id === "Slider") return typeof raw === "number" ? raw : "format";
            return typeof raw === "string" && /^(?:0|[1-9][0-9]{0,6})$/.test(raw) ? Number(raw) : "format";
        } catch (_) { return "unreadable"; }
    }
    // The active probe belongs to one visit and one pass. J31 showed
    // that a missing ConVar may still produce a working slider at zero.
    function readiness() {
        try {
            if (!statusProbe.IsValid() || statusProbe.GetParent() !== host) return "missing";
            var control = statusProbe.FindChildTraverse("AMKJumpStatus");
            if (!control || !control.IsValid()) return "missing";
            disableFocus(control);
            var text = numberPart(control, "Value"), slider = numberPart(control, "Slider");
            if (text !== "absent" && slider !== "absent" && text !== slider) return "conflict";
            var code = text === "absent" ? slider : text;
            if (typeof code !== "number") return code;
            if (code === 0) return "idle";
            if (code === 1731) return "ready";
            if (code === 1732) return "no-reader";
            if (code === 1733) return "no-command";
            if (code === 1734) return "no-integers";
            if (code === 1735) return "no-variable";
            return "unknown";
        } catch (_) { return "unreadable"; }
    }
    try {
        statusProbe = $.CreatePanel("Panel", host, "AMKStateProbe");
        statusProbe.hittest = statusProbe.hittestchildren = false;
        if (typeof statusProbe.BLoadLayoutSnippet !== "function") gate = "no-snippet";
        else if (statusProbe.BLoadLayoutSnippet("AMKClientState") === false) gate = "rejected";
        else disableFocus(statusProbe.FindChildTraverse("AMKJumpStatus"));
    } catch (_) { gate = "error"; }
    if (gate === "pending") $.Schedule(0.1, function () {
        if (!current()) return;
        gate = readiness();
        if (gate !== "ready") return;
        tag = jumpNonce = jumpNonce % 4095 + 1;
        try {
            $.DispatchEvent("CitadelConCommand", "amk_jump_read_v32 " + tag + " " + first + " " + second);
        } catch (_) { gate = "dispatch-error"; }
    });
    $.Schedule(0.2, function () {
        if (gate !== "ready" || !current()) return;
        try {
            probe = $.CreatePanel("Panel", host, "AMKReplyProbe");
            probe.hittest = probe.hittestchildren = false;
            snippet = typeof probe.BLoadLayoutSnippet !== "function" ? "absent" :
                probe.BLoadLayoutSnippet("AMKConfigReply") === false ? "rejected" : "loaded";
            var control = probe.FindChildTraverse("AMKJumpReply");
            disableFocus(control);
            if (control && /[VS]/.test(shape(control))) return;
        } catch (_) { snippet = "error"; }
        // Some contexts may allow construction by type but lack access
        // to a snippet in the parent layout. Never set a slider value.
        try {
            if (typeof $.CreatePanelWithProperties !== "function") { factory = "absent"; return; }
            fallback = $.CreatePanelWithProperties("CitadelSettingsSlider", host, "AMKFastReply", {
                convar: "amk_jump_reply_v32", min: "0", max: "8388607", snap: "1", displayprecision: "0",
                percentage: "false", textentry: "true", hittest: "false", hittestchildren: "false", acceptsfocus: "false"
            });
            disableFocus(fallback);
            factory = shape(fallback);
        } catch (_) { factory = "error"; }
    });

    // A localized text field and the underlying numeric slider may update
    // on different frames. Accept only complete replies for this request.
    function readPart(control, id) {
        var value = numberPart(control, id);
        if (typeof value !== "number") return value;
        if (value === 0) return "idle";
        if (value !== Math.floor(value) || Math.floor(value / 2048) !== tag) return "stale";
        return value % 2048;
    }

    return function (reply, detail) {
        if (gate !== "ready" || !current() || readiness() !== "ready") {
            detail(" gate=" + (gate === "ready" ? "changed" : gate));
            return gate === "dispatch-error" ? gate : "no-client";
        }
        var marker = false, control, stock = "unavailable";
        if (probe && probe.IsValid()) {
            marker = !!probe.FindChildTraverse("AMKReplyMarker");
            control = probe.FindChildTraverse("AMKJumpReply");
        }
        // Presence only. Never read a value or change the stock control.
        try { stock = shape(panel.FindChildTraverse("FpsMaxSlider")); } catch (_) {}
        if (fallback) factory = shape(fallback);
        var info = " snippet=" + snippet + " marker=" + Number(marker) + " xml=" + shape(control) +
            " factory=" + factory + " stock=" + stock + " gate=ready";
        var values = [], status = "no-control";
        function part(c, id) {
            var value = readPart(c, id);
            if (typeof value === "number") {
                values.push(value);
                return "fresh";
            }
            if (status === "no-control" || status === "absent") status = value;
            return value;
        }
        [control, fallback].forEach(function (c) {
            if (!c || !c.IsValid()) return;
            disableFocus(c);
            info += (c === fallback ? " alt" : "") + " text=" + part(c, "Value") + " slider=" + part(c, "Slider");
        });
        detail(info);
        if (!values.length) return status;
        var payload = values[0];
        if (values.some(function (v) { return v !== payload; })) return "disagreement";
        if (payload === 1) reply("vcfg", [], false, true);
        if (payload < 5) return ["missing", "empty", "schema", "ambiguous", "disagreement"][payload];
        var a = Math.floor(payload / 44), b = payload % 44;
        if (!jumpKeyIds[a] || (b && b <= a) || a === first || a === second ||
            (b && (b === first || b === second))) return "invalid";
        reply("vcfg", b ? [jumpKeyIds[a], jumpKeyIds[b]] : [jumpKeyIds[a]], false, true);
        return b ? "matched-2" : "matched-1";
    };
}
