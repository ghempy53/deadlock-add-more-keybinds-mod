// J46. A result is evidence about an assignment only after both samples.
// The HUD, Settings and the active native dialog each have their own JS scope.
function makeJumpReader(log) {
    // Include profile helpers.

    // These are separate namespaces. A binding function may accept arrow
    // names for controls and scancode strings alone for letter keys.
    function byName(obj, fn, reverse, pair, trace) {
        var calls = 0, mapped = 0, conflicts = 0;
        var scan = Object.create(null);
        Object.keys(aliases).forEach(function (k) {
            if (/^scancode/.test(k)) scan[aliases[k]] = k;
        });
        function query(key) {
            calls++;
            var result = fn.call(obj, key);
            if (result == null || result === false || result === "") return "";
            if (typeof result !== "string" || result.length > 1024 || /[\x00-\x1f]/.test(result)) throw Error();
            mapped++;
            return result.trim().toLowerCase();
        }
        function both(name) {
            var a = query(name), b = query(name.toUpperCase());
            if (a && b && a !== b) conflicts++;
            return a || b;
        }
        try {
            if (query("amk46_missing")) return "false-positive";
            var named = 0, coded = 0, valid = 0;
            [["uparrow", 82, "+turnup"], ["leftarrow", 80, "+turnleft"],
             ["downarrow", 81, "+turndown"], ["rightarrow", 79, "+turnright"]].forEach(function (test) {
                var a = both(test[0]), b = both("scancode" + test[1]);
                if (a && b && a !== b) conflicts++;
                if (a === test[2]) named++;
                if (b === test[2]) coded++;
                if ((a || b) === test[2]) valid++;
            });
            trace.arrows = named + "/" + coded;
            if (conflicts) return "ambiguous";
            if (valid < 2) return "controls-failed";
            var table = Object.create(null), overlap = 0, scanOnly = 0;
            var order = reverse ? keys.slice().reverse() : keys;
            for (var i = 0; i < order.length; ++i) {
                var key = order[i], a = both(key), b = scan[key] ? both(scan[key]) : "";
                if (conflicts || (a && b && a !== b)) return "ambiguous";
                if (!a && b) scanOnly++;
                var value = a || b;
                // Only a live engine lookup can include the known native pair.
                // Never strip an overlapping key from a saved file.
                if (value === "+in_mantle" && pair.indexOf(key) >= 0) overlap++;
                else table[key] = value;
            }
            trace.scanOnly = scanOnly;
            trace.overlap = overlap;
            return analyze({bindings: table});
        } catch (_) { return "error"; }
        finally { trace.calls = calls; trace.mapped = mapped; }
    }

    // Reuse the archived SDK checks in a separate scope. The converter and
    // button reader may live on different service wrappers. Names alone
    // cannot establish code identity, so require the inverse mapping.
    function sdkJobs(owners, reverse) {
        // Include SDK helpers.
        return queries(owners.map(function (o) { return {name: o.id, obj: o.obj}; }), reverse);
        function method(obj, name) {
            var fn = lookup(obj, name);
            return typeof fn === "function" ? fn : null;
        }
    }

    function controls() {
        var surface = jumpSurfaces([{id: "control", obj: {Input: {GetCommandForKey: function () {}}}}], []);
        var nested = surface.hints.indexOf("control.Input.GetCommandForKey") >= 0;
        var parser = analyze('"config" { "bindings" { "scancode5" "+in_mantle" } }') === "keys-b" &&
            analyze({bindings: {b: "+in_mantle;other"}}) === "ambiguous";
        function test(key) {
            return {uparrow: "+turnup", leftarrow: "+turnleft", scancode5: "+in_mantle"}[key];
        }
        var mapping = byName(null, test, false, [], {}) === "keys-b" &&
            byName(null, function () { return "+in_mantle"; }, true, [], {}) === "false-positive";
        var context = typeof lookup($, "GetContextPanel") === "function";
        log("self context=" + context + " nested=" + nested + " parser=" + parser + " lookup=" + mapping);
        return context && nested && parser && mapping;
    }

    function inventory(panels, repeat) {
        var found = jumpSurfaces(jumpServices(), panels);
        var s = found.stats, pass = repeat ? 2 : 1;
        var missing = panels.filter(function (p) { return !p.obj; }).map(function (p) { return p.id; });
        log("pass=" + pass + " targets=" + s.inspected + " panels=" + s.panels +
            " nested=" + s.services + " reflected=" + s.controls + "/" + (s.panels + 1) +
            " methods=" + s.methods + " hints=" + found.hints.length + " getters=" + s.getters +
            " errors=" + s.errors + " cutoff=" + s.cutoff + " dropped=" + s.dropped +
            " missing=" + (missing.join(",") || "-"));
        if (!repeat) {
            var names = found.owners.map(function (o) { return o.id; });
            for (var i = 0; i < names.length; i += 6) log("targets=" + names.slice(i, i + 6).join(","));
        }
        for (var j = 0; j < found.hints.length; j += 3)
            log("pass=" + pass + " signatures=" + found.hints.slice(j, j + 3).join(","));
        return found;
    }

    function probe(getPanels, pair, reverse) {
        var found = inventory(getPanels(), reverse);
        var owners = found.owners.filter(function (o) { return !o.steam; });
        var out = sample(found.owners.filter(function (o) { return !o.panel; }), reverse);
        var jobs = sdkJobs(owners, reverse);
        jobs.forEach(function (job) {
            var read = job.run;
            job.run = function (backwards) {
                var value = read(backwards);
                if (value.indexOf("keys-") !== 0) return value;
                var extra = value.slice(5).split(",").filter(function (k) { return pair.indexOf(k) < 0; });
                if (extra.length > 2) return "overflow";
                return extra.length ? "keys-" + extra.join(",") : "none";
            };
        });
        var pass = reverse ? 2 : 1, byKey = 0;
        var lexicalNames = {
            GetCommandForKey: function () { return GetCommandForKey; },
            GetBindingForKey: function () { return GetBindingForKey; }
        };
        owners.forEach(function (o) {
            // Some services expose an already loaded config in their wrapper.
            // Only inspect this fixed data property, never the document tree.
            if (/(^|\.)(Input|InputAPI|InputSystem|KeyBindings|KeyBindingManager|CitadelKeyBindingManager)$/.test(o.id) ||
                (o.panel && /\.InputService$/.test(o.id))) {
                try {
                    var cfg = field(o.obj, "config");
                    if (record(cfg) && Object.getOwnPropertyDescriptor(cfg, "bindings"))
                        out[o.id + ".config"] = analyze(cfg);
                } catch (_) { log("config-blocked=" + o.id); }
            }
            Object.keys(lexicalNames).forEach(function (name) {
                var fn = lookup(o.obj, name, o.id === "global" ? lexicalNames[name] : null);
                if (typeof fn !== "function") return;
                byKey++;
                jobs.push({id: o.id + "." + name, run: function () {
                    var trace = {}, result = byName(o.obj, fn, reverse, pair, trace);
                    log("pass=" + pass + " keyReader=" + o.id + "." + name +
                        " arrows=" + (trace.arrows || "-") + " calls=" + trace.calls +
                        " mapped=" + trace.mapped + " scanOnly=" + (trace.scanOnly || 0) +
                        " overlap=" + (trace.overlap || 0) + " outcome=" + result);
                    return result;
                }});
            });
        });
        log("pass=" + pass + " byKey=" + byKey + " jobs=" + jobs.length);
        if (jobs.length > 8) out.limit = "reached";
        else jobs.forEach(function (job) {
            try { out[job.id] = job.run(reverse); }
            catch (_) { out[job.id] = "error"; }
        });
        // A broken inventory cannot be called a clean negative. Positive
        // results still need the matching second read and owner controls.
        if (found.stats.errors || found.stats.cutoff || found.stats.controls < found.stats.panels + 1)
            log("coverage=partial");
        return out;
    }

    function twice(getPanels, pair, valid, done) {
        var first;
        function fail(stage) { log("failure=" + stage); done("inconclusive"); }
        try {
            if (!controls()) return fail("controls");
            first = probe(getPanels, pair, false);
        } catch (_) { return fail("first"); }
        $.Schedule(0.5, function () {
            var result;
            try {
                if (!valid()) return log("stop=inactive-before-repeat");
                result = compare(first, probe(getPanels, pair, true));
            } catch (_) { return fail("repeat"); }
            if (valid()) done(result);
            else log("stop=inactive-after-repeat");
        });
    }
    return {
        twice: twice,
        safeFileReader: function () { return typeof lookup($, "LoadKeyValuesFile") === "function"; }
    };
}
