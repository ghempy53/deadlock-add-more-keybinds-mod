// The Settings row and PopupKeybind execute in different script contexts.
// Pass only a short-lived selection on this binder, never keys or commands.
var entryName = "amk48_entry";
function pendingEntry(row) { return row.GetAttributeString(entryName, ""); }

function attachJumpEntry(row, first, second, add, groups) {
    var sequence = 0;
    var press;
    function ready() {
        if (!root.IsValid() || !panel.IsValid() || !panel.visible || panel.BHasClass("Hidden") ||
                panel.BHasClass("lookingAtUnitSpecificBinds") || !row.IsValid() || !row.enabled ||
                root.FindChildTraverse("MantleBinder") !== row || memorySession() === "!") return false;
        var container = row.FindChildTraverse("KeybindContainer");
        return container && !container.BHasClass("CannotEdit");
    }
    function cancel() {
        press = null;
        if (row.IsValid()) row.SetAttributeString(entryName, "");
    }
    // A direct click on an original must win over an unanswered extra click.
    // Leave the stock LabelFXContainer activation and focus handlers intact.
    ["BindingLabelContainer", "BindingLabelContainer2", "AddSecondaryBindingContainer"].forEach(function (id) {
        var control = row.FindChildTraverse(id);
        if (control) control.SetPanelEvent("onmousedown", cancel);
    });
    // Keep the stock handler in control even if the client acknowledges
    // activation before actually creating a popup.
    function observe(target, action) {
        if (!target || !$.RegisterEventHandler) return;
        try {
            $.RegisterEventHandler("Activated", target, function () {
                action();
                return false;
            });
        } catch (_) {} // Pointer delivery and popup arrival still work.
    }
    [first, second].forEach(function (target) {
        observe(target, function () {
            if (press && press.target === target) press.activated = true;
            else if (press) cancel();
        });
    });
    function popupShowing() {
        // Deadlock may retain the previous popup during its exit animation.
        var field = root.FindChildTraverse("AMKField3");
        if (!field) return false;
        for (var owner = field; owner && owner !== root; owner = owner.GetParent()) {
            if (!owner.visible || owner.BHasClass("Hidden")) return false;
        }
        return true;
    }
    function bind(control, slot) {
        function down() {
            cancel();
            if (!ready() || popupShowing()) return;
            var target = row.BHasClass("hasSecondaryBinding") ? second : first;
            if (!target || !target.IsValid() || !target.enabled) return;
            if (!slot && (target !== second || !row.BHasClass("hasPrimaryBinding"))) return;
            var keys = bindings(row).keys;
            if (slot ? !keys[slots.indexOf(slot)] : keys.indexOf("") < 0) return refreshRow(keys);
            var token = [++sequence, memorySession(), row.GetAttributeString("amk48_edit", ""), slot].join(":");
            row.SetAttributeString(entryName, token);
            var current = press = { control: control, target: target, token: token };
            $.Schedule(1, function () {
                if (press === current && row.IsValid() && pendingEntry(row) === token) {
                    cancel();
                    uiLog("failure=entry-timeout phase=" + (current.activated ? "activated" :
                        current.released ? "released" : "pressed"));
                }
            });
        }
        // Keep the keycap and + passive for activation. A physical click can
        // reach the existing native ancestor. Some clients send only pointer
        // events to the child. Give the stock handler first refusal and make
        // one request to that same ancestor only if no popup has appeared.
        function release() {
            var current = press;
            if (!current || current.control !== control || current.released) return;
            current.released = true;
            $.Schedule(0.2, function () {
                if (press !== current || current.activated || !row.IsValid() || pendingEntry(row) !== current.token) return;
                var target = current.target;
                if (!ready() || !target.IsValid() || !target.enabled ||
                        target !== (row.BHasClass("hasSecondaryBinding") ? second : first) ||
                        popupShowing()) return cancel();
                try { $.DispatchEvent("Activated", target, "mouse"); }
                catch (_) { cancel(); uiLog("failure=entry-activation"); }
            });
        }
        control.SetPanelEvent("onmousedown", down);
        control.SetPanelEvent("onmouseup", release);
        // Activation can also arrive without pointer events. Do not
        // consume it or create a second request for the same gesture.
        observe(control, function () {
            if (!row.IsValid()) return;
            if (!press || press.control !== control || pendingEntry(row) !== press.token) down();
            release();
        });
    }
    bind(add, 0);
    groups.forEach(function (group, i) {
        bind(group.FindChild("AMKKey" + slots[i]), slots[i]);
    });
}

// Claim the request as soon as a Bind Hotkey layout arrives, even if its
// localized action or glyphs are still loading. Only Jump can use it.
var entryRow, entryToken;
function claimEntry(row) {
    if (entryRow || !row || !find("AMKField3")) return;
    entryRow = row;
    entryToken = pendingEntry(row);
    if (entryToken) row.SetAttributeString(entryName, "");
}

function requestedExtra(row, keys) {
    if (!entryToken || row !== entryRow || !row.IsValid() || !row.enabled) return -1;
    var parts = entryToken.split(":");
    entryToken = "";
    if (parts.length !== 4 || parts[1] !== memorySession() ||
            parts[2] !== row.GetAttributeString("amk48_edit", "")) return -1;
    var container = row.FindChildTraverse("KeybindContainer");
    if (!container || container.BHasClass("CannotEdit")) return -1;
    if (parts[3] === "0") {
        if (!row.BHasClass("hasPrimaryBinding") || !row.BHasClass("hasSecondaryBinding")) return -1;
        return keys.indexOf("");
    }
    var index = slots.indexOf(Number(parts[3]));
    return keys[index] ? index : -1;
}
