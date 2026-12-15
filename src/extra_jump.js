// The stock keys open Deadlock's popup. Extra keys can also be edited directly
// from the row without synthesizing a click on a native control.
(function () {
    "use strict";
    var panel = $.GetContextPanel();
    var root = panel;
    var cache = "amk_jump_keys";
    var lookup = "amk_jump_lookup";
    var slots = [3, 4];
    var entryMouse = null;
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

    // F7 is a separate layout. Only issue the read-only query if the
    // console has acknowledged this request and installed its listeners.
    function syncRow(row, layer) {
        var event = "ClientUI_FireOutput";
        var id = "AMK_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
        var prefix = "amk.jump.keys:" + id + ":";
        var handle;
        var ready = false;
        var finished = false;
        function finish(keys) {
            if (finished) return;
            finished = true;
            try { $.UnregisterForUnhandledEvent(event, handle); } catch (_) {}
            if (!root.IsValid() || root.GetAttributeString(lookup, "") !== id) return;
            root.SetAttributeString(lookup, "");
            if (!row.IsValid() || layer.BHasClass("AMKEditing") || root.FindChildTraverse("BindingCommandName")) return;
            if (!keys) {
                $.Msg("[Jump] " + (ready ? "No matching keys returned." : "Console reader unavailable.") +
                    " Keeping session keys.");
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
        function receive(message) {
            if (finished || typeof message !== "string" || !root.IsValid() ||
                    root.GetAttributeString(lookup, "") !== id) return;
            if (!ready && message === "amk.jump.ready:" + id) {
                ready = true;
                try {
                    $.DispatchEvent("CitadelConCommand", "echo " + id + "_BEGIN");
                    $.DispatchEvent("CitadelConCommand", "key_findbinding +in_mantle");
                    $.DispatchEvent("CitadelConCommand", "echo " + id + "_END");
                } catch (_) { finish(null); }
            } else if (ready && message.indexOf(prefix) === 0) {
                var keys = message.slice(prefix.length).split("|");
                if (keys.length <= 4 && keys.every(allowed)) finish(keys);
            }
        }
        root.SetAttributeString(lookup, id);
        try {
            handle = $.RegisterForUnhandledEvent(event, receive);
            $.DispatchEvent(event, "amk.jump.ask:" + id);
            $.Schedule(0.65, function () { finish(null); });
        } catch (_) { finish(null); }
    }

    function extendRow(row, second, add) {
        // Keep the original binder and Reset together in the stock row.
        var first = row.FindChildTraverse("LabelFXContainer");
        var layer = find("AMKRowEditor");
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
        function open(index) {
            if (index < 0 || layer.BHasClass("AMKEditing") || !row.enabled ||
                    row.FindChildTraverse("KeybindContainer").BHasClass("CannotEdit")) return;
            root.SetAttributeString(lookup, "");
            extendPopup(row, layer, index);
        }
        function plus() {
            if (row.BHasClass("hasPrimaryBinding") && row.BHasClass("hasSecondaryBinding")) {
                open(saved().indexOf(""));
            }
        }
        // The row can send a physical press without an activation. The layer
        // guard makes the release and activation of that press idempotent.
        function listen(control, action) {
            control.SetPanelEvent("onmousedown", action);
            control.SetPanelEvent("onmouseup", action);
            control.SetPanelEvent("onactivate", action);
        }
        listen(add, plus);
        groups.forEach(function (group, i) {
            listen(group, function () { if (saved()[i]) open(i); });
        });

        // Install only on this editor's input namespace, once per layout.
        var input = layer.FindChildTraverse("AMKEntry");
        if (typeof $.RegisterKeyBind === "function") {
            ["mouse_middle", "mouse_4", "mouse_5"].forEach(function (name, i) {
                try {
                    $.RegisterKeyBind(input, name, function () {
                        if (entryMouse && input.BHasKeyFocus && input.BHasKeyFocus()) entryMouse("mouse" + (3 + i));
                    });
                } catch (_) {} // Native capture remains available through the original keys.
            });
        }
        var lastCheck = Date.now();
        row.SetPanelEvent("onmouseover", function () {
            place();
            if (!layer.BHasClass("AMKEditing") && Date.now() - lastCheck > 5000) {
                lastCheck = Date.now();
                syncRow(row, layer);
            }
        });
        refreshRow(saved());
        $.Msg("[Jump] Four-field editor attached to Jump / mantle.");
        syncRow(row, layer);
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

    function extendPopup(row, layer, requested) {
        var dialog = layer || panel;
        var closed = false;
        function find(id) { return dialog.FindChildTraverse(id); }
        function activeDialog() {
            return layer ? !closed && layer.BHasClass("AMKEditing") && !panel.BHasClass("Hidden") : isJump();
        }
        var initial = saved();
        var draft = initial.slice();
        var primary = layer ? row.FindChildTraverse("keyboardMainGlyph") : find("PrimaryDisplayGlyph");
        var secondary = layer ? row.FindChildTraverse("keyboardSecondaryGlyph") : find("SecondaryDisplayGlyph");
        var original = row ? [
            row.BHasClass("hasPrimaryBinding") ? read(row.FindChildTraverse("keyboardMainGlyph")) : "",
            row.BHasClass("hasSecondaryBinding") ? read(row.FindChildTraverse("keyboardSecondaryGlyph")) : ""
        ] : [read(primary), read(secondary)];
        var confirm = find("AMKConfirm");
        var recording = !!layer;
        var entry = layer && find("AMKEntry");
        var capture = null;

        function draw() {
            var used = nativeKeys();
            used[original[0]] = used[original[1]] = true;
            var valid = true;
            var empty = !layer && find("SecondaryBindingContainer").BHasClass("Hide") ? -1 : draft.indexOf("");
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
            if (!activeDialog()) return false;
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
            if (entry) {
                entryMouse = null;
                entry.visible = false;
            }
            slots.forEach(function (slot) {
                find("AMKBinding" + slot).RemoveClass("Active");
                find("AMKField" + slot).RemoveClass("ShowCursor");
            });
        }

        function dismiss() {
            if (closed || !layer.BHasClass("AMKEditing")) return;
            closed = true;
            stop();
            layer.RemoveClass("AMKEditing");
            entry.text = "";
            if (row.IsValid() && !panel.BHasClass("Hidden")) row.SetFocus();
        }

        function takeKey(key) {
            if (!capture || !activeDialog() || !allowed(key)) return;
            draft[capture.index] = key;
            stop();
            draw();
            if (confirm.enabled) confirm.SetFocus();
        }

        function typeKey() {
            if (!entry.text) return;
            var key = entry.text === " " ? "space" : entry.text.toLowerCase();
            entry.text = "";
            if (/^[a-z0-9]$/.test(key) || key === "space") takeKey(key);
        }

        function focusEntry(i) {
            var current = capture = { index: i };
            entry.text = "";
            entry.visible = true;
            if (entry.SetAcceptsFocus) entry.SetAcceptsFocus(true);
            confirm.enabled = false;
            function focus(attempt) {
                if (capture !== current || !panel.IsValid() || !activeDialog()) return;
                var focused = entry.SetFocus();
                if (entry.BHasKeyFocus ? entry.BHasKeyFocus() : focused !== false) {
                    entryMouse = takeKey;
                    find("AMKBinding" + slots[i]).AddClass("Active");
                    find("AMKField" + slots[i]).AddClass("ShowCursor");
                } else if (attempt < 8) {
                    $.Schedule(1 / 30, function () { focus(attempt + 1); });
                } else {
                    stop();
                    draw();
                    $.Msg("[Jump] Could not focus slot " + slots[i] + ".");
                }
            }
            $.Schedule(0, function () { focus(0); });
        }

        var recorders = layer ? [] : [primary, secondary].map(function (glyph, n) {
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
            if (layer) return focusEntry(i);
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
            if (!recording || capture || !activeDialog()) return;
            draw();
            if (!confirm.enabled || !save(initial, draft)) return;
            confirm.enabled = false;
            initial = draft.slice();
            if (layer) return dismiss();
            // Same dismissal as Cancel. Never commit the native recording.
            $.DispatchEvent("UIPopupButtonClicked", "");
        });
        draw();
        dialog.AddClass("AMKJump");
        if (layer) {
            [primary, secondary].forEach(function (glyph, i) {
                var slot = i + 1;
                find("AMKPlus" + slot).visible = false;
                find("AMKClear" + slot).enabled = false;
                find("AMKField" + slot).hittest = false;
                show(find("AMKDisplay" + slot), original[i], glyph);
            });
            find("AMKCancel").SetPanelEvent("onactivate", dismiss);
            find("AMKBackdrop").SetPanelEvent("onactivate", dismiss);
            layer.SetPanelEvent("oncancel", dismiss);
            entry.SetPanelEvent("ontextentrychange", typeKey);
            entry.SetPanelEvent("oncancel", dismiss);
            function blurEntry() {
                var prior = capture;
                if (!prior) return;
                $.Schedule(0, function () {
                    if (capture !== prior || !panel.IsValid() || (entry.BHasKeyFocus && entry.BHasKeyFocus())) return;
                    stop();
                    draw();
                });
            }
            try { entry.SetPanelEvent("onblur", blurEntry); } catch (_) {}
            layer.AddClass("AMKEditing");
            // Settings can be hidden without destroying its panel tree.
            function checkVisibility() {
                if (closed || !panel.IsValid() || !layer.BHasClass("AMKEditing")) return;
                if (panel.BHasClass("Hidden")) return dismiss();
                $.Schedule(0.15, checkVisibility);
            }
            $.Schedule(0.15, checkVisibility);
            $.Msg("[Jump] Opened extra key editor for slot " + slots[requested] + ".");
            start(requested);
        }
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
        if (second && find("AMKRowEditor") && find("AMKAdd") && find("AMKSlot3") && find("AMKSlot4")) {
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
