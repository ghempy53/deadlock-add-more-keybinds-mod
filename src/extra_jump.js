// Extend the game's Jump row and its existing binding popup. No global hotkeys.
(function () {
    "use strict";
    var panel = $.GetContextPanel();
    var root = panel;
    var cache = "amk_jump_keys";
    var keys = "abcdefghijklmnopqrstuvwxyz0123456789".split("").concat(
        ["space", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
    var slots = [3, 4];

    function find(id) { return panel.FindChildTraverse(id); }
    function allowed(key) { return keys.indexOf(key) !== -1; }

    function saved() {
        var values = root.GetAttributeString(cache, "").split("|");
        return slots.map(function (_, i) { return allowed(values[i]) ? values[i] : ""; });
    }

    // Load the same CitadelKeyboardGlyph the stock UI uses, including mouse icons.
    function show(cap, key) {
        if (!cap || cap.GetAttributeString("amk_key", "-") === key) return;
        cap.SetAttributeString("amk_key", key);
        var plus = cap.GetChild(0);
        var old = cap.FindChild("AMKFace");
        if (old) {
            old.visible = false;
            old.DeleteAsync(0);
        }
        cap.SetHasClass("Empty", !key);
        plus.visible = !key;
        if (!key) return;
        var face = $.CreatePanel("Panel", cap, "AMKFace");
        if (!face.BLoadLayoutSnippet("AMK_" + key)) {
            face.AddClass("KeyboardKeyGlyphContainer");
            $.CreatePanel("Label", face, "").text = key.toUpperCase();
        }
    }

    function refreshRow(values) {
        var row = root.FindChildTraverse("MantleBinder");
        if (!row) return;
        slots.forEach(function (slot, i) {
            show(row.FindChildTraverse("AMKKey" + slot), values[i]);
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

    // Native keycaps expose localized key labels and mouse classes.
    function nativeKeys() {
        var used = {};
        function read(glyph) {
            if (!glyph || glyph.BHasClass("HasModifierKey")) return;
            var letter = glyph.FindChildTraverse("KeyboardLetter");
            var image = glyph.FindChildTraverse("MouseButtonImage");
            if (letter && letter.text) {
                var key = letter.text.toLowerCase().replace(/\s/g, "");
                used[key === "spacebar" ? "space" : key] = true;
            }
            if (image) {
                ["MouseButton3", "MouseButton4", "MouseButton5", "MouseWheelUp", "MouseWheelDown"]
                    .forEach(function (cls) {
                        if (image.BHasClass(cls)) used[cls.toLowerCase().replace("button", "").replace("mousewheel", "mwheel")] = true;
                    });
            }
        }
        var settings = root.FindChildTraverse("SettingsBody");
        if (settings) settings.FindChildrenWithClassTraverse("BindingRow").forEach(function (row) {
            if (row.id === "MantleBinder") return; // use the popup's live draft instead
            read(row.FindChildTraverse("keyboardMainGlyph"));
            if (row.BHasClass("hasSecondaryBinding")) read(row.FindChildTraverse("keyboardSecondaryGlyph"));
        });
        read(find("PrimaryDisplayGlyph"));
        read(find("SecondaryDisplayGlyph"));
        return used;
    }

    function extendPopup() {
        var initial = saved();
        var draft = initial.slice();
        var confirm = find("ConfirmBinding");
        var capture = null;
        panel.AddClass("AMKJump");

        function stop() {
            if (!capture) return;
            var previous = capture;
            capture = null;
            previous.DeleteAsync(0);
            slots.forEach(function (slot) {
                find("AMKBinding" + slot).RemoveClass("Active");
                find("AMKField" + slot).RemoveClass("ShowCursor");
            });
        }

        function draw() {
            var used = nativeKeys();
            var valid = true;
            slots.forEach(function (slot, i) {
                var key = draft[i];
                var conflict = !!key && (key === draft[1 - i] || !!used[key]);
                if (conflict) valid = false;
                find("AMKBinding" + slot).SetHasClass("AlreadyBound", conflict);
                find("AMKClear" + slot).enabled = !!key;
                show(find("AMKDisplay" + slot), key);
            });
            return valid;
        }

        function applyExtras() {
            stop();
            if (draft.join("|") === initial.join("|")) return;
            if (!confirm.enabled || !isJump() || !draw()) return;
            // Compare sets so a swap never removes a key the other slot uses.
            try {
                draft.forEach(function (key) {
                    if (key && initial.indexOf(key) < 0) $.DispatchEvent("CitadelConCommand", 'bind "' + key + '" "+in_mantle"');
                });
                initial.forEach(function (key) {
                    if (key && draft.indexOf(key) < 0) $.DispatchEvent("CitadelConCommand", 'unbind "' + key + '"');
                });
            } catch (error) {
                $.Msg("[Jump] Binding request failed. " + error);
                return;
            }
            initial = draft.slice();
            root.SetAttributeString(cache, draft.join("|"));
            refreshRow(draft);
        }

        var blocked = false;
        function stage(i, key) {
            stop();
            draft[i] = key;
            if (!draw()) {
                if (confirm.enabled) blocked = true;
                confirm.enabled = false;
            } else if (blocked) {
                confirm.enabled = true;
                blocked = false;
            }
        }

        function listen(slot, i) {
            stop();
            var field = find("AMKField" + slot);
            var input = $.CreatePanel("TextEntry", field, "");
            capture = input;
            input.AddClass("AMKCapture");
            find("AMKBinding" + slot).AddClass("Active");
            field.AddClass("ShowCursor");
            function take(key) {
                if (capture === input && allowed(key)) stage(i, key);
            }
            input.SetPanelEvent("ontextentrychange", function () {
                take(input.text === " " ? "space" : input.text.toLowerCase());
            });
            input.SetPanelEvent("onblur", function () { if (capture === input) stop(); });
            input.SetPanelEvent("oncancel", stop);
            input.SetAcceptsFocus(true);
            input.SetFocus();
            // Keep text capture usable if a client doesn't expose a mouse/scroll event.
            var mouse = { mouse3: "mouse_middle", mouse4: "mouse_4", mouse5: "mouse_5" };
            keys.forEach(function (key) {
                var handler = function () { take(key); };
                try {
                    if (key === "mwheelup" || key === "mwheeldown") {
                        $.RegisterEventHandler(key === "mwheelup" ? "ScrollUp" : "ScrollDown", input, handler);
                    } else {
                        $.RegisterKeyBind(input, mouse[key] || "key_" + key, handler);
                    }
                } catch (error) {
                    $.Msg("[Jump] Cannot capture " + key + " on this client.");
                }
            });
        }

        // Observe Confirm without replacing the game's native onactivate callback.
        $.RegisterEventHandler("Activated", confirm, applyExtras);
        slots.forEach(function (slot, i) {
            find("AMKField" + slot).SetPanelEvent("onactivate", function () { listen(slot, i); });
            find("AMKClear" + slot).SetPanelEvent("onactivate", function () { stage(i, ""); });
        });
        draw();
    }

    function init(attempt) {
        if (!panel.IsValid()) return;
        root = panel;
        while (root.GetParent()) root = root.GetParent();
        var row = find("MantleBinder");
        var container = row && row.FindChildTraverse("KeybindContainer");
        var inline = find("AMKInline");
        if (inline && container) {
            // Deadlock can add Reset to this flow before the script runs.
            // Keep it after all four keys, even when a keycap changes width.
            inline.SetParent(container);
            var reset = container.FindChildrenWithClassTraverse("SettingsRowResetButton")[0];
            if (reset && reset.GetParent() === container) container.MoveChildBefore(inline, reset);
            refreshRow(saved());
        } else if (find("AMKField3") && isJump()) {
            extendPopup();
        } else if (attempt < 15) {
            // Dialog variables and nested layouts can arrive after the first frame.
            $.Schedule(0.05, function () { init(attempt + 1); });
        }
    }

    $.Schedule(0, function () { init(0); });
})();
