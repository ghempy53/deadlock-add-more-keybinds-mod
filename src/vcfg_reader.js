// Experimental client-side VScript reply. Keep the ID order in sync with
// jump_reader.lua. A zero ID can only stand for an empty second field.
var jumpKeyIds = [""].concat("abcdefghijklmnopqrstuvwxyz1234567890".split(""),
    ["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
var jumpNonce = Math.floor(Math.random() * 4095);

// The J17 global inventory was filtered by prefix. Check these specific
// names without invoking getters. Use the same maps for owner checks.
function visitJumpTables(visit) {
    var readers = [];
    function probe(owner, method, prefix) {
        var fn;
        try {
            var d = Object.getOwnPropertyDescriptor(owner, method);
            fn = d && d.value;
        } catch (_) { return; }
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
    }
    return readers.length;
}

function requestJumpConfig(host, pair, active) {
    var first = jumpKeyIds.indexOf(pair[0]), second = jumpKeyIds.indexOf(pair[1]);
    if (!host || typeof host.BLoadLayoutSnippet !== "function" ||
        first < 1 || second < 0 || first === second) return;
    var tag = jumpNonce = jumpNonce % 4095 + 1;
    try {
        $.DispatchEvent("CitadelConCommand", "amk_jump_read_v30 " + tag + " " + first + " " + second);
    } catch (_) { return function () { return "dispatch-error"; }; }

    // Construct after the command has run so this also works for a control
    // that reads its convar just once. The parent is the existing invisible
    // per-pass host, outside the settings body. Never set a control value.
    var control;
    $.Schedule(0.2, function () {
        try {
            if (!active(host) || !host.IsValid() || !host.GetParent()) return;
            var probe = $.CreatePanel("Panel", host, "AMKReplyProbe");
            probe.hittest = probe.hittestchildren = false;
            probe.BLoadLayoutSnippet("AMKConfigReply");
            control = probe.FindChildTraverse("AMKJumpReply");
            if (!control) return;
            control.SetAcceptsFocus(false);
            var entry = control.FindChildTraverse("Value");
            if (entry) entry.SetAcceptsFocus(false);
        } catch (_) {}
    });

    // A localized text field and the underlying numeric slider may update
    // on different frames. Accept only complete replies for this request.
    function readPart(id) {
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
        if (!control || !control.IsValid()) return "no-control";
        var text = readPart("Value"), slider = readPart("Slider");
        var t = typeof text === "number", s = typeof slider === "number";
        detail(" text=" + (t ? "fresh" : text) + " slider=" + (s ? "fresh" : slider));
        if (!t && !s) return text === "absent" ? slider : text;
        if (t && s && text !== slider) return "disagreement";
        var payload = t ? text : slider;
        if (payload === 1) reply("vcfg", [], false, true);
        if (payload < 5) return ["missing", "empty", "schema", "ambiguous", "disagreement"][payload];
        var a = Math.floor(payload / 44), b = payload % 44;
        if (!jumpKeyIds[a] || (b && b <= a) || a === first || a === second ||
            (b && (b === first || b === second))) return "invalid";
        reply("vcfg", b ? [jumpKeyIds[a], jumpKeyIds[b]] : [jumpKeyIds[a]], false, true);
        return b ? "matched-2" : "matched-1";
    };
}
