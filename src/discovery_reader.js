// Compiled inside each layout's scope. Never export a reader or an arbitrary
// command. Both reads must produce the same normalized assignment set.
function makeJumpReader(log) {
    // Include calibrated profile functions.

    lexical.LoadKeyValues3File = function () { return LoadKeyValues3File; };

    function jumpServices() {
        var owners = services();
        var g = typeof globalThis === "undefined" ? null : globalThis;
        var scopes = {
            Input: function () { return Input; },
            InputSystem: function () { return InputSystem; },
            InputAPI: function () { return InputAPI; },
            KeyBindings: function () { return KeyBindings; },
            CitadelKeyBindingManager: function () { return CitadelKeyBindingManager; },
            GameStateAPI: function () { return GameStateAPI; },
            GameUIFuncs: function () { return GameUIFuncs; },
            OptionsMenuAPI: function () { return OptionsMenuAPI; },
            EngineClient: function () { return EngineClient; }
        };
        function add(id, obj) {
            if (!obj || (typeof obj !== "object" && typeof obj !== "function")) return;
            if (!owners.some(function (owner) { return owner.obj === obj; }))
                owners.push({id: id, obj: obj});
        }
        Object.keys(scopes).forEach(function (id) { add(id, lookup(g, id, scopes[id])); });
        owners.slice().forEach(function (o) {
            if (o.steam || o.id === "global") return;
            ["InputService", "KeyBindings", "InputSystem"].forEach(function (id) {
                add(o.id + "." + id, lookup(o.obj, id));
            });
        });
        return owners;
    }

    // A button number, a display name or the first key for an action cannot
    // identify an engine assignment. Only try key-name -> command interfaces.
    function byName(obj, fn, reverse) {
        function command(key) { return fn.call(obj, key); }
        var missingKey = command("amk45_absent");
        if (missingKey != null && missingKey !== "") return "unverified";
        var upper = command("UPARROW") === "+turnup" && command("LEFTARROW") === "+turnleft";
        var lower = command("uparrow") === "+turnup" && command("leftarrow") === "+turnleft";
        if (!upper && !lower) return "unverified";
        var map = Object.create(null), order = reverse ? keys.slice().reverse() : keys;
        for (var i = 0; i < order.length; i++) {
            var value = command(order[i]);
            var other = order[i].toUpperCase() === order[i] ? value : command(order[i].toUpperCase());
            if ((value != null && typeof value !== "string") ||
                (other != null && typeof other !== "string")) return "invalid";
            if (value && other && value.trim().toLowerCase() !== other.trim().toLowerCase()) return "ambiguous";
            map[order[i]] = value || other || "";
        }
        return analyze({bindings: map});
    }
    function readEngine(owners, repeat, report) {
        var count = 0;
        owners.forEach(function (o) {
            if (o.steam) return;
            var methods = {
                GetCommandForKey: function () { return GetCommandForKey; },
                GetBindingForKey: function () { return GetBindingForKey; }
            };
            Object.keys(methods).forEach(function (name) {
                var fn = lookup(o.obj, name, o.id === "global" ? methods[name] : null);
                if (typeof fn !== "function") return;
                if (++count > 4) return report("limit", "reached");
                var id = o.id + "." + name;
                try { report(id, byName(o.obj, fn, repeat)); }
                catch (_) { report(id, "error"); }
            });
        });
        if (!repeat) log("engine=" + count + " scopes=" + owners.map(function (o) { return o.id; }).join(","));
    }

    function twice(valid, callback) {
        var first;
        try { first = sample(null, false); }
        catch (_) { return callback("inconclusive"); }
        $.Schedule(0.5, function () {
            if (!valid()) return;
            var status;
            try { status = compare(first, sample(null, true)); }
            catch (_) { status = "inconclusive"; }
            if (valid()) callback(status);
        });
    }
    return {
        services: jumpServices,
        twice: twice,
        safeFileReader: function () { return typeof lookup($, "LoadKeyValuesFile") === "function"; }
    };
}
