// Test how the language provider resolves command names before any input.
// No returned string is rendered, executed, saved or used to change a binding.
(function () {
    "use strict";
    var root = $.GetContextPanel();
    var formats = {key: "citadel_key", action: "citadel_binding", legacy: "citadel_keybind"};
    var commands = ["turnup", "turnleft", "in_mantle", "jump", "in_mantle_amk42_absent"];
    var fields = ["up", "left", "mantle", "jump", "missing"];
    var alphabet = "abcdefghijklmnopqrstuvwxyz1234567890";

    function log(line) { $.Msg("[Jump] J42 " + line); }

    function key(name) {
        var k = name.toLowerCase();
        if (/^scancode[1-9][0-9]?$/.test(k)) {
            var n = Number(k.slice(8));
            if (n === 80) return "leftarrow";
            if (n === 82) return "uparrow";
            if (n === 42) return "backspace";
            if (n === 44) return "space";
            return alphabet.charAt(n - 4);
        }
        if (k === "spacebar") return "space";
        return /^([a-z0-9]|space|backspace|mouse[345]|mwheelup|mwheeldown|uparrow|leftarrow)$/.test(k) ? k : "";
    }

    // Match whole replies, including the stock inline glyph envelope. Action
    // panels delegate their lookup to the two-slot renderer already tested.
    function classify(raw, token, arg) {
        if (typeof raw !== "string" || raw.length > 1024) return "unknown";
        var s = raw.trim();
        if (!s) return "empty";
        if (s === token || (token[0] === "#" && s === token.slice(1)) || /^!?\{[gs]:[^{}]+\}$/.test(s)) return "literal";
        var action = /^<panel paneltype="CitadelBinding" action="([^"]*)"/i.exec(s);
        if (action) return action[1] === "Mantle" ? "native-action" : action[1] === arg ? "action-echo" : "action-other";
        var found = [];
        while (s && found.length < 4) {
            var glyph = /^<panel paneltype="CitadelKeyboardGlyph" class="InlineKeyGlyph" buttoncode="([^"]+)" modifierbuttoncode="" vertical-align="center"\s*\/>/i.exec(s);
            var match = glyph || /^([+a-z0-9_]+)/i.exec(s);
            if (!match) return "other";
            var value = key(match[1]);
            if (!value) return !found.length && match[1] === arg && match[0] === s ? "echo" : "other";
            if (found.indexOf(value) >= 0) return "duplicate";
            found.push(value);
            s = s.slice(match[0].length);
            if (!s) break;
            var sep = /^(?:\s*[,|/]\s*|\s+or\s+|\s*(?=<panel ))/i.exec(s);
            if (!sep || sep[0].length === s.length) return "other";
            s = s.slice(sep[0].length);
        }
        return s ? "other" : "keys-" + found.join(",");
    }

    // J41 saw the native pair on this existing prompt. It can disqualify a
    // duplicate result but can never supply a new key to the command lookup.
    function reference() {
        try {
            var p = root;
            for (var i = 0; p && p.id !== "Hud" && i < 12; i++) p = p.GetParent();
            if (!p || p.id !== "Hud") return "-";
            var task = p.FindChildTraverse("hud_sandbox_tutorial").FindChildTraverse("SpaceTask");
            var keyboard = task.FindChildTraverse("KeyboardBindingComponent");
            var pair = ["MainBind", "SecondaryBind"].map(function (id) {
                var glyph = keyboard.FindChildTraverse(id);
                if (glyph.BHasClass("HasModifierKey")) return "";
                var label = glyph.FindChildTraverse("MainGlyph").FindChildTraverse("KeyboardLetter");
                return key(label.text.trim());
            });
            if (pair[0] && pair[1] && pair[0] !== pair[1]) return "keys-" + pair.join(",");
        } catch (_) {}
        return "-";
    }

    function sample(reverse) {
        var host, result = {rows: {}, checks: []};
        try {
            host = $.CreatePanel("Panel", root, "AMK42" + (reverse ? "B" : "A"),
                {hittest: "false", hittestchildren: "false", acceptsfocus: "false"});
            host.hittest = host.hittestchildren = false;
            host.visible = false;
            if (host.GetParent() !== root || host.hittest || host.hittestchildren) throw Error();
            function read(token, arg, panel, construct) {
                try {
                    if (construct) return $.ConstructString(token, {amk42_arg: arg});
                    if (arg) host.SetDialogVariable("amk42_arg", arg);
                    return $.Localize(token, panel || host);
                } catch (_) { return null; }
            }
            function check(token, arg, panel, construct) {
                return classify(read(token, arg, panel, construct), token, arg);
            }
            result.setter = typeof host.SetDialogVariable === "function";
            result.construct = typeof $.ConstructString === "function";
            result.mounted = read("#AMK42_marker") === "amk42-ready";
            var stock = read("#iv_forward");
            result.core = !!stock && stock !== "#iv_forward" && stock !== "iv_forward";
            result.reference = reference();
            result.stock = check("#Sandbox_Tutorial_Controls_Jump");
            result.native = result.mounted ? check("#AMK42_native") : "missing";
            result.letter = result.mounted ? check("#AMK42_letter") : "missing";
            function route(id, token, construct) {
                function format(value) { return check(token, value, host, construct); }
                // The same panel must follow a variable changing in both directions.
                var pair = reverse ? ["V", "B"] : ["B", "V"];
                var letters = pair.map(format);
                if (reverse) letters.reverse();
                var row = {letters: letters.join("/"), native: format("Mantle")};
                ["+", ""].forEach(function (prefix) {
                    var list = commands.slice();
                    if (reverse) list.reverse();
                    var values = list.map(function (name) { return format(prefix + name); });
                    row[prefix || "bare"] = reverse ? values.reverse() : values;
                });
                result.rows[id] = row;
            }
            [false, true].forEach(function (construct) {
                if (construct ? !result.construct : !result.setter) return;
                ["raw", "file"].forEach(function (source) {
                    if (source === "file" && !result.mounted) return;
                    var id = (construct ? "object-" : "panel-") + source;
                    var echo = source === "file" ? "#AMK42_echo" : "{s:amk42_arg}";
                    var ok = read(echo, "alpha42", host, construct) === "alpha42" &&
                        read(echo, "beta42", host, construct) === "beta42";
                    result.checks.push(id + (ok ? "-ok" : "-miss"));
                    if (!ok) return;
                    Object.keys(formats).forEach(function (name) {
                        var token = source === "file" ? "#AMK42_" + name : "{g:" + formats[name] + ":amk42_arg}";
                        route(id + "." + name, token, construct);
                    });
                });
            });
            // CS2 also uses pre-populated bind_* strings. Read them only on
            // the actual HUD owner, without writing any variables to that owner.
            if (result.mounted) {
                result.rows.fields = {bare: fields.map(function (name) {
                    return check("#AMK42_bind_" + name, "", root);
                })};
            }
            return result;
        } finally {
            if (host && host.IsValid()) host.DeleteAsync(0);
        }
    }

    function report(a, b) {
        function compare(id) { return a[id] === b[id] ? String(a[id]) : "changed"; }
        var vars = a.checks.join(",") === b.checks.join(",") ? a.checks.join(",") : "changed";
        log("file=" + compare("mounted") + " core=" + compare("core") +
            " setter=" + compare("setter") + " construct=" + compare("construct") + " vars=" + (vars || "-") +
            " reference=" + compare("reference") +
            " stock=" + compare("stock") + " native=" + compare("native") + " letter=" + compare("letter"));
        var candidates = [], unstable = false;
        Object.keys(a.rows).concat(Object.keys(b.rows)).filter(function (id, i, all) {
            return all.indexOf(id) === i;
        }).forEach(function (id) {
            var x = a.rows[id], y = b.rows[id];
            if (!x || !y || JSON.stringify(x) !== JSON.stringify(y)) {
                unstable = true;
                log(id + " changed");
                return;
            }
            var line = id;
            if (x.letters) line += " BV=" + x.letters + " native=" + x.native;
            ["+", "bare"].forEach(function (prefix) {
                var v = x[prefix];
                if (!v) return;
                line += " " + prefix + "=" + v.join("/");
                // No guessing from an action name, literal glyph input, aliases
                // shared with another command or the native pair.
                if (v[0] !== "keys-uparrow" || v[1] !== "keys-leftarrow" ||
                    !/^(empty|literal|echo)$/.test(v[4]) || !/^keys-/.test(v[2])) return;
                var keys = v[2].slice(5).split(",");
                var exclude = [v[0], v[1], v[3], x.native, a.native, a.stock, a.reference];
                if (keys.length > 2 || keys.some(function (k) {
                    return exclude.some(function (s) { return s && /^keys-/.test(s) && s.slice(5).split(",").indexOf(k) >= 0; });
                })) return;
                candidates.push(keys.sort().join(","));
            });
            log(line);
        });
        var mismatch = candidates.some(function (keys) { return keys !== candidates[0]; });
        var changed = unstable || vars === "changed" || a.mounted !== b.mounted || a.stock !== b.stock ||
            a.native !== b.native || a.letter !== b.letter || a.reference !== b.reference || a.core !== b.core;
        var kind = a.reference === "-" ? "unverified-" : "candidate-";
        log("result=" + (changed ? "changed" : mismatch ? "disagreement" :
            candidates.length ? kind + candidates[0] : "no-evidence"));
    }

    // The Hideout layout can load before the player enters the Hideout.
    // Run once with two fresh hosts. Do not sample gameplay or watch inputs.
    function inside() {
        for (var p = root, i = 0; p && p.IsValid() && i < 12; p = p.GetParent(), ++i) {
            if (p.BHasClass("InHideout") || p.BHasClass("connectedToHideout")) return true;
        }
        return false;
    }
    function run(waits) {
        try {
            if (!root.IsValid()) return;
            if (!inside()) {
                if (!waits) return log("stop=outside");
                return $.Schedule(0.5, function () { run(waits - 1); });
            }
            var first = sample(false);
            $.Schedule(1, function () {
                try {
                    if (!root.IsValid() || !inside()) return log("stop=left");
                    report(first, sample(true));
                } catch (_) { log("stop=repeat-error"); }
            });
        } catch (_) { log("stop=setup-error"); }
    }
    log("loaded");
    $.Schedule(2, function () { run(600); });
})();
