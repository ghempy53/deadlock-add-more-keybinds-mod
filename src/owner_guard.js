// An occupied key is a veto. No absence, old snapshot, or panel attribute
// grants permission to bind a key. Pass only physical names between layouts.
function ownerTargets(row) {
    var settings = row, targets = [{id: "window", obj: root}, {id: "binder", obj: row}];
    while (settings && settings.id !== "PopupSettings" && settings.paneltype !== "PopupSettings" &&
            !settings.BHasClass("SettingsPopupVisible")) settings = settings.GetParent();
    if (settings) targets.push({id: "settings", obj: settings});
    if (row) {
        targets.push({id: "primary", obj: row.FindChildTraverse("keyboardMainGlyph")},
            {id: "secondary", obj: row.FindChildTraverse("keyboardSecondaryGlyph")});
    }
    if (panel.IsValid() && panel !== settings) targets = targets.concat(popupTargets(panel, row));
    return targets;
}

function readOccupied(host, id) {
    var result = Object.create(null);
    var data = host.GetAttributeString("amk48_occupied", "").split(":");
    if (id && data.length === 2 && data[0] === id) {
        data[1].split(",").forEach(function (k) { if (allowed(k)) result[k] = "other"; });
    }
    return result;
}

function hudOwners(row) {
    var id = row && row.GetAttributeString("amk48_visit", "");
    if (id && root.GetAttributeString("amk48_live", "") === "1" &&
            root.GetAttributeString("amk48_ack", "") === id &&
            root.GetAttributeString("amk48_request", "").indexOf(id + ":") === 0 &&
            root.GetAttributeString("amk48_reply", "").indexOf(id + ":") === 0) {
        return readOccupied(root, id);
    }
    return Object.create(null);
}

function rememberOwners(row, id, map) {
    if (!id || !row || row.GetAttributeString("amk48_visit", "") !== id) return;
    var seen = readOccupied(row, id);
    Object.keys(map || {}).forEach(function (k) {
        if (allowed(k) && map[k] === "other") seen[k] = "other";
    });
    row.SetAttributeString("amk48_occupied", id + ":" + Object.keys(seen).join(","));
}

// Retain every positive veto for this edit. Check late HUD replies even
// before the Settings watcher collects them. Confirm always rereads sources.
function checkSavedOwners(keys, owners, row, reuse) {
    function merge(map) {
        keys.forEach(function (k) {
            if (!allowed(k) || (owners[k] && !owners[k].jump)) return;
            if (map[k] === "other") owners[k] = {name: "Console binding"};
            if (map[k] === "jump") owners[k] = {jump: true};
        });
    }
    if (!reuse) {
        checkFileOwners(keys, owners);
        merge(jumpReader.owners(keys, ownerTargets(row)));
    }
    if (row) {
        merge(readOccupied(row, row.GetAttributeString("amk48_visit", "")));
        merge(hudOwners(row));
    }
}
