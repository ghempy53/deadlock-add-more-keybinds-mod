// The console owns its output events. Settings owns the read-only query.
(function () {
    "use strict";
    var channel = "ClientUI_FireOutput";
    var panel = $.GetContextPanel();
    var lastId = "";
    var cancel = null;

    function keyName(name) {
        var key = name.toLowerCase();
        var scan = /^scancode(\d+)$/.exec(key);
        if (scan) {
            var code = Number(scan[1]);
            return code === 44 ? "space" : "abcdefghijklmnopqrstuvwxyz1234567890".charAt(code - 4);
        }
        return /^([a-z0-9]|space|mouse[345]|mwheelup|mwheeldown)$/.test(key) ? key : "";
    }

    function request(message) {
        if (typeof message !== "string" || !panel.IsValid()) return;
        var match = /^amk\.jump\.ask:(AMK_\d{1,16}_\d{1,8})$/.exec(message);
        if (!match || match[1] === lastId) return;
        if (cancel) cancel();
        var id = lastId = match[1];
        var remove = [];
        var keys = null;

        function close() {
            if (cancel !== close) return;
            cancel = null;
            remove.forEach(function (off) {
                try { off(); } catch (_) {}
            });
        }
        cancel = close;

        function consume(raw) {
            if (cancel !== close) return;
            var line = raw.trim().replace(/^\[Console\]\s*/, "");
            if (line === id + "_BEGIN") {
                if (!keys) keys = [];
            } else if (keys && line === id + "_END") {
                close();
                if (keys.length) $.DispatchEvent(channel, "amk.jump.keys:" + id + ":" + keys.join("|"));
            } else if (keys && keys.length < 4) {
                // Settings removes any duplicates of the two native keys.
                var binding = /^\[Player 0\]\s*:\s*"([a-z0-9]+)"\s*=\s*"\+in_mantle"$/i.exec(line);
                var key = binding && keyName(binding[1]);
                if (key && keys.indexOf(key) === -1) keys.push(key);
            }
        }

        // Panorama can deliver a batch of lines or a single line alongside metadata.
        function receive() {
            for (var i = 0; i < arguments.length; ++i) {
                if (typeof arguments[i] === "string") arguments[i].split(/\r?\n/).forEach(consume);
            }
        }

        var targets = [panel, panel.FindChildTraverse("ConsoleLog"), panel.FindChildTraverse("ConsoleText")];
        var owner = panel.GetParent();
        while (owner && owner.id !== "EngineConsole" && owner.paneltype !== "EngineConsole") owner = owner.GetParent();
        if (owner) targets.push(owner);
        targets.forEach(function (target) {
            if (!target || typeof $.UnregisterEventHandler !== "function") return;
            ["PostConsoleText", "AddQueuedConsoleText"].forEach(function (event) {
                try {
                    var handle = $.RegisterEventHandler(event, target, receive);
                    remove.push(function () {
                        $.UnregisterEventHandler(event, target, handle === undefined ? receive : handle);
                    });
                } catch (_) {} // Some clients only expose one of these events.
            });
        });
        if (!remove.length) return close();
        $.Schedule(1, close);
        $.DispatchEvent(channel, "amk.jump.ready:" + id);
    }

    try {
        $.RegisterForUnhandledEvent(channel, request);
        if ($.Msg) $.Msg("[Jump] Console reader loaded.");
    } catch (_) {
        $.Msg("[Jump] Settings messages unavailable in the console.");
    }
})();
