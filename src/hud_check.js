// Hideout only. Keep the pre-input lookup separate from live display evidence.
// No editor state, input registrations, command execution or binding changes.
(function () {
    "use strict";
    var root = $.GetContextPanel(), hud, ancestors = [], box;
    var letters = "abcdefghijklmnopqrstuvwxyz1234567890";
    var keys = letters.split("").concat(["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
    var names = Object.create(null);
    keys.forEach(function (key, i) {
        names[key] = key;
        if (i < letters.length) names["scancode" + (i + 4)] = key;
    });
    names.scancode42 = "backspace";
    names.scancode44 = names.spacebar = "space";

    function log(line) { $.Msg("[Jump] J41 " + line); }
    function valid(panel) { return panel && panel.IsValid(); }
    function child(panel, id) { return valid(panel) && panel.FindChildTraverse(id); }
    function normalize(text) {
        return typeof text === "string" && names[text.trim().toLowerCase()] || "";
    }

    // Native wrappers can expose methods on prototypes. Never evaluate an
    // accessor while searching for a reader, including on the global object.
    function data(obj, name) {
        try {
            for (var i = 0; obj && i < 4 && obj !== Object.prototype && obj !== Function.prototype; i++) {
                var descriptor = Object.getOwnPropertyDescriptor(obj, name);
                if (descriptor) return descriptor.value;
                obj = Object.getPrototypeOf(obj);
            }
        } catch (_) {}
    }

    // Discard unrelated commands immediately. Do not merge different sources
    // or accept conflicting aliases such as i and scancode12.
    function inspect(read, inputs, explicitEntries) {
        var status = Object.create(null), populated = 0, errors = 0;
        for (var i = 0; i < inputs.length; i++) {
            var name = inputs[i], key = normalize(name);
            if (!key) continue;
            try {
                var value = read(name);
                if (!explicitEntries && (value == null || value === "")) continue;
                if (typeof value !== "string") { errors++; continue; }
                var match = value.trim().toLowerCase() === "+in_mantle";
                if (key in status && match !== status[key]) return "ambiguous";
                status[key] = match;
                populated++;
            } catch (_) { errors++; }
        }
        var hits = keys.filter(function (key) { return status[key]; });
        if (errors) return "partial-" + hits.length + "-errors-" + errors;
        if (hits.length > 4) return "too-many";
        return hits.length ? "exact-" + hits.join(",") : populated ? "no-match" : "empty";
    }

    function tableResult(table) {
        try {
            if (!table || typeof table !== "object" || Array.isArray(table)) return "missing";
            var inputs = Object.keys(table);
            if (inputs.length > 1024) return "too-large";
            return inspect(function (name) {
                var d = Object.getOwnPropertyDescriptor(table, name);
                if (!d || !("value" in d)) throw new Error();
                return d.value;
            }, inputs, true);
        } catch (_) { return "error"; }
    }

    // A loader in the gameplay script context may resolve a different search
    // path. Require both the pinned Citadel defaults and a missing-file control.
    function files(obj, method) {
        function load(path) { return data(obj, method).call(obj, path); }
        function bindings(kv) { return data(data(kv, "config") || kv, "bindings"); }
        try {
            var defaults = bindings(load("cfg/user_keys_default.vcfg"));
            if (data(defaults, "p") !== "pause" || data(defaults, "UPARROW") !== "+turnup") return "wrong-defaults";
            var missing = load("cfg/amk_j41_absent.vcfg");
            if (missing != null && missing !== false &&
                (typeof missing !== "object" || Array.isArray(missing) || Object.keys(missing).length)) return "fallback";
        } catch (_) { return "uncalibrated"; }
        return ["cfg/user_keys.vcfg", "cfg/user_keys_0_slot0.vcfg"].map(function (path) {
            try { return tableResult(bindings(load(path))); }
            catch (_) { return "error"; }
        }).join("/");
    }

    function cold(full, tutorial) {
        var sources = [], hints = [], seen = [];
        function owner(id, obj) {
            if (!obj || seen.indexOf(obj) >= 0) return;
            seen.push(obj);
            if (id === "$" || id === "global" || id === "panorama" || id === "FileSystem") {
                ["LoadKeyValuesFile", "LoadKeyValues"].forEach(function (method) {
                    if (typeof data(obj, method) !== "function") return;
                    sources.push({id: id + "." + method, sample: function () { return files(obj, method); }});
                });
            }
            // Only the same two key-name signatures tested on the dashboard.
            ["GetCommandForKey", "GetBindingForKey"].forEach(function (method) {
                if (typeof data(obj, method) !== "function") return;
                sources.push({id: id + "." + method, sample: function () {
                    var fn = data(obj, method);
                    return inspect(function (name) { return fn.call(obj, name); }, Object.keys(names));
                }});
            });
            ["bindings", "config.bindings"].forEach(function (path) {
                function table() { return data(path === "bindings" ? obj : data(obj, "config"), "bindings"); }
                var current = table();
                if (!current || typeof current !== "object" || Array.isArray(current)) return;
                sources.push({id: id + "." + path, sample: function () { return tableResult(table()); }});
            });
            // Report unfamiliar reader names for follow-up, never guess their arguments.
            try {
                var proto = obj;
                for (var i = 0; proto && i < 4 && proto !== Object.prototype && proto !== Function.prototype; i++) {
                    Object.getOwnPropertyNames(proto).forEach(function (name) {
                        if (hints.length >= 12 || !/^(Get|Find|Lookup|Read|Load|Is)[A-Za-z0-9_]{1,54}$/.test(name) ||
                            !/key|bind|button|command|scancode/i.test(name) || /Focus|Child|InputEnabled/.test(name)) return;
                        var d = Object.getOwnPropertyDescriptor(proto, name);
                        if (d && (d.get || typeof d.value === "function")) hints.push(id + "." + name);
                    });
                    proto = Object.getPrototypeOf(proto);
                }
            } catch (_) {}
        }
        owner("$", $);
        if (typeof globalThis !== "undefined") {
            owner("global", globalThis);
            ["panorama", "Game", "GameUI", "GameInterfaceAPI", "Input", "InputAPI", "InputSystem",
                "GameUIFuncs", "Players", "Engine", "Citadel", "Hud", "FileSystem"].forEach(function (name) {
                owner(name, data(globalThis, name));
            });
        }
        owner("hud", hud);
        owner("hideout", root);
        owner("camera", child(root, "ResetCameraBinding"));
        owner("prompt", full);
        owner("keyboard", child(full, "KeyboardBindingComponent"));
        owner("glyph", child(full, "MainBind"));
        owner("tutorial", tutorial);
        log("cold context=" + (typeof data($, "GetContextPanel") === "function" ? "ok" : "opaque") +
            " scopes=" + seen.length + " readers=" + sources.length + " hints=" + (hints.join(",") || "-"));
        sources.forEach(function (source) { source.first = source.sample(); });
        return function () {
            sources.forEach(function (source) {
                var next = source.sample();
                log("cold " + source.id + "=" + (source.first === next ? next : "changed"));
            });
        };
    }

    function keycap(glyph) {
        if (!valid(glyph) || glyph.BHasClass("HasModifierKey")) return "-";
        var main = child(glyph, "MainGlyph"), letter = child(main, "KeyboardLetter");
        if (!letter || child(main, "KeyboardButtonImage") || child(main, "MouseButtonImage")) return "-";
        for (var p = letter, i = 0; valid(p) && i < 6; i++, p = p.GetParent()) {
            if (!p.visible || p.BHasClass("Hide") || p.BHasClass("Hidden")) return "-";
            if (p === glyph) return normalize(letter.text) || "-";
        }
        return "-";
    }

    function prompt(panel) {
        var keyboard = child(panel, "KeyboardBindingComponent");
        var main = child(keyboard, "MainBind"), second = child(keyboard, "SecondaryBind");
        return {labels: keycap(main) + "/" + keycap(second),
            mask: (active(main) ? 1 : 0) + (active(second) ? 2 : 0)};
    }

    function active(panel) {
        return valid(panel) && (panel.BHasClass("IsPressed") ||
            panel.BHasClass("DownActivated") || panel.BHasClass("HoldActivated"));
    }

    function actions(panel) {
        if (!valid(panel)) return "-";
        return ["HasDownAction", "HasHoldAction", "HasUpAction"].map(function (name) {
            return panel.BHasClass(name) ? "1" : "0";
        }).join("");
    }

    function inHideout() {
        return valid(root) && valid(hud) && ancestors.some(function (p) {
            return valid(p) && (p.BHasClass("InHideout") || p.BHasClass("connectedToHideout"));
        });
    }

    var pauseClasses = ["ShowEscapeMenu", "gShopOpen", "HideoutViewing", "InHideoutEditMode", "inHideoutIntro", "InIntro"];
    function paused() {
        for (var i = 0; i < ancestors.length; i++) {
            var p = ancestors[i];
            if (!valid(p)) continue;
            for (var j = 0; j < pauseClasses.length; j++) {
                if (p.BHasClass(pauseClasses[j])) return pauseClasses[j];
            }
        }
        return "";
    }

    function finish(reason) {
        if (valid(box)) box.DeleteAsync(0);
        log("stop=" + reason);
    }

    function tutorialBinding() {
        var task = child(child(hud, "hud_sandbox_tutorial"), "SpaceTask");
        var component = child(task, "KeyboardBindingComponent");
        for (var i = 0; valid(component) && i < 5 && component !== task; i++) {
            if (component.paneltype === "CitadelBinding" || component.BHasClass("Binding")) return component;
            component = component.GetParent();
        }
    }

    function makePrompt() {
        // Keep display-only probes out of layout and hit testing before adding children.
        box = $.CreatePanel("Panel", root, "AMK41", { hittest: "false", hittestchildren: "false", acceptsfocus: "false" });
        box.hittest = box.hittestchildren = false;
        if (box.GetParent() !== root || box.hittest || box.hittestchildren) return;
        box.style.opacity = "0";
        box.style.ignoreParentFlow = "true";
        box.style.width = box.style.height = "1px";
        return $.CreatePanel("CitadelBinding", box, "AMK41Mantle", {
            action: "Mantle", glyphstyle: "light", solid: "false", show_single_bind: "false"
        });
    }

    function start() {
        var full, tutorial = tutorialBinding();
        try { full = makePrompt(); } catch (_) {}
        // The static lookup can still run if the display factory is unavailable.
        var repeat = cold(full, tutorial);
        if (!valid(full)) {
            if (valid(box)) box.DeleteAsync(0);
            return $.Schedule(0.75, function () {
                if (inHideout()) repeat();
                log("stop=no-prompt");
            });
        }
        // These four literal glyphs are controls only. Their labels say nothing
        // about assignments. Test whether a glyph gets its own activation state.
        var controls = ["space", "j", "i", "l"].map(function (name) {
            var panel;
            try { panel = $.CreatePanel("CitadelKeyboardGlyph", box, "AMK41_" + name, { buttoncode: name }); }
            catch (_) {}
            return {name: name, panel: panel};
        });
        var previous, samples = 0, emitted = 0, idle = 0, deadline = Date.now() + 360000;
        var pulses = 0, firstPulses = 0, changed = [], overlap = [], multiple = 0;
        var literalEdges = 0, capEdges = [0, 0, 0, 0], releases = 0, frames = 0;

        function state() {
            var live = controls.filter(function (c) {
                return active(c.panel) && keycap(c.panel) === c.name;
            }).map(function (c) { return c.name; });
            var pair = prompt(full);
            return {full: pair.labels, first: prompt(tutorial).labels, mask: pair.mask,
                action: !!active(full), tutorial: !!active(tutorial), live: live,
                up: full.BHasClass("UpActivated")};
        }

        function report() {
            log("live action=" + pulses + " first=" + firstPulses + " releases=" + releases +
                " caps=" + capEdges.slice(1).join("/") +
                " promptChanges=" + (changed.join(",") || "-") + " literalEdges=" + literalEdges +
                " overlap=" + (overlap.join(",") || "-") + " multiple=" + multiple);
            emitted++;
        }

        function tick() {
            try {
                if (!inHideout() || !valid(box) || !valid(full)) return finish("left");
                if (++samples > 9000 || Date.now() >= deadline || emitted >= 10) return finish("limit");
                if (paused()) {
                    previous = null;
                    return $.Schedule(0.2, tick);
                }
                if (!valid(tutorial) && (repeat || frames % 125 === 0)) {
                    tutorial = tutorialBinding();
                    if (tutorial) previous = null;
                }
                var now = state();
                frames++;
                if (repeat) {
                    repeat();
                    repeat = null;
                    var ready = controls.filter(function (c) { return keycap(c.panel) === c.name; });
                    log("ready full=" + now.full + " first=" + now.first + " actions=" +
                        actions(full) + "/" + actions(tutorial) + " literals=" + ready.length + "/4");
                }
                // Require a fresh edge. A held key on entry or return from a menu is inconclusive.
                if (previous) {
                    var edge = now.action && !previous.action, firstEdge = now.tutorial && !previous.tutorial;
                    if (edge) pulses++;
                    if (firstEdge) firstPulses++;
                    var newLabel = now.full !== previous.full || now.first !== previous.first;
                    var literalEdge = now.live.length && !previous.live.length;
                    var capEdge = now.mask && !previous.mask;
                    var release = now.up && !previous.up;
                    if (release) releases++;
                    if (literalEdge) literalEdges++;
                    if (capEdge) capEdges[now.mask]++;
                    if (edge || firstEdge || release || newLabel || literalEdge || capEdge) idle = 10;
                    if (newLabel) {
                        var label = now.full + "|" + now.first;
                        if (changed.length < 6 && changed.indexOf(label) < 0) changed.push(label);
                    }
                    if ((edge || firstEdge) && now.live.length > 1) multiple++;
                    if ((edge || firstEdge) && now.live.length === 1 && previous.live.length === 0 &&
                        overlap.indexOf(now.live[0]) < 0) overlap.push(now.live[0]);
                }
                previous = now;
                if (idle && --idle === 0) report();
                if (frames === 250) log("sampling=250 full=" + now.full + " first=" + now.first + " reports=" + emitted);
                $.Schedule(1 / 25, tick);
            } catch (_) { finish("read-error"); }
        }
        $.Schedule(0.75, tick);
    }

    function wait() {
        try {
            if (!valid(root)) return;
            ancestors = [];
            hud = null;
            for (var p = root; valid(p) && ancestors.length < 12; p = p.GetParent()) {
                ancestors.push(p);
                if (p.id === "Hud" || p.paneltype === "CitadelHud") hud = p;
            }
            var reason = !hud ? "no-hud" : !inHideout() ? "outside-hideout" : paused();
            if (!reason) return start();
            // Explain a missing ready line during the same short playtest.
            if (attempts >= 8 && reason !== lastWait && waits < 4) {
                log("waiting=" + reason);
                lastWait = reason;
                waits++;
            }
            if (attempts++ >= 600) return finish("no-hideout");
            $.Schedule(0.5, wait);
        } catch (_) { finish("setup-error"); }
    }
    var attempts = 0, waits = 0, lastWait = "";
    log("loaded");
    $.Schedule(0.5, wait);
})();
