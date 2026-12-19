// J45 method inventory only. The saved-key reader runs independently.
// Visit one representative of each HUD type. Do not inspect player data,
// evaluate accessors or call any discovered method.
function scanJumpSurfaces(hud, root, owners, active, log, done) {
    var limit = 8192, lines = 32, queue = [], queued = new Map(), types = new Map();
    var methods = Object.create(null), ranks = Object.create(null);
    var next = 0, service = 0, pending, edges = 0, capped = false, inspections = 0;
    var skipped = 0, errors = 0, generic = 0, duplicates = 0, truncated = 0;
    // Some service wrappers support individual descriptors but omit their
    // names from enumeration. Resolve only descriptors on these wrappers.
    var fixed = ["FileRead", "ReadSteamRemoteStorageFile", "ReadFile", "LoadFileIntoBufferAsync",
        "FileExists", "GetFileSize", "LoadFromFile", "LoadLocalFileSynchronous", "FileToString",
        "GetUserConfig", "GetUserSettings", "GetProfileStorage", "LoadKeyValues", "LoadKeyValuesFile", "LoadKeyValues3File",
        "GetKeybindForCommand", "GetKeybindCommand",
        "Key_LookupBindingEx", "Key_BindingForKey", "GetBindingForKey", "GetCommandForKey",
        "GetBindingForButtonCode", "GetBindingForButton", "GetKeyBindings"];

    function priority(name) {
        if (/bind|boundkey|scancode|buttoncode|keycode|keyvalue|vcfg|userconfig|usersettings|profilestorage|remotestorage/i.test(name)) return 0;
        if (/storage|cloud|profile|command|(?:read|load|get)file|file(?:read|exists|tostring)/i.test(name)) return 1;
        return /file|keyname|inputservice/i.test(name) ? 2 : -1;
    }
    function inspect(id, obj, api) {
        inspections++;
        var seen = Object.create(null);
        for (var depth = 0; obj && obj !== Object.prototype && obj !== Function.prototype; depth++) {
            if (depth === 6) { truncated++; break; }
            var names;
            try { names = Object.getOwnPropertyNames(obj); }
            catch (_) { errors++; names = []; }
            if (names.length > 2048) { names.length = 2048; truncated++; }
            if (api) names = names.concat(fixed);
            for (var i = 0; i < names.length; i++) {
                var name = names[i];
                if (seen[name] || !/^[A-Za-z][A-Za-z0-9_]{2,55}$/.test(name) ||
                    /^(set|write|upload|save|add|clear|delete|remove|register|unregister|dispatch|unbind|execute)/i.test(name)) continue;
                var rank = priority(name);
                if (rank < 0) continue;
                var d;
                try { d = Object.getOwnPropertyDescriptor(obj, name); }
                catch (_) { errors++; seen[name] = true; continue; }
                if (!d) continue;
                seen[name] = true;
                var getter = typeof d.get === "function";
                if (!getter && typeof d.value !== "function") continue;
                if (/^(FindChildInLayoutFile|FindPanelInThisOrParentLayoutFile|BImageFileExists)$/.test(name)) {
                    generic++;
                    continue;
                }
                // Keep a callable signature in preference to an accessor
                // with the same name. A trailing ? marks an unread getter.
                if (methods[name]) {
                    duplicates++;
                    if (getter || !/\?$/.test(methods[name])) continue;
                }
                methods[name] = id + "." + name + (getter ? "?" : "");
                ranks[name] = rank;
            }
            obj = Object.getPrototypeOf(obj);
        }
    }

    function enqueue(panel) {
        if (panel && !queued.has(panel)) {
            queued.set(panel, true);
            queue.push(panel);
        }
    }
    function visit(panel) {
        if (!panel.IsValid()) { skipped++; return; }
        var type = panel.paneltype;
        if (typeof type === "string" && /Settings|Console|Popup|Chat|HTML|TextEntry/i.test(type)) { skipped++; return; }
        // A native wrapper that blocks reflection may still allow child traversal.
        try {
            if (panel === root || panel === hud) inspect(panel === root ? "hideout" : "hud", panel, false);
            else if (typeof type === "string" && /^[A-Za-z][A-Za-z0-9_]{0,55}$/.test(type) && !types.has(type)) {
                types.set(type, true);
                inspect(type, panel, false);
            }
        } catch (_) { errors++; }
        if (capped) return;
        var list = null;
        try { list = panel.Children(); } catch (_) {}
        if (!Array.isArray(list)) list = null;
        var count = list ? list.length : panel.GetChildCount();
        if (!Number.isInteger(count) || count < 0) { errors++; return; }
        if (count) pending = {panel: panel, list: list, count: count, index: 0};
    }
    function edge() {
        var i = pending.index++;
        enqueue(pending.list ? pending.list[i] : pending.panel.GetChild(i));
        // Bound repeated child references as well as distinct panels.
        if (++edges >= limit * 2 || queue.length >= limit) capped = true;
        if (capped || pending.index === pending.count) pending = null;
    }

    function finish(status) {
        var names = Object.keys(methods);
        names.sort(function (a, b) { return ranks[a] - ranks[b]; });
        log("scan=" + status + " services=" + service + " panels=" + next + " types=" + types.size +
            " skipped=" + skipped + " errors=" + errors + " capped=" + capped + " truncated=" + truncated);
        log("hints=" + names.length + " generic=" + generic + " duplicates=" + duplicates +
            " dropped=" + Math.max(0, names.length - lines));
        names = names.slice(0, lines);
        for (var i = 0; i < names.length; i += 4) {
            log("methods=" + names.slice(i, i + 4).map(function (name) { return methods[name]; }).join(","));
        }
        done();
    }
    function batch() {
        var running = false;
        try { running = active(); } catch (_) { errors++; }
        if (!running) return finish("cancelled");
        // Limit both wide child lists and bursts of new types. Prototype
        // inspection usually costs more than walking one child link.
        inspections = 0;
        for (var i = 0; i < 128 && inspections < 16; i++) {
            if (service >= owners.length && !pending && next >= queue.length) return finish(capped ? "limit" : "done");
            try {
                if (service < owners.length) {
                    var owner = owners[service++];
                    inspect(owner.id, owner.obj, true);
                } else if (pending) edge();
                else visit(queue[next++]);
            } catch (_) { errors++; pending = null; }
        }
        $.Schedule(0.01, batch);
    }
    enqueue(root);
    enqueue(hud);
    batch();
}
