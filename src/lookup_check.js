// J43. Look for public script bindings to the SDK's two directions of lookup.
// No panel creation, input handlers, engine commands or changes to the player.
(function () {
    "use strict";
    var root = $.GetContextPanel();
    var jump = "+in_mantle";
    var letters = "abcdefghijklmnopqrstuvwxyz1234567890";
    var physical = letters.split("").concat(["space", "backspace", "mouse3", "mouse4", "mouse5",
        "mwheelup", "mwheeldown"]);
    var arrows = ["uparrow", "leftarrow"];
    var aliases = {spacebar: "space", scancode42: "backspace", scancode44: "space",
        scancode80: "leftarrow", scancode82: "uparrow"};
    letters.split("").forEach(function (key, i) { aliases["scancode" + (4 + i)] = key; });

    function log(s) { $.Msg("[Jump] J43 " + s); }
    function normalize(raw) {
        if (typeof raw !== "string" || raw.length > 32) return "";
        var k = raw.trim().toLowerCase();
        if (Object.prototype.hasOwnProperty.call(aliases, k)) k = aliases[k];
        return physical.indexOf(k) >= 0 || arrows.indexOf(k) >= 0 ? k : "";
    }

    // Inspect descriptors without invoking arbitrary getters, including when
    // the first descriptor shadows a method on the prototype.
    function member(obj, key) {
        try {
            for (var i = 0; obj && obj !== Object.prototype && obj !== Function.prototype; i++) {
                if (i === 6) return {blocked: true};
                var d = Object.getOwnPropertyDescriptor(obj, key);
                if (d) return d;
                obj = Object.getPrototypeOf(obj);
            }
        } catch (_) { return {blocked: true}; }
        return {};
    }
    function method(obj, name) {
        var d = member(obj, name);
        if (d.get || d.set || d.blocked) return null;
        var fn = d.value;
        // Some public APIs are resolved by the wrapper's named lookup and
        // don't enumerate. Only try our fixed SDK names, never a discovered one.
        if (!("value" in d)) {
            try { fn = obj[name]; } catch (_) {}
        }
        return typeof fn === "function" ? fn : null;
    }

    // A script global may be lexical rather than a globalThis property.
    // Only resolve these literal identifiers when the global has no getter.
    function services(add, skipped) {
        var g = typeof globalThis === "undefined" ? null : globalThis;
        var names = {
            panorama: function () { return panorama; },
            Game: function () { return Game; },
            GameUI: function () { return GameUI; },
            GameInterfaceAPI: function () { return GameInterfaceAPI; },
            GameUIFuncs: function () { return GameUIFuncs; },
            EngineGameUI: function () { return EngineGameUI; },
            GameUIService: function () { return GameUIService; },
            Engine: function () { return Engine; },
            engine: function () { return engine; },
            EngineClient: function () { return EngineClient; },
            InputService: function () { return InputService; },
            InputSystem: function () { return InputSystem; },
            Input: function () { return Input; },
            InputAPI: function () { return InputAPI; },
            KeyBindings: function () { return KeyBindings; }
        };
        add("$", $);
        add("global", g);
        var parents = [{name: "$", obj: $}];
        Object.keys(names).forEach(function (name) {
            var d = member(g, name);
            if (d.get || d.set || d.blocked) return skipped.push(name);
            try {
                var obj = names[name]();
                if (add(name, obj)) parents.push({name: name, obj: obj});
            } catch (_) {}
        });
        // One level of named service wrappers only.
        parents.forEach(function (parent) {
            ["InputSystem", "InputService", "GameUIFuncs", "KeyBindings", "EngineClient"].forEach(function (n) {
                var d = member(parent.obj, n);
                if (d.get || d.set || d.blocked) skipped.push(parent.name + "." + n);
                else add(parent.name + "." + n, d.value);
            });
        });
    }

    // Some games put their readers on a specific HUD class. Inspect only the
    // public method names of one instance per type, never text or panel data.
    function hudTypes(hud, add) {
        var types = Object.create(null), queue = [hud], capped = false, missed = 0;
        function push(child) {
            if (!child || queue.indexOf(child) >= 0) return;
            if (queue.length < 512) queue.push(child);
            else capped = true;
        }
        ["hintsPanel", "hud_sandbox_tutorial", "crosshair", "ResetCameraBinding", "EscapeMenu"].forEach(function (id) {
            try { push(hud.FindChildTraverse(id)); } catch (_) {}
        });
        for (var i = 0; i < queue.length; ++i) {
            try {
                var panel = queue[i], type = panel.paneltype;
                if (!panel.IsValid() || /Settings|Console|Popup|Chat|HTML/.test(type)) continue;
                if (/^(Citadel|Hud|WindowRoot)[A-Za-z0-9_]{0,48}$/.test(type) && !types[type]) {
                    types[type] = true;
                    add(type, panel);
                }
                if (queue.length >= 512) { capped = true; continue; }
                var children = null;
                try { children = panel.Children(); } catch (_) {}
                var indexed = !Array.isArray(children);
                var count = indexed ? panel.GetChildCount() : children.length;
                if (!Number.isInteger(count) || count < 0) { missed++; continue; }
                if (count > 512) capped = true;
                for (var j = 0; j < Math.min(count, 512); j++) {
                    push(indexed ? panel.GetChild(j) : children[j]);
                    if (queue.length >= 512) { capped = true; break; }
                }
            } catch (_) { missed++; }
        }
        return Object.keys(types).length + (capped ? "+" : "") + " skippedTrees=" + missed;
    }

    function inventory(hud, repeat) {
        var seen = [], owners = [], signatures = [], hints = [], blocked = 0;
        function add(name, obj) {
            if (!obj || (typeof obj !== "object" && typeof obj !== "function") || seen.indexOf(obj) >= 0) return false;
            seen.push(obj);
            owners.push({name: name, obj: obj});
            return true;
        }
        var skipped = [];
        services(add, skipped);
        var apis = owners.map(function (o) { return o.name; });
        add("hideout", root);
        add("hud", hud);
        var types = hudTypes(hud, add);
        if (repeat) return owners;
        owners.forEach(function (owner) {
            try {
                var proto = owner.obj;
                for (var i = 0; proto && i < 6 && proto !== Object.prototype && proto !== Function.prototype; i++) {
                    if (signatures.indexOf(proto) >= 0) break;
                    signatures.push(proto);
                    Object.getOwnPropertyNames(proto).forEach(function (key) {
                        if (!/^[A-Za-z][A-Za-z0-9_]{2,53}$/.test(key) ||
                            !/bind|buttoncode|inputservice|scancode|command|keyname|keycode/i.test(key) ||
                            /^(register|unregister|set|clear|remove|add|dispatch|save)/i.test(key)) return;
                        var d = Object.getOwnPropertyDescriptor(proto, key);
                        if (d && (d.get || typeof d.value === "function") && hints.length < 16)
                            hints.push(owner.name + "." + key + (d.get ? "?" : ""));
                    });
                    proto = Object.getPrototypeOf(proto);
                }
            } catch (_) { blocked++; }
        });
        var known = ["GetContextPanel", "ConstructString"].map(function (n) { return method($, n) ? 1 : 0; });
        log("controls=" + known.join("/") + " services=" + apis.join(",") + " hudTypes=" + types + " blocked=" + blocked);
        if (skipped.length) log("skipped=" + skipped.slice(0, 10).join(","));
        for (var j = 0; j < hints.length; j += 4) log("methods=" + hints.slice(j, j + 4).join(","));
        return owners;
    }

    // Key_LookupBindingEx(command, current user, zero-based index, no joystick).
    // Require termination, not just two plausible names from a repeated first key.
    function indexed(obj, fn) {
        function list(command, limit) {
            var keys = [];
            for (var i = 0; i <= limit; i++) {
                var raw = fn.call(obj, command, -1, i, 0);
                if (raw === null || raw === "") return keys.sort().join(",") || "none";
                var key = normalize(raw);
                if (!key) return "invalid";
                if (keys.indexOf(key) >= 0) return "repeated";
                if (i === limit) return "overflow";
                keys.push(key);
            }
        }
        var up = list("+turnup", 1), left = list("+turnleft", 1);
        var absent = list("+amk43_missing", 0);
        if (up !== "uparrow" || left !== "leftarrow" || absent !== "none")
            return "controls-failed:" + up + "/" + left + "/" + absent;
        var keys = list(jump, 2);
        if (keys === "none" || keys === "invalid" || keys === "repeated" || keys === "overflow") return keys;
        if (keys.split(",").some(function (k) { return physical.indexOf(k) < 0; })) return "overlap";
        var other = list("+jump", 2).split(",");
        if (keys.split(",").some(function (k) { return other.indexOf(k) >= 0; })) return "shared-jump";
        return "keys-" + keys;
    }

    // Engine button codes and SDL scancodes differ. Obtain every code by name
    // and check its inverse before using it. Never print a command string.
    function byCode(obj, fn, input, reverse) {
        var toCode = method(input, "StringToButtonCode"), toName = method(input, "ButtonCodeToString");
        var codes = [], keys = [], inputs = reverse ? physical.slice().reverse() : physical;
        var names = arrows.concat(inputs);
        for (var i = 0; i < names.length; i++) {
            var name = names[i], code = toCode.call(input, name.toUpperCase());
            if (!Number.isInteger(code) || code <= 0 || code > 65535 || codes.indexOf(code) >= 0 ||
                normalize(toName.call(input, code)) !== name) return "conversion-failed";
            codes.push(code);
            var raw = fn.call(obj, code);
            if (raw !== null && (typeof raw !== "string" || raw.length > 512)) return "invalid";
            var value = raw === null ? "" : raw.trim().toLowerCase();
            if (i < 2) {
                if (value !== (i ? "+turnleft" : "+turnup")) return "controls-failed:" + name;
            } else if (value === jump) {
                keys.push(name);
                if (keys.length > 2) return "overflow";
            } else if (value.indexOf(jump) !== -1) return "ambiguous";
        }
        return keys.length ? "keys-" + keys.sort().join(",") : "none";
    }

    function queries(owners, repeat) {
        var jobs = [], indices = 0, codes = 0, converters = owners.filter(function (o) {
            return method(o.obj, "StringToButtonCode") && method(o.obj, "ButtonCodeToString");
        });
        owners.forEach(function (o) {
            var index = method(o.obj, "Key_LookupBindingEx");
            if (index) {
                indices++;
                jobs.push({type: "index", id: o.name + ".Key_LookupBindingEx",
                    run: function () { return indexed(o.obj, index); }});
            }
            ["GetBindingForButtonCode", "Key_BindingForKey", "GetBindingForButton"].forEach(function (key) {
                var fn = method(o.obj, key);
                if (!fn) return;
                codes++;
                converters.forEach(function (input) {
                    jobs.push({type: "code", id: o.name + "." + key + "/" + input.name,
                        run: function (reverse) { return byCode(o.obj, fn, input.obj, reverse); }});
                });
            });
        });
        if (!repeat) log("indexed=" + indices + " code=" + codes + " converters=" + converters.length);
        return jobs;
    }

    // Only veto a duplicate of the existing tutorial pair. It can never supply
    // an engine key or qualify a reader on its own.
    function nativePair(hud) {
        try {
            var task = hud.FindChildTraverse("hud_sandbox_tutorial").FindChildTraverse("SpaceTask");
            var kb = task.FindChildTraverse("KeyboardBindingComponent");
            var pair = ["MainBind", "SecondaryBind"].map(function (id) {
                var glyph = kb.FindChildTraverse(id);
                if (glyph.BHasClass("HasModifierKey")) return "";
                return normalize(glyph.FindChildTraverse("MainGlyph").FindChildTraverse("KeyboardLetter").text);
            });
            if (pair[0] && pair[1] && pair[0] !== pair[1]) return pair.sort().join(",");
        } catch (_) {}
        return "";
    }

    function read(job, reverse) {
        try { return job.run(reverse); } catch (_) { return "error"; }
    }
    function inside() {
        var hud, active = false;
        for (var p = root, i = 0; p && p.IsValid() && i < 12; p = p.GetParent(), ++i) {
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
                if (waits === 592) log("waiting=hideout");
                return $.Schedule(0.5, function () { start(waits - 1); });
            }
            var jobs = queries(inventory(hud));
            if (jobs.length > 8) return log("result=too-many-readers");
            var pair = jobs.length ? nativePair(hud) : "";
            var first = jobs.map(function (job) { return read(job, false); });
            $.Schedule(1, function () {
                try {
                    if (inside() !== hud) return log("stop=left");
                    var again = queries(inventory(hud, true), true);
                    if (again.length !== jobs.length || again.some(function (q, i) { return q.id !== jobs[i].id; }))
                        return log("result=readers-changed");
                    if (!again.length) return log("result=no-reader");
                    var values = [], kinds = {}, changed = pair !== nativePair(hud);
                    again.forEach(function (job, i) {
                        var result = read(job, true);
                        if (first[i] !== result) changed = true;
                        else if (result === "none" || result.indexOf("keys-") === 0) {
                            if (values.indexOf(result) === -1) values.push(result);
                            kinds[job.type] = true;
                        }
                        log(job.id + "=" + (first[i] === result ? result : "changed"));
                    });
                    if (changed) return log("result=changed");
                    if (values.length > 1) return log("result=disagreement");
                    if (!values.length || values[0] === "none") return log("result=no-evidence");
                    if (!pair) return log("result=unverified-" + values[0]);
                    if (values[0].slice(5).split(",").some(function (k) { return pair.split(",").indexOf(k) >= 0; }))
                        return log("result=native-overlap");
                    log("result=" + (kinds.code && kinds.index ? "both-" : "one-way-") + values[0]);
                } catch (_) { log("stop=repeat-error"); }
            });
        } catch (_) { log("stop=setup-error"); }
    }
    log("loaded");
    $.Schedule(2, function () { start(600); });
})();
