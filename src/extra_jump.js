// @unified
// All Jump entry points use Deadlock's Bind Hotkey popup.
// @legacyUnified
// The stock keys open Deadlock's popup. Extra keys can also be edited directly
// from the row without synthesizing a click on a native control.
// @endunified
(function () {
    "use strict";
    var panel = $.GetContextPanel();
    var root = panel;
    var cache = "amk_jump_keys";
    var beforeSave = "amk_jump_before_save";
    var slots = [3, 4];
    var mouse = {
        MouseButton1: "mouse1", MouseButton2: "mouse2",
        MouseButton3: "mouse3", MouseButton4: "mouse4", MouseButton5: "mouse5",
        MouseWheelUp: "mwheelup", MouseWheelDown: "mwheeldown"
    };

    function find(id) { return panel.FindChildTraverse(id); }
    function allowed(key) {
        return typeof key === "string" && /^(?:[a-z0-9]|space|backspace|mouse[345]|mwheelup|mwheeldown)$/.test(key);
    }
    function compact(keys) {
        var values = keys.filter(function (key, i) { return allowed(key) && keys.indexOf(key) === i; });
        return [values[0] || "", values[1] || ""];
    }

    function keyLabel(key) {
        if (key !== "space" && key !== "backspace") return key.toUpperCase();
        var label = $.Localize(key === "space" ? "#UI_Spacebar" : "#UI_Backspace");
        return label && label.charAt(0) !== "#" ? label.trim() : key.toUpperCase();
    }

    // Only explicit key names can reach bind/unbind. This normalization is
    // shared with the experimental reader, including SDL's number-row order.
    function keyName(value) {
        var key = value.toLowerCase();
        var scan = /^scancode(\d+)$/.exec(key);
        if (scan) {
            var n = Number(scan[1]);
            key = n === 42 ? "backspace" : n === 44 ? "space" : "abcdefghijklmnopqrstuvwxyz1234567890".charAt(n - 4);
        }
        if (key === "spacebar") key = "space";
        return allowed(key) ? key : "";
    }

    function bindingTable(path) {
        var data = $.LoadKeyValuesFile(path);
        var wrapper = data && Object.getOwnPropertyDescriptor(data, "config");
        var header = wrapper ? wrapper.value : data;
        var table = header && Object.getOwnPropertyDescriptor(header, "bindings");
        var map = table && table.value;
        return map && typeof map === "object" && !Array.isArray(map) ? map : null;
    }

    // A saved mapping can warn of another command, never prove a key is
    // free. Do not print commands, invoke getters or copy command arguments.
// @guarded
    // @guard
    function checkFileOwners(keys, owners) {
// @original
    function checkSavedOwners(keys, owners) {
// @endguarded
        if (typeof $.LoadKeyValuesFile !== "function") return;
        ["cfg/user_keys.vcfg", "cfg/user_keys_0_slot0.vcfg"].forEach(function (path) {
            try {
                var map = bindingTable(path);
                if (!map) return;
                Object.keys(map).forEach(function (raw) {
                    // Native fields can also accept keys like F2. Compare
                    // exact names without expanding the command allowlist.
                    var key = keyName(raw) || raw.toLowerCase();
                    if (!key || key === "?" || keys.indexOf(key) < 0) return;
                    var d = Object.getOwnPropertyDescriptor(map, raw);
                    if (!d || typeof d.value !== "string") return;
                    var command = d.value.trim();
                    if (!command) return;
                    if (command.toLowerCase() === "+in_mantle") {
                        if (!owners[key]) owners[key] = { jump: true };
                    } else {
                        // A compound command or alias is occupied too.
                        var name = /^[+-]in_[a-z0-9_]{1,48}$/i.test(command) ? command : "Console binding";
                        owners[key] = { name: name };
                    }
                });
            } catch (_) {} // No reader on the PR 19 Windows build.
        });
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
        if (key.length > 1 && key === keyLabel("backspace").toLowerCase()) return "backspace";
        if (key.length > 1 && key === keyLabel("space").toLowerCase()) return "space";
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

// @memory
// @plan
// @shared jump_plan
// @endplan
    // A session can contain both restored labels and fresh requests.
// @removal
    // Keep request provenance separate from account-restored Jump labels.
// @legacyRemoval
    // Only the latter carry forward the existing no-reader removal path.
// @endremoval
    var trustedName = "amk53_trusted";
    function sessionRequests() {
        var current = root.GetAttributeString(cache, "").split("|");
        return root.GetAttributeString(trustedName, "").split("|").filter(function (key) {
            return allowed(key) && current.indexOf(key) >= 0;
        });
    }

    // Both dialogs reserve 16px below the fields. Keep this notice inside
    // that space and out of hit testing, including on a second opening.
    function slotNotice(fields) {
        if (!fields) return;
        var host = fields.GetParent();
        if (!host || host.FindChild("AMKSlotNotice")) return;
        try {
            var note = $.CreatePanel("Label", host, "AMKSlotNotice");
            note.hittest = false;
            note.style.horizontalAlign = "center";
            note.style.fontSize = "13px";
            note.style.height = "16px";
            note.style.marginTop = "-16px";
            note.style.color = "#FFEFD7CC";
// @plan
// @removal
            note.text = jumpNotice();
// @legacyRemoval
            note.text = jumpNotice(jumpPlan([], []), fields.id === "AMKRowBindings", []);
// @endremoval
// @legacyPlan
            note.text = "Only assign unused keys. Console bindings can be hidden. " +
                "Clearing a restored label may leave the key active.";
// @endplan
            host.MoveChildAfter(note, fields);
        } catch (_) {
            if (note) note.visible = false;
        }
    }

// @endmemory
    // Never combine partial observations into a pair the game didn't show.
    function bindings(row, report) {
// @memory
        // Hide the previous account's cache even between watcher ticks.
        if (memorySession() === "!") return { keys: ["", ""], observed: "" };
        // An explicit clear ("|") or a partial save in this session wins.
        // Reading a record never populates the command request history.
        if (!root.GetAttributeString(cache, "")) {
            var remembered = memoryPair();
            if (remembered) return { keys: remembered, observed: "" };
        }
// @endmemory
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
        cap.AddClass("light");
        cap.SetHasClass("customBinding", !originalGlyph || originalGlyph.BHasClass("customBinding"));
        setGlyph(cap, key);
    }

    function setGlyph(cap, key) {
        var text = cap.FindChild("AMKText");
        var icon = cap.FindChild("AMKMouse");
        var cls = Object.keys(mouse).find(function (name) { return mouse[name] === key; });
// @oneclick
        cap.SetHasClass("AMKMouseKey", !!cls);
// @endoneclick
// @capture
        // A redraw can reuse the visible face while the recorder changes.
        // Only collapse a face when switching kinds or clearing the key.
        if (text && (!key || cls)) text.visible = false;
        if (icon && !cls) icon.visible = false;
// @legacyCapture
        if (text) text.visible = false;
        if (icon) icon.visible = false;
// @endcapture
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
// @capture
            if (!icon.visible) icon.visible = true;
// @legacyCapture
            icon.visible = true;
// @endcapture
        } else {
            if (!text) {
                text = $.CreatePanel("Panel", cap, "AMKText");
                text.AddClass("KeyboardKeyGlyphContainer");
                $.CreatePanel("Label", text, "KeyboardLetter");
            }
// @capture
            var letter = text.FindChild("KeyboardLetter");
            var label = keyLabel(key);
            if (letter.text !== label) letter.text = label;
            if (!text.visible) text.visible = true;
// @legacyCapture
            text.FindChild("KeyboardLetter").text = keyLabel(key);
            text.visible = true;
// @endcapture
        }
    }

    function settingsRow(row) {
        var owner = row.GetParent();
        while (owner && owner.id !== "SettingsBody" && !owner.BHasClass("SettingsRow")) {
            owner = owner.GetParent();
        }
        return owner && owner.BHasClass("SettingsRow") ? owner : null;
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
        var owner = settingsRow(row);
        if (owner) {
            var full = row.BHasClass("hasPrimaryBinding") && row.BHasClass("hasSecondaryBinding") && next < 0;
            owner.SetHasClass("AMKJumpPartial", !full);
        }
        slots.forEach(function (slot, i) {
            var group = row.FindChildTraverse("AMKSlot" + slot);
            if (!group) return;
            // Both snippets were built by Settings before SetParent. A label
            // created inside settings_keybinder loses the keycap stylesheet.
            setGlyph(group.FindChild("AMKKey" + slot), values[i]);
            group.SetHasClass("AMKBound", !!values[i]);
            group.SetHasClass("AMKAfterExtra", i > 0 && !!values[0]);
        });
    }

    function eachBindingRow(settings, visit) {
        settings.FindChildrenWithClassTraverse("BindingRow").forEach(visit);
        // Quick pings use a distinct control. Some are collapsed until
        // previous pings are assigned. The AltCast row has no id at all.
        for (var i = 1; i <= 12; ++i) {
            var ping = settings.FindChildTraverse("ChatWheelOption" + i);
            if (ping && !ping.BHasClass("BindingRow")) visit(ping);
        }
    }

    function keyHover(row, includeExtras) {
        // The native glyphs load their own row-hover rules. Paint the faces
        // directly, leaving the game's customBinding flags and clicks intact.
        var ids = ["BindingLabelContainer", "BindingLabelContainer2"];
        if (includeExtras) ids.push("AMKKey3", "AMKKey4");
        var buttons = [];
        var painted = [];
        var hovered = null;
        function editable() {
            if (!row.IsValid() || !row.enabled) return false;
            var container = row.FindChildTraverse("KeybindContainer");
            return container && !container.BHasClass("CannotEdit");
        }
        function paintKey(button, index) {
            if (!button || !button.IsValid() || !row.IsValid()) return;
            var restore = !editable() || !button.enabled ||
                (index < 2 && !row.BHasClass(index ? "hasSecondaryBinding" : "hasPrimaryBinding"));
            if (restore && button === hovered) hovered = null;
            if (restore && !painted[index]) return;
            var glyph = index < 2 ? button.FindChildTraverse(index ? "keyboardSecondaryGlyph" : "keyboardMainGlyph") : button;
            if (!glyph) return;
            // A key can become unbound or read-only while Settings is open.
            // Remove our overrides so the game's disabled styles take over.
            painted[index] = !restore;
            function style(target, property, value) {
                if (restore) target.ClearPropertyFromCode(property.replace(/[A-Z]/g, "-$&").toLowerCase());
                else target.style[property] = value;
            }
            var combiner = glyph.FindChildTraverse("ModifierCombinerLabel");
            if (combiner) style(combiner, "color", "#FFEFD766");
            // The stock Move keys reveal the paper inset through a transparent
            // housing and use offWhite&66 text, even when the row stays lit.
            var active = button === hovered;
            glyph.FindChildrenWithClassTraverse("KeyboardKeyGlyphContainer").concat(
                glyph.FindChildrenWithClassTraverse("MouseGlyphBackground")
            ).forEach(function (face) {
                if (!face.style) return;
                // Switch the fill and lettering together when crossing keys.
                style(face, "transitionDuration", "0s");
                style(face, "backgroundColor", active ? "#ACA39500" : "#ACA395");
                if (face.BHasClass("MouseGlyphBackground")) style(face, "washColor", "none");
                var letter = face.FindChildTraverse("KeyboardLetter");
                if (letter && letter.style) {
                    style(letter, "transitionDuration", "0s");
                    style(letter, "color", active ? "#FFEFD766" : "#10130D");
                }
            });
            glyph.FindChildrenWithClassTraverse("MouseButtonGlyph").concat(
                glyph.FindChildrenWithClassTraverse("KeyboardButtonGlyph")
            ).forEach(function (icon) {
                if (icon.style && !icon.BHasClass("UnboundKeyboardGlyph")) {
                    style(icon, "washColor", active ? "#ACA395" : "#10130D");
                    // Settings also swaps mouse artwork on whole-row hover.
                    // The two extra buttons already do this in their own CSS.
                    if (index < 2 && icon.BHasClass("MouseButtonGlyph")) {
                        var cls = Object.keys(mouse).find(function (name) { return icon.BHasClass(name); });
                        if (cls) {
                            var asset = cls.toLowerCase().replace("button", "");
                            style(icon, "backgroundImage", 'url("s2r://panorama/images/glyphs/' +
                                asset + (active ? "_dark" : "") + '.vsvg")');
                        }
                    }
                }
            });
        }
        function syncHighlight() {
            if (!row.IsValid()) return;
            // Bind to the key itself. The surrounding flow also contains OR,
            // the other keys and the add button. Snippets may change on edit.
            ids.forEach(function (id, i) {
                var button = row.FindChildTraverse(id);
                if (buttons[i] !== button) {
                    if (hovered === buttons[i]) hovered = null;
                    buttons[i] = button;
                    painted[i] = false;
                    if (!button) return;
                    button.SetPanelEvent("onmouseover", function () {
                        if (button !== buttons[i]) return;
                        hovered = button;
                        buttons.forEach(paintKey);
                    });
                    button.SetPanelEvent("onmouseout", function () {
                        if (button !== hovered) return;
                        hovered = null;
                        paintKey(button, i);
                    });
                }
                paintKey(button, i);
            });
        }
        return syncHighlight;
    }

    function watchStockRows(settings) {
        // Some binders populate after layout. Limit discovery to startup,
        // then refresh only the binder being entered, never its tooltip wrapper.
        var handlers = new Map();
        function attach() {
            if (!settings.IsValid()) return;
            eachBindingRow(settings, function (row) {
                if (row.id === "MantleBinder") return;
                var sync = handlers.get(row);
                if (!sync) {
                    sync = keyHover(row, false);
                    handlers.set(row, sync);
                    row.SetPanelEvent("onmouseover", sync);
                }
                sync();
            });
        }
        attach();
        $.Schedule(0.1, attach);
        $.Schedule(0.5, attach);
    }

// @unified
// @shared jump_entry
// @endunified
    function extendRow(row, second, add) {
        // Keep the original binder and Reset together in the stock row.
        var first = row.FindChildTraverse("LabelFXContainer");
// @unified
        var layer = null;
// @legacyUnified
        var layer = find("AMKRowEditor");
// @endunified
        var groups = slots.map(function (slot) { return find("AMKSlot" + slot); });
        var syncHighlight = keyHover(row, true);
        function place() {
            var host = row.BHasClass("hasSecondaryBinding") ? second : first;
            if (groups[0].GetParent() === host) return;
            groups.forEach(function (group) {
                group.SetParent(host);
                if (host === second) host.MoveChildBefore(group, add);
            });
        }
        add.SetParent(second);
// @unified
        attachJumpEntry(row, first, second, add, groups);

// @legacyUnified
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
            listen(group.FindChild("AMKKey" + slots[i]), function () { open(i); });
        });

// @endunified
        function sync(report) {
// @unified
            if (!row.IsValid() || root.FindChildTraverse("MantleBinder") !== row) return;
// @legacyUnified
            if (!row.IsValid() || !layer.IsValid() || layer.BHasClass("AMKEditing")) return;
// @endunified
            place();
            syncHighlight();
            var state = bindings(row, report);
            refreshRow(state.keys);
            if (report && report.length) {
                $.Msg("[Jump] Keys row=" + report[0] + " collapsed=" + report[1] +
                    " multi=" + report[2] + " extras=" + (state.keys.filter(Boolean).join(",") || "-"));
            }
        }
        var report = [];
// @memory
        // The old hover trace would include restored key names.
        report = null;
// @endmemory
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

    // Both stock action labels can contain formatting or an unresolved
    // dialog variable. Copy only the rendered name into our plain-text label.
    function actionName(label) {
        var text = label && label.text;
        if (!text) return "";
        text = text.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
        return /^#|\{[^}]*\}/.test(text) ? "" : text;
    }

    // Some shortcuts are scoped to a different input context. Keep those
    // owners for native rejections, but don't create a gameplay conflict
    // just because the same key is used in the shop or while spectating.
    function separateContext(id) {
        return /^Shop(?:PurchaseSearchMatch|FocusSearch|BrowseBuilds|TierUp|TierDown)Binder$/.test(id) ||
            /^ShopTab(?:Build|Recommended|AllItems|Weapon|Spirit|Vitality)Binder$/.test(id) ||
            /^(?:ToggleSpectator\w+Binder|SpectatorFOWTeam\w+|SpectatorPlayer\d+Binder|ToggleFreeCursor)$/.test(id) ||
            /^ToggleReplay(?:IncreaseSpeedBinder|DecreaseSpeedBinder|TogglePause)$/.test(id);
    }

    function nativeKeys(except) {
        var used = Object.create(null);
        var shared = Object.create(null);
        var settings = root.FindChildTraverse("SettingsBody");
        function scan(row) {
            if (row === except) return;
            var target = separateContext(row.id) ? shared : used;
            function include(key) {
                if (!key || key === "?") return;
                // Keep the key occupied even if the localized label isn't ready.
                var names = target[key] || (target[key] = []);
                var name = actionName(row.FindChildTraverse("title"));
                if (name && names.indexOf(name) < 0) names.push(name);
            }
            if (row.BHasClass("hasPrimaryBinding")) include(read(row.FindChildTraverse("keyboardMainGlyph")));
            if (row.BHasClass("hasSecondaryBinding")) include(read(row.FindChildTraverse("keyboardSecondaryGlyph")));
            // Include assigned extensions on any other row using this template.
            row.FindChildrenWithClassTraverse("AMKBound").forEach(function (group) {
                var icon = group.FindChildTraverse("AMKMouse");
                var text = group.FindChildTraverse("AMKText");
                if (icon && icon.visible) include(read(icon));
                else if (text && text.visible) include(read(text));
            });
        }
        if (settings) eachBindingRow(settings, scan);
        return { used: used, shared: shared };
    }

// @guarded
    // @save
// @original
    function save(row, opening, draft, owners) {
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
                if (allowed(key) && draft.indexOf(key) < 0 && (!owners[key] || owners[key].jump)) {
                    $.DispatchEvent("CitadelConCommand", 'unbind "' + key + '"');
                }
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
// @endguarded

    function extendPopup(row, layer, requested, opening) {
        var dialog = layer || panel;
// @capture
        // The native popup, paper and shadow have entrance animations.
        // Keep editor classes and temporary controls inside PopupContent.
        if (!layer) {
            var bindingsPanel = panel.FindChildTraverse("BindingsContainer");
            var content = bindingsPanel && bindingsPanel.GetParent();
            if (content && content.BHasClass("PopupContent") &&
                    content.FindChildTraverse("AMKConfirm") && content.FindChildTraverse("ConfirmBinding")) {
                dialog = content;
            }
        }
// @endcapture
        var closed = false;
        function find(id) { return dialog.FindChildTraverse(id); }
        function activeDialog() {
// @capture
            // A replacement can open before the previous panel disappears.
            // Ignore delayed focus, input and recorder work from the old edit.
            if (row && (!row.IsValid() || row.GetAttributeString("amk48_edit", "") !== opening.edit)) return false;
// @endcapture
            return !closed && panel.IsValid() && !panel.BHasClass("Hidden") &&
                (layer ? layer.BHasClass("AMKEditing") : isJump());
        }
        opening = opening || bindings(row);
// @guarded
        opening.edit = row && row.GetAttributeString("amk48_edit", "");
// @memory
        opening.session = memorySession();
        opening.requests = sessionRequests();
// @removal
        // Snapshot the account record before editing. A late read cannot
        // authorize removal of a key the player never saw.
        opening.restored = memoryPair() || [];
// @endremoval
        slotNotice(find(layer ? "AMKRowBindings" : "BindingsContainer"));
// @plan
        var notice = find("AMKSlotNotice");
        opening.report = function (text) {
            if (activeDialog()) explain(text);
        };
        function explain(text) {
            if (notice && notice.IsValid() && notice.text !== text) notice.text = text;
        }
// @endplan
// @endmemory
// @endguarded
        refreshRow(opening.keys);
        var draft = opening.keys.slice();
        var primary = layer ? row.FindChildTraverse("keyboardMainGlyph") : find("PrimaryDisplayGlyph");
        var secondary = layer ? row.FindChildTraverse("keyboardSecondaryGlyph") : find("SecondaryDisplayGlyph");
        var original = row ? [
            row.BHasClass("hasPrimaryBinding") ? read(row.FindChildTraverse("keyboardMainGlyph")) : "",
            row.BHasClass("hasSecondaryBinding") ? read(row.FindChildTraverse("keyboardSecondaryGlyph")) : ""
        ] : [read(primary), read(secondary)];
        var confirm = find("AMKConfirm");
// @unified
        var resetExtras = find("AMKReset");
// @legacyUnified
        var resetExtras = layer && find("AMKReset");
// @endunified
        var recording = !!layer;
        var entry = null;
        var capture = null;
        // After the popup starts recording, the selected field and the
        // physical listener can differ. Keep all four visible values separate.
        var pairDraft = original.slice();
        var blocked = ["", "", "", ""];
// @inputFix
        // Only paint an identifiable rejected key. Keep these faces out of
        // the drafts, duplicate checks, ownership checks and save plan.
        var rejectedFaces = ["", "", "", ""];
        function rejectedFace(key, typed) {
            if (!key || (typed && key.length !== 1)) return "";
            if (!typed && (key === "?" || key === "mouse1" || allowed(key))) return "";
            return /^(?:[!-~]|[a-z][a-z0-9 ]{1,11})$/.test(key) ? key : "";
        }

        function unsupportedKey(i, key, recorder) {
            blocked[i] = "unsupported";
            rejectedFaces[i] = rejectedFace(key, !recorder);
            if (!recorder || key) return;
            // InvalidBinding can precede its label. Block immediately and
            // allow a late label to affect only this unchanged preview.
            var edit = draft;
            function checkLabel(left) {
                if (!canConfirm() || capture || !recording || draft !== edit || blocked[i] !== "unsupported") return;
                var label = read(recorder.glyph);
                if (!label && left) return $.Schedule(1 / 30, function () { checkLabel(left - 1); });
                rejectedFaces[i] = rejectedFace(label, false);
                if (rejectedFaces[i]) draw();
            }
            $.Schedule(1 / 30, function () { checkLabel(3); });
        }

// @endinputFix
        // A native conflict can identify an occupied key outside the visible
        // Settings rows. Retyping that key must not bypass the rejection.
        var denied = Object.create(null);
// @removal
        opening.denied = denied;
// @endremoval
        // Never forget a positive conflict during this dialog just because
        // the next lookup times out or a different snapshot lacks the key.
        var owners = Object.create(null);
        var warnings = slots.map(function (slot) {
            return find("AMKBinding" + slot).FindChildrenWithClassTraverse("AMKConflict")[0];
        });
        var pendingClear = null;
// @oneclick
        // On a normal pointer handoff only the second draft is scratch.
        // Keep the primary intact so a matching pair can go back to Valve.
        var secondaryOnly = false;
        var secondaryWasVisible = false;
        var addWasHidden = false;
        var savedControls = [];
        var watchGeneration = 0;
// @endoneclick
// @confirm
        var refreshNative = false;
        function canConfirm() {
// @capture
            return activeDialog() && opening.session !== "!" && opening.session === memorySession();
// @legacyCapture
            if (!activeDialog() || opening.session === "!" || opening.session !== memorySession()) return false;
            return !row || (row.IsValid() && row.GetAttributeString("amk48_edit", "") === opening.edit);
// @endcapture
        }
// @endconfirm

        // The hidden native glyphs are temporary recorders, never a fifth key.
        var copies = layer ? [find("AMKDisplay1"), find("AMKDisplay2")] :
            [find("AMKPrimary"), find("AMKSecondary")];
        function warningText(names) {
            return $.Localize("#Citadel_KeybindConflict") + (names.length ? "\n" + names.join("\n") : "");
        }
        function originalWarning(r, text) {
            if (text && !r.warning) {
                r.warning = $.CreatePanel("Label", r.group, "AMKOwner");
                r.warning.AddClass("AMKConflict");
            }
            if (r.warning) {
                r.warning.text = text;
                r.warning.SetHasClass("AMKShowOwner", !!text);
            }
        }
        // CitadelKeyboardGlyph paints custom keys green in its own layout.
        // Use its stock red state on the inner key only. The field and group
        // use AlreadyBound for real game rejections, which occupied() reads.
        function paintOriginal(r, conflict) {
            var main = r.glyph.FindChildTraverse("MainGlyph");
            if (!main) return;
            // Never claim or remove a mark that the game supplied.
            if (main.BHasClass("AlreadyBound") && !main.BHasClass("AMKConflictKey")) return;
            main.SetHasClass("AMKConflictKey", conflict);
            main.SetHasClass("AlreadyBound", conflict);
        }
        function pairChanged() {
            return pairDraft[0] !== original[0] || pairDraft[1] !== original[1];
        }
        function nativeChanged() {
            return read(primary) !== original[0] || read(secondary) !== original[1];
        }
        function extraChanged() {
            return draft[0] !== opening.keys[0] || draft[1] !== opening.keys[1];
        }
// @guarded
        var lastOwnerKeys;
        function draw(force) {
// @original
        function draw() {
// @endguarded
            var pair = recording ? pairDraft : [read(primary), read(secondary)];
// @plan
// @removal
            var interrupted = !extraChanged() || opening.interrupted ? interruptedNotice(opening.session) : "";
            explain(interrupted || jumpNotice());
// @legacyRemoval
            var plan = jumpPlan(opening.keys, draft);
            var interrupted = !plan.changed || opening.interrupted ? interruptedNotice(opening.session) : "";
            explain(interrupted || jumpNotice(plan, layer || (!recording && nativeChanged()), opening.requests));
// @endremoval
// @endplan
            var keys = pair.concat(draft).map(function (key, i) {
                // A native rejection with no new glyph cannot identify a key.
                return blocked[i] === "conflict" ? "" : key;
            });
            var duplicates = keys.map(function (key) {
                return !!key && key !== "?" && keys.indexOf(key) !== keys.lastIndexOf(key);
            });
            var duplicate = duplicates.some(Boolean);
            var rows = nativeKeys(row);
// @guarded
            var signature = keys.join("|");
            checkSavedOwners(keys.concat(opening.keys), owners, row, !force && lastOwnerKeys === signature);
            lastOwnerKeys = signature;
// @original
            checkSavedOwners(keys.concat(opening.keys), owners);
// @endguarded
            function external(key, native) {
                // Preserve existing shared defaults such as Space on both
                // Jump and Zipline. Duplicates within Jump are checked above.
                if (!key || key === "?" || (native && original.indexOf(key) >= 0)) return null;
                var refusal = denied[key];
                var names = rows.used[key];
                if (refusal && refusal.name) names = [refusal.name];
                else if (refusal && !names) names = rows.shared[key] || [];
                else if (!native && original.indexOf(key) >= 0 && !refusal) names = null;
                var command = owners[key];
// @promotion
                // An extra moving to a native slot can still read as Jump.
                // Other commands, conflicts and duplicates remain vetoes.
                var moving = native && trackedExtra(opening, key) && draft.indexOf(key) < 0;
                if (command && (!command.jump || (native && !moving))) {
// @legacyPromotion
                if (command && (!command.jump || native)) {
// @endpromotion
                    var name = command.jump ? $.Localize("#citadel_keybind_mantle") : command.name;
                    if (!names || names.indexOf(name) < 0) names = (names || []).concat(name);
                }
                return names;
            }
            var blockedOriginal = false;
            var caps = recording ? copies : [primary, secondary];
            caps.forEach(function (cap, n) {
                var recorder = recorders[n];
                var stock = !recording && occupied(recorder);
                var names = external(keys[n], true);
                // Keep the native owner's label and Bind Anyway behavior
                // when the game is already handling this Settings conflict.
                var supplement = names && (!stock || owners[pair[n]]);
                if (supplement || blocked[n]) blockedOriginal = true;
                var warning = blocked[n] === "unsupported" ? "Unsupported key" :
                    (supplement || blocked[n] ? warningText(names || []) : "");
                if (recorder) originalWarning(recorder, warning);
                else {
                    var group = find("AMKBinding" + (n + 1));
                    group.FindChildrenWithClassTraverse("AMKConflict")[0].text = warning;
                    group.SetHasClass("AlreadyBound", !!warning);
                }
                var conflict = !!(duplicates[n] || stock || supplement);
                if (recorder) paintOriginal(recorder, !recording && conflict);
                if (recording) {
// @inputFix
                    var preview = blocked[n] === "unsupported" && rejectedFaces[n];
                    show(cap, preview || keys[n], n ? secondary : primary);
                    if (preview) conflict = true;
// @legacyInputFix
                    show(cap, keys[n], n ? secondary : primary);
// @endinputFix
                    cap.SetHasClass("AlreadyBound", conflict);
                }
                cap.SetHasClass("AMKConflictKey", conflict);
// @tint
                // Let the stock red state take effect in this same draw.
// @idle
                if (recorder && !recording) showIdleKey(recorder, pair[n]);
// @direct
                if (recorder && !recording) tintNativeKey(recorder);
// @endidle
// @endtint
            });

            var valid = !duplicate && !blockedOriginal;
            slots.forEach(function (slot, i) {
                var key = keys[i + 2];
                var names = external(key, false);
                var conflict = duplicates[i + 2] || !!names;
                var unsupported = blocked[i + 2] === "unsupported";
                var group = find("AMKBinding" + slot);
                if (conflict || blocked[i + 2]) valid = false;
                if (warnings[i]) {
                    warnings[i].text = unsupported ? "Unsupported key" :
                        (conflict || blocked[i + 2] ? warningText(names || []) : "");
                }
                group.SetHasClass("AlreadyBound", conflict || blocked[i + 2] === "conflict");
                group.SetHasClass("AMKUnsupported", unsupported);
                var cap = find("AMKDisplay" + slot);
// @inputFix
                var preview = unsupported && rejectedFaces[i + 2];
                cap.SetHasClass("AMKConflictKey", conflict || !!preview);
                find("AMKClear" + slot).enabled = !!key || !!blocked[i + 2];
                show(cap, preview || key);
// @legacyInputFix
                cap.SetHasClass("AMKConflictKey", conflict);
                find("AMKClear" + slot).enabled = !!key || !!blocked[i + 2];
                show(cap, key);
// @endinputFix
            });
            if (resetExtras) resetExtras.enabled = draft.some(Boolean) || blocked.slice(2).some(Boolean);
// @confirm
            // An activation can see a transient rejection between samples.
            // Recheck once even if the next sample matches the previous one.
            if (force) refreshNative = true;
            // A focused field is still a valid selection. Ignore the two
            // disposable recorder glyphs when comparing the visible draft.
            var nativeEdit = !recording && nativeChanged();
            var rejected = !recording && (recorders.some(invalid) || recorders.some(occupied));
            var unchanged = !nativeEdit && !pairChanged() && !extraChanged();
            // Two unreadable native values ("?") need not be the same binding.
            // In that case leave an original-only submission to Deadlock.
            var closeOnly = unchanged && (recording || pair.indexOf("?") < 0);
            confirm.enabled = valid && !rejected && (closeOnly ||
                (!opening.preview && !pairChanged() && extraChanged() &&
                 (!nativeEdit || find("ConfirmBinding").enabled)));
// @plan
            if (opening.interrupted) confirm.enabled = false;
// @endplan
            dialog.SetHasClass("AMKConfirmReady", !recording && closeOnly);
// @unconfirmed
            // A live stock draft can only be submitted through the game's
            // own enabled Confirm. Never submit either disposable recorder.
            // The + editor and a borrowed listener can preview an original
            // replacement. Neither owns a stock pair that can safely save it.
            var ready = recording || (!recorders.some(active) && !recorders.some(invalid) &&
                !recorders.some(occupied) && (!nativeChanged() || find("ConfirmBinding").enabled));
            confirm.enabled = valid && !capture && !pairChanged() && extraChanged() && ready;
// @endconfirm
            // Borrow the stock button's position while the extras need validation.
            var guard = !valid || extraChanged();
// @memory
            // A stale restored label can still be cleared. It must not
            // disable an unrelated stock-only edit. Keep all vetoes on
            // newly selected keys and on edits touching either extra.
            if (guard && !recording && !extraChanged() && !blockedOriginal && !blocked.some(Boolean)) {
                guard = pair.some(function (key, i) {
                    return duplicates[i] && (key !== original[i] || pair[0] === pair[1]);
                }) || draft.some(function (key, i) {
                    return opening.requests.indexOf(key) >= 0 && hasConflict(i + 2);
                });
            }
// @endmemory
// @confirm
            // Neither a native conflict nor an invalid input can fall
            // through to the stock Bind Anyway action.
// @plan
            if (opening.interrupted) guard = true;
// @endplan
            guard = guard || rejected;
// @endconfirm
            dialog.SetHasClass("AMKDuplicate", !recording && guard);
// @confirm
            return guard || closeOnly;
// @unconfirmed
            return guard;
// @endconfirm
        }

        // Only the first two indices exist in the game. Disable the stock save
        // path BEFORE using either native draft as a disposable recorder.
        function editExtras() {
            if (!activeDialog()) return false;
            if (recording) return true;
            if (nativeChanged()) return false;
// @steady
            // The popup is already open. Retire its entrance animation once,
            // before changing controls or clearing the native recorder drafts.
            if (dialog !== panel) panel.AddClass("AMKSteadyCapture");
// @endsteady
            var nativeConfirm = find("ConfirmBinding");
            nativeConfirm.enabled = false;
            nativeConfirm.visible = false;
// @oneclick
            // The existing guarded handler rejects every activation while
            // recording. Keep it installed for a possible return to stock.
// @legacyOneclick
            nativeConfirm.SetPanelEvent("onactivate", function () {});
// @endoneclick
            // Keep stock Clear and Reset away from the temporary recorder.
            ["ClearBinding1", "ClearBinding2", "AddSecondaryBindingPanel", "ResetBinding"].forEach(function (id) {
                var control = find(id);
// @oneclick
                savedControls.push({ panel: control, hit: control.hittest, children: control.hittestchildren });
// @endoneclick
                control.hittest = control.hittestchildren = false;
            });
            recorders.forEach(function (r, n) {
                // Leave the XML capture action on the underlying field for
                // delayed native activation. Only physical clicks hit this cover.
// @oneclick
// @inputFix
                // The borrowed secondary can swallow a click on its own
                // children. Put its target beside it in the same BindingRow.
                // InputField supplies the field dimensions, AMKReturn keeps
                // the transparent button out of flow and off the trash icon.
                var host = n === 1 ? r.field.GetParent() : r.field;
                var hit = host.FindChild("AMKReturn" + (n + 1)) ||
                    $.CreatePanel("Button", host, "AMKReturn" + (n + 1));
                r.hit = hit;
                if (n === 1) hit.AddClass("InputField");
// @legacyInputFix
                var hit = r.field.FindChild("AMKReturn" + (n + 1)) ||
                    $.CreatePanel("Button", r.field, "AMKReturn" + (n + 1));
// @endinputFix
                hit.visible = true;
// @legacyOneclick
                var hit = $.CreatePanel("Button", r.field, "AMKReturn" + (n + 1));
// @endoneclick
                hit.AddClass("AMKReturn");
// @warning
// @inputFix
                if (n === 1) {
                    hit.SetPanelEvent("onmouseover", function () { r.over = true; });
                    hit.SetPanelEvent("onmouseout", function () {
                        r.over = false;
                        if (capture) capture.pressedSecond = false;
                    });
                    hit.SetPanelEvent("onmousedown", function () {
                        noteNavigationPress();
                        if (capture && capture.index >= 2 && !capture.input) capture.pressedSecond = true;
                    });
                    hit.SetPanelEvent("onactivate", selectSecond);
                    return;
                }
// @endinputFix
                hit.SetPanelEvent("onmousedown", noteNavigationPress);
// @endwarning
                hit.SetPanelEvent("onactivate", function () { start(n); });
            });
// @capture
            dialog.SetHasClass("AMKKeepSecondary", !!original[1]);
            dialog.AddClass("AMKRecording");
// @legacyCapture
            panel.SetHasClass("AMKKeepSecondary", !!original[1]);
            panel.AddClass("AMKRecording");
// @endcapture
// @tint
            recorders.forEach(clearNativeTint);
// @endtint
            recording = true;
            draw();
            return true;
        }

// @capture
        function stop(keepSelection) {
// @legacyCapture
        function stop() {
// @endcapture
            capture = null;
            if (entry) entry.visible = false;
            for (var n = 0; n < 4; ++n) {
// @capture
                if (n === keepSelection) continue;
// @endcapture
                if (recorders[n]) recorders[n].group.RemoveClass("AMKSelected");
                else {
                    find("AMKBinding" + (n + 1)).RemoveClass("Active");
                    find("AMKField" + (n + 1)).RemoveClass("ShowCursor");
                }
            }
        }

        function indicate(n) {
            if (recorders[n]) recorders[n].group.AddClass("AMKSelected");
            else {
                find("AMKBinding" + (n + 1)).AddClass("Active");
                find("AMKField" + (n + 1)).AddClass("ShowCursor");
            }
        }

        function hasConflict(i) {
// @inputFix
            if (blocked[i] === "unsupported" && rejectedFaces[i]) return false;
// @endinputFix
            return (copies[i] || find("AMKDisplay" + (i + 1))).BHasClass("AMKConflictKey");
        }

        function dismiss() {
            if (closed || !layer.BHasClass("AMKEditing")) return;
            closed = true;
            stop();
            layer.RemoveClass("AMKEditing");
            entry.text = "";
            if (row.IsValid() && !panel.BHasClass("Hidden")) row.SetFocus();
        }

// @oneclick
        // Return the real controls only when the primary stayed intact and
        // the secondary is the original key or a fresh, explicit slot 2 edit.
        // A preview, timeout or stale event must never authorize a native save.
        function returnMatchingPair(i, key, freshSecondary) {
            if (!secondaryOnly || pendingClear || !canConfirm() ||
                    !(i >= 2 && key === original[1] || i === 1 && freshSecondary) ||
                    pairDraft[0] !== original[0] || read(primary) !== original[0] ||
                    pairDraft[1] !== key || read(secondary) !== key ||
                    recorders.some(active) || recorders.some(occupied) || recorders.some(invalid)) return;
            recording = secondaryOnly = false;
            pairDraft = original.slice();
            if (secondaryWasVisible) recorders[1].group.RemoveClass("Hide");
            find("AddSecondaryBindingPanel").SetHasClass("Hide", addWasHidden);
            dialog.RemoveClass("AMKRecording");
            dialog.RemoveClass("AMKKeepSecondary");
            recorders.forEach(function (r, n) {
// @inputFix
                r.hit.visible = false;
                r.over = false;
// @legacyInputFix
                r.field.FindChild("AMKReturn" + (n + 1)).visible = false;
// @endinputFix
                copies[n].RemoveClass("AlreadyBound");
                copies[n].RemoveClass("AMKConflictKey");
                copies[n].RemoveClass("customBinding");
            });
            savedControls.forEach(function (control) {
                control.panel.hittest = control.hit !== false;
                control.panel.hittestchildren = control.children !== false;
            });
            savedControls = [];
            find("ConfirmBinding").visible = true;
            watchOriginals();
        }

// @endoneclick
// @oneclick
        function takeKey(key, freshSecondary) {
// @legacyOneclick
        function takeKey(key) {
// @endoneclick
            if (!capture || !activeDialog() || !allowed(key)) return;
            var i = capture.index;
            blocked[i] = "";
            if (i < 2) pairDraft[i] = key;
            else draft[i - 2] = key;
            stop();
// @oneclick
            returnMatchingPair(i, key, freshSecondary);
// @endoneclick
            draw();
// @oneclick
            if (hasConflict(i)) {
                if (i >= 2 || recording) focusEntry(i);
                return;
            }
// @legacyOneclick
            if (hasConflict(i)) return focusEntry(i);
// @endoneclick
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
            var text = entry.text;
            if (text === marker) return;
            // A focused TextEntry consumes Backspace. Losing the placeholder
            // represents that key even when the displayed slot started empty.
            if (!text) {
                if (capture.hasMarker) takeKey("backspace");
                return;
            }
            if (capture.hasMarker) text = text.replace(marker, "");
            setText(marker);
            capture.hasMarker = entry.text === marker;
            if (/^[a-zA-Z0-9 ]$/.test(text)) {
                takeKey(text === " " ? "space" : text.toLowerCase());
            } else {
                // Keep focus for a retry. Switching fields must not silently
                // accept the old draft after a rejected replacement.
// @inputFix
                unsupportedKey(capture.index, text);
// @legacyInputFix
                blocked[capture.index] = "unsupported";
// @endinputFix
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
// @capture
                function finishBlur() {
                    if (capture !== prior || !activeDialog() || (entry.BHasKeyFocus && entry.BHasKeyFocus())) return;
                    // A press on the blinking extra field can blur TextEntry
                    // before activation requests mouse and wheel capture.
                    if (prior.press) {
                        prior.press.blurred = finishBlur;
                        return;
                    }
                    stop();
                    draw();
                }
                $.Schedule(0, finishBlur);
// @legacyCapture
                $.Schedule(0, function () {
                    if (capture !== prior || !panel.IsValid() || (entry.BHasKeyFocus && entry.BHasKeyFocus())) return;
                    stop();
                    draw();
                });
// @endcapture
            }
            try { entry.SetPanelEvent("onblur", blurEntry); } catch (_) {}
        }

        function ensureEntry() {
            if (entry) return;
            var input = $.CreatePanel("TextEntry", dialog, "AMKEntry");
            input.hittest = false;
            useEntry(input);
        }

        function focusEntry(i) {
            ensureEntry();
            var current = capture = { index: i, input: true };
            setText("");
            entry.visible = true;
            if (entry.SetAcceptsFocus) entry.SetAcceptsFocus(true);
// @confirm
            // Focus alone leaves the last validation result intact.
// @unconfirmed
            confirm.enabled = false;
// @endconfirm
            function focus(attempt) {
                if (capture !== current || !panel.IsValid() || !activeDialog()) return;
                // Never let one press reach both the native recorder and a
                // text fallback after a delayed or rejected Clear.
                if (recorders.some(active)) {
                    if (attempt < 8) $.Schedule(1 / 30, function () { focus(attempt + 1); });
                    else { stop(); draw(); }
                    return;
                }
                var focused = entry.SetFocus();
                if (entry.BHasKeyFocus ? entry.BHasKeyFocus() : focused !== false) {
                    setText(marker);
                    current.hasMarker = entry.text === marker;
                    current.ready = true;
                    indicate(i);
                } else if (attempt < 8) {
                    $.Schedule(1 / 30, function () { focus(attempt + 1); });
                } else {
                    stop();
                    draw();
                    $.Msg("[Jump] Could not focus slot " + (i + 1) + ".");
                }
            }
            $.Schedule(0, function () { focus(0); });
        }

        var recorders = layer ? [] : [primary, secondary].map(function (glyph, n) {
            var id = n ? "SecondaryBinding" : "PrimaryBinding";
            return { glyph: glyph, field: find(id), group: find(id + "Container"),
                dupe: n ? "SecondaryDupeDisplayGlyph" : "PrimaryDupeDisplayGlyph" };
        });

        function active(r) {
            return r.group.BHasClass("Active") || r.field.BHasClass("ShowCursor");
        }

// @tint
// @idle
        // Reuse the non-interactive siblings already present for borrowed
        // recorders. The live glyph remains the source of every draft value.
        function clearNativeTint(r) {
            if (!r.idleKey) return;
// @focus
            if (r.field.IsValid()) r.field.RemoveClass(r.displayClass);
// @unfocused
            if (r.field.IsValid()) r.field.RemoveClass("AMKIdleKey");
// @endfocus
            r.idleKey = "";
        }

        // Game snippets can coexist while the displayed key changes.
        function visiblePart(glyph, part) {
            while (part && part !== glyph) {
                if (part.visible === false || part.BHasClass("Hide")) return false;
                part = part.GetParent();
            }
            return part === glyph;
        }

        function showIdleKey(r, key) {
            var copy = r.glyph === primary ? copies[0] : copies[1];
// @focus
            // Default Space fades gray in the native listener. Keep its
            // display copy during capture, even when the glyph starts to Hide.
            var focused = active(r);
            var eligible = focused ? key === "space" : !r.glyph.BHasClass("Hide");
            if (!copy || !eligible || !/^(?:[a-z0-9]|space|backspace)$/.test(key) ||
                    invalid(r) || occupied(r) ||
// @unfocused
            if (!copy || !/^(?:[a-z0-9]|space|backspace)$/.test(key) ||
                    active(r) || invalid(r) || occupied(r) || r.glyph.BHasClass("Hide") ||
// @endfocus
                    r.glyph.BHasClass("AMKConflictKey") || r.glyph.BHasClass("AlreadyBound") ||
                    r.glyph.BHasClass("BindKeyLeftUnbound") || r.glyph.BHasClass("BindKeyKeepsOtherBind")) {
                return clearNativeTint(r);
            }
            var main = r.glyph.FindChildTraverse("MainGlyph") || r.glyph;
            if (main.BHasClass("AlreadyBound") ||
                    !visiblePart(r.glyph, main.FindChildTraverse("KeyboardLetter")) ||
                    visiblePart(r.glyph, main.FindChildTraverse("KeyboardButtonImage"))) return clearNativeTint(r);
// @focus
            // Focus can move without a change to the underlying draft.
            var displayClass = focused ? "AMKFocusKey" : "AMKIdleKey";
            if (r.idleKey === key && r.displayClass === displayClass) return;
            clearNativeTint(r);
            r.displayClass = displayClass;
// @unfocused
            if (r.idleKey === key) return;
// @endfocus
            copy.hittestchildren = false;
            copy.AddClass("light");
            setGlyph(copy, key);
            r.idleKey = key;
// @focus
            r.field.AddClass(displayClass);
// @unfocused
            r.field.AddClass("AMKIdleKey");
// @endfocus
        }

        // One developer observation after the popup settles. No key names.
        var faceSamples = 0;
        function describeFace(r) {
// @focus
            if (r.field.BHasClass("AMKFocusKey")) return "focus";
// @endfocus
            if (r.field.BHasClass("AMKIdleKey")) return "copy";
            return active(r) ? "active" : "native";
        }
// @direct
        // The native glyph loads its own customBinding color. Only override
        // the main letter face. Leave the cursor, border and conflicts to
        // the existing controls.
        function clearNativeTint(r) {
            if (r.tinted && r.tinted.IsValid()) r.tinted.ClearPropertyFromCode("background-color");
            r.tinted = null;
        }

        function tintNativeKey(r) {
            var main = r.glyph.FindChildTraverse("MainGlyph");
            var face = main && main.FindChild("KeyboardKey");
            if (!face || !face.style || typeof face.ClearPropertyFromCode !== "function" ||
                    !face.FindChild("KeyboardLetter") ||
                    r.glyph.BHasClass("HasModifierKey") || invalid(r) || occupied(r) ||
                    r.glyph.BHasClass("AlreadyBound") || main.BHasClass("AlreadyBound") ||
                    r.glyph.BHasClass("AMKConflictKey")) return clearNativeTint(r);
            // Match brandGreen and keybindHousingBGColor at the project pin.
            var color = active(r) ? "#5FE69E" : "#ACA395";
            if (face === r.tinted && color === r.tintColor) return;
            if (face !== r.tinted) clearNativeTint(r);
            face.style.backgroundColor = color;
            r.tinted = face;
            r.tintColor = color;
        }
// @endidle

// @endtint
        function invalid(r) {
            return r.field.BHasClass("InvalidBinding") || r.group.BHasClass("InvalidBinding");
        }

        function occupied(r) {
            return r.group.BHasClass("AlreadyBound") || r.field.BHasClass("AlreadyBound");
        }

        function dupeKey(r) {
            return read(r.group.FindChildTraverse(r.dupe));
        }

        function rejectKey(r, key) {
            var refusal = denied[key] = { name: "" };
            // ExistingBinding is repeated in the two native groups and may
            // populate after the key. Only take a label for this exact key.
            function details(attempt) {
                if (!activeDialog() || denied[key] !== refusal || !occupied(r) ||
                        (attempt && pairDraft.concat(draft).indexOf(key) < 0)) return;
                if (dupeKey(r) === key) refusal.name = actionName(r.group.FindChildTraverse("ExistingBinding"));
                if (refusal.name) {
                    if (attempt) draw();
                } else if (attempt < 5) {
                    $.Schedule(1 / 30, function () { details(attempt + 1); });
                }
            }
            details(0);
            takeKey(key);
        }

        // Valve owns both original drafts and their validation. Track changes
        // while the Jump popup is visible and check again at activation, even
        // if the player pressed Confirm before the next scheduled sample.
        function watchOriginals() {
// @oneclick
            var generation = ++watchGeneration;
// @endoneclick
            var button = find("ConfirmBinding");
            button.SetPanelEvent("onactivate", function () {
// @confirm
                if (recording || !canConfirm() || !button.enabled || !button.visible || draw(true)) return;
// @unconfirmed
// @memory
                if (opening.session === "!" || opening.session !== memorySession()) return;
// @endmemory
                if (recording || !activeDialog() || !button.enabled || !button.visible ||
                        draw() || recorders.some(invalid)) return;
// @endconfirm
                $.DispatchEvent("CitadelConfirmKeyBind", button);
            });
            function returnToStock() {
                if (recording || !activeDialog()) return;
                draft = draft.slice();
                stop();
                draw();
            }
            recorders.forEach(function (r) {
                r.field.SetPanelEvent("onmousedown", returnToStock);
            });
            var last;
            function sample() {
// @oneclick
                if (generation !== watchGeneration) return;
// @endoneclick
// @tint
                if (recording || !activeDialog()) return recorders.forEach(clearNativeTint);
// @untinted
                if (recording || !activeDialog()) return;
// @endtint
                if (capture && recorders.some(active)) returnToStock();
                var state = [read(primary), read(secondary), occupied(recorders[0]), occupied(recorders[1]),
                    recorders.some(active), recorders.some(invalid), button.enabled];
// @confirm
                if (last && (refreshNative || state.some(function (value, i) { return value !== last[i]; }))) {
                    refreshNative = false;
// @unconfirmed
                if (last && state.some(function (value, i) { return value !== last[i]; })) {
// @endconfirm
                    // Invalidate a pending removal check on a native edit too.
                    if (state[0] !== last[0] || state[1] !== last[1]) draft = draft.slice();
                    draw();
                }
// @tint
                // Switching directly between native fields leaves some(active)
                // true. A new snippet can also carry the same text.
// @idle
                showIdleKey(recorders[0], state[0]);
                showIdleKey(recorders[1], state[1]);
                if (++faceSamples === 7) $.Msg("[Jump] J48 popup=" + recorders.map(describeFace).join(","));
// @direct
                recorders.forEach(tintNativeKey);
// @endidle
// @endtint
                last = state;
                $.Schedule(1 / 30, sample);
            }
            sample();
        }

// @oneclick
        // A recorder cannot detect its own current key. Disarm native save
        // before clearing scratch drafts. An idle listener needs only #2.
// @legacyOneclick
        // The popup rejects its own second copy of a key and reports no
        // change for the key already in the recorder. Empty both disposable
        // drafts, secondary first to avoid shifting it, only after the native
        // save path is disarmed. The visible pair and saved keys stay intact.
// @endoneclick
        function prepareRecorder(request, ready) {
            function settle() {
// @capture
                if (capture !== request || !canConfirm() || !recording ||
                        !dialog.BHasClass("AMKRecording") || find("ConfirmBinding").visible) return;
// @legacyCapture
                if (capture !== request || !activeDialog() || !recording ||
                        !panel.BHasClass("AMKRecording") || find("ConfirmBinding").visible) return;
// @endcapture
// @oneclick
                var n = read(secondary) ? 1 : !secondaryOnly && read(primary) ? 0 : -1;
// @legacyOneclick
                var n = read(secondary) ? 1 : read(primary) ? 0 : -1;
// @endoneclick
                if (pendingClear && !read(recorders[pendingClear.index].glyph)) pendingClear = null;
                if (n < 0) return ready();
                if (!pendingClear) {
                    var button = find("ClearBinding" + (n + 1));
                    if (!button) return focusEntry(request.index);
                    pendingClear = { index: n, waits: 0 };
                    try { $.DispatchEvent("CitadelClearSingleKeybinding", button, n); }
                    catch (_) { pendingClear.waits = 8; }
                    if (!read(recorders[n].glyph)) return settle();
                }
                // A late response must not be mistaken for input in another
                // field. Reuse the plus editor's keyboard path on timeout.
                if (++pendingClear.waits > 8) return focusEntry(request.index);
                $.Schedule(1 / 30, settle);
            }
            settle();
        }

// @warning
        // A click can reach the borrowed recorder before the destination
        // activates. Only a field or trash button can start this handoff.
        function noteNavigationPress() {
            if (capture && !capture.input && activeDialog()) capture.pressFrames = 15;
        }

// @endwarning
// @inputFix
        // A native mouse response and the actual button activation can
        // arrive in either order. Keep just one listener for this gesture.
        function selectSecond() {
            if (!recording || !canConfirm() || (capture && capture.returning)) return;
            if (capture && capture.index >= 2 && !capture.input && active(recorders[1])) {
                // Use the same focus transfer as the first click into an
                // extra slot. The old recorder cannot authorize a new edit.
                releaseListener();
            }
            start(1);
        }

        function releaseListener() {
            ensureEntry();
            entry.visible = true;
            if (entry.SetAcceptsFocus) entry.SetAcceptsFocus(true);
            entry.SetFocus();
        }

// @endinputFix
        function start(i) {
// @capture
            if (!canConfirm() || !editExtras()) return;
// @inputFix
            var returning = i === 1 && capture && !capture.input && capture.index >= 2;
// @endinputFix
            var previousRecorder = capture && capture.recorder;
            // Invalidate the old listener, but keep an already selected extra
            // lit while the native drafts clear. A new field waits for readiness.
            stop(!layer && i >= 2 && capture && capture.index === i ? i : -1);
// @legacyCapture
            if (!editExtras()) return;
            var previousRecorder = capture && capture.recorder;
            stop();
// @endcapture
            // An earlier Confirm may still be checking a removal. Editing
            // again invalidates it even if the same value is re-entered.
            draft = draft.slice();
            var slot = i + 1;
            var correcting = blocked[i] === "conflict" || hasConflict(i);
            // Switching from a live recorder to a red slot must reuse that
            // recorder. A TextEntry cannot take a key while it is listening.
// @oneclick
            // Explicitly selecting a red extra must accept mouse input too.
            if (layer || (i < 2 && correcting && !recorders.some(active))) return focusEntry(i);
// @legacyOneclick
            if (layer || (correcting && !recorders.some(active))) return focusEntry(i);
// @endoneclick
            var rejected, bound, previousDupe;
            var conflictIndex = -1;
            var conflictFrames = 0;
            var pendingKey = "";
            var lastActive = -1;
            var stale = ["", ""];
            var request = capture = { index: i };
// @inputFix
            request.returning = returning;

            // If the old listener releases just after activation, re-arm
            // once. Only a fresh, empty secondary may authorize native save.
            function rearm() {
                request.rearmed = true;
                request.recorder = undefined;
                request.armedSecondary = request.requestedSecondary = false;
                lastActive = -1;
                pendingKey = "";
                prepareRecorder(request, listen);
            }
// @endinputFix
// @confirm
            // Focus alone leaves the last validation result intact.
// @unconfirmed
            confirm.enabled = false;
// @endconfirm
            $.Msg("[Jump] Listening for slot " + slot + " in Bind Hotkey.");

            // Clicking Space or J may already have started capture. Asking for
            // it again can stop it. Watch both fields even after switching slots.
            function sample(attempt) {
// @capture
                if (capture !== request || !activeDialog()) return;
// @legacyCapture
                if (capture !== request || !panel.IsValid() || panel.BHasClass("Hidden") || !isJump()) return;
// @endcapture
// @warning
                // The old rejection may arrive after activation, before this
                // request has even asked the game to listen.
                if (!attempt && recorders[previousRecorder] && invalid(recorders[previousRecorder])) {
                    rejected[previousRecorder] = true;
                }
                if (request.pressFrames) --request.pressFrames;
// @endwarning
                var listener = recorders.findIndex(active);
                if (listener >= 0) request.recorder = listener;
                var current = recorders.map(function (r, n) {
// @oneclick
                    if (secondaryOnly && n === 0) return "";
// @endoneclick
                    var key = read(r.glyph);
                    // A delayed glyph from a previous field can arrive while
                    // the next field is already listening. Quarantine just that
                    // value, even if the new recorder subsequently loses focus.
                    if (n !== request.recorder && (listener >= 0 || previousRecorder === n)) stale[n] = key;
                    if (key === stale[n]) return "";
                    stale[n] = "";
                    return key;
                });
                if (current[0] && current[1]) {
                    stop();
                    draw();
                    return;
                }
// @oneclick
                // A late glyph seen while the listener still waits cannot
                // authorize a mixed save when focus subsequently disappears.
// @inputFix
                var returningClick = request.returning && !request.rearmed && attempt <= 6;
                if (request.requestedSecondary && listener >= 0 && current[1] &&
                        !(returningClick && current[1] === "mouse1")) request.earlyGlyph = true;
// @legacyInputFix
                if (request.requestedSecondary && listener >= 0 && current[1]) request.earlyGlyph = true;
// @endinputFix
// @endoneclick
                var changed = current.findIndex(Boolean);
// @inputFix
                // Hover alone cannot change selection. Snapshot the target
                // when the recorder first supplies the navigation click.
                if (i >= 2 && current[changed] === "mouse1" && pendingKey !== "mouse1") {
                    request.clickedSecond = recorders[1].over || (request.pressedSecond && request.pressFrames);
                }
// @endinputFix
                // A late rejection on the old recorder must not blacklist
                // whatever the currently selected field happens to capture.
                var index = changed >= 0 ? changed : request.recorder;
                var fieldState = recorders[index];
// @warning
                // Once an outgoing InvalidBinding clears, the next rejection
                // belongs to this request even if the same recorder is reused.
                if (fieldState && !invalid(fieldState)) rejected[index] = false;
// @endwarning
                var failed = fieldState && !rejected[index] && invalid(fieldState);
                if (fieldState && !bound[index] && occupied(fieldState)) conflictIndex = index;
                var conflict = index >= 0 && conflictIndex === index;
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
// @warning
                    // The popup may consume a left click before a control sees
                    // it. It can never be a binding here. Keep existing vetoes.
                    if (key === "mouse1") {
// @inputFix
                        if (returningClick) {
                            if (listener < 0) return rearm();
                            // A click glyph can arrive before the listener lets go.
                            $.Schedule(1 / 30, function () { sample(attempt + 1); });
                            return;
                        }
                        if (request.clickedSecond) return selectSecond();
// @endinputFix
                        stop();
                        draw();
                        return;
                    }
                    // A rejection without an identifiable key can also be a
                    // duplicate. Wait for activation to supersede this request.
                    // A cancelled press still runs normal validation after 0.5s.
                    if (request.pressFrames && !conflict && (!key || key === "?")) {
                        $.Schedule(1 / 30, function () { sample(attempt + 1); });
                        return;
                    }
// @endwarning
                    if (!r && conflict) {
                        var other = dupeKey(fieldState);
                        if (allowed(other) && other !== previousDupe[index]) {
                            r = fieldState;
                            key = other;
                        }
                    }
                    if (failed || (r && (invalid(r) || !allowed(key)))) {
// @inputFix
                        unsupportedKey(i, key, r || fieldState);
// @legacyInputFix
                        blocked[i] = "unsupported";
// @endinputFix
                        $.Msg("[Jump] Deadlock rejected an unsupported key for slot " + slot + ".");
                    } else if (conflict || (r && occupied(r))) {
                        $.Msg("[Jump] Deadlock found a conflict for slot " + slot + ".");
                        if (r && allowed(key)) {
                            return rejectKey(r, key);
                        }
                        blocked[i] = "conflict";
                    } else {
// @oneclick
                        takeKey(key, changed === 1 && request.armedSecondary && !request.earlyGlyph && request.recorder === 1);
// @legacyOneclick
                        takeKey(key);
// @endoneclick
                        $.Msg("[Jump] Slot " + slot + " received " + key.toUpperCase() +
                            " from native field " + (changed + 1) + ".");
                        return;
                    }
                    stop();
                    draw();
                    if (blocked[i] === "conflict") focusEntry(i);
                    return;
                }
// @inputFix
                // A targeted press may release capture without a glyph or
                // activation. A plain blur anywhere else keeps J untouched.
                if (listener < 0 && lastActive >= 0) {
                    // Wait the usual five samples for a late mouse button
                    // or wheel event before treating a press as a silent click.
                    if (request.pressedSecond && request.pressFrames && attempt - lastActive >= 5) return selectSecond();
                    if (returningClick && !request.requestedSecondary) return rearm();
                }
// @endinputFix
                if (lastActive < 0 && (attempt === 0 || attempt === 6) && !recorders.some(active)) {
// @oneclick
                    var index = secondaryOnly ? 1 : 0;
                    request.requestedSecondary = secondaryOnly && i === 1;
// @legacyOneclick
                    var index = 0;
// @endoneclick
// @capture
                    if (!canConfirm()) return;
// @endcapture
                    var field = recorders[index].field;
                    try {
                        if (attempt === 0) $.DispatchEvent("CitadelCaptureBinding", field, index);
                        else $.DispatchEvent("Activated", field, "mouse");
                    } catch (error) {
// @guarded
                        uiLog("capture=failed slot=" + slot);
// @original
                        $.Msg("[Jump] Capture request failed for slot " + slot + ". " + error);
// @endguarded
                    }
                }
                var selected = recorders.findIndex(active);
                if (selected >= 0) {
// @oneclick
                    if (request.requestedSecondary && selected === 1 && !read(secondary) &&
                            !invalid(recorders[1]) && !occupied(recorders[1])) request.armedSecondary = true;
// @endoneclick
                    request.recorder = selected;
                    if (lastActive < 0) {
                        indicate(i);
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
// @inputFix
            function listen() {
                rejected = recorders.map(invalid);
                bound = recorders.map(occupied);
                previousDupe = recorders.map(dupeKey);
                $.Schedule(0, function () { sample(0); });
            }
            // Include a final mouse glyph delivered in the activation frame
            // in the scratch clear, before asking for a fresh slot 2 edit.
            if (returning) $.Schedule(0, function () { prepareRecorder(request, listen); });
            else prepareRecorder(request, listen);
// @legacyInputFix
            prepareRecorder(request, function () {
                rejected = recorders.map(invalid);
                bound = recorders.map(occupied);
                previousDupe = recorders.map(dupeKey);
                $.Schedule(0, function () { sample(0); });
            });
// @endinputFix
        }

// @oneclick
// @unified
        var selectOnOpen;
// @endunified
        slots.forEach(function (slot, i) {
            var field = find("AMKField" + slot);
            if (!layer) field.SetPanelEvent("onmousedown", function () {
// @warning
                noteNavigationPress();
// @endwarning
                if (recording || !activeDialog() || capture || !recorders.some(active)) return;
                // Allow the original listener to release before activation.
// @inputFix
                releaseListener();
// @legacyInputFix
                ensureEntry();
                entry.visible = true;
                if (entry.SetAcceptsFocus) entry.SetAcceptsFocus(true);
                entry.SetFocus();
// @endinputFix
                $.Schedule(0.5, function () {
                    if (activeDialog() && !capture) entry.visible = false;
                });
            });
// @unified
            function selectExtra(onOpen) {
                if (!canConfirm()) return;
// @legacyUnified
            field.SetPanelEvent("onactivate", function () {
                if (!canConfirm()) return;
// @endunified
                if (recording) return start(i + 2);
                // A pending native edit must never be used as scratch.
                if (nativeChanged() || recorders.some(invalid) || recorders.some(occupied)) {
                    stop();
                    draft = draft.slice();
                    focusEntry(i + 2);
                    draw();
                    return;
                }
// @unified
                // An opening click on the secondary may keep its listener
                // through the focus change. Preserve the unchanged primary
                // in that case as well. A later save still needs fresh input.
                secondaryOnly = (onOpen === true ? !active(recorders[0]) : !recorders.some(active)) &&
                    allowed(original[0]) && allowed(original[1]);
// @legacyUnified
                secondaryOnly = !recorders.some(active) && allowed(original[0]) && allowed(original[1]);
// @endunified
                secondaryWasVisible = !recorders[1].group.BHasClass("Hide");
                addWasHidden = find("AddSecondaryBindingPanel").BHasClass("Hide");
// @unified
                start(i + 2);
            }
            field.SetPanelEvent("onactivate", function () { selectExtra(false); });
            if (requested === i) selectOnOpen = selectExtra;
// @legacyUnified
                start(i + 2);
            });
// @endunified
// @warning
            if (!layer) find("AMKClear" + slot).SetPanelEvent("onmousedown", noteNavigationPress);
// @endwarning
            find("AMKClear" + slot).SetPanelEvent("onactivate", function () {
                if (!activeDialog()) return;
// @legacyOneclick
        // Use the press before activation to give the stock listener a
        // chance to release focus. Keyboard edits can then leave both real
        // bindings in place. Re-selecting the active field requests the
        // full native recorder for mouse buttons and the wheel.
        function selectExtra(index, press) {
            if (!activeDialog()) return;
            if (recording) return start(index);
            var repeat = capture && capture.ready && capture.index === index;
            if ((!press || repeat) && !nativeChanged()) return start(index);
            stop();
            draft = draft.slice();
            focusEntry(index);
            draw();
        }

        slots.forEach(function (slot, i) {
            var field = find("AMKField" + slot);
            var press;
            if (!layer) field.SetPanelEvent("onmousedown", function () {
                if (recording || !activeDialog()) return;
                press = {};
// @capture
                if (capture && capture.input && capture.ready && capture.index === i + 2) {
                    var current = capture, held = press;
                    current.press = held;
                    // A drag out of the field can blur without activating.
                    $.Schedule(0.5, function () {
                        if (capture !== current || current.press !== held) return;
                        current.press = null;
                        if (held.blurred) held.blurred();
                    });
                    return;
                }
// @endcapture
                if (capture || !recorders.some(active)) return;
                ensureEntry();
                entry.visible = true;
                if (entry.SetAcceptsFocus) entry.SetAcceptsFocus(true);
                entry.SetFocus();
                // A drag out of the field can end without an activation.
                var pending = press;
                $.Schedule(0.5, function () {
                    if (activeDialog() && press === pending && !capture) entry.visible = false;
                });
            });
            field.SetPanelEvent("onactivate", function () {
                var released = press && !recorders.some(active);
                press = null;
                selectExtra(i + 2, released);
            });
            find("AMKClear" + slot).SetPanelEvent("onactivate", function () {
                if (!activeDialog()) return;
// @endoneclick
                stop();
                blocked[i + 2] = "";
                draft[i] = "";
                draw();
            });
        });
        confirm.SetPanelEvent("onactivate", function () {
// @confirm
            if (!canConfirm()) return;
            // A change to the real pair must finish native capture before
            // a mixed save. Merely selecting an unchanged key can close.
            if (!recording && nativeChanged() && recorders.some(active)) return;
            // A borrowed recorder may have received a new key or rejection
            // just before its next sample. Never commit the previous draft.
// @oneclick
            if (capture && !capture.input && (pendingClear || recorders.some(function (r, n) {
                if (secondaryOnly && n === 0) return false;
// @legacyOneclick
            if (capture && !capture.input && (pendingClear || recorders.some(function (r) {
// @endoneclick
                return read(r.glyph) || invalid(r) || occupied(r);
            }))) return;
// @unconfirmed
            if (capture || !activeDialog()) return;
// @endconfirm
// @guarded
            draw(true);
// @original
            draw();
// @endguarded
            if (!confirm.enabled) return;
            var commitNative = !recording && nativeChanged();
            confirm.enabled = false;
// @guarded
// @confirm
            stop();
            if (!extraChanged()) {
                // No cache update, native confirmation or browser write.
                if (layer) return dismiss();
                $.DispatchEvent("UIPopupButtonClicked", "");
                return;
            }
// @endconfirm
            var expected = commitNative ? [read(primary), read(secondary)] : null;
            if (!save(row, opening, draft, owners, original, expected, find("ConfirmBinding"))) return;
            opening.keys = draft.slice();
            if (layer) return dismiss();
            $.DispatchEvent("UIPopupButtonClicked", "");
// @original
            if (!save(row, opening, draft, owners)) return;
            opening.keys = draft.slice();
            if (layer) return dismiss();
            if (commitNative) $.DispatchEvent("CitadelConfirmKeyBind", find("ConfirmBinding"));
            else $.DispatchEvent("UIPopupButtonClicked", "");
// @endguarded
        });
        draw();
        dialog.AddClass("AMKJump");
// @memory
        // Close a stale Jump draft without dispatching either save path.
        // The native recorder can outlive watchOriginals when borrowed.
        function checkAccount() {
            if (!activeDialog() || !row || !row.IsValid() ||
                    opening.edit !== row.GetAttributeString("amk48_edit", "")) return;
            if (opening.session === "!" || opening.session !== memorySession()) {
                if (layer) dismiss();
                else $.DispatchEvent("UIPopupButtonClicked", "");
                return;
            }
            $.Schedule(0.25, checkAccount);
        }
        $.Schedule(0.25, checkAccount);
// @endmemory
// @unified
        watchOriginals();
        // While borrowing a recorder, Reset stages only the extra keys.
        // Once stock controls return, Deadlock owns its normal Reset again.
        if (resetExtras) {
            resetExtras.SetPanelEvent("onmousedown", noteNavigationPress);
            resetExtras.SetPanelEvent("onactivate", function () {
                if (!canConfirm() || !recording || !resetExtras.enabled) return;
                stop();
                draft = ["", ""];
                blocked[2] = blocked[3] = "";
                draw();
            });
        }
        if (selectOnOpen && canConfirm()) {
            // Let the native field which opened this popup yield focus, just
            // as it does on a physical press in slot 3 or 4. Never overwrite
            // a choice the player made while the original listener released.
            var initialDraft = draft;
            if (recorders.some(active)) releaseListener();
            $.Schedule(0, function () {
                if (canConfirm() && draft === initialDraft && !capture && !nativeChanged()) selectOnOpen(true);
            });
        }
// @legacyUnified
        if (!layer) watchOriginals();
        if (layer) {
            [1, 2].forEach(function (slot) {
                find("AMKClear" + slot).enabled = false;
// @plan
                // This host cannot submit native edits. Absorb the click and
                // disarm text capture so typing cannot replace the last extra.
                find("AMKField" + slot).SetPanelEvent("onactivate", function () {
                    if (!canConfirm()) return;
                    stop();
                    draw();
// @removal
                    if (!interruptedNotice(opening.session) && !extraChanged())
                        explain("Open a native key to edit slots 1 and 2. " + jumpNotice());
// @legacyRemoval
                    if (!interruptedNotice(opening.session) && !extraChanged())
                        explain("Open an original key in Settings to edit slots 1 and 2. Extra keys can replace console bindings.");
// @endremoval
                });
// @legacyPlan
                find("AMKField" + slot).SetPanelEvent("onactivate", function () { start(slot - 1); });
// @endplan
            });
// @reset
            // Leave Reset disabled when empty. Catch clicks that skip a
            // disabled button here, before they reach the dismissing backdrop.
            if (resetExtras) {
                var footer = resetExtras.GetParent();
                footer.hittest = true;
                footer.SetPanelEvent("onactivate", function () {});
            }
// @endreset
            // Only the extra slots belong to this editor. Their default is
            // empty. Stage the change like the trash buttons until Confirm.
            if (resetExtras) resetExtras.SetPanelEvent("onactivate", function () {
                if (!activeDialog() || !resetExtras.enabled) return;
                stop();
                draft = ["", ""];
                blocked[2] = blocked[3] = "";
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
            start(requested + 2);
        }
// @endunified
    }

    function waitingForGlyphs(row) {
        if (panel.BHasClass("Hidden")) return true;
        if (!row) return false;
        return (row.BHasClass("hasPrimaryBinding") && !read(find("PrimaryDisplayGlyph"))) ||
            (row.BHasClass("hasSecondaryBinding") && !read(find("SecondaryDisplayGlyph")));
    }

    var watchingRows = false;
    function init(attempt) {
        if (!panel.IsValid()) return;
        root = panel;
        while (root.GetParent()) root = root.GetParent();
        var row = find("MantleBinder");
        var second = row && row.FindChildTraverse("LabelFXContainer2");
// @unified
        if (!row) claimEntry(root.FindChildTraverse("MantleBinder"));
        if (second && find("AMKAdd") && slots.every(function (slot) {
// @legacyUnified
        if (second && find("AMKRowEditor") && find("AMKAdd") && slots.every(function (slot) {
// @endunified
            var group = find("AMKSlot" + slot);
            return group && group.FindChild("AMKKey" + slot);
        })) {
            extendRow(row, second, find("AMKAdd"));
        } else if (find("AMKField3") && isJump()) {
            var jump = root.FindChildTraverse("MantleBinder");
            if (waitingForGlyphs(jump)) {
                if (attempt < 15) $.Schedule(0.05, function () { init(attempt + 1); });
                else $.Msg("[Jump] The native keys did not load. Close Bind Hotkey and try again.");
                return;
            }
// @memory
            // If only Settings can identify the player, leave the native
            // two-field editor intact rather than showing another account.
            if (memorySession() === "!") return;
// @endmemory
// @unified
            var opening = bindings(jump);
            extendPopup(jump, null, requestedExtra(jump, opening.keys), opening);
// @legacyUnified
            extendPopup(jump);
// @endunified
        } else if (attempt < 15) {
            $.Schedule(0.05, function () { init(attempt + 1); });
        } else if (row || find("AMKAdd")) {
            $.Msg("[Jump] Could not attach the extra slots to the Jump row.");
        }
        // This script also runs in Bind Hotkey. Search the local layout only.
        var settings = !watchingRows && find("SettingsBody");
        if (settings) {
            watchingRows = true;
            watchStockRows(settings);
        }
    }

    $.Schedule(0, function () { init(0); });
})();
