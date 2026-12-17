// Supported physical IDs for the command scan and archived J32 replay.
var jumpKeyIds = [""].concat("abcdefghijklmnopqrstuvwxyz1234567890".split(""),
    ["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);

// Native wrappers can put methods on their prototype. Stop at accessors
// and the built-in roots without invoking getters.
function jumpData(owner, name) {
    try {
        for (var n = 0; owner && n < 3 && owner !== Object.prototype && owner !== Function.prototype; n++) {
            var d = Object.getOwnPropertyDescriptor(owner, name);
            if (d) return d.value;
            owner = Object.getPrototypeOf(owner);
        }
    } catch (_) {}
}

// The J17 global inventory was filtered by prefix. Check these specific
// names and use the same maps for owner checks.
function visitJumpTables(visit) {
    var readers = [];
    function probe(owner, method, prefix) {
        var fn = jumpData(owner, method);
        if (typeof fn !== "function" || readers.indexOf(fn) >= 0) return;
        readers.push(fn);
        function load(path, name) {
            var data, map, malformed = false;
            try {
                data = fn.call(owner, path);
                map = bindingTable(data);
                malformed = !!data && !map && (typeof data !== "object" ||
                    Array.isArray(data) || Object.keys(data).length > 0);
            } catch (_) { malformed = !!data; }
            visit(map, prefix + name, malformed);
        }
        load("cfg/user_keys.vcfg", "user");
        load("cfg/user_keys_0_slot0.vcfg", "slot");
    }
    probe($, "LoadKeyValuesFile", "");
    probe($, "LoadKeyValues", "kv-");
    if (typeof globalThis !== "undefined") {
        probe(globalThis, "LoadKeyValuesFile", "global-");
        probe(globalThis, "LoadKeyValues", "global-kv-");
        var panorama = jumpData(globalThis, "panorama");
        probe(panorama, "LoadKeyValuesFile", "panorama-");
        probe(panorama, "LoadKeyValues", "panorama-kv-");
    }
    return readers.length;
}
