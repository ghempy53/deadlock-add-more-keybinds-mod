// Only the two confirmed actions below send a command. No startup binds.
(function () {
    "use strict";

    var context = $.GetContextPanel();
    var rows = [
        "1234567890".split(""), "qwertyuiop".split(""),
        "asdfghjkl".split(""), "zxcvbnm".split(""),
        ["space", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]
    ];
    var names = {
        space: "Space", mouse3: "Mouse 3", mouse4: "Mouse 4", mouse5: "Mouse 5",
        mwheelup: "Wheel up", mwheeldown: "Wheel down"
    };
    var keys = [].concat.apply([], rows);
    var stateName = "amk_jump_labels_v1";
    var slots = ["", ""];
    var session = context;
    var controls = {};
    var keyButtons = {};
    var active = -1;
    var selected = "";
    var confirming = "";
    var preview = "";
    var conflicts = {};
    var updatingText = false;

    function display(key) {
        return names[key] || key.toUpperCase();
    }

    function allowed(key) {
        return keys.indexOf(key) !== -1;
    }

    // Labels are hints for this UI session. Engine binds outlive this cache.
    function loadLabels() {
        try {
            var parent = session.GetParent();
            while (parent) {
                session = parent;
                parent = session.GetParent();
            }
            var saved = session.GetAttributeString(stateName, "").split("|");
            for (var i = 0; i < 2; i++) {
                if (allowed(saved[i]) && slots.indexOf(saved[i]) === -1) slots[i] = saved[i];
            }
        } catch (error) {
            $.Msg("[Extra Jump] No session labels. " + error);
        }
    }

    function updateLabels(status) {
        controls.Value3.text = slots[0] ? display(slots[0]) : "+";
        controls.Value4.text = slots[1] ? display(slots[1]) : "+";
        controls.Status.text = status || "Global · Session labels";
        try {
            session.SetAttributeString(stateName, slots.join("|"));
        } catch (error) {
            $.Msg("[Extra Jump] Could not cache labels. " + error);
        }
    }

    // Read the native keyboard labels when present. Some glyphs are image-only.
    function nativeKeys() {
        var result = {};
        function readGlyph(binder, id) {
            var glyph = binder.FindChildTraverse(id);
            if (!glyph || glyph.BHasClass("HasModifierKey")) return;
            var main = glyph.FindChildTraverse("MainGlyph") || glyph;
            var letter = main.FindChildTraverse("KeyboardLetter");
            var key = letter && letter.text ? letter.text.toLowerCase().replace(/\s/g, "") : "";
            if (key === "spacebar") key = "space";
            var image = main.FindChildTraverse("MouseButtonImage");
            if (image) {
                var mouse = {
                    MouseButton3: "mouse3", MouseButton4: "mouse4", MouseButton5: "mouse5",
                    MouseWheelUp: "mwheelup", MouseWheelDown: "mwheeldown"
                };
                for (var cls in mouse) {
                    if (image.BHasClass(cls)) key = mouse[cls];
                }
            }
            if (!allowed(key)) return;
            var title = binder.FindChildTraverse("title");
            result[key] = title && title.text ? title.text : "another action";
        }

        try {
            var binders = context.FindChildrenWithClassTraverse("BindingRow");
            for (var i = 0; i < binders.length; i++) {
                readGlyph(binders[i], "keyboardMainGlyph");
                if (binders[i].BHasClass("hasSecondaryBinding")) {
                    readGlyph(binders[i], "keyboardSecondaryGlyph");
                }
            }
        } catch (error) {
            $.Msg("[Extra Jump] Native conflict check incomplete. " + error);
        }
        return result;
    }

    function warning() {
        if (!selected) return "";
        if (slots[1 - active] === selected) return "This key is already in the other extra Jump slot.";
        if (conflicts[selected]) {
            return display(selected) + " appears on " + conflicts[selected] +
                " in Settings. Native bindings take priority. Pick a different key.";
        }
        return "";
    }

    function message(text, warn) {
        controls.Message.text = text;
        controls.Message.SetHasClass("AMKWarning", !!warn);
    }

    function commandFor(action, key) {
        if (!allowed(key)) throw new Error("Unsupported key");
        if (action === "bind") return 'bind "' + key + '" "+in_mantle"';
        if (action === "clear") return 'unbind "' + key + '"';
        throw new Error("Unsupported action");
    }

    function draw() {
        var assigned = !!slots[active];
        var issue = warning();
        var clearing = confirming === "clear";
        controls.Heading.text = "Jump  /  Key " + (active + 3);
        controls.Picker.visible = !assigned;
        controls.Existing.visible = !assigned;
        controls.Existing.enabled = !!selected && !issue;
        controls.Forget.visible = assigned && !confirming;
        controls.Clear.visible = assigned && confirming !== "bind";
        controls.ClearLabel.text = clearing ? "Confirm clear" : "Clear key";
        controls.Apply.visible = !clearing;
        controls.Apply.enabled = !!selected && !issue;
        controls.ApplyLabel.text = confirming === "bind" ? "Confirm bind" : (assigned ? "Bind again" : "Bind key");
        preview = selected && (!issue || clearing) ? commandFor(clearing ? "clear" : "bind", selected) : "";
        controls.PreviewText.text = preview || (selected ? display(selected) : "Choose a key");
        controls.Copy.visible = !!preview;
        for (var i = 0; i < keys.length; i++) {
            keyButtons[keys[i]].SetHasClass("AMKChosen", selected === keys[i]);
        }

        if (clearing) {
            message("This removes the current console bind on " + display(selected) +
                ", even if it changed since you set this label. Confirm only if it still binds Jump.", true);
        } else if (issue) {
            message(issue, true);
        } else if (confirming === "bind") {
            message("This replaces any console bind on " + display(selected) +
                " for all heroes. Check the key first. The menu cannot read existing console bindings.", true);
        } else if (assigned) {
            message("Session label only. Clear the key to change it, or forget the label to keep the current bind.");
        } else {
            message("Use a free key. If it already makes you jump, choose Already bound to show it for this session without changing it.");
        }
    }

    function choose(key) {
        if (active < 0 || slots[active] || (key && !allowed(key))) return;
        selected = key;
        confirming = "";
        updatingText = true;
        controls.Input.text = key.length === 1 ? display(key) : "";
        updatingText = false;
        draw();
    }

    function open(slot) {
        active = slot;
        selected = slots[active];
        confirming = "";
        conflicts = nativeKeys();
        controls.Overlay.RemoveClass("AMKClosed");
        if (selected) draw();
        else choose("");
        $.Schedule(0, function () {
            if (active === slot && context.IsValid()) {
                (slots[slot] ? controls.Cancel : controls.Input).SetFocus();
            }
        });
    }

    function close() {
        if (active < 0) return;
        var returnTo = active === 0 ? controls.Slot3 : controls.Slot4;
        controls.Overlay.AddClass("AMKClosed");
        active = -1;
        confirming = "";
        selected = "";
        preview = "";
        returnTo.SetFocus();
    }

    function saveLabel(key, status) {
        slots[active] = key;
        updateLabels(status);
        close();
    }

    function request(action) {
        if (active < 0 || !allowed(selected)) return;
        if (action === "clear") {
            if (slots[active] !== selected) return;
        } else {
            conflicts = nativeKeys();
            if (warning()) {
                confirming = "";
                draw();
                return;
            }
        }
        if (confirming !== action) {
            confirming = action;
            draw();
            return;
        }
        var command = commandFor(action, selected);
        try {
            $.DispatchEvent("CitadelConCommand", command);
        } catch (error) {
            message("Command unavailable. Copy the command and paste it into the F7 console.", true);
            return;
        }
        // Dispatch has no success callback. Never describe a request as verified.
        $.Msg("[Extra Jump] Requested " + command);
        saveLabel(action === "bind" ? selected : "",
            "Sent " + command + "  ·  Check in game");
    }

    function makeKey(row, key) {
        var button = $.CreatePanel("Button", row, "AMKKey_" + key);
        button.AddClass("AMKKey");
        if (key.length > 1) button.AddClass("AMKWide");
        var label = $.CreatePanel("Label", button, "");
        label.text = display(key);
        label.hittest = false;
        button.SetPanelEvent("onactivate", function () { choose(key); });
        keyButtons[key] = button;
    }

    function init(attempt) {
        if (!context.IsValid()) return;
        var ids = ("Overlay Backdrop Slot3 Slot4 Value3 Value4 Status Heading Cancel Picker Input " +
            "Keyboard PreviewText Copy Message Clear ClearLabel Forget Existing Apply ApplyLabel").split(" ");
        for (var i = 0; i < ids.length; i++) {
            var id = ids[i];
            controls[id] = context.FindChildTraverse("AMK" + id);
            if (!controls[id]) {
                if (attempt < 40) $.Schedule(0.1, function () { init(attempt + 1); });
                else $.Msg("[Extra Jump] Missing panel AMK" + id);
                return;
            }
        }
        loadLabels();
        updateLabels();
        controls.Slot3.SetPanelEvent("onactivate", function () { open(0); });
        controls.Slot4.SetPanelEvent("onactivate", function () { open(1); });
        controls.Backdrop.SetPanelEvent("onactivate", close);
        controls.Cancel.SetPanelEvent("onactivate", close);
        controls.Overlay.SetPanelEvent("oncancel", close);
        controls.Apply.SetPanelEvent("onactivate", function () { request("bind"); });
        controls.Clear.SetPanelEvent("onactivate", function () { request("clear"); });
        controls.Existing.SetPanelEvent("onactivate", function () {
            if (active >= 0 && !slots[active] && allowed(selected) && !warning()) {
                saveLabel(selected, "Label added for this session · Bind unchanged");
            }
        });
        controls.Forget.SetPanelEvent("onactivate", function () {
            if (active >= 0) saveLabel("", "Label removed · Bind unchanged");
        });
        controls.Copy.SetPanelEvent("onactivate", function () {
            if (!preview) return;
            try {
                $.DispatchEvent("CopyStringToClipboard", preview, preview);
                if (!confirming) message("Paste the command into the F7 console to run it manually.");
            } catch (error) {
                if (!confirming) message("Enter the command shown above in the F7 console.", true);
            }
        });
        controls.Input.SetPanelEvent("ontextentrychange", function () {
            if (updatingText || active < 0 || slots[active]) return;
            var text = controls.Input.text;
            if (text === (selected.length === 1 ? display(selected) : "")) return;
            var last = text.slice(-1).toLowerCase();
            choose(last === " " ? "space" : (/^[a-z0-9]$/.test(last) ? last : ""));
        });
        for (var r = 0; r < rows.length; r++) {
            var line = $.CreatePanel("Panel", controls.Keyboard, "");
            line.AddClass("AMKKeyRow");
            for (var k = 0; k < rows[r].length; k++) makeKey(line, rows[r][k]);
        }
        $.Msg("[Extra Jump] Settings ready.");
    }

    $.Schedule(0, function () { init(0); });
})();
