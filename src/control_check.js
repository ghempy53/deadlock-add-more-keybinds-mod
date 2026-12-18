// J39 inspects the existing J38 binders and J37 display controls without editing either.
(function () {
    "use strict";
    var settings = $.GetContextPanel();
    var mouse = ["MouseButton3", "MouseButton4", "MouseButton5", "MouseWheelUp", "MouseWheelDown"];
    var mouseKeys = ["mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"];
    var inputs = "abcdefghijklmnopqrstuvwxyz0123456789".split("").concat(["space", "backspace"], mouseKeys);
    var outside, reference, command, alternate, original, stage = "no-window";
    var location = "unknown", windowCount = 0;

    function log(text) { $.Msg("[Jump] J39 " + text); }
    function find(parent, id) {
        try { return parent && parent.FindChildTraverse(id); }
        catch (_) { return null; }
    }
    function control(box, id) {
        // All probes have unique IDs, so a missing container never blocks a
        // lookup from the same Settings layout as the working Mantle prompts.
        var name = "AMK37_" + id;
        return find(box, name) || find(settings, name);
    }
    function key(text) {
        if (typeof text !== "string") return "?";
        var word = text.trim().toLowerCase();
        if (word === "spacebar") return "space";
        if (/^(?:[a-z0-9]|space|backspace|mouse[345]|mwheelup|mwheeldown)$/.test(word)) return word;
        return "?";
    }

    // Only inspect physical key glyphs. A general HUD label can contain an
    // unrelated single letter, including the info icon in hud_hints.xml.
    function hidden(node) {
        return !node.visible || node.BHasClass("Hide") || node.BHasClass("Hidden");
    }
    function activeChild(node, parent) {
        for (var n = 0; node && n < 20; n++) {
            if (node === parent) return true;
            if (hidden(node)) return false;
            node = node.GetParent();
        }
        return false;
    }
    function glyph(node) {
        try { return readGlyph(node); }
        catch (_) { return "?"; }
    }
    function readGlyph(node) {
        if (!node || hidden(node)) return "-";
        if (node.BHasClass("HasModifierKey")) return "?";
        var main = find(node, "MainGlyph");
        if (!main) return "?";
        var letter = find(main, "KeyboardLetter"), image = find(main, "MouseButtonImage");
        if (letter && !image) return activeChild(letter, node) ? key(letter.text) : "-";
        if (image && !letter && activeChild(image, node)) {
            for (var i = 0; i < mouse.length; ++i) if (image.BHasClass(mouse[i])) return mouseKeys[i];
            return "?";
        }
        var icon = find(main, "KeyboardButtonImage");
        return icon && !icon.BHasClass("UnboundKeyboardGlyph") ? "?" : "-";
    }

    function rendered(node) {
        if (!node) return "missing";
        try {
            var parts = node.FindChildrenWithClassTraverse("KeyboardGlyph");
            if (parts.length > 8) return "overflow";
            var keys = parts.map(function (p) {
                return activeChild(p, node) ? glyph(p) : "-";
            }).filter(function (v) { return v !== "-"; });
            return keys.length ? keys.join(",") : "-";
        } catch (_) { return "error"; }
    }

    function binderPair(row) {
        if (!row) return "missing";
        return [glyph(find(row, "keyboardMainGlyph")), glyph(find(row, "keyboardSecondaryGlyph"))].join(",");
    }
    function pair() { return binderPair(find(settings, "MantleBinder")); }

    // Walk up from Settings. Both hud.xml and dashboard.xml own a PopupManager.
    // Hud is itself a WindowRoot inside the WindowRoot from base_hud.xml.
    // A matching panel in a different branch cannot authorize a host.
    function binderWindow() {
        var child = settings, owner = null;
        location = "unknown";
        windowCount = 0;
        for (var i = 0; child && i < 32; ++i) {
            var parent = child.GetParent();
            if (!parent) break;
            if (parent.id === "PopupManager") {
                // Discard any nested match found inside the popup stack.
                owner = null;
                location = "unknown";
            } else if (parent.BHasClass("WindowRoot")) {
                windowCount++;
                if (child.id === "Dashboard" || child.id === "Hud") {
                    owner = parent;
                    location = child.id === "Hud" ? "hud-base" : "dashboard";
                } else if (child.id === "PopupManager" && (parent.id === "Hud" ||
                        (find(parent, "hud_sandbox_tutorial") && find(parent, "hintsPanel") &&
                        !find(child, "hud_sandbox_tutorial") && !find(child, "hintsPanel")))) {
                    // Some contexts expose only the inner HUD window. J37
                    // reached both HUD markers even without the dashboard.
                    owner = parent;
                    location = parent.id === "Hud" ? "hud" : "hud-markers";
                }
            }
            child = parent;
        }
        return owner;
    }

    // Settings walks hidden binders too. Keep these disabled outside both
    // Settings and PopupManager, even during delayed native initialization.
    function createBinder(id, binding) {
        var node = $.CreatePanel("CitadelSettingsKeyBinder", outside, "AMK38" + id, {
            bind: binding, enabled: "false", hittest: "false", hittestchildren: "false", acceptsfocus: "false"
        });
        if (!node || node.GetParent() !== outside) throw Error("binder unavailable");
        node.enabled = node.hittest = node.hittestchildren = false;
        return node;
    }
    function prepareBinder() {
        original = pair();
        var names = original.split(",");
        if (names.length !== 2 || names[0] === names[1] || names.some(function (v) { return key(v) === "?"; })) {
            stage = "no-pair";
            return;
        }
        try {
            var root = binderWindow();
            if (!root) { stage = windowCount ? "no-owner" : "no-window"; return; }
            stage = "no-factory";
            outside = $.CreatePanel("Panel", root, "AMK38Isolated");
            outside.enabled = outside.hittest = outside.hittestchildren = false;
            // Allow layout just like the working AMKMantleMulti prompt.
            outside.style.opacity = "0";
            outside.style.ignoreParentFlow = "true";
            outside.style.width = outside.style.height = "1px";
            if (outside.GetParent() !== root || outside.enabled || outside.hittest || outside.hittestchildren) return;
            stage = "reference-error";
            reference = createBinder("Reference", "Mantle");
            stage = "reference";
        } catch (_) { if (stage !== "reference-error" && stage !== "no-factory") stage = "unavailable"; }
    }
    function compareBinders(retry) {
        try {
            if (stage !== "reference") return;
            if (!outside.IsValid() || outside.GetParent() !== binderWindow()) { stage = "moved"; return; }
            if (pair() !== original) { stage = "uncalibrated"; return; }
            if (binderPair(reference) !== original) {
                if (retry) return true;
                stage = "uncalibrated";
                return;
            }
            // These two distinct command names occur in the pinned client.
            // They are passed as bind properties only, never executed.
            try { command = createBinder("Command", "+in_mantle"); } catch (_) { command = null; }
            try { alternate = createBinder("Alternate", "+jump"); } catch (_) { alternate = null; }
            stage = command && alternate ? "checked" : command || alternate ? "partial" : "unsupported";
        } catch (_) { stage = "unsupported"; }
    }
    function binderReport() {
        try {
            if (!reference) return stage;
            var current = binderPair(reference);
            if (stage === "checked" || stage === "partial") {
                if (!outside.IsValid() || outside.GetParent() !== binderWindow()) return "moved";
                if (pair() !== original || current !== original) return "changed";
            }
            return stage + "/" + current + "/" + binderPair(command) + "/" + binderPair(alternate);
        } catch (_) { return "unavailable"; }
    }

    function binderShape(node) {
        if (!node) return "-";
        return Number(!!find(node, "keyboardMainGlyph")) + Number(!!find(node, "keyboardSecondaryGlyph"));
    }

    // Keep raw observations separate from readGlyph and the calibration gate.
    // Stop at the owner. The diagnostic host itself is transparent by design.
    function visibility(leaf, field, main, owner) {
        try {
            var state = "active", sawMain = false, sawField = false;
            for (var node = leaf, i = 0; node && i < 20; node = node.GetParent(), ++i) {
                if (node.id === "ModifierGlyph") return "unverified";
                if (node === main) sawMain = true;
                if (node === field && sawMain) sawField = true;
                if (state === "active" && hidden(node)) {
                    if (node === owner) state = "hidden-owner";
                    else if (node === field) state = "hidden-field";
                    else if (node === main) state = "hidden-main";
                    else state = node === leaf ? "hidden-leaf" : "hidden-parent";
                }
                if (node === owner) return sawField ? state : "unverified";
            }
        } catch (_) { return "unknown-visibility"; }
        return "unverified";
    }
    function buttonCode(field, redact) {
        if (!field) return "missing";
        try {
            var value = field.GetAttributeString("buttoncode", "");
            if (!value) return "-";
            return redact ? "present" : key(value);
        } catch (_) { return "error"; }
    }
    function leafValue(node, redact) {
        if (node.id === "KeyboardLetter") {
            if (typeof node.text !== "string") return "unreadable-label";
            if (!node.text.trim()) return "blank-label";
            var name = key(node.text);
            return redact || name === "?" ? "other-label" : "key-" + name;
        }
        if (node.id === "KeyboardButtonImage")
            return node.BHasClass("UnboundKeyboardGlyph") ? "unbound-icon" : "other-icon";
        if (node.id === "MouseButtonImage") {
            if (!redact) {
                for (var i = 0; i < mouse.length; i++) if (node.BHasClass(mouse[i])) return "key-" + mouseKeys[i];
            }
            return "mouse-icon";
        }
        return "";
    }

    function glyphChildren(node) {
        var children;
        try { children = node.Children(); } catch (_) {}
        if (Array.isArray(children)) return children;
        try {
            var size = node.GetChildCount();
            if (!Number.isInteger(size) || size < 0 || size > 24) return null;
            var indexed = [];
            for (var i = 0; i < size; ++i) {
                var next = node.GetChild(i);
                if (!next) return null;
                indexed.push(next);
            }
            return indexed;
        } catch (_) { return null; }
    }

    // Inspect only MainGlyph. Its sibling ModifierGlyph can also contain
    // KeyboardLetter. Never interpret a modifier, arbitrary label or stale
    // second snippet as an authoritative assignment.
    function payload(main, field, owner, redact) {
        var stack = [main], parts = [], seen = [], count = 0, complete = true;
        function record(node) {
            var value = leafValue(node, redact);
            if (!value) return false;
            seen.push(node);
            var state = visibility(node, field, main, owner);
            parts.push(state === "unverified" ? state : value + "@" + state);
            return true;
        }
        while (stack.length) {
            if (++count > 24 || parts.length > 4) return "overflow";
            var node = stack.pop();
            if (record(node) || node.id === "ModifierGlyph") continue;
            var children = glyphChildren(node);
            if (!children) { complete = false; continue; }
            if (children.length > 24) return "overflow";
            for (var i = children.length - 1; i >= 0; --i) stack.push(children[i]);
        }
        // The named lookup can still find a hidden leaf when Children()
        // returns an empty list. Keep both readings if they disagree.
        ["KeyboardLetter", "KeyboardButtonImage", "MouseButtonImage"].forEach(function (id) {
            try {
                var leaf = main.FindChildTraverse(id);
                if (leaf && seen.indexOf(leaf) < 0) {
                    complete = false;
                    record(leaf);
                }
            } catch (_) { complete = false; }
        });
        if (parts.length > 4) return "overflow";
        if (parts.length) {
            return (complete ? "" : "lookup-") + (parts.length > 1 ? "mixed-" : "") + parts.join("+");
        }
        if (!complete) return "unknown-children";
        return (count === 1 ? "empty-main" : "other-content") + "@" + visibility(main, field, main, owner);
    }
    function inspectField(owner, id, redact) {
        if (!owner) return "missing-owner";
        try {
            var field = owner.FindChildTraverse(id);
            if (!field) return "missing-field";
            var main = field.FindChildTraverse("MainGlyph");
            var value = main ? payload(main, field, owner, redact) : "missing-main";
            if (field.BHasClass("HasModifierKey")) value += "+modifier";
            return value + "/code=" + buttonCode(field, redact);
        } catch (_) { return "read-error"; }
    }
    function inspectBinder(row) {
        if (!row) return "missing-owner";
        var flags = ["hasPrimaryBinding", "hasSecondaryBinding", "noKeyBinding", "missingBinding"];
        var active;
        try { active = flags.filter(function (flag) { return row.BHasClass(flag); }).join(","); }
        catch (_) { active = "flags-error"; }
        return (active || "no-flags") +
            " primary=" + inspectField(row, "keyboardMainGlyph") +
            " secondary=" + inspectField(row, "keyboardSecondaryGlyph");
    }
    function inspectPrompt(prompt) {
        if (!prompt) return "missing-owner";
        return inspectField(prompt, "MainBind") + "," + inspectField(prompt, "SecondaryBind");
    }
    function baselines(box) {
        var right = find(settings, "MoveRightBinder");
        var unused = right && right.BHasClass("hasPrimaryBinding") && !right.BHasClass("hasSecondaryBinding");
        return inspectPrompt(find(settings, "AMKMantleKeys")) +
            " unused=" + (unused ? inspectField(right, "keyboardSecondaryGlyph", true) : "skipped") +
            " literal-codes=" + buttonCode(control(box, "Physical_i")) + "," + buttonCode(control(box, "Physical_l"));
    }

    // A formatter can emit an action panel, echo the supplied button name,
    // return a literal token or resolve actual keys. Never log arbitrary text.
    function localized(owner, token, input) {
        try {
            var raw = $.Localize(token, owner);
            if (typeof raw !== "string") return "unknown";
            var value = raw.trim();
            if (!value) return "-";
            if (value === token) return "literal";
            if (/paneltype="CitadelBinding"/i.test(value)) return "action";
            if (input && (value === input || value.indexOf('buttoncode="' + input + '"') >= 0)) return "echo";
            if (value.length > 1024) return "other";
            var keys = [];
            if (value.indexOf("<panel ") === 0) {
                var tag = /^<panel paneltype="CitadelKeyboardGlyph" class="InlineKeyGlyph" buttoncode="([a-z0-9]+)" modifierbuttoncode="" vertical-align="center"\s*\/>/i;
                while (value && keys.length < 4) {
                    var match = tag.exec(value);
                    if (!match) return "markup";
                    keys.push(key(match[1]));
                    value = value.slice(match[0].length).trim().replace(/^(?:[,|/]|or\s)\s*/i, "");
                }
                if (value) return "markup";
            } else {
                keys = value.split(/\s*[,|/]\s*|\s+or\s+/i).map(key);
            }
            return !keys.length || keys.length > 4 || keys.indexOf("?") >= 0 ? "other" : keys.join(",");
        } catch (_) { return "error"; }
    }

    function legacy(root, id, cls) {
        try {
            var owner = find(id === "SpaceTask" ? find(root, "hud_sandbox_tutorial") : root, id);
            if (!owner) return "missing";
            var label = cls ? owner.FindChildrenWithClassTraverse(cls)[0] : find(owner, "hintText");
            if (!label) return "no-label";
            function field(panel) {
                var invalid = localized(panel, "{s:amk37_unassigned}");
                if (invalid !== "-" && invalid !== "literal") return "ambiguous";
                return localized(panel, "{s:in_mantle}");
            }
            // A generic hint can be for any action. Only its named field is relevant.
            return field(owner) + "/" + field(label) + (cls ? "/" + rendered(label) : "");
        } catch (_) { return "unavailable"; }
    }

    // Query only fixed owner fields on correctly rendered literal keys. An
    // echoed buttoncode, a UI action name and an exact command differ.
    function owners(box) {
        var matched = 0, count = 0, errors = 0, fields = 0, variables = 0;
        var hits = {}, actions = {};
        var names = ["command", "bind_key_command", "bind_name", "action"];
        var baseline;
        try { baseline = $.Localize("#citadel_keybind_popup_subtitle", box || settings); } catch (_) {}
        var checked = {};
        inputs.forEach(function (expected) {
            var node = control(box, "Physical_" + expected);
            if (!node) return;
            count++;
            if (glyph(node) !== expected) return;
            checked[expected] = true;
            matched++;
            var readVar;
            try { readVar = node.GetDialogVariable; } catch (_) { errors++; }
            if (typeof readVar === "function") variables++;
            function check(source, value) {
                if (typeof value !== "string" || !value.trim()) return;
                fields++;
                var command = value.trim().toLowerCase();
                var target = command === "+in_mantle" ? hits : command === "mantle" ? actions : null;
                if (target) (target[source] || (target[source] = [])).push(expected);
            }
            names.forEach(function (name) {
                try { check("attr." + name, node.GetAttributeString(name, "")); } catch (_) { errors++; }
                try {
                    if (typeof readVar === "function") check("var." + name, readVar.call(node, name));
                } catch (_) { errors++; }
                if (name === "command") {
                    try {
                        var value = $.Localize("#citadel_keybind_popup_subtitle", node);
                        if (value !== baseline && baseline !== undefined) check("subtitle", value);
                    }
                    catch (_) { errors++; }
                }
            });
        });
        function report(table) {
            return Object.keys(table).map(function (name) {
                var values = table[name];
                return name + "=" + (values.length > 4 ? "many" : values.join(","));
            }).join(" ") || "-";
        }
        return matched + "/" + inputs.length + " vars=" + variables + " fields=" + fields + " errors=" + errors +
            " found=" + count + " checked-i,l=" + Number(!!checked.i) + "," + Number(!!checked.l) +
            " exact=" + report(hits) + " action=" + report(actions);
    }

    // SDK names are clues only. Never invoke an undocumented native method.
    function interfaces(box) {
        var methods = [];
        function inspect(name, owner) {
            try {
                for (var i = 0; owner && owner !== Object.prototype && i < 3; ++i) {
                    ["GetBindingForButtonCode", "GetButtonCodeForBind", "StringToButtonCode",
                        "ButtonCodeToString", "GetCommandForKey", "GetBindingForKey", "GetBindings"].forEach(function (k) {
                        var d = Object.getOwnPropertyDescriptor(owner, k);
                        if (d && typeof d.value === "function") methods.push(name + "." + k);
                    });
                    owner = Object.getPrototypeOf(owner);
                }
            } catch (_) {}
        }
        if (typeof globalThis !== "undefined") ["GameUIFuncs", "InputSystem"].forEach(function (name) {
            try {
                var d = Object.getOwnPropertyDescriptor(globalThis, name);
                if (d) inspect(name, d.value);
            } catch (_) {}
        });
        inspect("glyph", control(box, "Physical_b"));
        inspect("action", control(box, "ScopeNative"));
        inspect("keyboard", find(control(box, "ScopeNative"), "KeyboardBindingComponent"));
        return methods.join(",") || "-";
    }

    function sample() {
        var box = find(settings, "AMK37Box");
        var suffixes = ["Native", "Command", "Bare", "Invalid", "Unknown"];
        function group(prefix) {
            return suffixes.map(function (suffix) { return rendered(control(box, prefix + suffix)); }).join("/");
        }
        // Keep independent readings even if an unrelated native tree throws.
        function read(name, fn) {
            try { return name + "=" + fn(); }
            catch (_) { return name + "=error"; }
        }
        var raw = ["B", "V", "Mantle", "+in_mantle", "in_mantle", "+amk37_unassigned", "in_amk37_unassigned"];
        return [
            "layout=" + (box ? "panel" : "missing") + " stock=" + rendered(find(settings, "AMKMantleMulti")) +
                " binder=" + binderReport() + " window=" + location + " roots=" + windowCount +
                " slots=" + [reference, command, alternate].map(binderShape).join(","),
            read("reference", function () { return inspectBinder(reference); }),
            read("in_mantle", function () { return inspectBinder(command); }),
            read("jump", function () { return inspectBinder(alternate); }),
            read("collapsed", function () { return baselines(box); }),
            read("scoped-command", function () { return inspectPrompt(control(box, "ScopeCommand")); }) +
                " " + read("scoped-bare", function () { return inspectPrompt(control(box, "ScopeBare")); }) +
                " " + read("scoped-invalid", function () { return inspectPrompt(control(box, "ScopeInvalid")); }),
            "row=" + pair() + " scoped=" + group("Scope") + " inline=" + group("Inline"),
            "letters=" + rendered(control(box, "KeyLetterB")) + "," + rendered(control(box, "KeyLetterV")) +
                " key=" + group("Key") + " raw=" + raw.map(function (v) {
                    return localized(settings, "{g:citadel_key:'" + v + "'}", v);
                }).join("/"),
            read("physical", function () { return owners(box); }),
            read("guide", function () {
                var root = settings;
                for (var i = 0; i < 32 && root.GetParent(); ++i) root = root.GetParent();
                return legacy(root, "basics_page_jump", "section_description_subLine") +
                    " tutorial=" + legacy(root, "SpaceTask", "KeyboardShortcut") +
                    " hints=" + legacy(root, "hintsPanel", null);
            }) + " " + read("methods", function () { return interfaces(box); })
        ];
    }

    function shown() {
        return settings.IsValid() && settings.BHasClass("SettingsPopupVisible") && !settings.BHasClass("Hidden");
    }
    function cleanup() {
        try {
            var box = settings.FindChild("AMK37Box");
            if (box && box.IsValid() && box.GetParent() === settings) box.DeleteAsync(0);
        } catch (_) {}
        try { if (outside && outside.IsValid()) outside.DeleteAsync(0); } catch (_) {}
        outside = reference = command = alternate = null;
    }
    function observe(first) {
        var pending = false;
        function interrupted(reason) {
            // A single sample still helps diagnose the lookup. Never label it stable.
            if (first) first.forEach(function (line) { log("early " + line); });
            log(reason);
        }
        try {
            if (!shown()) return interrupted("closed");
            var values = sample();
            if (!first) {
                first = values;
                $.Schedule(0.5, function () { observe(first); });
                pending = true;
                return;
            }
            values.forEach(function (line, i) {
                if (first[i] !== line) log("early " + first[i]);
                log((first[i] === line ? "stable " : "late ") + line);
            });
        } catch (_) { interrupted("sample-error"); }
        finally { if (!pending) cleanup(); }
    }
    // The layout can become visible before the client fills either pair.
    // Allow up to two extra waits, then report whatever was available.
    function calibrate(waits) {
        try {
            if (!shown()) { cleanup(); return log("closed"); }
            if (stage === "no-pair" && waits) {
                prepareBinder();
                return $.Schedule(0.35, function () { calibrate(waits - 1); });
            }
            if (compareBinders(waits)) return $.Schedule(0.35, function () { calibrate(waits - 1); });
            $.Schedule(0.15, function () { observe(null); });
        } catch (_) { cleanup(); log("interrupted"); }
    }
    function start(remaining) {
        try {
            if (!settings.IsValid()) return;
            if (!shown()) {
                if (remaining > 0) $.Schedule(1, function () { start(remaining - 1); });
                else cleanup();
                return;
            }
            prepareBinder();
            $.Schedule(0.15, function () { calibrate(2); });
        } catch (_) { cleanup(); log("init-error"); }
    }
    $.Schedule(0.25, function () { start(300); });
})();
