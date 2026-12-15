// Extend Jump's native row and popup. Nothing on the settings row records keys.
(function () {
    "use strict";
    var panel = $.GetContextPanel();
    var root = panel;
    var cache = "amk_jump_keys";
    var pending = "amk_jump_open_slot";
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
    function saved() {
        var values = root.GetAttributeString(cache, "").split("|");
        return slots.map(function (_, i) { return allowed(values[i]) ? values[i] : ""; });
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

    function extendRow(row, second, add) {
        // Let a physical click reach the same native parent as the last key.
        // Leave the game's own add control untouched for an empty slot 2.
        var first = row.FindChildTraverse("LabelFXContainer");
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
        row.SetPanelEvent("onmouseover", place);
        refreshRow(saved());
        $.Msg("[Jump] Extra slots attached to Jump / mantle.");

        var serial = 0;
        function remember(slot) {
            if (!slot || !row.enabled || row.FindChildTraverse("KeybindContainer").BHasClass("CannotEdit")) return;
            var id = ++serial;
            root.SetAttributeString(pending, slot);
            $.Msg("[Jump] Requested slot " + slot + " from the Jump row.");
            $.Schedule(1, function () {
                if (root.IsValid() && serial === id && root.GetAttributeString(pending, "")) {
                    root.SetAttributeString(pending, "");
                    $.Msg("[Jump] No Bind Hotkey dialog opened for slot " + slot + ".");
                }
            });
        }
        add.SetPanelEvent("onmousedown", function () { remember(add.GetAttributeString("slot", "")); });
        groups.forEach(function (group, i) {
            group.SetPanelEvent("onmousedown", function () { remember(String(slots[i])); });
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
        root.SetAttributeString(cache, draft.join("|"));
        refreshRow(draft);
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
