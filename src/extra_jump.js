// The stock keys open Deadlock's popup. Extra keys can also be edited directly
// from the row without synthesizing a click on a native control.
(function () {
    "use strict";
    var panel = $.GetContextPanel();
    var root = panel;
    var cache = "amk_jump_keys";
    var beforeSave = "amk_jump_before_save";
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

    // Stop at the keyboard component. Neither prompt itself is drawn.
    function promptKey(glyph, keyboard) {
        var main = glyph && glyph.FindChildTraverse("MainGlyph");
        if (!main) return "";
        var child = main.FindChildTraverse("MouseButtonImage") || main.FindChildTraverse("KeyboardLetter");
        while (child && child !== keyboard) {
            if (!child.visible || child.BHasClass("Hide")) return "";
            child = child.GetParent();
        }
        return child === keyboard ? read(glyph) : "";
    }

    function promptExtras(id, first, second, report) {
        var source = root.FindChildTraverse(id);
        var keyboard = source && source.FindChildTraverse("KeyboardBindingComponent");
        if (!keyboard) {
            if (report) report.push("missing");
            return [];
        }
        var main = keyboard.FindChildTraverse("MainBind");
        var other = keyboard.FindChildTraverse("SecondaryBind");
        var glyphs = keyboard.FindChildrenWithClassTraverse("KeyboardGlyph");
        if (report) {
            // Only report supported Jump key names. A hidden label is evidence
            // for troubleshooting, never sufficient to make a key editable.
            var names = glyphs.slice(0, 6).map(function (glyph) {
                var key = read(glyph);
                if (!key) return "-";
                return (promptKey(glyph, keyboard) ? "" : "~") + (allowed(key) ? key : "?");
            });
            report.push(glyphs.length + "[" + names.join(",") + "]");
        }
        if (promptKey(main, keyboard) !== first || promptKey(other, keyboard) !== second) return [];
        var extra = glyphs.filter(function (glyph) {
            return glyph !== main && glyph !== other;
        }).map(function (glyph) { return promptKey(glyph, keyboard); }).filter(Boolean);
        if (extra.length > slots.length || extra.some(function (key, i) {
            return !allowed(key) || key === first || key === second || extra.indexOf(key) !== i;
        })) return null;
        return extra;
    }

    // Never combine partial observations into a pair the game didn't show.
    function bindings(row, report) {
        var confirmed = compact(root.GetAttributeString(cache, "").split("|"));
        var state = { keys: confirmed, observed: "" };
        if (!row || !row.BHasClass("hasPrimaryBinding") ||
                !row.BHasClass("hasSecondaryBinding")) return state;
        var first = read(row.FindChildTraverse("keyboardMainGlyph"));
        var second = read(row.FindChildTraverse("keyboardSecondaryGlyph"));
        if (!allowed(first) || !allowed(second) || first === second) return state;
        if (report) report.push(first + "," + second);
        var oldPrompt = promptExtras("AMKMantleKeys", first, second, report);
        var multi = promptExtras("AMKMantleMulti", first, second, report);
        if (!oldPrompt || !multi || (oldPrompt.length && multi.length &&
                oldPrompt.slice().sort().join("|") !== multi.slice().sort().join("|"))) return state;
        var extra = oldPrompt.length ? oldPrompt : multi;
        if (!extra.length) return state;
        state.observed = extra.slice().sort().join("|");
        // Ignore an old or partly refreshed prompt after a confirmed change.
        var prior = root.GetAttributeString(beforeSave, "");
        if (prior) {
            var previous = prior.split("|");
            var old = extra.filter(function (key) { return previous.indexOf(key) >= 0; });
            if (state.observed === confirmed.filter(Boolean).sort().join("|")) {
                root.SetAttributeString(beforeSave, "");
            } else if (old.length === extra.length || old.some(function (key) {
                return confirmed.indexOf(key) < 0;
            })) return state;
        }
        var kept = confirmed.filter(function (key) { return extra.indexOf(key) >= 0; });
        state.keys = compact(kept.concat(extra));
        return state;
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
        // Reset is beside SettingsRowContent, outside the key binder. Leave
        // its native hover and activation behavior alone once all four show.
        var owner = row.GetParent();
        while (owner && owner.id !== "SettingsBody" && !owner.BHasClass("SettingsRow")) {
            owner = owner.GetParent();
        }
        if (owner && owner.BHasClass("SettingsRow")) {
            var full = row.BHasClass("hasPrimaryBinding") && row.BHasClass("hasSecondaryBinding") && next < 0;
            owner.SetHasClass("AMKJumpPartial", !full);
        }
        slots.forEach(function (slot, i) {
            var group = row.FindChildTraverse("AMKSlot" + slot);
            if (!group) return;
            show(group.FindChild("AMKKey" + slot), values[i]);
            group.SetHasClass("AMKBound", !!values[i]);
            group.SetHasClass("AMKAfterExtra", i > 0 && !!values[0]);
        });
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
        function open(index) {
            if (layer.BHasClass("AMKEditing") || !row.enabled ||
                    row.FindChildTraverse("KeybindContainer").BHasClass("CannotEdit")) return;
            var state = bindings(row);
            if (index === undefined) index = state.keys.indexOf("");
            else if (!state.keys[index]) return refreshRow(state.keys);
            if (index < 0) return refreshRow(state.keys);
            extendPopup(row, layer, index, state);
        }
        function plus() {
            if (row.BHasClass("hasPrimaryBinding") && row.BHasClass("hasSecondaryBinding")) {
                open();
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
            listen(group, function () { open(i); });
        });

        function sync(report) {
            if (!row.IsValid() || !layer.IsValid() || layer.BHasClass("AMKEditing")) return;
            place();
            var state = bindings(row, report);
            refreshRow(state.keys);
            if (report && report.length) {
                $.Msg("[Jump] Keys row=" + report[0] + " collapsed=" + report[1] +
                    " multi=" + report[2] + " extras=" + (state.keys.filter(Boolean).join(",") || "-"));
            }
        }
        var report = [];
        row.SetPanelEvent("onmouseover", function () {
            sync(report);
            if (report && report.length) report = null;
        });
        sync();
        // Native glyphs can populate after the Settings layout is created.
        $.Schedule(0.1, sync);
        $.Schedule(0.5, sync);
        $.Msg("[Jump] Four-field editor attached to Jump / mantle.");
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

    function save(row, opening, draft) {
        var initial = opening.keys;
        var current = bindings(row);
        if (current.observed !== opening.observed || current.keys.join("|") !== initial.join("|")) {
            refreshRow(current.keys);
            return false;
        }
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
        var values = compact(draft);
        root.SetAttributeString(beforeSave, current.observed);
        root.SetAttributeString(cache, values.join("|"));
        refreshRow(values);
        return true;
    }

    function extendPopup(row, layer, requested, opening) {
        var dialog = layer || panel;
        var closed = false;
        function find(id) { return dialog.FindChildTraverse(id); }
        function activeDialog() {
            return !closed && panel.IsValid() && !panel.BHasClass("Hidden") &&
                (layer ? layer.BHasClass("AMKEditing") : isJump());
        }
        opening = opening || bindings(row);
        refreshRow(opening.keys);
        var draft = opening.keys.slice();
        var primary = layer ? row.FindChildTraverse("keyboardMainGlyph") : find("PrimaryDisplayGlyph");
        var secondary = layer ? row.FindChildTraverse("keyboardSecondaryGlyph") : find("SecondaryDisplayGlyph");
        var original = row ? [
            row.BHasClass("hasPrimaryBinding") ? read(row.FindChildTraverse("keyboardMainGlyph")) : "",
            row.BHasClass("hasSecondaryBinding") ? read(row.FindChildTraverse("keyboardSecondaryGlyph")) : ""
        ] : [read(primary), read(secondary)];
        var confirm = find("AMKConfirm");
        var resetExtras = layer && find("AMKReset");
        var recording = !!layer;
        var entry = null;
        var capture = null;
        var blocked = ["", ""];
        // A native conflict can identify an occupied key outside the visible
        // Settings rows. Retyping that key must not bypass the rejection.
        var denied = {};
        var warnings = slots.map(function (slot) {
            return find("AMKBinding" + slot).FindChildrenWithClassTraverse("AMKConflict")[0];
        });
        var temporary = null;

        function draw() {
            var used = nativeKeys();
            used[original[0]] = used[original[1]] = true;
            var valid = true;
            slots.forEach(function (slot, i) {
                var key = draft[i];
                var conflict = !!blocked[i] || (!!key && (key === draft[1 - i] || !!used[key] || !!denied[key]));
                if (conflict) valid = false;
                if (conflict && warnings[i]) {
                    warnings[i].text = blocked[i] === "unsupported" ? "Unsupported key" :
                        $.Localize("#Citadel_KeybindConflict");
                }
                find("AMKBinding" + slot).SetHasClass("AlreadyBound", conflict);
                find("AMKBinding" + slot).SetHasClass("AMKConflictKey", conflict && !blocked[i]);
                find("AMKBinding" + slot).SetHasClass("AMKHasValue", !!key && blocked[i] !== "conflict");
                find("AMKClear" + slot).enabled = !!key || !!blocked[i];
                // A rejection with no new glyph cannot identify the attempted key.
                show(find("AMKDisplay" + slot), blocked[i] === "conflict" ? "" : key);
            });
            if (resetExtras) resetExtras.enabled = draft.some(Boolean) || blocked.some(Boolean);
            confirm.enabled = valid && !capture && draft.join("|") !== opening.keys.join("|");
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
            panel.SetHasClass("AMKKeepSecondary", !!original[1]);
            panel.AddClass("AMKRecording");
            recording = true;
            return true;
        }

        function stop() {
            capture = null;
            if (entry) entry.visible = false;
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
            var i = capture.index;
            blocked[i] = "";
            draft[i] = key;
            stop();
            draw();
            if (find("AMKBinding" + slots[i]).BHasClass("AMKConflictKey")) return focusEntry(i);
            if (confirm.enabled) confirm.SetFocus();
        }

        // TextEntry only emits changes. A single placeholder makes Backspace
        // observable even though the keycap itself is a separate panel.
        var marker = "~";
        var writing = false;
        function setText(text) {
            if (entry.text === text) return;
            writing = true;
            try { entry.text = text; } finally { writing = false; }
        }

        function typeKey() {
            if (writing || !capture || !capture.ready || !activeDialog() ||
                    (entry.BHasKeyFocus && !entry.BHasKeyFocus())) return;
            var i = capture.index;
            var text = entry.text;
            if (capture.hasMarker) {
                if (text === marker) return;
                if (!text) {
                    draft[i] = blocked[i] = "";
                    capture.hasMarker = false;
                    draw();
                    $.Msg("[Jump] Draft cleared by Backspace in slot " + slots[i] + ".");
                    // Keep typing in place on the plus path. In the stock
                    // popup resume normal mouse and wheel capture as well.
                    if (!layer) start(i);
                    return;
                }
                text = text.replace(marker, "");
            } else if (!text) return;
            setText(capture.hasMarker ? marker : "");
            if (/^[a-zA-Z0-9 ]$/.test(text)) {
                takeKey(text === " " ? "space" : text.toLowerCase());
            } else {
                // Keep focus for a retry. Switching fields must not silently
                // accept the old draft after a rejected replacement.
                blocked[capture.index] = "unsupported";
                draw();
            }
        }

        function useEntry(input) {
            entry = input;
            entry.SetPanelEvent("ontextentrychange", typeKey);
            entry.SetPanelEvent("oncancel", layer ? dismiss : function () {
                if (activeDialog()) $.DispatchEvent("UIPopupButtonClicked", "");
            });
            function blurEntry() {
                var prior = capture;
                if (!prior || !prior.input) return;
                $.Schedule(0, function () {
                    if (capture !== prior || !panel.IsValid() || (entry.BHasKeyFocus && entry.BHasKeyFocus())) return;
                    stop();
                    draw();
                });
            }
            try { entry.SetPanelEvent("onblur", blurEntry); } catch (_) {}
        }

        function focusEntry(i) {
            if (!entry) {
                var input = $.CreatePanel("TextEntry", dialog, "AMKEntry");
                input.hittest = false;
                useEntry(input);
            }
            var current = capture = { index: i, input: true, hasMarker: !!draft[i] || !!blocked[i] };
            setText("");
            entry.visible = true;
            if (entry.SetAcceptsFocus) entry.SetAcceptsFocus(true);
            confirm.enabled = false;
            function focus(attempt) {
                if (capture !== current || !panel.IsValid() || !activeDialog()) return;
                var focused = entry.SetFocus();
                if (entry.BHasKeyFocus ? entry.BHasKeyFocus() : focused !== false) {
                    if (current.hasMarker) {
                        setText(marker);
                        var kind = find("AMKBinding" + slots[i]).BHasClass("AlreadyBound") ? "Conflict" : "Draft";
                        $.Msg("[Jump] " + kind + " focus slot=" + slots[i] + " editor=" + (layer ? "row" : "native") +
                            " keycap=" + (blocked[i] === "conflict" ? "unknown" : "visible") + " ready=" + (entry.text === marker));
                    }
                    current.ready = true;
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

        function occupied(r) {
            return r.group.BHasClass("AlreadyBound") || r.field.BHasClass("AlreadyBound");
        }

        // Only a positive identification of an unmodified key counts.
        // Losing focus, an error icon or an unknown key must never erase a draft.
        function isBackspace(key) {
            if (!key || key === "?" || allowed(key)) return false;
            if (key === "backspace") return true;
            var localized = $.Localize("#UI_Backspace");
            return !!localized && localized.charAt(0) !== "#" && key === localized.trim().toLowerCase();
        }

        // Keep Valve's glyph, click handler and Confirm path in the original
        // two fields. Only Jump needs a wrapper to lay the cursor after the key.
        function watchOriginals() {
            var listening = -1, before = "", companion = "", settling = 0, pending = null;
            function remember(n) {
                listening = n;
                before = read(recorders[n].glyph);
                companion = read(recorders[1 - n].glyph);
                pending = null;
                settling = 0;
            }
            recorders.forEach(function (r, n) {
                // Snapshot even a click and keystroke between samples. The
                // field's native onactivate still owns the actual capture.
                r.field.SetPanelEvent("onmousedown", function () {
                    if (!recording && activeDialog()) remember(n);
                });
                var cursor = r.field.FindChildrenWithClassTraverse("KeybinderCursor")[0];
                if (!cursor) return;
                var value = $.CreatePanel("Panel", r.field, "AMKNativeValue" + n);
                value.AddClass("AMKNativeValue");
                value.AddClass("AMKInputValue");
                value.hittest = value.hittestchildren = false;
                r.glyph.SetParent(value);
                cursor.SetParent(value);
                r.value = value;
            });

            function resume(keys) {
                // Clearing primary can shift secondary into its place. Wait
                // for the surviving key and the actual empty field to settle.
                var n = pending.index;
                var other = pending.other;
                if (++pending.frames > 12) {
                    $.Msg("[Jump] Native Backspace stopped before a vacant field settled.");
                    pending = null;
                    return;
                }
                if (n === 0 && other && keys[0] === other && !keys[1]) n = 1;
                if (keys[n] || keys[1 - n] !== other) {
                    pending.vacancy = -1;
                    return;
                }
                if (pending.vacancy !== n) {
                    pending.vacancy = n;
                    return;
                }
                if (n === 1 && recorders[n].group.BHasClass("Hide")) {
                    if (!pending.expanding) {
                        pending.expanding = true;
                        $.DispatchEvent("CitadelShowSecondaryBinding", find("AddSecondaryBindingPanel"));
                    }
                    return;
                }
                pending = null;
                $.DispatchEvent("CitadelCaptureBinding", recorders[n].field, n);
                $.Msg("[Jump] Requested capture in empty native slot " + (n + 1) + ".");
            }
            function sample() {
                if (recording || !activeDialog()) return;
                var keys = recorders.map(function (r) { return read(r.glyph); });
                var selected = recorders.findIndex(active);
                recorders.forEach(function (r, n) {
                    if (r.filled !== !!keys[n]) {
                        r.filled = !!keys[n];
                        r.group.SetHasClass("AMKHasValue", r.filled);
                        if (r.value) r.value.SetHasClass("AMKEmpty", !r.filled);
                    }
                });
                if (selected >= 0) {
                    if (listening !== selected || settling) remember(selected);
                } else if (listening >= 0) {
                    // The glyph occasionally lands after the cursor disappears.
                    // Leave an unchanged key alone and forget it after a few frames.
                    var key = keys[listening];
                    if (invalid(recorders[listening]) || keys[1 - listening] !== companion) {
                        listening = -1;
                    } else if (key !== before && isBackspace(key)) {
                        var button = find("ClearBinding" + (listening + 1));
                        if (button && button.enabled) {
                            pending = { index: listening, other: keys[1 - listening], frames: 0 };
                            $.DispatchEvent("CitadelClearSingleKeybinding", button, listening);
                            $.Msg("[Jump] Backspace requested Clear for native slot " + (listening + 1) + ".");
                        }
                        listening = -1;
                    } else if ((key && key !== before) || ++settling >= 5) {
                        listening = -1;
                    }
                } else if (pending) resume(keys);
                $.Schedule(pending ? 1 / 60 : 1 / 30, sample);
            }
            sample();
        }

        // After a successful capture the native draft still holds that key.
        // If it stays there, a second L can be rejected before we ever see it.
        // Only retire our own temporary copy, inside the disarmed popup.
        function prepareRecorder(request, ready) {
            if (!temporary) return ready();
            var prior = temporary;
            var n = prior.index;
            var control = find("ClearBinding" + (n + 1));
            if (!prior.clearing && control && panel.BHasClass("AMKRecording") &&
                    !find("ConfirmBinding").visible && !recorders.some(active) &&
                    read(recorders[n].glyph) === prior.key && original.indexOf(prior.key) < 0) {
                prior.clearing = true;
                try { $.DispatchEvent("CitadelClearSingleKeybinding", control, n); }
                catch (_) { prior.clearing = false; }
            }
            function settled(attempt) {
                if (capture !== request || !panel.IsValid() || panel.BHasClass("Hidden") || !isJump()) return;
                var keys = recorders.map(function (r) { return read(r.glyph); });
                // Clearing the first field can shift the second key to the left.
                if (keys.indexOf(prior.key) === -1 && keys.every(function (key) {
                    return !key || original.indexOf(key) >= 0;
                })) {
                    temporary = null;
                    return ready();
                }
                if (prior.clearing && !prior.timedOut && attempt < 8) {
                    $.Schedule(1 / 30, function () { settled(attempt + 1); });
                } else if (!recorders.some(active)) {
                    // A late clear can still move the original second key.
                    // Stop sampling glyphs and use the plus editor's input.
                    prior.timedOut = true;
                    focusEntry(request.index);
                } else {
                    stop();
                    draw();
                }
            }
            settled(0);
        }

        function start(i) {
            if (!editExtras()) return;
            stop();
            // An earlier Confirm may still be checking a removal. Editing
            // again invalidates it even if the same value is re-entered.
            draft = draft.slice();
            var slot = slots[i];
            var correcting = blocked[i] === "conflict" || find("AMKBinding" + slot).BHasClass("AMKConflictKey");
            if (layer || correcting) return focusEntry(i);
            var before, rejected, bound;
            var conflictFrames = 0;
            var pendingKey = "";
            var lastActive = -1;
            var lastRecorder = -1;
            var request = capture = { index: i };
            confirm.enabled = false;
            $.Msg("[Jump] Listening for slot " + slot + " in Bind Hotkey.");

            // Clicking Space or J may already have started capture. Asking for
            // it again can stop it. Watch both fields even after switching slots.
            function sample(attempt) {
                if (capture !== request || !panel.IsValid() || panel.BHasClass("Hidden") || !isJump()) return;
                var current = recorders.map(function (r) { return read(r.glyph); });
                var changed = current.findIndex(function (key, n) { return key && key !== before[n]; });
                var failed = recorders.some(function (r, n) { return !rejected[n] && invalid(r); });
                var conflict = conflictFrames > 0 || recorders.some(function (r, n) { return !bound[n] && occupied(r); });
                // The native warning and its glyph can land on different
                // frames. Give an occupied field time to supply a new glyph
                // and check a new glyph once more before accepting it.
                if (!failed && ((conflict && changed < 0 && ++conflictFrames < 5) ||
                        (!conflict && changed >= 0 && current[changed] !== pendingKey))) {
                    pendingKey = current[changed];
                    $.Schedule(1 / 30, function () { sample(attempt + 1); });
                    return;
                }
                if (failed || conflict || changed >= 0) {
                    var r = recorders[changed];
                    var key = current[changed];
                    if (r && isBackspace(key) && !failed && !invalid(r)) {
                        if (lastRecorder !== changed || recorders.some(active)) {
                            // A previous selection finished late. Never direct
                            // its Backspace to the new slot.
                            stop();
                            draw();
                            return;
                        }
                        // The native field is only a recorder in this mode.
                        // Retire its temporary glyph before capturing again.
                        temporary = { index: changed, key: key };
                        draft[i] = blocked[i] = "";
                        draw();
                        $.Msg("[Jump] Draft cleared by Backspace in slot " + slot + ".");
                        return start(i);
                    }
                    if (failed || (r && (invalid(r) || !allowed(key)))) {
                        blocked[i] = "unsupported";
                        $.Msg("[Jump] Deadlock rejected an unsupported key for slot " + slot + ".");
                    } else if (conflict || (r && occupied(r))) {
                        $.Msg("[Jump] Deadlock found a conflict for slot " + slot + ".");
                        if (r && allowed(key)) {
                            denied[key] = true;
                            if (original.indexOf(key) < 0) temporary = { index: changed, key: key };
                            return takeKey(key);
                        }
                        blocked[i] = "conflict";
                    } else {
                        if (original.indexOf(key) < 0) temporary = { index: changed, key: key };
                        takeKey(key);
                        $.Msg("[Jump] Slot " + slot + " received " + key.toUpperCase() +
                            " from native field " + (changed + 1) + ".");
                        return;
                    }
                    stop();
                    draw();
                    if (blocked[i] === "conflict") focusEntry(i);
                    return;
                }
                if (lastActive < 0 && (attempt === 0 || attempt === 6) && !recorders.some(active)) {
                    // Prefer an empty recorder when the popup keeps it visible.
                    var index = !before[1] && original[1] && !recorders[1].group.BHasClass("Hide") ? 1 : 0;
                    var field = recorders[index].field;
                    try {
                        if (attempt === 0) $.DispatchEvent("CitadelCaptureBinding", field, index);
                        else $.DispatchEvent("Activated", field, "mouse");
                    } catch (error) {
                        $.Msg("[Jump] Capture request failed for slot " + slot + ". " + error);
                    }
                }
                var selected = recorders.findIndex(active);
                if (selected >= 0) {
                    if (lastActive < 0) {
                        find("AMKField" + slot).AddClass("ShowCursor");
                        find("AMKBinding" + slot).AddClass("Active");
                    }
                    lastActive = attempt;
                    lastRecorder = selected;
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
            prepareRecorder(request, function () {
                before = recorders.map(function (r) { return read(r.glyph); });
                rejected = recorders.map(invalid);
                bound = recorders.map(occupied);
                $.Schedule(0, function () { sample(0); });
            });
        }

        slots.forEach(function (slot, i) {
            find("AMKField" + slot).SetPanelEvent("onactivate", function () { start(i); });
            find("AMKClear" + slot).SetPanelEvent("onactivate", function () {
                if (!editExtras()) return;
                stop();
                blocked[i] = "";
                draft[i] = "";
                draw();
            });
        });
        confirm.SetPanelEvent("onactivate", function () {
            if (!recording || capture || !activeDialog()) return;
            draw();
            if (!confirm.enabled) return;
            confirm.enabled = false;
            if (!save(row, opening, draft)) return;
            opening.keys = draft.slice();
            if (layer) return dismiss();
            // Same dismissal as Cancel. Never commit the native recording.
            $.DispatchEvent("UIPopupButtonClicked", "");
        });
        draw();
        dialog.AddClass("AMKJump");
        if (!layer) watchOriginals();
        if (layer) {
            [primary, secondary].forEach(function (glyph, i) {
                var slot = i + 1;
                find("AMKClear" + slot).enabled = false;
                find("AMKField" + slot).hittest = false;
                show(find("AMKDisplay" + slot), original[i], glyph);
            });
            // Only the extra slots belong to this editor. Their default is
            // empty. Stage the change like the trash buttons until Confirm.
            if (resetExtras) resetExtras.SetPanelEvent("onactivate", function () {
                if (!activeDialog() || !resetExtras.enabled) return;
                stop();
                draft = ["", ""];
                blocked = ["", ""];
                draw();
            });
            find("AMKCancel").SetPanelEvent("onactivate", dismiss);
            find("AMKBackdrop").SetPanelEvent("onactivate", dismiss);
            layer.SetPanelEvent("oncancel", dismiss);
            useEntry(find("AMKEntry"));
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
