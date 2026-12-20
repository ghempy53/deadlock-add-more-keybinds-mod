// J44. Read-only Hideout diagnostic. No connection to the binding editor.
(function () {
    "use strict";
    var root = $.GetContextPanel();
// @shared profile_keys
    function log(line) { $.Msg("[Jump] J44 " + line); }
// @shared profile_io
    // Inspect public signatures only. No invocation of discovered names,
    // dereferencing panel data, reading console text or printing file contents.
    function hints(owners, hud) {
        var seen = [], found = [], blocked = 0;
        function inspect(id, obj) {
            try {
                for (var i = 0; obj && i < 6 && obj !== Object.prototype && obj !== Function.prototype; i++) {
                    if (seen.indexOf(obj) >= 0) break;
                    seen.push(obj);
                    Object.getOwnPropertyNames(obj).forEach(function (name) {
                        if (!/^[A-Za-z][A-Za-z0-9_]{2,52}$/.test(name) ||
                            !/file|cloud|profile|storage|keyvalue|vcfg|userconfig|usersettings/i.test(name) ||
                            /^(set|write|upload|save|add|clear|delete|remove|register|unregister|dispatch)/i.test(name)) return;
                        var d = Object.getOwnPropertyDescriptor(obj, name);
                        if (d && (d.get || typeof d.value === "function") && found.length < 20)
                            found.push(id + "." + name + (d.get ? "?" : ""));
                    });
                    obj = Object.getPrototypeOf(obj);
                }
            } catch (_) { blocked++; }
        }
        owners.forEach(function (o) {
            inspect(o.id, o.obj);
            ["FileRead", "ReadSteamRemoteStorageFile", "ReadFile", "LoadFileIntoBufferAsync", "GetUserConfig",
                "FileExists", "GetFileSize", "LoadFromFile", "LoadLocalFileSynchronous"].forEach(function (n) {
                if (typeof lookup(o.obj, n) === "function" && found.indexOf(o.id + "." + n) < 0 && found.length < 20)
                    found.push(o.id + "." + n);
            });
        });
        // J43 only looked for input methods. Sample existing HUD types for
        // file/storage signatures once. Exclude user input and Settings trees.
        var queue = [root, hud], types = Object.create(null), capped = false;
        for (var n = 0; n < queue.length; n++) {
            try {
                var panel = queue[n], type = panel.paneltype;
                if (!panel.IsValid() || /Settings|Console|Popup|Chat|HTML/.test(type)) continue;
                if (n < 2) inspect(n ? "hud" : "hideout", panel);
                else if (/^(Citadel|Hud|WindowRoot)[A-Za-z0-9_]{0,48}$/.test(type) && !types[type]) {
                    types[type] = true;
                    inspect(type, panel);
                }
                if (queue.length >= 512) { capped = true; continue; }
                var children = null;
                try { children = panel.Children(); } catch (_) {}
                var indexed = !Array.isArray(children);
                var count = indexed ? panel.GetChildCount() : children.length;
                if (!Number.isInteger(count) || count < 0) { blocked++; continue; }
                if (count > 512) capped = true;
                for (var j = 0; j < count && j < 512; j++) {
                    if (queue.length >= 512) { capped = true; break; }
                    var child = indexed ? panel.GetChild(j) : children[j];
                    if (child && queue.indexOf(child) < 0) queue.push(child);
                }
            } catch (_) { blocked++; }
        }
        log("services=" + owners.map(function (o) { return o.id; }).join(",") +
            " panels=" + queue.length + (capped ? "+" : "") + " blocked=" + blocked + " hints=" + found.length);
        for (var i = 0; i < found.length; i += 4) log("methods=" + found.slice(i, i + 4).join(","));
    }

// @shared profile_samples
    function inside() {
        var hud, active = false;
        for (var p = root, i = 0; p && p.IsValid() && i < 12; p = p.GetParent(), i++) {
            if (p.id === "Hud" || p.paneltype === "CitadelHud") hud = p;
            if (p.BHasClass("InHideout") || p.BHasClass("connectedToHideout")) active = true;
        }
        return active && hud;
    }
    function start(waits) {
        try {
            if (!root.IsValid()) return;
            var hud = inside();
            if (!hud) {
                if (!waits) return log("stop=outside");
                return $.Schedule(0.5, function () { start(waits - 1); });
            }
            var context = typeof lookup($, "GetContextPanel") === "function";
            var parser = analyze('"config" { "bindings" { "b" "+amk44_marker" } }') === "none";
            log("context=" + context + " parser=" + parser);
            if (!context || !parser) return log("stop=calibration");
            var first = sample(hud, false);
            $.Schedule(1, function () {
                try {
                    if (inside() !== hud) return log("stop=left");
                    log("result=" + compare(first, sample(hud, true)));
                } catch (_) { log("stop=repeat-error"); }
            });
        } catch (_) { log("stop=setup-error"); }
    }
    log("loaded");
    $.Schedule(2, function () { start(600); });
})();
