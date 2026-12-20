// Target only live input surfaces. A presence flag, receipt and answer let
// Settings distinguish missing transport from a negative reader result.
(function () {
    "use strict";
    // Include reader and scanner.
    var panel = $.GetContextPanel();
    function log(line) { $.Msg("[Jump] J46 hud " + line); }
    function inside() {
        var hud, active = false;
        for (var p = panel, i = 0; p && p.IsValid() && i < 12; p = p.GetParent(), i++) {
            if (p.id === "Hud" || p.paneltype === "CitadelHud") hud = p;
            if (p.BHasClass("InHideout") || p.BHasClass("connectedToHideout")) active = true;
        }
        return active && hud;
    }
    function begin(waits) {
        if (!panel.IsValid()) return log("stop=destroyed");
        var hud = inside();
        if (!hud) {
            if (!waits) return log("stop=outside");
            return $.Schedule(0.5, function () { begin(waits - 1); });
        }
        var top = hud, depth = 0;
        while (top.GetParent() && ++depth < 32) top = top.GetParent();
        if (depth === 32) return log("stop=depth");
        var last = "", remaining = 1200, stopped = false;
        function active() { return !stopped && top.IsValid() && panel.IsValid() && inside() === hud; }
        function start(tag, pair, valid, done) {
            function trace(line) { log(tag + " " + line); }
            makeJumpReader(trace).twice(function () {
                return [{id: "hideout", obj: panel}, {id: "hud", obj: hud}, {id: "window", obj: top}]
                    .concat(jumpContext(panel, top, null, trace));
            }, pair, valid, done);
        }
// @persistence
        // The editor may be destroyed on exit. The existing bounded Hideout
        // watch can still observe Settings closing. Coalesce repeated saves.
        var settings, batch, canCheckClose = true;
        function checkClose() {
            var latest = top.GetAttributeString("amk51_batch", "");
            if (latest !== batch) {
                batch = latest;
                // A missed traversal or a fast exit cannot prove closure.
                // Observe the exact, still-visible popup before tracking it.
                var matches = top.FindChildrenWithClassTraverse("SettingsPopupVisible").filter(function (p) {
                    return p.IsValid() && p.visible && !p.BHasClass("Hidden") &&
                        p.GetAttributeString("amk51_batch", "") === batch;
                });
                settings = matches.length === 1 ? matches[0] : null;
                if (!settings) $.Msg("[Jump] J51 incomplete=CLOSED");
            }
            if (!settings || (settings.IsValid() && settings.BHasClass("SettingsPopupVisible"))) return;
            settings = null;
            jumpCheckpoint("CLOSED");
        }
// @endpersistence
        function watch() {
            if (!active() || !remaining--) {
                stopped = true;
                if (top.IsValid()) {
                    top.SetAttributeString("amk46_live", "0");
                    if (last && top.GetAttributeString("amk46_request", "") === last) {
                        top.SetAttributeString("amk46_ack", "");
                        top.SetAttributeString("amk46_reply", "");
// @guarded
                        top.SetAttributeString("amk48_occupied", "");
// @endguarded
                    }
                }
                return log("stop=" + (remaining < 0 ? "expired" : "inactive"));
            }
// @persistence
            if (canCheckClose) {
                try { checkClose(); }
                catch (_) {
                    canCheckClose = false;
                    $.Msg("[Jump] J51 incomplete=CLOSED");
                }
            }
// @endpersistence
            var raw = top.GetAttributeString("amk46_request", "");
            if (raw !== last && /^[1-9][0-9]{0,8}:[a-z0-9]{1,10}\|[a-z0-9]{1,10}$/.test(raw)) {
                last = raw;
                var parts = raw.split(":"), id = parts[0];
                top.SetAttributeString("amk46_ack", id);
                log("request=" + id + " ack=" + (top.GetAttributeString("amk46_ack", "") === id ? "sent" : "blocked"));
                var current = function () { return active() && top.GetAttributeString("amk46_request", "") === raw; };
// @guarded
                start("request=" + id, parts[1].split("|"), current, function (result, map) {
// @original
                start("request=" + id, parts[1].split("|"), current, function (result) {
// @endguarded
                    if (!current()) return log("stop=stale");
// @guarded
                    // Share vetoes only, scoped to this request. No commands or free-key assertions.
                    var occupied = Object.keys(map || {}).filter(function (k) { return map[k] === "other"; });
                    top.SetAttributeString("amk48_occupied", id + ":" + occupied.join(","));
// @endguarded
                    top.SetAttributeString("amk46_reply", id + ":" + result);
                    log("request=" + id + " reply=" + result +
                        " stored=" + (top.GetAttributeString("amk46_reply", "") === id + ":" + result));
                });
            }
            $.Schedule(0.25, watch);
        }
// @persistence
        try { batch = top.GetAttributeString("amk51_batch", ""); }
        catch (_) { canCheckClose = false; }
        jumpCheckpoint("HIDEOUT");
// @endpersistence
        top.SetAttributeString("amk46_live", "1");
        log("start depth=" + depth + " own=" + (top.GetAttributeString("amk46_live", "") === "1"));
        watch();
        if (!last) start("initial", [], active, function (result) { log("initial=" + result); });
    }
    log("loaded");
    $.Schedule(2, function () { begin(600); });
})();
