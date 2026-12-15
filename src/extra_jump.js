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

    function show(cap, key, originalGlyph) {
        if (cap.GetAttributeString("amk_key", "-") === key) return;
        var old = cap.FindChild("AMKFace");
        if (old) {
            old.visible = false;
            old.DeleteAsync(0);
        }
        cap.SetAttributeString("amk_key", key);
        if (!key) return;
        var face = $.CreatePanel("Panel", cap, "AMKFace");
        try {
            if (allowed(key) && face.BLoadLayoutSnippet("AMK_" + key)) {
                var glyph = face.GetChild(0);
                if (glyph && originalGlyph) glyph.SetHasClass("customBinding", originalGlyph.BHasClass("customBinding"));
                return;
            }
        } catch (error) {
            $.Msg("[Jump] Glyph unavailable, using a label. " + error);
        }
        if (!face.GetChild(0)) {
            face.AddClass("KeyboardKeyGlyphContainer");
            $.CreatePanel("Label", face, "").text = key.toUpperCase();
        }
    }

    function refreshRow(values) {
        var row = root.FindChildTraverse("MantleBinder");
        if (!row) return;
        row.SetHasClass("AMKHasExtra", !!(values[0] || values[1]));
        row.SetHasClass("AMKExtrasFull", !!(values[0] && values[1]));
        slots.forEach(function (slot, i) {
            var group = row.FindChildTraverse("AMKSlot" + slot);
            if (!group) return;
            show(group.FindChild("AMKKey" + slot), values[i]);
            group.SetHasClass("AMKBound", !!values[i]);
            group.SetHasClass("AMKAfterExtra", i > 0 && !!values[0]);
        });
    }

    function extendRow(row, add) {
        // Keep the real + and its native click handler. Passive keycaps share
        // the hit area, before the single PlusSign and the existing Reset.
        var plus = add.FindChild("PlusSign");
        plus.hittest = false;
        slots.forEach(function (slot) {
            var group = find("AMKSlot" + slot);
            group.SetParent(add);
            add.MoveChildBefore(group, plus);
        });
        refreshRow(saved());
        // Remember which field to select only. Do not synthesize a click.
        function remember() {
            if (!row.BHasClass("hasPrimaryBinding") || !row.BHasClass("hasSecondaryBinding")) return;
            var i = saved().indexOf("");
            if (i === -1) return;
            root.SetAttributeString(pending, String(slots[i]));
            $.Msg("[Jump] Requested slot " + slots[i] + " from the Jump row.");
            $.Schedule(1, function () {
                if (root.IsValid()) root.SetAttributeString(pending, "");
            });
        }
        try { $.RegisterEventHandler("MouseDown", add, remember); }
        catch (error) { add.SetPanelEvent("onmousedown", remember); }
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
                find("AMKField" + slot).RemoveClass("AMKArmed");
            });
        }

        function start(i, fromPlus) {
            if (!editExtras()) return;
            stop();
            var slot = slots[i];
            var field = find("AMKField" + slot);
            // The stock + can already be listening on the second binding.
            // A direct click in the popup uses the XML capture event for index 0.
            var useSecond = fromPlus && (find("SecondaryBindingContainer").BHasClass("Active") ||
                find("SecondaryBinding").BHasClass("ShowCursor"));
            var recorder = useSecond ? secondary : primary;
            var nativeField = find(useSecond ? "SecondaryBinding" : "PrimaryBinding");
            var nativeGroup = find(useSecond ? "SecondaryBindingContainer" : "PrimaryBindingContainer");
            var before = read(recorder);
            var sawActive = false;
            function active() {
                return nativeGroup.BHasClass("Active") || nativeField.BHasClass("ShowCursor");
            }
            var request = capture = {};
            confirm.enabled = false;
            field.AddClass("AMKArmed");
            field.AddClass("ShowCursor");
            find("AMKBinding" + slot).AddClass("Active");
            $.Msg("[Jump] Listening for slot " + slot + " in Bind Hotkey.");

            function requestCapture() {
                try { $.DispatchEvent("CitadelCaptureBinding", panel, 0); }
                catch (error) { $.Msg("[Jump] Click field " + slot + " to start capture. " + error); }
            }
            if (fromPlus && !active()) requestCapture();
            function sample(attempt) {
                if (capture !== request || !panel.IsValid() || !recorder.IsValid() || panel.BHasClass("Hidden")) return;
                var key = read(recorder);
                var invalid = nativeField.BHasClass("InvalidBinding") || nativeGroup.BHasClass("InvalidBinding");
                var repeated = sawActive && !active() && before !== original[useSecond ? 1 : 0];
                sawActive = sawActive || active();
                if (invalid || (key && (key !== before || repeated))) {
                    stop();
                    if (invalid || nativeGroup.BHasClass("AlreadyBound") || nativeField.BHasClass("AlreadyBound")) {
                        $.Msg("[Jump] Deadlock rejected the key or found a conflict for slot " + slot + ".");
                    } else if (allowed(key) && isJump()) {
                        draft[i] = key;
                        $.Msg("[Jump] Captured slot " + slot + ".");
                    } else {
                        $.Msg("[Jump] Unsupported key for slot " + slot + ".");
                    }
                    draw();
                    return;
                }
                if (!fromPlus && !sawActive && attempt === 6) requestCapture();
                if (attempt === 30) $.Msg("[Jump] Waiting for slot " + slot + ". Native capture active: " + active());
                if (attempt < 900) $.Schedule(1 / 30, function () { sample(attempt + 1); });
                else { stop(); draw(); }
            }
            $.Schedule(0, function () { sample(0); });
        }

        slots.forEach(function (slot, i) {
            find("AMKField" + slot).SetPanelEvent("onmousedown", function () { start(i, false); });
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
        if (requested !== -1 && !draft[requested]) start(requested, true);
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
        var add = row && row.FindChildTraverse("AddSecondaryBindingContainer");
        if (add && add.FindChild("PlusSign") && find("AMKSlot3") && find("AMKSlot4")) {
            extendRow(row, add);
        } else if (find("AMKField3") && isJump()) {
            var jump = root.FindChildTraverse("MantleBinder");
            if (attempt < 15 && waitingForGlyphs(jump)) {
                $.Schedule(0.05, function () { init(attempt + 1); });
                return;
            }
            extendPopup(jump);
        } else if (attempt < 15) {
            $.Schedule(0.05, function () { init(attempt + 1); });
        }
    }

    $.Schedule(0, function () { init(0); });
})();
