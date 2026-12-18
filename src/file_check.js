// Diagnostic package only. The dashboard never loads the Jump editor.
// Report capability and counts only. A visible pathname is not a binding.
(function () {
    "use strict";
    var root = $.GetContextPanel();
    var marker = "cfg/amk_j35_probe.vcfg";
    var missing = "cfg/amk_j35_absent.vcfg";
    var candidates = {
        slot: "cfg/user_keys_0_slot0.vcfg",
        user: "cfg/user_keys.vcfg",
        bare: "user_keys.vcfg"
    };

    function field(obj, key) {
        if (obj == null) return;
        var d = Object.getOwnPropertyDescriptor(obj, key);
        return d && d.value;
    }

    // Native API wrappers may expose methods on prototypes. Skip accessors.
    function method(obj, name) {
        try {
            for (var i = 0; obj && i < 3 && obj !== Object.prototype && obj !== Function.prototype; ++i) {
                var d = Object.getOwnPropertyDescriptor(obj, name);
                if (d) return typeof d.value === "function" ? d.value : null;
                obj = Object.getPrototypeOf(obj);
            }
        } catch (_) {}
    }

    function visibility() {
        var exists = method($, "BImageFileExists");
        if (!exists) return "unavailable";
        var paths = {
            icon: "s2r://panorama/images/icons/reset.vsvg",
            image: "file://{images}/icons/reset.svg",
            script: "file://{resources}/scripts/amk_files.vjs_c",
            marker: marker, missing: missing, defaults: "cfg/user_keys_default.vcfg",
            prior: "cfg/user_keys_0_slot0.vcfg_lastclouded",
            keys: "cfg/citadelkeys_personal.lst", hero: "cfg/citadel_hero_settings.lst"
        };
        return [paths, candidates].map(function (group) {
            return Object.keys(group).map(function (name) {
                var state;
                try {
                    var result = exists.call($, group[name]);
                    state = result === true ? "1" : result === false ? "0" : "?";
                } catch (_) { state = "error"; }
                return name + "=" + state;
            }).join(" ");
        }).join(" ");
    }

    function exact(command) {
        return typeof command === "string" && command.trim().toLowerCase() === "+in_mantle";
    }

    function config(data) {
        if (!data || typeof data !== "object" || Array.isArray(data)) return;
        return Object.getOwnPropertyDescriptor(data, "config") ? field(data, "config") : data;
    }

    function summarize(data) {
        if (data == null) return "missing";
        var bindings = field(config(data), "bindings");
        if (!bindings || typeof bindings !== "object" || Array.isArray(bindings)) return "shape";
        var names = Object.keys(bindings), hits = 0;
        if (names.length > 1024) return "oversize";
        for (var i = 0; i < names.length; ++i) {
            var command = field(bindings, names[i]);
            if (typeof command !== "string") return "shape";
            if (exact(command)) hits++;
        }
        return "entries-" + names.length + "/mantle-" + hits;
    }

    function probeFile(read) {
        // Both outcomes must calibrate before looking at a player's data.
        try {
            if (field(config(read(marker)), "amk_control") !== "j35") return "marker-miss";
        } catch (_) { return "marker-error"; }
        try {
            var absent = read(missing);
            if (absent != null && absent !== false &&
                (typeof absent !== "object" || Array.isArray(absent) || Object.keys(absent).length)) {
                return "marker-ok/missing-ambiguous";
            }
        } catch (_) { return "marker-ok/missing-error"; }
        return "calibrated " + Object.keys(candidates).map(function (id) {
            try { return id + "=" + summarize(read(candidates[id])); }
            catch (_) { return id + "=error"; }
        }).join(" ");
    }

    function probeKeys(read) {
        var keys = "abcdefghijklmnopqrstuvwxyz1234567890".split("").concat(
            ["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
        var hits = 0, strings = 0, errors = 0, invalid = 0;
        for (var i = 0; i < keys.length; ++i) {
            var command;
            try { command = read(keys[i]); }
            catch (_) { errors++; continue; }
            if (command == null) continue;
            if (typeof command !== "string") { invalid++; continue; }
            if (command) strings++;
            if (exact(command)) hits++;
        }
        return "nonempty-" + strings + "/mantle-" + hits + "/errors-" + errors + "/invalid-" + invalid;
    }

    function sample(scope) {
        function log(message) { $.Msg("[Jump] J35 " + scope + " " + message); }
        var calls = [], hints = [];
        function inspect(label, owner, namesOnly) {
            if (!owner) return;
            // Inventory other possible readers by name only. No assumed signatures.
            ["GetBindingForButtonCode", "GetButtonCodeForBind", "Key_BindingForKey",
                "Key_LookupBinding", "ReadSteamRemoteStorageFile", "GetKeyBindings",
                "GetUserConfig", "ReadFile", "LoadFileIntoBufferAsync"].forEach(function (name) {
                if (method(owner, name)) hints.push(label + "." + name);
            });
            ["LoadKeyValuesFile", "LoadKeyValues", "GetCommandForKey", "GetBindingForKey"].forEach(function (name) {
                var fn = method(owner, name);
                if (!fn || calls.indexOf(fn) >= 0) return;
                if (namesOnly) { hints.push(label + "." + name); return; }
                calls.push(fn);
                var probe = name.indexOf("Load") === 0 ? probeFile : probeKeys;
                log(label + "." + name + " " + probe(function (arg) { return fn.call(owner, arg); }));
            });
        }

        if (!root || !root.IsValid()) return;
        log("exists " + visibility());
        inspect("$", $);
        if (typeof globalThis !== "undefined") {
            inspect("global", globalThis);
            ["panorama", "Game", "GameUI", "GameInterfaceAPI", "Input", "InputAPI",
                "Engine", "FileSystem", "SteamRemoteStorage"].forEach(function (name) {
                try { inspect(name, field(globalThis, name)); }
                catch (_) { log(name + " unavailable"); }
            });
        }
        inspect("panel", root, true);
        try { inspect("dashboard", root.FindChildTraverse("Dashboard"), true); } catch (_) {}
        log("globals=" + (typeof globalThis !== "undefined" ? "yes" : "no") +
            " readers=" + calls.length + " hints=" + (hints.join(",") || "-"));
    }

    function run(scope) {
        try { sample(scope); }
        catch (_) { $.Msg("[Jump] J35 " + scope + " unavailable"); }
    }

    // Settings may already exist, hidden, at startup. Check the same visibility
    // classes as J29. Stop at the first open or after five minutes of waiting.
    function waitForSettings(remaining) {
        try {
            if (!root.IsValid()) return;
            if (root.BHasClass("SettingsPopupVisible") && !root.BHasClass("Hidden")) {
                run("settings");
                return;
            }
            if (remaining === 300) run("settings-hidden");
            if (remaining > 0) $.Schedule(1, function () { waitForSettings(remaining - 1); });
        } catch (_) { run("settings-unknown"); }
    }

    $.Schedule(0.25, function () {
        var scope = "unknown";
        try {
            if (!root || !root.IsValid()) return;
            if (root.id === "Dashboard" || root.FindChildTraverse("Dashboard")) scope = "dashboard";
            else if (root.paneltype === "PopupSettings" || root.FindChildTraverse("MantleBinder")) {
                waitForSettings(300);
                return;
            }
        } catch (_) {}
        run(scope);
        if (scope === "dashboard") {
            $.Schedule(6, function () { run("dashboard-late"); });
        }
    });
})();
