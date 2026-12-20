    function normalize(raw) {
        if (typeof raw !== "string" || raw.length > 32) return "";
        var k = raw.trim().toLowerCase();
        if (Object.prototype.hasOwnProperty.call(aliases, k)) k = aliases[k];
        return physical.indexOf(k) >= 0 || arrows.indexOf(k) >= 0 ? k : "";
    }
