// Experimental Settings lookup. Valve uses 1st in the sandbox tutorial.
// The other ordinals may be ignored or return the same glyphs for every slot.
function beginIndexedJump(host, pair, action) {
    var ordinals = ["1st", "2nd", "3rd", "4th", "5th"];
    function token(position, name) {
        return "{g:citadel_binding:" + position + ":'" + name + "'}";
    }
    function render(route, action, bogus) {
        return ordinals.map(function (position, i) {
            try {
                var label = $.CreatePanel("Label", host, "AMKOrdinal" + route + (i + 1));
                label.hittest = label.hittestchildren = false;
                label.html = true;
                var input = token(position, action);
                var text = $.Localize(input, label);
                if (typeof text !== "string") return null;
                // Check each position against a nonexistent action so a
                // default or fallback glyph cannot pass as an assignment.
                var negative = $.Localize(token(position, bogus), label);
                label.text = text;
                return { label: label, empty: text === "", literal: text === input, blocked: negative !== "" };
            } catch (_) { return null; }
        });
    }

    if (!host || !Array.isArray(pair) || pair.length !== 2 ||
            !allowed(pair[0]) || !allowed(pair[1]) || pair[0] === pair[1]) {
        return function (_, record) { record("[Jump] J31 ordinal=unavailable"); };
    }
    var native = render("Native", action, "AMKUnassigned");
    var command = render("Command", jumpActions[action], "+amk_unassigned_control");

    function inspect(field) {
        try {
            if (!field || !field.label.IsValid() || field.label.GetParent() !== host) return { state: "missing" };
            var label = field.label;
            if (field.blocked) return { state: "control" };
            if (field.literal) return { state: "literal" };
            if (!label.visible || label.BHasClass("Hide")) return { state: "hidden" };
            var glyphs = label.FindChildrenWithClassTraverse("KeyboardGlyph");
            if (!glyphs.length) return { state: field.empty && label.text === "" ? "empty" : "text" };
            if (glyphs.length !== 1 || field.empty) return { state: "ambiguous" };
            var key = promptKey(glyphs[0], label);
            return allowed(key) ? { state: "key", key: key } : { state: "invalid" };
        } catch (_) { return { state: "missing" }; }
    }

    function matches(fields) {
        return fields[0].key === pair[0] && fields[1].key === pair[1];
    }
    function extras(fields, offset) {
        var a = fields[offset].key, b = fields[offset + 1].key;
        if (a && b && a !== b && pair.indexOf(a) < 0 && pair.indexOf(b) < 0) return [a, b];
    }
    function empty(field) { return field.state === "empty"; }
    function shape(fields) {
        return fields.map(function (f) { return f.state; }).join(",");
    }
    return function (reply, record) {
        var n = native.map(inspect), c = command.map(inspect);
        // A command can have its own two positions (as in the player's
        // console) or a combined list prefixed by the native pair.
        var combined = matches(c), a = extras(n, 2), b = extras(c, combined ? 2 : 0), status;
        if (!matches(n)) status = "native-mismatch";
        else if (!empty(n[4]) || !empty(c[4])) status = "boundary";
        else if ((!a && !n.slice(2).every(empty)) ||
                (!combined && b && !c.slice(2).every(empty)) ||
                (!b && !c.slice(combined ? 2 : 0).every(empty))) status = "partial";
        else if (!a && !b) status = "no-pair";
        else if (a && b && a.join("|") !== b.join("|")) status = "disagreement";
        else status = "candidate";
        record("[Jump] J31 ordinal=" + status + " native=" + shape(n) + " command=" + shape(c));
        if (status === "candidate") {
            // Each spelling must independently survive both passes.
            if (a) reply("ordinalNative", a, false);
            if (b) reply(combined ? "ordinalCombined" : "ordinalCommand", b, false);
        } else if (status === "disagreement") reply("ordinal", null);
    };
}
