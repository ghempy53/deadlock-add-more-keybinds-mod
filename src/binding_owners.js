// Keep only an ownership category for a supported physical key. A known
// foreign command always wins, even if a later alias, service or pass says
// Jump. Never copy command strings into the result, panel data or logs.
var ownerScan;
function observeOwner(key, value) {
    if (!ownerScan || ownerScan.keys.indexOf(key) < 0) return;
    var map = ownerScan.map;
    if (value && value !== "+in_mantle") map[key] = "other";
    else if (value && map[key] !== "other") map[key] = "jump";
    else if (!value && ownerScan.liveOnly && (!map[key] || map[key] === "unknown")) map[key] = "absent";
}

// An engine that answered the controls but failed to answer this key is
// different from having no engine reader at all. Do not count a dispatch
// with two failed readbacks as a successful replacement.
function observeUnknown(key) {
    if (ownerScan && ownerScan.liveOnly && !ownerScan.map[key]) ownerScan.map[key] = "unknown";
}

// Preview validation stops at the first unsupported or duplicate key.
// A later well-formed entry can still veto an overwrite. Gather it from
// the same bounded document with no additional file or service calls.
function observeProfile(map, names) {
    if (!ownerScan || ownerScan.liveOnly) return;
    names.forEach(function (raw) {
        try {
            var key = identifier(raw);
            key = aliases[key] || key;
            if (ownerScan.keys.indexOf(key) < 0) return;
            var cmd = field(map, raw);
            if (typeof cmd !== "string" || cmd.length > 1024 || /[\x00-\x1f]/.test(cmd)) return;
            cmd = cmd.trim().toLowerCase();
            if (cmd) observeOwner(key, cmd);
        } catch (_) {} // A blocked property must never invoke its getter.
    });
}

// The file parser and SDK helpers share this synchronous scope. Install the
// observer only during a real probe, never for self-tests or across frames.
// Each pair of scheduled passes shares a map, even if two requests interleave.
function observeProbe(map, getPanels, pair, reverse, requested, liveOnly) {
    var previous = ownerScan, writer = log;
    ownerScan = {map: map, keys: requested || keys, refresh: !!requested, liveOnly: !!liveOnly};
    if (requested) log = function () {};
    try {
        return probe(getPanels, pair, reverse);
    } finally {
        ownerScan = previous;
        log = writer;
    }
}

// A fresh check reuses the same controls, paths, receiver and call limits
// as discovery. Limit per-key calls to the edit. Live verification excludes
// profiles and caches. Only an explicit empty direct response can report
// absence. Missing APIs, undefined replies and indexed omissions cannot.
function readOwners(requested, panels, liveOnly) {
    var map = Object.create(null);
    var selected = requested === null ? keys : keys.filter(function (key) {
        return Array.isArray(requested) && requested.indexOf(key) >= 0;
    });
    if (!selected.length || typeof lookup($, "GetContextPanel") !== "function") return map;
    try {
        observeProbe(map, function () { return panels || []; }, [], true, selected, liveOnly);
    } catch (_) { log("owners=partial"); }
    return map;
}
