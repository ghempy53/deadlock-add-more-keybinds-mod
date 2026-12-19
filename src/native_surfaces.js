// Inspect the caller's fixed targets, including each live input separately.
// Only named native panels get a public method inventory. Service wrappers
// get fixed descriptor queries only. Never run a getter or a method.
function jumpSurfaces(owners, panels) {
    var inputs = ["Input", "InputAPI", "InputService", "InputSystem", "KeyBindings",
        "KeyBindingManager", "CitadelKeyBindingManager", "GameUIFuncs", "GameInterfaceAPI",
        "OptionsMenuAPI", "EngineClient", "GameUI", "GameUIService", "EngineGameUI", "Engine"];
    var readers = ["GetCommandForKey", "GetBindingForKey", "GetKeybindCommand",
        "GetKeybindForCommand", "GetKeyForCommand", "GetKeysForCommand", "GetBindingsForCommand",
        "GetKeyBindings", "GetBindings", "GetHotkey", "GetButtonCodeForBind",
        "Key_BindingForKey", "Key_LookupBinding", "Key_LookupBindingEx",
        "GetBindingForButton", "GetBindingForButtonCode", "StringToButtonCode", "ButtonCodeToString",
        "GetInputService", "GetInputSystem", "GetKeyBindingManager", "GetUserSettings",
        "GetUserConfig", "GetProfileStorage", "LoadKeyValues", "LoadKeyValuesFile",
        "LoadKeyValues3File", "FileToString"];
    var stats = {inspected: 0, panels: 0, services: 0, missing: 0, getters: 0,
        errors: 0, cutoff: 0, dropped: 0, controls: 0, methods: 0, suppressed: 0};
    var result = [], hints = [], other = [], levels = [], seen = new Map();

    function add(owner, level) {
        if (!owner || !owner.obj || (typeof owner.obj !== "object" && typeof owner.obj !== "function")) {
            stats.missing++;
            return;
        }
        if (seen.has(owner.obj)) return;
        if (level > 2 || (level && stats.services >= 16)) { stats.cutoff++; return; }
        // The caller supplies short source aliases, never player-facing labels.
        if (typeof owner.id !== "string" || !/^[A-Za-z$][A-Za-z0-9_$.]{0,63}$/.test(owner.id)) {
            owner = {id: "target" + result.length, obj: owner.obj, panel: !!owner.panel, steam: !!owner.steam};
        }
        seen.set(owner.obj, true);
        result.push(owner);
        levels.push(level);
        if (level) stats.services++;
        else if (owner.panel) stats.panels++;
    }

    function inspect(owner, level) {
        var target = owner.obj, shadow = Object.create(null), success = false;
        var control = owner.panel ? "FindChildTraverse" : owner.id === "$" ? "GetContextPanel" : "";
        function probe(name, service, inventory) {
            if (shadow[name]) return;
            var d;
            try { d = Object.getOwnPropertyDescriptor(target, name); }
            catch (_) { stats.errors++; shadow[name] = true; return; }
            success = true;
            if (!d) return;
            // A blocked, non-callable or accessor descriptor shadows any
            // same-name method farther up the prototype chain.
            shadow[name] = true;
            var value = Object.prototype.hasOwnProperty.call(d, "value") ? d.value : undefined;
            var callable = typeof value === "function";
            if (callable) stats.methods++;
            if (name === control) {
                if (callable) stats.controls++;
                return;
            }
            if (inventory && (!/^(Get|Read|Lookup|Find|List|Query|Resolve|Enumerate)[A-Za-z0-9_]{1,44}$/.test(name) ||
                !/input|key|bind|buttoncode|command|scancode/i.test(name))) {
                if (callable) stats.suppressed++;
                return;
            }
            var id = owner.id + "." + name;
            var getter = Object.prototype.hasOwnProperty.call(d, "get") && typeof d.get === "function";
            if (getter) stats.getters++;
            else if (service) {
                if (value && (typeof value === "object" || callable))
                    add({id: id, obj: value, panel: !!owner.panel}, level + 1);
                return;
            } else if (!callable) return;
            var list = inventory ? other : hints;
            if (list.length < 24) list.push(id + (getter ? "?" : ""));
            else stats.dropped++;
        }
        for (var depth = 0; target && target !== Object.prototype && target !== Function.prototype; depth++) {
            if (depth === 6) { stats.cutoff++; break; }
            if (control) probe(control, false);
            for (var i = 0; i < readers.length; i++) probe(readers[i], false);
            if (!owner.steam) {
                for (var j = 0; j < inputs.length; j++) probe(inputs[j], true);
            }
            // Never enumerate file, storage or config objects, even if a
            // control exposes one. Named probes above work without ownKeys.
            if (!level && owner.panel) {
                var names;
                try { names = Object.getOwnPropertyNames(target); }
                catch (_) { stats.errors++; names = []; }
                if (names.length > 256) stats.cutoff++;
                for (var n = 0; n < Math.min(names.length, 256); n++) probe(names[n], false, true);
            }
            try { target = Object.getPrototypeOf(target); }
            catch (_) { stats.errors++; break; }
        }
        if (success) stats.inspected++;
    }

    // Preserve service records, especially the restricted Steam storage flag.
    // Queue all explicitly selected controls before expanding nested services.
    for (var i = 0; i < owners.length; i++) add(owners[i], 0);
    var base = result.length;
    for (var j = 0; j < Math.min(16, panels.length); j++) {
        var panel = panels[j];
        add(panel && {id: panel.id, obj: panel.obj, panel: true}, 0);
    }
    if (panels.length > 16) stats.cutoff += panels.length - 16;
    for (var k = 0; k < result.length; k++) {
        if (k >= 32 && k < base) stats.cutoff++;
        else inspect(result[k], levels[k]);
    }
    // Noisy panels must not crowd out exact reader names on later targets.
    stats.dropped += Math.max(0, hints.length + other.length - 24);
    hints = hints.concat(other).slice(0, 24);
    return {owners: result, hints: hints, stats: stats};
}
