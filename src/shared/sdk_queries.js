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
        // @guarded
        // A separately assigned +jump can veto an overwrite even when
        // there are no +in_mantle bindings in this namespace.
        if (keys === "invalid" || keys === "repeated" || keys === "overflow") return keys;
        if (keys !== "none" && keys.split(",").some(function (k) { return physical.indexOf(k) < 0; })) return "overlap";
        // @original
        if (keys === "none" || keys === "invalid" || keys === "repeated" || keys === "overflow") return keys;
        if (keys.split(",").some(function (k) { return physical.indexOf(k) < 0; })) return "overlap";
        // @endguarded
        var other = list("+jump", 2).split(",");
        // @guarded
        other.forEach(function (key) { observeOwner(key, "+jump"); });
        if (keys === "none") return keys;
        keys.split(",").forEach(function (key) { observeOwner(key, jump); });
        // @endguarded
        if (keys.split(",").some(function (k) { return other.indexOf(k) >= 0; })) return "shared-jump";
        return "keys-" + keys;
    }

    // Engine button codes and SDL scancodes differ. Obtain every code by name
    // and check its inverse before using it. Never print a command string.
    function byCode(obj, fn, input, reverse) {
        var toCode = method(input, "StringToButtonCode"), toName = method(input, "ButtonCodeToString");
        var codes = [], keys = [], inputs = reverse ? physical.slice().reverse() : physical;
        // @guarded
        var refreshing = ownerScan && ownerScan.refresh;
        if (refreshing) inputs = ownerScan.keys;
        // @endguarded
        var names = arrows.concat(inputs);
        for (var i = 0; i < names.length; i++) {
            // @guarded
            // Discovery still needs a complete scan. For an editor refresh,
            // an unsupported key must not conceal a different key's owner.
            var narrow = refreshing && i >= 2;
            try {
                var name = names[i], code = toCode.call(input, name.toUpperCase());
                if (!Number.isInteger(code) || code <= 0 || code > 65535 || codes.indexOf(code) >= 0 ||
                    normalize(toName.call(input, code)) !== name) {
                    if (narrow) continue;
                    return "conversion-failed";
                }
                codes.push(code);
                if (i >= 2) observeUnknown(name);
                var raw = fn.call(obj, code);
                if (raw !== null && (typeof raw !== "string" || raw.length > 512)) {
                    if (narrow) continue;
                    return "invalid";
                }
                var value = raw === null ? "" : raw.trim().toLowerCase();
                if (i >= 2) observeOwner(name, value);
                if (narrow) continue;
            } catch (error) {
                if (narrow) continue;
                throw error;
            }
            // @original
            var name = names[i], code = toCode.call(input, name.toUpperCase());
            if (!Number.isInteger(code) || code <= 0 || code > 65535 || codes.indexOf(code) >= 0 ||
                normalize(toName.call(input, code)) !== name) return "conversion-failed";
            codes.push(code);
            var raw = fn.call(obj, code);
            if (raw !== null && (typeof raw !== "string" || raw.length > 512)) return "invalid";
            var value = raw === null ? "" : raw.trim().toLowerCase();
            // @endguarded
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
