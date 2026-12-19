// J44. Read-only Hideout diagnostic. No connection to the binding editor.
(function () {
    "use strict";
    var root = $.GetContextPanel();
    var control = "cfg/amk_j44_control.vcfg", absent = "cfg/amk_j44_absent.vcfg";
    var paths = {slot: "cfg/user_keys_0_slot0.vcfg", bare: "user_keys.vcfg", legacy: "cfg/user_keys.vcfg"};
    var letters = "abcdefghijklmnopqrstuvwxyz1234567890";
    var keys = letters.split("").concat(["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
    var aliases = Object.create(null);
    letters.split("").forEach(function (key, i) { aliases["scancode" + (4 + i)] = key; });
    aliases.scancode42 = "backspace";
    aliases.spacebar = aliases.scancode44 = "space";

    function log(line) { $.Msg("[Jump] J44 " + line); }
    function record(data) {
        if (!data || typeof data !== "object" || Array.isArray(data)) return false;
        var proto = Object.getPrototypeOf(data);
        return proto === null || Object.getPrototypeOf(proto) === null;
    }
    function field(obj, name) {
        var d = Object.getOwnPropertyDescriptor(obj, name);
        if (!d) return;
        if (!("value" in d)) throw Error();
        return d.value;
    }
    function identifier(key) {
        if (!/^[\x20-\x7e]{1,64}$/.test(key) || key.trim() !== key) throw Error();
        return key.toLowerCase();
    }

    // The saved file is a small quoted KV1 document. Consume it in full.
    // No includes, substitutions, command parsing or silent duplicate keys.
    function parse(text) {
        if (text.length > 65536 || text.indexOf("\0") !== -1) throw Error();
        var pos = 0, count = 0;
        function skip() {
            while (pos < text.length) {
                if (/\s/.test(text[pos])) pos++;
                else if (text.slice(pos, pos + 2) === "//") {
                    while (pos < text.length && !/[\r\n]/.test(text[pos])) pos++;
                } else break;
            }
        }
        function string() {
            if (text[pos++] !== '"') throw Error();
            var value = "";
            while (pos < text.length) {
                var ch = text[pos++];
                if (ch === '"') return value;
                if (ch === "\\") {
                    ch = text[pos++];
                    if (ch !== '"' && ch !== "\\") throw Error();
                }
                if (ch < " " || value.length >= 1024) throw Error();
                value += ch;
            }
            throw Error();
        }
        function block(depth) {
            if (depth > 4 || text[pos++] !== "{") throw Error();
            var obj = Object.create(null);
            skip();
            while (text[pos] !== "}") {
                var key = identifier(string());
                if (!key || key in obj || ++count > 1032) throw Error();
                skip();
                obj[key] = text[pos] === "{" ? block(depth + 1) : string();
                skip();
            }
            pos++;
            return obj;
        }
        skip();
        if (string() !== "config") throw Error();
        skip();
        var data = block(1);
        skip();
        if (pos !== text.length) throw Error();
        return data;
    }
    function config(data) {
        if (typeof data === "string") return parse(data);
        if (!record(data)) throw Error();
        function checkSections(obj) {
            var sections = Object.getOwnPropertyNames(obj);
            if (sections.length > 64) throw Error();
            sections.forEach(function (name) {
                var key = identifier(name);
                if ((key === "config" || key === "bindings" || key === "amk_control") && name !== key)
                    throw Error();
            });
        }
        checkSections(data);
        if (!Object.prototype.hasOwnProperty.call(data, "config")) return data;
        if (Object.prototype.hasOwnProperty.call(data, "bindings")) throw Error();
        var inner = field(data, "config");
        if (!record(inner)) throw Error();
        checkSections(inner);
        return inner;
    }
    function missing(value) {
        return value == null || value === false || value === "" ||
            (record(value) && Object.getOwnPropertyNames(value).length === 0);
    }
    function analyze(data) {
        try {
            if (missing(data)) return "missing";
            var cfg = config(data), map = field(cfg, "bindings");
            if (!record(map) || field(cfg, "amk_control") !== undefined) return "shape";
            var names = Object.getOwnPropertyNames(map), seen = Object.create(null), matches = [];
            if (names.length > 1024) return "oversize";
            for (var i = 0; i < names.length; i++) {
                var raw = names[i], key = identifier(raw), cmd = field(map, raw);
                if (/^scancode/.test(key) && !/^scancode[1-9][0-9]*$/.test(key)) return "shape";
                if (typeof cmd !== "string" ||
                    cmd.length > 1024 || /[\x00-\x1f]/.test(cmd)) return "shape";
                key = aliases[key] || key;
                if (seen[key]) return "duplicate";
                seen[key] = true;
                cmd = cmd.trim().toLowerCase();
                if (cmd === "+in_mantle") {
                    if (keys.indexOf(key) < 0) return "unsupported";
                    matches.push(key);
                    if (matches.length > 2) return "overflow";
                } else if (cmd.indexOf("+in_mantle") >= 0) return "ambiguous";
            }
            return matches.length ? "keys-" + matches.sort().join(",") : "none";
        } catch (_) { return "invalid"; }
    }

    // Check explicit public names even on wrappers that do not enumerate.
    // Never call a getter or fall through a shadowing descriptor.
    function lookup(obj, name, lexical) {
        try {
            var p = obj;
            for (var depth = 0; p; depth++) {
                if (depth === 6) return;
                var d = Object.getOwnPropertyDescriptor(p, name);
                if (d) {
                    if (p === Object.prototype || p === Function.prototype) return;
                    return d.value;
                }
                p = Object.getPrototypeOf(p);
            }
            return lexical ? lexical() : obj[name];
        } catch (_) {}
    }

    // Also cover lexical globals and one level of explicitly named services.
    function services() {
        var g = typeof globalThis === "undefined" ? null : globalThis;
        var scopes = {
            panorama: function () { return panorama; },
            Game: function () { return Game; },
            GameUI: function () { return GameUI; },
            GameInterfaceAPI: function () { return GameInterfaceAPI; },
            Engine: function () { return Engine; },
            Steam: function () { return Steam; },
            SteamAPI: function () { return SteamAPI; },
            InputService: function () { return InputService; },
            ProfileStorage: function () { return ProfileStorage; },
            UserSettings: function () { return UserSettings; },
            KeyValueCache: function () { return KeyValueCache; },
            FileSystem: function () { return FileSystem; },
            UIFileSystem: function () { return UIFileSystem; },
            SteamRemoteStorage: function () { return SteamRemoteStorage; },
            ISteamRemoteStorage: function () { return ISteamRemoteStorage; }
        };
        var owners = [];
        function add(id, obj, name) {
            if (!obj || (typeof obj !== "object" && typeof obj !== "function")) return;
            var steam = name === "SteamRemoteStorage" || name === "ISteamRemoteStorage";
            for (var i = 0; i < owners.length; i++) {
                if (owners[i].obj === obj) {
                    if (steam) owners[i].steam = true;
                    return;
                }
            }
            owners.push({id: id, obj: obj, steam: steam});
        }
        add("$", $);
        add("global", g);
        Object.keys(scopes).forEach(function (name) { add(name, lookup(g, name, scopes[name]), name); });
        owners.slice().forEach(function (owner) {
            if (owner.id === "global" || owner.steam) return;
            ["FileSystem", "UIFileSystem", "KeyValueCache", "ProfileStorage", "UserSettings",
                "SteamRemoteStorage", "ISteamRemoteStorage"].forEach(function (name) {
                add(owner.id + "." + name, lookup(owner.obj, name), name);
            });
            if (owner.id === "Steam" || owner.id === "SteamAPI")
                add(owner.id + ".RemoteStorage", lookup(owner.obj, "RemoteStorage"), "SteamRemoteStorage");
        });
        return owners;
    }

    // Native strings name FileRead and ReadSteamRemoteStorageFile. Neither
    // is a one-argument string reader. Only use Steam's two metadata methods.
    function metadata(owner) {
        var exists = lookup(owner, "FileExists"), size = lookup(owner, "GetFileSize");
        if (typeof exists !== "function" || typeof size !== "function") return "unavailable";
        var missingFile = "amk_j44_absent.vcfg";
        if (exists.call(owner, missingFile) !== false || size.call(owner, missingFile) !== 0)
            return "failed-control";
        var found = exists.call(owner, paths.bare), n = size.call(owner, paths.bare);
        if (found === false && n === 0) return "missing";
        return found === true && Number.isInteger(n) && n > 0 && n <= 65536 ? "bytes-" + n : "inconclusive";
    }

    function fileJob(owner, fn, reverse) {
        function read(path) { return fn.call(owner, path); }
        var marker;
        try { marker = config(read(control)); } catch (_) { return {control: "unreadable"}; }
        if (field(marker, "amk_control") !== "j44" || !record(field(marker, "bindings")) ||
            field(field(marker, "bindings"), "b") !== "+amk44_marker") return {control: "wrong-marker"};
        if (!missing(read(absent))) return {control: "false-positive"};
        var output = {control: "ok"}, order = Object.keys(paths);
        if (reverse) order.reverse();
        order.forEach(function (name) {
            try { output[name] = analyze(read(paths[name])); }
            catch (_) { output[name] = "error"; }
        });
        return output;
    }

    // Steam's namespace cannot contain the private VPK marker. Require a
    // working negative control and an exact byte count for ASCII text there.
    function steamText(owner, fn, status) {
        if (status.indexOf("bytes-") !== 0) return "unverified";
        if (!missing(fn.call(owner, "amk_j44_absent.vcfg"))) return "false-positive";
        var text = fn.call(owner, paths.bare);
        if (typeof text !== "string" || text.length !== Number(status.slice(6)) || /[^\x00-\x7f]/.test(text))
            return "size-mismatch";
        return analyze(text);
    }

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

    var lexical = {
        LoadKeyValues: function () { return LoadKeyValues; },
        LoadKeyValuesFile: function () { return LoadKeyValuesFile; },
        FileToString: function () { return FileToString; }
    };
    function sample(hud, repeat) {
        var owners = services(), out = Object.create(null), readers = 0, stores = 0, caches = 0;
        if (!repeat) hints(owners, hud);
        function report(id, value) {
            if (Object.keys(out).length < 24) out[id] = value;
            else out.limit = "reached";
        }
        owners.forEach(function (o) {
            var obj = o.obj, status = "unavailable";
            if (o.steam) {
                stores++;
                try { status = metadata(obj); } catch (_) { status = "error"; }
                report(o.id + ".metadata", status);
            }
            // Fixed, already-exposed data properties only. Never enumerate a
            // cache, read arbitrary paths, or treat a display pair as a profile.
            ["user_keys", paths.bare, paths.slot, paths.legacy].forEach(function (name) {
                try {
                    var d = Object.getOwnPropertyDescriptor(obj, name);
                    if (!d || !("value" in d) || d.value == null || typeof d.value === "function") return;
                    caches++;
                    report(o.id + ".cache." + name, analyze(d.value));
                } catch (_) {}
            });
            if (/(^|\.)(UserSettings|ProfileStorage|InputService|KeyValueCache)$/.test(o.id)) {
                try {
                    var cfg = field(obj, "config");
                    if (record(cfg) && Object.getOwnPropertyDescriptor(cfg, "bindings")) {
                        caches++;
                        report(o.id + ".config", analyze(cfg));
                    }
                } catch (_) {}
            }
            var tried = [];
            Object.keys(lexical).forEach(function (name) {
                var fn = lookup(obj, name, o.id === "global" ? lexical[name] : null);
                if (typeof fn !== "function" || tried.indexOf(fn) >= 0) return;
                tried.push(fn);
                var id = o.id + "." + name;
                if (++readers > 6) return report("limit", "reached");
                try {
                    if (o.steam) {
                        report(id, name === "FileToString" ? steamText(obj, fn, status) : "name-only");
                    } else {
                        var values = fileJob(obj, fn, repeat);
                        Object.keys(values).forEach(function (k) { report(id + "." + k, values[k]); });
                    }
                } catch (_) { report(id, "error"); }
            });
        });
        if (!repeat) log("readers=" + readers + " stores=" + stores + " caches=" + caches);
        return out;
    }

    function compare(first, second) {
        var ids = Object.keys(first), changed = false, values = [], unresolved = false;
        Object.keys(second).forEach(function (id) { if (!(id in first)) ids.push(id); });
        ids.forEach(function (id) {
            var value = first[id];
            if (value !== second[id]) { changed = true; value = "changed"; }
            log(id + "=" + value);
            if (value.indexOf("keys-") === 0 || value === "none") {
                if (values.indexOf(value) < 0) values.push(value);
            } else if (!/^(ok|missing|bytes-\d+|unavailable|name-only|unreadable)$/.test(value)) unresolved = true;
        });
        if ("limit" in first || "limit" in second) return "limit";
        if (changed) return "changed";
        if (values.length > 1) return "disagreement";
        if (unresolved) return "inconclusive";
        if (values.length) return "saved-" + values[0];
        return ids.length ? "no-table" : "no-reader";
    }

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
