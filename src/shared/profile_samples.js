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
