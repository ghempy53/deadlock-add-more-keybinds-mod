// J49 retains the fixed service paths that can supply a veto. Do not walk
// arbitrary property names or inventory unrelated methods for diagnostics.
function jumpSurfaces(owners, panels) {
    var inputs = ["Input", "InputAPI", "InputService", "InputSystem", "KeyBindings",
        "KeyBindingManager", "CitadelKeyBindingManager", "GameUIFuncs", "GameInterfaceAPI",
        "OptionsMenuAPI", "EngineClient", "GameUI", "GameUIService", "EngineGameUI", "Engine"];
    var found = [], levels = [], seen = new Map(), hints = [];
    var stats = {panels: 0, services: 0, errors: 0, cutoff: 0, controls: 0};
    function add(o, depth) {
        if (!o || !o.obj || seen.has(o.obj)) return;
        if (depth > 2 || (depth && stats.services >= 16)) { stats.cutoff++; return; }
        seen.set(o.obj, true);
        found.push(o);
        levels.push(depth);
        if (depth) stats.services++;
        else if (o.panel) stats.panels++;
    }
    function value(obj, name) {
        for (var n = 0; obj && obj !== Object.prototype && obj !== Function.prototype && n < 6; n++) {
            try {
                var d = Object.getOwnPropertyDescriptor(obj, name);
                if (d) return d.value;
                obj = Object.getPrototypeOf(obj);
            } catch (_) { stats.errors++; return; }
        }
    }
    owners.forEach(function (o) { add(o, 0); });
    panels.slice(0, 16).forEach(function (p) { if (p) add({id: p.id, obj: p.obj, panel: true}, 0); });
    for (var i = 0; i < found.length; i++) {
        var o = found[i];
        if (o.steam) continue;
        // Retain the guarded reader's nested synthetic positive control.
        if (levels[i] && typeof value(o.obj, "GetCommandForKey") === "function")
            hints.push(o.id + ".GetCommandForKey");
        if (o.panel || o.id === "$") {
            if (typeof value(o.obj, o.panel ? "FindChildTraverse" : "GetContextPanel") === "function") stats.controls++;
        }
        if (levels[i] === 2) continue;
        inputs.forEach(function (name) {
            var obj = value(o.obj, name);
            if (obj && (typeof obj === "object" || typeof obj === "function"))
                add({id: o.id + "." + name, obj: obj, panel: !!o.panel}, levels[i] + 1);
        });
    }
    stats.inspected = found.length;
    return {owners: found, hints: hints, stats: stats};
}
