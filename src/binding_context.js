// Inspect only live controls in the current layout. The stock HUD and
// Settings both display MenuBack. Compare their structure without reading
// a label, activating a button or treating a glyph as an assignment.
function jumpContext(panel, root, row, log) {
    var targets = [], missing = [], errors = 0, invalid = 0, path = [], windows = 0;
    function valid(p) {
        if (!p) return false;
        try {
            if (p.IsValid()) return true;
            invalid++;
        } catch (_) { errors++; }
        return false;
    }
    function child(parent, name, direct) {
        if (!parent) return null;
        try {
            var item = direct ? parent.FindChild(name) : parent.FindChildTraverse(name);
            return valid(item) ? item : null;
        } catch (_) { errors++; return null; }
    }
    function add(id, obj) {
        if (!obj) missing.push(id);
        else if (!targets.some(function (t) { return t.obj === obj; })) targets.push({id: id, obj: obj});
        return obj;
    }
    function attr(obj, name, expected) {
        if (!obj) return "no-panel";
        try {
            var value = obj.GetAttributeString(name, "");
            return value === expected ? "match" : value === "" ? "absent" : "other";
        } catch (_) { errors++; return "error"; }
    }
    // A PopupManager may exist in either window. Only count ancestors of
    // this exact context, never another window found by a recursive search.
    var manager, hud, dashboard, route = "detached", p = panel;
    while (valid(p)) {
        if (path.indexOf(p) >= 0 || path.length >= 16) { route = "limit"; break; }
        path.push(p);
        try {
            if (p.BHasClass("WindowRoot")) windows++;
            if (p.id === "Hud" || p.paneltype === "CitadelHud") hud = p;
            if (p.id === "Dashboard" || p.paneltype === "CitadelDB") dashboard = p;
            if (p.id === "PopupManager") manager = p;
            if (p === root) { route = "reached"; break; }
            p = p.GetParent();
        } catch (_) { errors++; route = "error"; break; }
    }
    var host = hud ? "hud" : dashboard ? "dashboard" : "unknown";
    var parentManager = !!manager;
    if (!manager) manager = child(hud || dashboard, "PopupManager", true);
    add("manager", manager);
    if (dashboard) add("dashboard", dashboard);
    log("context=" + host + " depth=" + path.length + " windows=" + windows +
        " manager=" + (parentManager ? "ancestor" : manager ? "sibling" : "missing") +
        " top=" + route + " live=" + attr(valid(root) ? root : null, "amk46_live", "1"));

    // A static key, action name and actual key glyph use different native
    // controls. A missing attribute alone says nothing about their contents.
    function shape(glyph) {
        var before = errors + invalid;
        var main = child(glyph, "MainGlyph");
        if (!glyph) return "no-glyph";
        if (!main) return errors + invalid > before ? "unreadable" : "no-main";
        if (child(main, "KeyboardLetter")) return "label";
        if (child(main, "MouseButtonImage")) return "mouse";
        var image = child(main, "KeyboardButtonImage");
        if (!image) return errors + invalid > before ? "unreadable" : "empty";
        try { return image.BHasClass("UnboundKeyboardGlyph") ? "unbound" : "icon"; }
        catch (_) { errors++; return "error"; }
    }
    function prompt(name, control, expected, button) {
        var binding = add(name, button ? child(control, "Binding") : control);
        var keys = add(name + "Keys", child(binding, "KeyboardBindingComponent"));
        var glyph = child(keys, "MainBind");
        log("prompt=" + name + " action=" + attr(control, "action", expected) +
            " keyboard=" + (keys ? "present" : binding ? "missing" : "no-binding") +
            " main=" + shape(glyph) + " secondary=" + shape(child(keys, "SecondaryBind")));
    }
    // Look for an already-instantiated map only inside this manager. Never
    // enter the preview of an imported profile or open a map for the player.
    var map = add("map", child(manager, "KeybindMapView"));
    add("mapKeys", child(map, "KeybindMapKeyboard"));
    if (row) {
        var body = add("body", child(panel, "SettingsBody"));
        var hotkeys = add("hotkeys", child(body, "citadel_settings_hotkeys"));
        add("movement", child(hotkeys, "citadel_settings_movementkeybinds"));
        add("ping", child(hotkeys, "ChatWheelOption1"));
        var button = child(panel, "HeroSpecificHighlightButton"), tab;
        if (button) {
            try {
                var glyphs = button.FindChildrenWithClassTraverse("KeyboardGlyph");
                if (glyphs.length === 1 && valid(glyphs[0])) tab = glyphs[0];
            } catch (_) { errors++; }
        }
        log("static bind=" + attr(row, "bind", "Mantle") +
            " tab=" + attr(tab, "buttoncode", "TAB") + " glyph=" + shape(tab));
        prompt("back", child(panel, "BackBinding"), "MenuBack", false);
    } else {
        var camera = add("camera", child(panel, "ResetCameraBinding"));
        prompt("ads", camera, "ADS", true);
        var menu = child(hud, "EscapeMenu", true);
        var escape = add("escape", child(menu, "EscapeButton"));
        prompt("back", escape, "MenuBack", true);
    }
    log("contextMissing=" + (missing.join(",") || "-") +
        " invalid=" + invalid + " errors=" + errors);
    return targets;
}
