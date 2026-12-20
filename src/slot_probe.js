// J52 only. No access to the command path, slot cache or player profile.
// A result is local to one run. Only the tester can establish a full restart.
function jumpSlotProbe(panel) {
    var key = "amk.j52.probe.v1";
    var ordered = /^3=[6-9][0-9]{4},4=[1-4][0-9]{4}$/;
    var localPage = "s2r://panorama/amk-j52.html";
    var hostedPage = "https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-j52.html";
    function log(message) { $.Msg("[Jump] J52 storage " + message); }
    function open() {
        return panel.IsValid() && panel.visible && panel.BHasClass("SettingsPopupVisible") &&
            !panel.BHasClass("Hidden");
    }
    // Deliberately descending, so sorting or swapping the slots fails validation.
    function sample() {
        return "3=" + (60000 + Math.floor(Math.random() * 40000)) +
            ",4=" + (10000 + Math.floor(Math.random() * 40000));
    }
    function nativeCheck() {
        try {
            var store = $.persistentStorage;
            if (!store || typeof store.getItem !== "function" ||
                    typeof store.setItem !== "function") return "UNAVAILABLE";
            var prior = store.getItem(key);
            if (prior !== null && prior !== undefined)
                return typeof prior === "string" && ordered.test(prior) ? "FOUND " + prior : "INVALID";
            var pair = sample();
            store.setItem(key, pair);
            return store.getItem(key) === pair ? "NEW " + pair : "MISMATCH";
        } catch (_) { return "DENIED"; }
    }
    function success(result) { return /^(NEW|FOUND) /.test(result); }

    function browser(source, url, ticks) {
        var frame, done = false, sent = false, status = "TIMEOUT";
        var challenge = String(10000000 + Math.floor(Math.random() * 90000000));
        var prefix = "AMK52:" + challenge + ":";
        var pair = sample();
        function finish(result) {
            if (done) return;
            done = true;
            try { if (frame && frame.IsValid()) frame.DeleteAsync(0); } catch (_) {}
            log(source + "=" + result);
            if (source === "bundled" && !success(result) && open())
                browser("https", hostedPage, 48);
        }
        function title(_, value) {
            if (done || !open() || typeof value !== "string") return;
            if (sent && value === "AMK52:reloaded") return finish("RELOADED");
            if (value === "AMK52:page" && !sent) status = "PAGE_ONLY";
            if (value === "AMK52:ready" && !sent) {
                sent = true;
                status = "NO_REPLY";
                try { frame.SetURL(url + "#" + prefix + pair); }
                catch (error) { finish("SEND_FAILED"); }
                return;
            }
            if (!sent || value.indexOf(prefix) !== 0) return;
            var reply = value.slice(prefix.length);
            if (/^(INVALID|DENIED|MISMATCH)$/.test(reply)) return finish(reply);
            var match = /^(NEW|FOUND):(.+)$/.exec(reply);
            if (!match || !ordered.test(match[2]) || (match[1] === "NEW" && match[2] !== pair))
                return finish("BAD_REPLY");
            finish(match[1] + " " + match[2]);
        }
        function watch() {
            if (done) return;
            if (!open()) return finish("CLOSED");
            if (!frame.IsValid()) return finish("LOST");
            if (ticks-- <= 0) return finish(status);
            $.Schedule(0.25, watch);
        }
        try {
            frame = $.CreatePanel("CitadelHTMLPanel", panel, "AMK52_" + source, {
                acceptsfocus: "false", hittest: "false", hittestchildren: "false"
            });
            frame.hittest = frame.hittestchildren = false;
            if (typeof frame.SetAcceptsFocus === "function") frame.SetAcceptsFocus(false);
            frame.style.ignoreParentFlow = "true";
            frame.style.width = frame.style.height = "2px";
            frame.style.opacity = "0.01";
            $.RegisterEventHandler("HTMLTitle", frame, title);
            // A blank navigation is diagnostic only. It can precede a real page.
            try {
                $.RegisterEventHandler("HTMLURLChanged", frame, function (_, address) {
                    if (!sent && status === "TIMEOUT" && address === "about:blank") status = "BLANK";
                });
            } catch (_) {}
            frame.SetURL(url);
            watch();
        } catch (_) { finish("PANEL_FAILED"); }
    }

    // Arm once per UI root, even when Settings is recreated in the same game.
    var remaining = 240;
    function start() {
        if (!panel.IsValid()) return;
        if (!open()) {
            if (remaining-- > 0) $.Schedule(0.25, start);
            else log("native=HIDDEN");
            return;
        }
        var top = panel;
        while (top.GetParent()) top = top.GetParent();
        if (top.GetAttributeString("amk52_probe", "")) return;
        top.SetAttributeString("amk52_probe", "1");
        var result = nativeCheck();
        log("native=" + result);
        if (!success(result)) browser("bundled", localPage, 16);
    }
    start();
}
