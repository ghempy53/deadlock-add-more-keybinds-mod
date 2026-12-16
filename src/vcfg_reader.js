// Experimental client-side VScript reply. Keep the ID order in sync with
// jump_reader.lua. A zero ID can only stand for an empty second field.
var jumpKeyIds = [""].concat("abcdefghijklmnopqrstuvwxyz1234567890".split(""),
    ["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
var jumpNonce = Math.floor(Math.random() * 4095);

// The J17 global inventory was filtered by prefix. Check these specific
// names without invoking getters. Use the same maps for owner checks.
function visitJumpTables(visit) {
    var readers = [];
    // Native wrappers can put methods on their prototype. Only consider
    // the two reader names, stopping at accessors and the built-in roots.
    function data(owner, name) {
        try {
            for (var n = 0; owner && n < 3 && owner !== Object.prototype && owner !== Function.prototype; n++) {
                var d = Object.getOwnPropertyDescriptor(owner, name);
                if (d) return d.value;
                owner = Object.getPrototypeOf(owner);
            }
        } catch (_) {}
    }
    function probe(owner, method, prefix) {
        var fn = data(owner, method);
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
        var panorama = data(globalThis, "panorama");
        probe(panorama, "LoadKeyValuesFile", "panorama-");
        probe(panorama, "LoadKeyValues", "panorama-kv-");
    }
    return readers.length;
}

function requestJumpConfig(host, pair, active, phase) {
    var first = jumpKeyIds.indexOf(pair[0]), second = jumpKeyIds.indexOf(pair[1]);
    if (!host || first < 1 || second < 0 || first === second) return;
    var tag = jumpNonce = jumpNonce % 4095 + 1;
    try {
        // Ask once per visit, outside the live query's echo markers. A
        // registered status survives even when early Lua output scrolls away.
        if (phase === 1) $.DispatchEvent("CitadelConCommand", "amk_jump_status_v31");
    } catch (_) {}
    try {
        $.DispatchEvent("CitadelConCommand", "amk_jump_read_v31 " + tag + " " + first + " " + second);
    } catch (_) { return function () { return "dispatch-error"; }; }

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
    $.Schedule(0.2, function () {
        try {
            if (!active(host) || !host.IsValid() || !host.GetParent()) return;
        } catch (_) { return; }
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
                convar: "amk_jump_reply_v31", min: "0", max: "8388607", snap: "1", displayprecision: "0",
                percentage: "false", textentry: "true", hittest: "false", hittestchildren: "false", acceptsfocus: "false"
            });
            disableFocus(fallback);
            factory = shape(fallback);
        } catch (_) { factory = "error"; }
    });

    // A localized text field and the underlying numeric slider may update
    // on different frames. Accept only complete replies for this request.
    function readPart(control, id) {
        var value;
        try {
            var child = control.FindChildTraverse(id);
            if (id === "Value") {
                var text = child && child.text;
                if (!text) return "absent";
                if (typeof text !== "string" || !/^(?:0|[1-9][0-9]{0,6})$/.test(text)) return "format";
                value = Number(text);
            } else value = child && child.value;
        } catch (_) { return "unreadable"; }
        if (typeof value !== "number") return "absent";
        if (value === 0) return "idle";
        if (value !== Math.floor(value) || Math.floor(value / 2048) !== tag) return "stale";
        return value % 2048;
    }

    return function (reply, detail) {
        var marker = false, control, stock = "unavailable";
        if (probe && probe.IsValid()) {
            marker = !!probe.FindChildTraverse("AMKReplyMarker");
            control = probe.FindChildTraverse("AMKJumpReply");
        }
        // Presence only. Never read a value or change the stock control.
        try { stock = shape(panel.FindChildTraverse("FpsMaxSlider")); } catch (_) {}
        if (fallback) factory = shape(fallback);
        var info = " snippet=" + snippet + " marker=" + Number(marker) + " xml=" + shape(control) +
            " factory=" + factory + " stock=" + stock;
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
