// Keep the draft positional until Confirm. Only set differences can require
// gameplay writes. The native pair and remembered labels grant no ownership.
function jumpPlan(initial, draft) {
    var desired = compact(draft);
    function difference(left, right) {
        return left.filter(function (key) { return allowed(key) && right.indexOf(key) < 0; });
    }
    return {
        desired: desired,
        additions: difference(desired, initial),
        removals: difference(initial, desired),
        changed: desired.join("|") !== initial.join("|")
    };
}

function interruptedNotice(session) {
    var fields = memoryGet("interrupted").split("|");
    if (fields.shift() !== session || !fields.length || !fields.every(allowed)) return "";
// @removal
    return "Earlier save interrupted. Check " + fields.join(", ").toUpperCase() + " in game.";
}

function jumpNotice() {
    return "Editing extra keys may overwrite or remove existing console bindings.";
}
// @legacyRemoval
    return "Save interrupted. Check " + fields.join(", ").toUpperCase() + " in game before editing.";
}

function jumpNotice(plan, keyboardOnly, requests) {
    function names(keys) {
        return keys.map(function (key) {
            if (key === "mwheelup") return "Wheel Up";
            if (key === "mwheeldown") return "Wheel Down";
            return key.toUpperCase().replace("MOUSE", "Mouse ");
        }).join(", ");
    }
    var parts = [];
    if (plan.additions.length)
        parts.push("Assigning " + names(plan.additions) + " can replace console bindings.");
    if (plan.removals.length) {
        var fresh = plan.removals.some(function (key) { return requests.indexOf(key) >= 0; });
        parts.push(fresh ? "Clearing " + names(plan.removals) + " may erase newer binds or leave Jump active." :
            names(plan.removals) + " may still trigger Jump after removal.");
    }
    if (parts.length) return parts.join(" ");
    if (plan.changed) return "Extra keys will change order without rebinding.";
    return "Extra keys can replace existing console bindings. " + (keyboardOnly ?
        "Open an original key for mouse or wheel." : "Set custom Jump keys here to track them.");
}
// @endremoval
