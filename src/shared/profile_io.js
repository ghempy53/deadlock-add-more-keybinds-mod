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
            // @guarded
            observeProfile(map, names);
            // @endguarded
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
