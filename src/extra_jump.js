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
        try {
            if (face.BLoadLayoutSnippet("AMK_" + key)) return;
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

    function textKey(text) {
        if (text === " ") return "space";
        return /^[a-z0-9]$/i.test(text) ? text.toLowerCase() : "";
    }

    // A client can ignore synthetic activation. Keep editing in the selected
    // slot in that case. Only Enter commits, never focus loss or Escape.
    function editInline(group, slot) {
        var input = group.FindChild("AMKInline" + slot);
        var i = slots.indexOf(slot);
        function close() {
            if (!group.BHasClass("AMKEditing")) return;
            group.RemoveClass("AMKEditing");
            group.RemoveClass("AlreadyBound");
            input.text = "";
        }
        function validate() {
            var key = textKey(input.text);
            var conflict = !!input.text && (!key || saved()[1 - i] === key || !!nativeKeys()[key]);
            group.SetHasClass("AlreadyBound", conflict);
            return conflict ? "" : key;
        }
        input.SetPanelEvent("onblur", close);
        input.SetPanelEvent("oncancel", close);
        input.SetPanelEvent("ontextentrychange", validate);
        input.SetPanelEvent("oninputsubmit", function () {
            if (!group.BHasClass("AMKEditing")) return;
            var key = validate();
            if (!key) return;
            var initial = saved();
            var draft = initial.slice();
            draft[i] = key;
            if (save(initial, draft)) close();
        });
        group.AddClass("AMKEditing");
        $.Schedule(0, function () {
            if (input.IsValid() && group.BHasClass("AMKEditing")) input.SetFocus();
        });
    }

    function openSlot(row, group, slot) {
        if (row.enabled === false || root.GetAttributeString(pending, "")) return;
        var request = String(slot);
        root.SetAttributeString(pending, request);
        // Try the visible native glyph or plus button after the current click ends.
        var targets = [row.BHasClass("hasSecondaryBinding") ? "keyboardSecondaryGlyph" :
            "AddSecondaryBindingContainer", "keyboardMainGlyph"];
        function activate(index) {
            if (!root.IsValid() || root.GetAttributeString(pending, "") !== request) return;
            if (!row.IsValid() || !group.IsValid() || (index && root.FindChildTraverse("AMKField3"))) {
                root.SetAttributeString(pending, "");
                return;
            }
            if (index === targets.length) {
                root.SetAttributeString(pending, "");
                $.Msg("[Jump] Slot " + slot + " using inline input. Enter saves, Escape cancels.");
                editInline(group, slot);
                return;
            }
            var target = row.FindChildTraverse(targets[index]);
            if (target && target.enabled !== false) {
                try { $.DispatchEvent("Activated", target, "mouse"); }
                catch (error) { $.Msg("[Jump] Cannot activate " + target.id + ". " + error); }
            }
            $.Schedule(0.25, function () { activate(index + 1); });
        }
        $.Schedule(0, function () { activate(0); });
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
            if (row.id === "MantleBinder" && find("AMKField3")) return; // use the live draft in the dialog
            read(row.FindChildTraverse("keyboardMainGlyph"));
            if (row.BHasClass("hasSecondaryBinding")) read(row.FindChildTraverse("keyboardSecondaryGlyph"));
        });
        read(find("PrimaryDisplayGlyph"));
        read(find("SecondaryDisplayGlyph"));
        return used;
    }

    function save(initial, draft) {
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
            return false;
        }
        root.SetAttributeString(cache, draft.join("|"));
        refreshRow(draft);
        return true;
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
            previous.text = "";
            slots.forEach(function (slot) {
                find("AMKBinding" + slot).RemoveClass("Active");
                find("AMKField" + slot).RemoveClass("ShowCursor");
            });
            if (previous.BHasKeyFocus()) {
                try { $.DispatchEvent("DropInputFocus", previous); }
                catch (error) { $.Msg("[Jump] Cannot release input focus. " + error); }
            }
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
            if (save(initial, draft)) initial = draft.slice();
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

        // The TextEntry is the click target from the first frame. Its focus
        // event owns the cursor. Printable keys go through text input only.
        slots.forEach(function (slot, i) {
            var field = find("AMKField" + slot);
            var input = find("AMKInput" + slot);
            function take(key) {
                if (capture !== input || !allowed(key)) return;
                $.Msg("[Jump] Slot " + slot + " captured input.");
                stage(i, key);
            }
            function readText() {
                if (capture !== input || !input.text) return;
                var key = textKey(input.text);
                input.text = "";
                if (key) take(key);
            }
            function focus() {
                if (capture === input) return;
                stop();
                capture = input;
                find("AMKBinding" + slot).AddClass("Active");
                field.AddClass("ShowCursor");
                $.Msg("[Jump] Slot " + slot + " focused.");
            }
            input.SetPanelEvent("onfocus", focus);
            input.SetPanelEvent("onblur", function () { if (capture === input) stop(); });
            input.SetPanelEvent("oncancel", stop);
            input.SetPanelEvent("ontextentrychange", readText);
            field.SetPanelEvent("onactivate", function () { input.SetFocus(); });
            find("AMKClear" + slot).SetPanelEvent("onactivate", function () { stage(i, ""); });
            // Mouse inputs have no printable representation.
            var mouse = { mouse3: "mouse_middle", mouse4: "mouse_4", mouse5: "mouse_5" };
            Object.keys(mouse).forEach(function (key) {
                try { $.RegisterKeyBind(input, mouse[key], function () { take(key); }); }
                catch (error) { $.Msg("[Jump] Cannot capture " + key + " on this client."); }
            });
            ["ScrollUp", "ScrollDown"].forEach(function (event) {
                try {
                    $.RegisterEventHandler(event, input, function () {
                        take(event === "ScrollUp" ? "mwheelup" : "mwheeldown");
                    });
                } catch (error) { $.Msg("[Jump] Cannot capture " + event + " on this client."); }
            });
        });
        // Observe Confirm without replacing the game's native onactivate callback.
        $.RegisterEventHandler("Activated", confirm, applyExtras);
        draw();
        panel.AddClass("AMKJump");
        var requested = Number(root.GetAttributeString(pending, ""));
        root.SetAttributeString(pending, "");
        if (slots.indexOf(requested) !== -1) {
            var input = find("AMKInput" + requested);
            $.Schedule(0, function () {
                if (!input.IsValid()) return;
                input.SetFocus();
                if (!input.BHasKeyFocus()) $.Msg("[Jump] Click field " + requested + " to focus.");
            });
        }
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
                group.SetParent(container);
                group.FindChild("AMKKey" + slot).SetPanelEvent("onactivate", function () {
                    if (!container.BHasClass("CannotEdit")) openSlot(row, group, slot);
                });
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
