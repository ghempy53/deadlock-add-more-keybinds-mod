// UI experiment. Keep saved keys separate from the player's confirmed session
// cache. Both Bind Hotkey paths read the same preview from the Mantle row.
function uiLog(line) { $.Msg("[Jump] J45 ui " + line); }
var jumpReader = makeJumpReader(uiLog);
var previewName = "amk45_preview";

function previewKeys(row, first, second, state) {
    if (root.GetAttributeString(cache, "")) return state;
    var raw = row.GetAttributeString(previewName, "");
    if (!raw) return state;
    var data = raw.split("|"), keys = data.slice(2);
    if (first !== data[0] || second !== data[1] || !keys.length || keys.length > 2 ||
        keys.some(function (key, i) { return !allowed(key) || data.indexOf(key) !== i + 2; })) return state;
    var settings = row;
    while (settings) {
        if (settings.BHasClass("lookingAtUnitSpecificBinds")) return state;
        if (settings.BHasClass("SettingsPopupVisible")) break;
        settings = settings.GetParent();
    }
    if (!settings || !settings.visible || settings.BHasClass("Hidden")) return state;
    // @guarded
    var occupied = readOccupied(row, row.GetAttributeString("amk48_visit", ""));
    if (keys.some(function (k) { return occupied[k]; })) return state;
    // @endguarded
    var used = nativeKeys(row).used;
    if (keys.some(function (k) { return used[k]; })) return state;
    state.keys = compact(keys);
    state.preview = true;
    return state;
}

function noteEditor(row) {
    if (row) row.SetAttributeString("amk45_edit", String(Number(row.GetAttributeString("amk45_edit", "0")) + 1));
}

// Read the actual child snippets back, not just the values passed to draw().
function reportFields(host, phase, state) {
    var shown = slots.map(function (slot) {
        var cap = host.FindChildTraverse((phase === "row" ? "AMKKey" : "AMKDisplay") + slot);
        if (!cap) return "?";
        if (phase === "row" && !cap.GetParent().BHasClass("AMKBound")) return "-";
        var text = cap.FindChild("AMKText"), icon = cap.FindChild("AMKMouse");
        var name = icon && icon.visible ? read(icon) : text && text.visible ? read(text) : "";
        return !name ? "-" : allowed(name) ? name : "?";
    });
    uiLog(phase + " preview=" + !!state.preview + " shown=" + shown.join(","));
}
