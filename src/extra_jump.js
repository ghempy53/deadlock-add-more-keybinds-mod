// Extend Jump's native row and popup. Nothing on the settings row records keys.
(function () {
    "use strict";
    var panel = $.GetContextPanel();
    var root = panel;
    var cache = "amk_jump_keys";
    var pending = "amk_jump_open_slot";
    var lookup = "amk_jump_lookup";
    var slots = [3, 4];
    var mouse = {
        MouseButton3: "mouse3", MouseButton4: "mouse4", MouseButton5: "mouse5",
        MouseWheelUp: "mwheelup", MouseWheelDown: "mwheeldown"
    };

    function find(id) { return panel.FindChildTraverse(id); }
    function allowed(key) {
        return typeof key === "string" && (/^[a-z0-9]$/.test(key) || key === "space" ||
            Object.values(mouse).indexOf(key) !== -1);
    }
    function compact(keys) {
        var values = keys.filter(function (key, i) { return allowed(key) && keys.indexOf(key) === i; });
        return [values[0] || "", values[1] || ""];
    }
    function saved() {
        return compact(root.GetAttributeString(cache, "").split("|"));
    }

    function consoleKey(name) {
        var key = name.toLowerCase();
        // A saved binding can name a physical key rather than a letter.
        var scan = /^scancode(\d+)$/.exec(key);
        if (scan) {
            var n = Number(scan[1]);
            if (n === 44) return "space";
            return "abcdefghijklmnopqrstuvwxyz1234567890".charAt(n - 4);
        }
        return allowed(key) ? key : "";
    }

    // Only use the player's config if the UI exposes a KeyValues reader.
    // Neither of the shipped *_default files contains player assignments.
    function configKeys() {
        if (typeof $.LoadKeyValuesFile !== "function") return null;
        var paths = ["cfg/user_keys_0_slot0.vcfg", "cfg/user_keys.vcfg"];
        for (var i = 0; i < paths.length; ++i) {
            try {
                var file = $.LoadKeyValuesFile(paths[i]);
                var bindings = file && (file.config || file).bindings;
                if (bindings && typeof bindings === "object") {
                    return Object.keys(bindings).filter(function (key) {
                        return bindings[key] === "+in_mantle";
                    }).map(consoleKey);
                }
            } catch (_) {}
        }
        return null;
    }

    // Read only the main key, never the modifier or a previous, hidden label.
    function read(glyph) {
        if (!glyph) return "";
        if (glyph.BHasClass("HasModifierKey")) return "?";
        var main = glyph.FindChildTraverse("MainGlyph") || glyph;
        var image = main.FindChildTraverse("MouseButtonImage");
        if (image) {
            var cls = Object.keys(mouse).find(function (name) { return image.BHasClass(name); });
            return mouse[cls] || "?";
        }
        var letter = main.FindChildTraverse("KeyboardLetter");
        if (!letter) {
            var icon = main.FindChildTraverse("KeyboardButtonImage");
            return icon && !icon.BHasClass("UnboundKeyboardGlyph") ? "?" : "";
        }
        var key = letter.text.trim().toLowerCase();
        return key === "spacebar" ? "space" : key;
    }

    // Match the game's KeyboardLabelSnippet and MouseGlyphSnippet. Set the
    // text or icon directly so a loaded but empty buttoncode cannot hide L.
    function show(cap, key, originalGlyph) {
        var text = cap.FindChild("AMKText");
        var icon = cap.FindChild("AMKMouse");
        var cls = Object.keys(mouse).find(function (name) { return mouse[name] === key; });
        cap.AddClass("light");
        cap.SetHasClass("customBinding", !originalGlyph || originalGlyph.BHasClass("customBinding"));
        if (text) text.visible = false;
        if (icon) icon.visible = false;
        if (!key) return;
        if (cls) {
            if (!icon) {
                icon = $.CreatePanel("Panel", cap, "AMKMouse");
                icon.AddClass("MouseButtonGlyphContainer");
                $.CreatePanel("Panel", icon, "MouseButtonBG").AddClass("MouseGlyphBackground");
                $.CreatePanel("Panel", icon, "MouseButtonImage").AddClass("MouseButtonGlyph");
            }
            var image = icon.FindChild("MouseButtonImage");
            Object.keys(mouse).forEach(function (name) { image.SetHasClass(name, name === cls); });
            icon.visible = true;
        } else {
            if (!text) {
                text = $.CreatePanel("Panel", cap, "AMKText");
                text.AddClass("KeyboardKeyGlyphContainer");
                $.CreatePanel("Label", text, "KeyboardLetter");
            }
            text.FindChild("KeyboardLetter").text = key.toUpperCase();
            text.visible = true;
        }
    }

    function refreshRow(values) {
        var row = root.FindChildTraverse("MantleBinder");
        if (!row) return;
        var add = row.FindChildTraverse("AMKAdd");
        if (!add) return;
        var next = values.indexOf("");
        add.SetAttributeString("slot", next < 0 ? "" : String(slots[next]));
        add.SetHasClass("AMKAvailable", next >= 0);
        slots.forEach(function (slot, i) {
            var group = row.FindChildTraverse("AMKSlot" + slot);
            if (!group) return;
            show(group.FindChild("AMKKey" + slot), values[i]);
            group.SetHasClass("AMKBound", !!values[i]);
            group.SetHasClass("AMKAfterExtra", i > 0 && !!values[0]);
        });
    }

    // F7 returns a set of console binds, with no slot numbers. Keep the
    // player's order within this session and skip the two native keys.
    function syncRow(row) {
        var id = "AMK_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
        var listeners = [];
        var finished = false;
        root.SetAttributeString(lookup, id);

        function finish(keys) {
            if (finished) return;
            finished = true;
            listeners.forEach(function (unsubscribe) {
                try { unsubscribe(); } catch (_) {}
            });
            if (!root.IsValid() || root.GetAttributeString(lookup, "") !== id) return;
            root.SetAttributeString(lookup, "");
            if (!row.IsValid() || root.FindChildTraverse("AMKField3") || root.GetAttributeString(pending, "")) return;
            // A saved file can lag behind the live session after Confirm.
            if (keys === null && !root.GetAttributeString(cache, "")) keys = configKeys();
            if (keys === null) {
                $.Msg("[Jump] Unable to read console bindings in Settings. Keeping session keys. " +
                    "Text: " + !!output + ", listeners: " + listeners.length +
                    ", KeyValues: " + (typeof $.LoadKeyValuesFile === "function") + ".");
                return;
            }
            var primary = read(row.FindChildTraverse("keyboardMainGlyph"));
            var secondary = row.BHasClass("hasSecondaryBinding") && read(row.FindChildTraverse("keyboardSecondaryGlyph"));
            var extras = keys.filter(function (key) { return key !== primary && key !== secondary; });
            var ordered = saved().filter(function (key) { return extras.indexOf(key) >= 0; });
            var values = compact(ordered.concat(extras));
            root.SetAttributeString(cache, values.join("|"));
            refreshRow(values);
            $.Msg("[Jump] Found " + values.filter(Boolean).length + " extra Jump keys.");
        }

        // Accept only this query's output. Never reuse past console history,
        // interpret commands, or emit binds when opening Settings.
        function reader() {
            var keys = null;
            return function (text) {
                if (finished || typeof text !== "string") return;
                text.split(/\r?\n/).forEach(function (raw) {
                    var line = raw.trim().replace(/^\[Console\]\s*/, "");
                    if (line === id + "_BEGIN") keys = [];
                    else if (keys && line === id + "_END") finish(keys);
                    else if (keys) {
                        var match = /^\[Player 0\]\s*:\s*"([a-z0-9]+)"\s*=\s*"\+in_mantle"$/i.exec(line);
                        if (match) keys.push(consoleKey(match[1]));
                        else if (/key_findbinding/i.test(line) && !/^>\s*key_findbinding \+in_mantle$/i.test(line)) keys = null;
                    }
                });
            };
        }

        // Console availability varies between Panorama contexts. Only
        // listen for the duration of a single, bounded, read-only query.
        var consolePanel = root.FindChildTraverse("ConsoleText");
        var output = consolePanel;
        var owner = consolePanel;
        while (owner && !owner.BHasClass("ConsolePanel")) owner = owner.GetParent();
        try {
            if (!output || typeof output.text !== "string") output = null;
        } catch (_) { output = null; }
        function receiver() {
            var consume = reader();
            return function () {
                for (var i = 0; i < arguments.length; ++i) consume(arguments[i]);
            };
        }
        ["PostConsoleText", "AddQueuedConsoleText"].forEach(function (name) {
            if (consolePanel && typeof $.RegisterEventHandler === "function" && typeof $.UnregisterEventHandler === "function") {
                [consolePanel, owner].forEach(function (target) {
                    if (!target) return;
                    try {
                        var local = $.RegisterEventHandler(name, target, receiver());
                        listeners.push(function () { $.UnregisterEventHandler(name, target, local); });
                    } catch (_) {}
                });
            }
            if (typeof $.RegisterForUnhandledEvent === "function" && typeof $.UnregisterForUnhandledEvent === "function") {
                try {
                    var handle = $.RegisterForUnhandledEvent(name, receiver());
                    listeners.push(function () { $.UnregisterForUnhandledEvent(name, handle); });
                } catch (_) {}
            }
        });
        if (!output && !listeners.length) return finish(null);
        try {
            $.DispatchEvent("CitadelConCommand", "echo " + id + "_BEGIN");
            $.DispatchEvent("CitadelConCommand", "key_findbinding +in_mantle");
            $.DispatchEvent("CitadelConCommand", "echo " + id + "_END");
        } catch (_) { return finish(null); }
        function poll(attempt) {
            if (finished) return;
            if (output && output.IsValid()) {
                try { reader()(output.text.slice(-8192)); } catch (_) { output = null; }
            }
            if (finished) return;
            if (attempt >= 6) finish(null);
            else $.Schedule(0.05, function () { poll(attempt + 1); });
        }
        $.Schedule(0, function () { poll(0); });
    }

    function extendRow(row, second, add) {
        // Keep the stock control for an empty slot 2. The extra plus contains
        // a compact native Mantle button with its own activation handler.
        var first = row.FindChildTraverse("LabelFXContainer");
        var opener = add.FindChild("AMKOpen");
        var groups = slots.map(function (slot) { return find("AMKSlot" + slot); });
        function place() {
            var host = row.BHasClass("hasSecondaryBinding") ? second : first;
            if (groups[0].GetParent() === host) return;
            groups.forEach(function (group) {
                group.SetParent(host);
                if (host === second) host.MoveChildBefore(group, add);
            });
        }
        add.SetParent(second);
        place();
        // The player can clear or restore J without reopening Settings.
        var lastCheck = Date.now();
        row.SetPanelEvent("onmouseover", function () {
            place();
            if (Date.now() - lastCheck > 5000) {
                lastCheck = Date.now();
                syncRow(row);
            }
        });
        refreshRow(saved());
        $.Msg("[Jump] Extra slots attached to Jump / mantle.");
        syncRow(row);

        var serial = 0;
        var scheduled = 0;
        function request(slot) {
            if (!slot || !row.enabled || row.FindChildTraverse("KeybindContainer").BHasClass("CannotEdit")) return;
            if (root.GetAttributeString(pending, "") === slot) return serial;
            var id = ++serial;
            root.SetAttributeString(pending, slot);
            $.Msg("[Jump] Requested slot " + slot + " from the Jump row.");
            $.Schedule(1, function () {
                if (serial === id && root.IsValid() && root.GetAttributeString(pending, "") === slot) {
                    root.SetAttributeString(pending, "");
                    $.Msg("[Jump] No Bind Hotkey dialog opened for slot " + slot + ".");
                }
            });
            return id;
        }
        function activate(id, delay) {
            if (!id || scheduled === id) return;
            scheduled = id;
            $.Schedule(delay, function () {
                if (serial !== id || !row.IsValid() || !root.IsValid() || !root.GetAttributeString(pending, "")) return;
                if (root.FindChildTraverse("AMKField3")) return;
                var target = first.FindChild("BindingLabelContainer");
                if (target) $.DispatchEvent("Activated", target, "mouse");
            });
        }
        function plusDown() {
            if (row.BHasClass("hasPrimaryBinding") && row.BHasClass("hasSecondaryBinding")) {
                return request(add.GetAttributeString("slot", ""));
            }
        }
        function observe(control) {
            if (!control) return;
            control.SetPanelEvent("onmousedown", function () { plusDown(); });
            control.SetPanelEvent("onmouseup", function () {
                // Don't start a backup click while the player holds the mouse.
                if (!root.FindChildTraverse("AMKField3")) activate(plusDown(), 0.15);
            });
        }
        // The game can target the glyph or its housing. Observe the press
        // without replacing the binder's native onactivate callback.
        observe(add);
        if (opener) {
            observe(opener);
            ["KeybindContainer", "LabelFXContainer", "BindingLabelContainer", "keyboardMainGlyph"].forEach(function (id) {
                var child = opener.FindChildTraverse(id);
                if (child && id === "keyboardMainGlyph") child.hittestchildren = false;
                observe(child);
            });
        }
        groups.forEach(function (group, i) {
            group.SetPanelEvent("onactivate", function () { activate(request(String(slots[i])), 0); });
        });
    }

    function isJump() {
        var name = find("BindingCommandName");
        var row = root.FindChildTraverse("MantleBinder");
        var title = row && row.FindChildTraverse("title");
        var text = name && name.text && name.text.trim();
        return text && (text === $.Localize("#citadel_keybind_mantle") ||
            (title && text === title.text) || /^jump(\s*\/\s*mantle)?$/i.test(text));
    }

    // Always check the actual settings row, never the temporary recorder.
    function nativeKeys() {
        var used = {};
        var settings = root.FindChildTraverse("SettingsBody");
        if (settings) settings.FindChildrenWithClassTraverse("BindingRow").forEach(function (row) {
            if (row.id === "AMKOpen") return;
            used[read(row.FindChildTraverse("keyboardMainGlyph"))] = true;
            if (row.BHasClass("hasSecondaryBinding")) used[read(row.FindChildTraverse("keyboardSecondaryGlyph"))] = true;
        });
        return used;
    }

    function save(initial, draft) {
        // Compare sets so swapping the two extra slots never removes a key.
        try {
            draft.forEach(function (key) {
                if (allowed(key) && initial.indexOf(key) < 0) $.DispatchEvent("CitadelConCommand", 'bind "' + key + '" "+in_mantle"');
            });
            initial.forEach(function (key) {
                if (allowed(key) && draft.indexOf(key) < 0) $.DispatchEvent("CitadelConCommand", 'unbind "' + key + '"');
            });
        } catch (error) {
            $.Msg("[Jump] Binding request failed. " + error);
            return false;
        }
        // A late lookup from before Confirm must not undo this edit.
        root.SetAttributeString(lookup, "");
        var values = compact(draft);
        root.SetAttributeString(cache, values.join("|"));
        refreshRow(values);
        return true;
    }

    function extendPopup(row) {
        var initial = saved();
        var draft = initial.slice();
        var primary = find("PrimaryDisplayGlyph");
        var secondary = find("SecondaryDisplayGlyph");
        var original = row ? [
            row.BHasClass("hasPrimaryBinding") ? read(row.FindChildTraverse("keyboardMainGlyph")) : "",
            row.BHasClass("hasSecondaryBinding") ? read(row.FindChildTraverse("keyboardSecondaryGlyph")) : ""
        ] : [read(primary), read(secondary)];
        var confirm = find("AMKConfirm");
        var recording = false;
        var capture = null;

        function draw() {
            var used = nativeKeys();
            used[original[0]] = used[original[1]] = true;
            var valid = true;
            var empty = find("SecondaryBindingContainer").BHasClass("Hide") ? -1 : draft.indexOf("");
            slots.forEach(function (slot, i) {
                var key = draft[i];
                var conflict = !!key && (key === draft[1 - i] || !!used[key]);
                if (conflict) valid = false;
                find("AMKBinding" + slot).SetHasClass("AlreadyBound", conflict);
                find("AMKClear" + slot).enabled = !!key;
                find("AMKPlus" + slot).visible = i === empty;
                show(find("AMKDisplay" + slot), key);
            });
            confirm.enabled = valid && !capture && draft.join("|") !== initial.join("|");
        }

        // Only the first two indices exist in the game. Disable the stock save
        // path BEFORE using either native draft as a disposable recorder.
        function editExtras() {
            if (!isJump()) return false;
            if (recording) return true;
            if (read(primary) !== original[0] || read(secondary) !== original[1]) {
                $.Msg("[Jump] Confirm or cancel changes to the original keys first.");
                return false;
            }
            var nativeConfirm = find("ConfirmBinding");
            nativeConfirm.enabled = false;
            nativeConfirm.visible = false;
            nativeConfirm.SetPanelEvent("onactivate", function () {});
            ["PrimaryBindingContainer", "SecondaryBindingContainer", "AddSecondaryBindingPanel",
                "ResetBinding"].forEach(function (id) {
                var control = find(id);
                control.hittest = control.hittestchildren = false;
            });
            show(find("AMKPrimary"), original[0], primary);
            show(find("AMKSecondary"), original[1], secondary);
            panel.AddClass("AMKRecording");
            recording = true;
            return true;
        }

        function stop() {
            capture = null;
            slots.forEach(function (slot) {
                find("AMKBinding" + slot).RemoveClass("Active");
                find("AMKField" + slot).RemoveClass("ShowCursor");
            });
        }

        var recorders = [primary, secondary].map(function (glyph, n) {
            var id = n ? "SecondaryBinding" : "PrimaryBinding";
            return { glyph: glyph, field: find(id), group: find(id + "Container") };
        });

        function active(r) {
            return r.group.BHasClass("Active") || r.field.BHasClass("ShowCursor");
        }

        function invalid(r) {
            return r.field.BHasClass("InvalidBinding") || r.group.BHasClass("InvalidBinding");
        }

        function start(i) {
            if (!editExtras()) return;
            stop();
            var slot = slots[i];
            var before = recorders.map(function (r) { return read(r.glyph); });
            var rejected = recorders.map(invalid);
            var lastActive = -1;
            var request = capture = {};
            confirm.enabled = false;
            $.Msg("[Jump] Listening for slot " + slot + " in Bind Hotkey.");

            // Clicking Space or J may already have started capture. Asking for
            // it again can stop it. Watch both fields even after switching slots.
            function sample(attempt) {
                if (capture !== request || !panel.IsValid() || panel.BHasClass("Hidden")) return;
                var current = recorders.map(function (r) { return read(r.glyph); });
                var changed = current.findIndex(function (key, n) { return key && key !== before[n]; });
                var failed = recorders.some(function (r, n) { return !rejected[n] && invalid(r); });
                if (failed || changed >= 0) {
                    var r = recorders[changed];
                    var key = current[changed];
                    stop();
                    if (failed || invalid(r) || r.group.BHasClass("AlreadyBound") || r.field.BHasClass("AlreadyBound")) {
                        $.Msg("[Jump] Deadlock rejected the key or found a conflict for slot " + slot + ".");
                    } else if (allowed(key) && isJump()) {
                        draft[i] = key;
                        draw();
                        $.Msg("[Jump] Slot " + slot + " received " + key.toUpperCase() +
                            " from native field " + (changed + 1) + ".");
                        return;
                    } else {
                        $.Msg("[Jump] Unsupported key for slot " + slot + ".");
                    }
                    draw();
                    return;
                }
                if (lastActive < 0 && (attempt === 0 || attempt === 6) && !recorders.some(active)) {
                    // Use the opposite field after a capture so re-entering the
                    // same key after clearing it also produces a real change.
                    var index = before[0] !== original[0] && before[1] === original[1] && original[1] ? 1 : 0;
                    var field = recorders[index].field;
                    try {
                        if (attempt === 0) $.DispatchEvent("CitadelCaptureBinding", field, index);
                        else $.DispatchEvent("Activated", field, "mouse");
                    } catch (error) {
                        $.Msg("[Jump] Capture request failed for slot " + slot + ". " + error);
                    }
                }
                if (recorders.some(active)) {
                    if (lastActive < 0) {
                        find("AMKField" + slot).AddClass("ShowCursor");
                        find("AMKBinding" + slot).AddClass("Active");
                    }
                    lastActive = attempt;
                }
                // Allow a few frames for the glyph to settle. Losing focus
                // without a change must never copy a previous key to this slot.
                if (attempt >= 900 || (lastActive < 0 ? attempt >= 24 : attempt - lastActive >= 5)) {
                    stop();
                    draw();
                    $.Msg("[Jump] Slot " + slot + (lastActive < 0 ?
                        " could not start native capture." : " stopped without a new key."));
                    return;
                }
                $.Schedule(1 / 30, function () { sample(attempt + 1); });
            }
            $.Schedule(0, function () { sample(0); });
        }

        slots.forEach(function (slot, i) {
            find("AMKField" + slot).SetPanelEvent("onactivate", function () { start(i); });
            find("AMKClear" + slot).SetPanelEvent("onactivate", function () {
                if (!editExtras()) return;
                stop();
                draft[i] = "";
                draw();
            });
        });
        confirm.SetPanelEvent("onactivate", function () {
            if (!recording || capture || !isJump()) return;
            draw();
            if (!confirm.enabled || !save(initial, draft)) return;
            confirm.enabled = false;
            initial = draft.slice();
            // Same dismissal as Cancel. Never commit the native recording.
            $.DispatchEvent("UIPopupButtonClicked", "");
        });
        draw();
        panel.AddClass("AMKJump");
        var requested = slots.indexOf(Number(root.GetAttributeString(pending, "")));
        root.SetAttributeString(pending, "");
        if (requested !== -1) start(requested);
    }

    function waitingForGlyphs(row) {
        if (panel.BHasClass("Hidden")) return true;
        if (!row) return false;
        return (row.BHasClass("hasPrimaryBinding") && !read(find("PrimaryDisplayGlyph"))) ||
            (row.BHasClass("hasSecondaryBinding") && !read(find("SecondaryDisplayGlyph")));
    }

    function init(attempt) {
        if (!panel.IsValid()) return;
        root = panel;
        while (root.GetParent()) root = root.GetParent();
        var row = find("MantleBinder");
        var second = row && row.FindChildTraverse("LabelFXContainer2");
        if (second && find("AMKAdd") && find("AMKSlot3") && find("AMKSlot4")) {
            extendRow(row, second, find("AMKAdd"));
        } else if (find("AMKField3") && isJump()) {
            var jump = root.FindChildTraverse("MantleBinder");
            if (waitingForGlyphs(jump)) {
                if (attempt < 15) $.Schedule(0.05, function () { init(attempt + 1); });
                else $.Msg("[Jump] The native keys did not load. Close Bind Hotkey and try again.");
                return;
            }
            extendPopup(jump);
        } else if (attempt < 15) {
            $.Schedule(0.05, function () { init(attempt + 1); });
        } else if (row || find("AMKAdd")) {
            $.Msg("[Jump] Could not attach the extra slots to the Jump row.");
        }
    }

    $.Schedule(0, function () { init(0); });
})();
