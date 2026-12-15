// Extend the game's Jump row and its existing binding popup. No global hotkeys.
(function () {
    "use strict";
    var panel = $.GetContextPanel();
    var root = panel;
    var cache = "amk_jump_keys";
    var pending = "amk_jump_open_slot";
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
        var container = row && row.FindChildTraverse("KeybindContainer");
        var add = container && container.FindChild("AddSecondaryBindingContainer");
        if (!add) return;
        // Keep all assigned keys together, followed by the native +, extra +s, and Reset.
        var lastPlus = add;
        slots.forEach(function (slot, i) {
            var group = container.FindChild("AMKSlot" + slot);
            if (!group) return;
            var key = values[i];
            show(group.FindChild("AMKKey" + slot), key);
            group.SetHasClass("AMKBound", !!key);
            group.SetHasClass("AMKAfterExtra", i > 0 && !!values[0]);
            if (key) {
                container.MoveChildBefore(group, add);
            } else {
                container.MoveChildAfter(group, lastPlus);
                lastPlus = group;
            }
        });
        var reset = container.FindChildrenWithClassTraverse("SettingsRowResetButton")[0];
        if (reset && reset.GetParent() === container) container.MoveChildAfter(reset, lastPlus);
    }

    function openSlot(row, container, slot) {
        if (!row.enabled || container.BHasClass("CannotEdit") || root.GetAttributeString(pending, "")) return;
        var request = String(slot);
        root.SetAttributeString(pending, request);
        // Try the native keycap first. Only try a parent if the dialog hasn't opened.
        var targets = [container.FindChild("LabelFXContainer"), container, row];
        function activate(index) {
            if (!root.IsValid() || root.GetAttributeString(pending, "") !== request) return;
            if (!row.IsValid() || (index > 0 && root.FindChildTraverse("AMKField3"))) {
                root.SetAttributeString(pending, "");
                return;
            }
            if (index === targets.length) {
                root.SetAttributeString(pending, "");
                $.Msg("[Jump] No Bind Hotkey dialog detected for slot " + slot);
                return;
            }
            var target = targets[index];
            if (target && target.IsValid()) {
                try { $.DispatchEvent("Activated", target, "mouse"); }
                catch (error) { $.Msg("[Jump] Cannot activate " + target.id + ". " + error); }
            }
            $.Schedule(0.3, function () { activate(index + 1); });
        }
        activate(0);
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
            $.Schedule(0, function () {
                if (capture !== input || !input.IsValid()) return;
                input.SetFocus();
                $.DispatchEvent("SetInputFocus", input);
            });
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

        slots.forEach(function (slot, i) {
            find("AMKField" + slot).SetPanelEvent("onactivate", function () { listen(slot, i); });
            find("AMKClear" + slot).SetPanelEvent("onactivate", function () { stage(i, ""); });
        });
        // Observe Confirm without replacing the game's native onactivate callback.
        $.RegisterEventHandler("Activated", confirm, applyExtras);
        draw();
        panel.AddClass("AMKJump");
        var requested = Number(root.GetAttributeString(pending, ""));
        root.SetAttributeString(pending, "");
        var index = slots.indexOf(requested);
        if (index !== -1) listen(requested, index);
    }

    function init(attempt) {
        if (!panel.IsValid()) return;
        root = panel;
        while (root.GetParent()) root = root.GetParent();
        var row = find("MantleBinder");
        var container = row && row.FindChildTraverse("KeybindContainer");
        if (container && container.FindChild("AddSecondaryBindingContainer") && find("AMKSlot3") && find("AMKSlot4")) {
            slots.forEach(function (slot) {
                var group = find("AMKSlot" + slot);
                group.FindChild("AMKKey" + slot).SetPanelEvent("onactivate", function () {
                    openSlot(row, container, slot);
                });
                group.SetParent(container);
            });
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
