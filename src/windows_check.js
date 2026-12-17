// J33 is observational. These readings never become editable keys and can
// never authorize a bind or unbind. Only print recognized key names and flags.
function traceKey(value) {
    return allowed(value) ? value : value ? "?" : "-";
}

// Count even payloads outside KeyboardGlyph. Keep hidden and modifier
// descendants distinct. Never walk Settings, the gamepad tree or mod labels.
function traceKeyboard(source) {
    try {
        var keyboard = source && source.FindChildTraverse("KeyboardBindingComponent");
        if (!keyboard) return "missing";
        var stack = [{node: keyboard, hidden: false, modifier: false, glyph: false}];
        var found = [], count = 0;
        while (stack.length) {
            if (++count > 128 || found.length > 8) return "limit";
            var item = stack.pop(), p = item.node;
            var hidden = item.hidden || !p.visible || p.BHasClass("Hide");
            var modifier = item.modifier || p.id === "ModifierGlyph" || p.BHasClass("HasModifierKey");
            var glyph = item.glyph || p.BHasClass("KeyboardGlyph");
            var key = "";
            if (p.id === "KeyboardLetter") {
                var letter = String(p.text || "").trim();
                key = letter ? keyName(letter) || "?" : "-";
            } else if (p.id === "MouseButtonImage") {
                var cls = Object.keys(mouse).find(function (name) { return p.BHasClass(name); });
                key = traceKey(mouse[cls] || "?");
            } else if (p.id === "KeyboardButtonImage") {
                key = p.BHasClass("UnboundKeyboardGlyph") ? "-" : "icon";
            }
            if (key) found.push((hidden ? "~" : "") + (modifier ? "+" : "") + (glyph ? "" : "*") + key);
            var children = p.Children();
            if (children.length + stack.length + count > 128) return "limit";
            for (var i = children.length - 1; i >= 0; i--) {
                stack.push({node: children[i], hidden: hidden, modifier: modifier, glyph: glyph});
            }
        }
        return found.length ? found.join(",") : "empty";
    } catch (_) { return "unreadable"; }
}

// Compare the old Quick Guide string variable and old formatter against
// controls on the owning panel. An action tag alone contains no assignment.
function traceHints(owner) {
    if (!owner) return "missing";
    function describe(input) {
        try {
            var raw = $.Localize(input, owner);
            if (typeof raw !== "string") return "?";
            if (raw === input) return "literal";
            var value = raw.trim();
            if (!value) return "-";
            if (value.length > 1500) return "long";
            if (/<panel\s+paneltype="CitadelBinding"/.test(value)) return "action";
            if (/^<panel /.test(value)) {
                var glyphs = [], match;
                var inline = /^<panel paneltype="CitadelKeyboardGlyph" class="InlineKeyGlyph" buttoncode="([a-z0-9]+)" modifierbuttoncode="" vertical-align="center" \/>/i;
                while ((match = inline.exec(value)) && glyphs.length < 4) {
                    glyphs.push(match[1]);
                    value = value.slice(match[0].length).trim().replace(/^(?:[,|/]|or\s)\s*/i, "");
                }
                if (value || !glyphs.length) return "markup";
                value = glyphs.join("|");
            }
            if (!/^[a-z0-9]+(?:(?:\s*[,|/]\s*|\s+or\s+)[a-z0-9]+){0,3}$/i.test(value)) return "other";
            var keys = value.split(/\s*[,|/]\s*|\s+or\s+/i).map(keyName);
            return keys.every(allowed) ? keys.join(",") : "other";
        } catch (_) { return "error"; }
    }
    return ["{s:in_mantle}", "{s:in_mantle_amk_unassigned}", "{g:citadel_keybind:'Mantle'}",
        "{g:citadel_keybind:'+in_mantle'}", "{g:citadel_keybind:'+in_mantle_amk_unassigned'}"]
        .map(describe).join("/");
}

function traceJumpPrompts(row, labels, record) {
    try {
        function prompt(name) { return traceKeyboard(labels[name] && labels[name].panel); }
        record("tree collapsed=" + traceKeyboard(find("AMKMantleKeys")) +
            " multi=" + traceKeyboard(find("AMKMantleMulti")) + " native=" + prompt("promptNative") +
            " command=" + prompt("promptCommand") + " control=" + prompt("promptControl"));
        record("hints row=" + traceHints(row) + " settings=" + traceHints(panel) +
            " prompt=" + traceHints(find("AMKMantleMulti")));
    } catch (_) { record("tree=unavailable"); }
}

// Match the actual localized action before examining the native Move right
// secondary field. No input listeners, synthetic presses or popup changes.
var tracingDialog = false;
function traceNativeDialog() {
    if (tracingDialog || !find("AMKField3") || find("SettingsBody")) return;
    tracingDialog = true;
    var last = "", stable = 0, printed = "", samples = 0;
    var rightTitle, jumpTitle;
    function titleMatches(name, id, token) {
        var binder = root.FindChildTraverse(id);
        var title = binder && binder.FindChildTraverse("title");
        return !!name && (name === actionName(title) || name === $.Localize(token));
    }
    function examine(attempt) {
        if (!panel.IsValid() || !root.IsValid()) return;
        var label = find("BindingCommandName");
        var title = actionName(label);
        if (!title || panel.BHasClass("Hidden")) {
            if (!samples && attempt < 15) schedule(attempt + 1);
            return;
        }
        // Resolve the localized titles once, outside the sampling loop.
        if (!rightTitle && isJump()) {
            if (attempt < 3) return schedule(attempt + 1);
            var calibrated = $.Localize("{s:command}", panel) === title;
            $.Msg("[Jump] J33 popup=jump commandMatch=" + Number(calibrated) +
                " hints=" + traceHints(panel) + " titleHints=" + traceHints(label));
            return;
        }
        if (!rightTitle && !titleMatches(title, "MoveRightBinder", "#citadel_keybind_right")) {
            if (!samples && attempt < 10) schedule(attempt + 1);
            return;
        }
        if (!rightTitle) {
            rightTitle = title;
            var row = root.FindChildTraverse("MantleBinder");
            jumpTitle = actionName(row && row.FindChildTraverse("title")) || $.Localize("#citadel_keybind_mantle");
        }
        if (title !== rightTitle) return;
        var group = find("SecondaryBindingContainer"), field = find("SecondaryBinding");
        var dupe = find("DupeBindingContainer2");
        if (!group || !field || !dupe) {
            if (attempt < 10) return schedule(attempt + 1);
            return $.Msg("[Jump] J33 popup=right layout=missing");
        }
        var active = group.BHasClass("Active") || field.BHasClass("ShowCursor");
        var key = traceKey(read(find("SecondaryDisplayGlyph")));
        var warning = group.BHasClass("AlreadyBound") || field.BHasClass("AlreadyBound");
        var text = actionName(dupe.FindChildTraverse("ExistingBinding"));
        var dupeKey = traceKey(read(dupe.FindChildTraverse("SecondaryDupeDisplayGlyph")));
        var invalid = field.BHasClass("InvalidBinding") || group.BHasClass("InvalidBinding");
        var labelJump = !!text && text === jumpTitle;
        var owner = !text ? "-" :
            active || invalid || !warning || !dupe.visible || !allowed(key) || dupeKey !== key ? "unverified" :
            labelJump ? "jump" : "other";
        var state = "key=" + key + " active=" + Number(active) + " conflict=" + Number(warning) +
            " invalid=" + Number(invalid) + " dupeVisible=" + Number(dupe.visible) +
            " owner=" + owner + " dupeKey=" + dupeKey + " labelJump=" + Number(labelJump);
        // The conflict label can trail the draft or survive a new capture.
        // Report a settled combination only. Hidden text is never proof.
        stable = state === last ? stable + 1 : 1;
        last = state;
        if (stable >= 2 && state !== printed) {
            $.Msg("[Jump] J33 popup=right slot=2 " + state);
            printed = state;
            samples++;
        }
        if (attempt < 300 && samples < 10) schedule(attempt + 1);
    }
    function schedule(attempt) {
        $.Schedule(0.1, function () {
            try { examine(attempt); }
            catch (_) { $.Msg("[Jump] J33 popup=unavailable"); }
        });
    }
    schedule(0);
}
