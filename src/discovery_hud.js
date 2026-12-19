// The Hideout and Settings can run in separate script contexts. Answer
// a fresh Settings request on their common panel only while in the Hideout.
(function () {
    "use strict";
    // Include reader and scanner.
    var root = $.GetContextPanel();
    function log(line) { $.Msg("[Jump] J45 hud " + line); }
    var reader = makeJumpReader(log);
    function inside() {
        var hud, active = false;
        for (var p = root, i = 0; p && p.IsValid() && i < 12; p = p.GetParent(), i++) {
            if (p.id === "Hud" || p.paneltype === "CitadelHud") hud = p;
            if (p.BHasClass("InHideout") || p.BHasClass("connectedToHideout")) active = true;
        }
        return active && hud;
    }

    function begin(waits) {
        if (!root.IsValid()) return;
        var hud = inside();
        if (!hud) {
            if (waits) return $.Schedule(0.5, function () { begin(waits - 1); });
            return log("stop=outside");
        }
        var top = hud;
        while (top.GetParent()) top = top.GetParent();
        function active() { return top.IsValid() && root.IsValid() && inside() === hud; }
        reader.twice(active, function (result) { log("result=" + result); });

        // No stored reply from a previous visit is ever reused. Stop on
        // leaving this HUD, or after the five-minute test window.
        var last = "", remaining = 1200;
        function watch() {
            if (!active() || !remaining--) return;
            var ticket = top.GetAttributeString("amk45_request", "");
            if (/^[1-9][0-9]{0,8}$/.test(ticket) && ticket !== last) {
                last = ticket;
                reader.twice(function () {
                    return active() && top.GetAttributeString("amk45_request", "") === ticket;
                }, function (result) {
                    top.SetAttributeString("amk45_reply", ticket + ":" + result);
                    log("reply=" + result);
                });
            }
            $.Schedule(0.25, watch);
        }
        watch();
        try {
            scanJumpSurfaces(hud, root, reader.services(), active, log, function () {});
        } catch (_) { log("scan=error"); }
    }
    log("loaded");
    $.Schedule(2, function () { begin(600); });
})();
