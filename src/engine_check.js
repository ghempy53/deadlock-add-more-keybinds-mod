// J40 runs once in Settings. The stock console, its input, and the editor
// are never inspected. Only an output control created here can supply data.
(function () {
    "use strict";
    var settings = $.GetContextPanel();
    var host, output, label, finished = false;
    var token = "AMK40_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    var ready = token + "_READY";
    var sources = [], previous, height;
    var details = "local=unchecked", hints = "";
    var rowPattern = /^\[Player 0\]\s*:\s*"([a-z0-9]{1,16})"\s*=\s*"\+in_mantle"$/i;
    var posts = null, detach, received = 0;

    function finish(reason) {
        if (finished) return;
        finished = true;
        if (detach) {
            try { detach(); } catch (_) { details += " detach=failed"; }
        }
        try {
            if (host && host.IsValid() && host.GetParent() === settings) host.DeleteAsync(0);
        } catch (_) { details += " cleanup=failed"; }
        $.Msg("[Jump] J40 " + details + " result=" + reason + hints);
    }

    function visible() {
        return settings.IsValid() && settings.BHasClass("SettingsPopupVisible") && !settings.BHasClass("Hidden");
    }

    function attached() {
        return visible() && host.IsValid() && host.GetParent() === settings &&
            output.IsValid() && output.GetParent() === host && output.paneltype === "ConsoleText" &&
            !host.hittest && !host.hittestchildren && !output.hittest && !output.hittestchildren;
    }

    function later(delay, callback) {
        $.Schedule(delay, function () {
            if (finished) return;
            try {
                if (!attached()) return finish("interrupted");
                callback();
            } catch (_) { finish("read-error"); }
        });
    }

    function keyName(raw) {
        var key = raw.toLowerCase(), scan = /^scancode([1-9]\d?)$/.exec(key);
        if (scan) {
            var code = Number(scan[1]);
            key = code === 42 ? "backspace" : code === 44 ? "space" :
                "abcdefghijklmnopqrstuvwxyz1234567890".charAt(code - 4);
        }
        if (key === "spacebar") key = "space";
        return /^(?:[a-z0-9]|space|backspace|mouse[345]|mwheelup|mwheeldown)$/.test(key) ? key : "";
    }

    // Another Source 2 game also uses the bare command in dollar tokens.
    // Classify expansions independently of the engine test, even if the
    // ConsoleText factory is unavailable. Never render the returned text.
    function hint(name) {
        var input = "$" + "{" + name + "}";
        try {
            var value = $.Localize(input, settings);
            if (typeof value !== "string") return "unavailable";
            value = value.trim();
            if (value === input) return "literal";
            if (!value) return "empty";
            if (value.length > 128) return "other";
            var keys = value.split(/\s*[,|/]\s*|\s+or\s+/i).map(keyName);
            return keys.length <= 4 && keys.indexOf("") < 0 ? keys.join(",") : "other";
        } catch (_) { return "error"; }
    }

    function contentHeight() {
        try {
            var n = output.contentheight;
            if (typeof n === "number" && isFinite(n) && n >= 0) return Math.round(n);
        } catch (_) {}
        return null;
    }

    function lines(text) {
        // Strip decorations only at the edges. A prompt echoing the command
        // the user typed ("> echo ...") is never an engine reply.
        var edge = /^(?:\x1b\[[0-9;]*m|[\s\x00-\x1f])+/;
        return text.split(/[\r\n]+/).map(function (line) {
            return line.replace(edge, "").replace(/^\[Console\]/, "").replace(edge, "")
                .replace(/(?:\x1b\[[0-9;]*m|[\s\x00-\x1f])+$/, "");
        }).filter(Boolean);
    }

    // A native control can paint text without exposing any children. Listen
    // only on our new output and only after an empty baseline. A callback
    // count is never a substitute for the fresh marker or a binding row.
    function watchPosts() {
        if (typeof $.RegisterEventHandler !== "function" || typeof $.UnregisterEventHandler !== "function") return;
        var position = -1;
        function receive() {
            if (finished || !posts) return;
            if (++received > 64 || arguments.length > 8) { posts = null; return; }
            if (position >= 0 && typeof arguments[position] !== "string") {
                posts.push("?");
                return;
            }
            for (var i = 0; i < arguments.length; i++) {
                if (typeof arguments[i] !== "string" || (position >= 0 && i !== position)) continue;
                if (arguments[i].length > 8192) { posts = null; return; }
                var chunk = lines(arguments[i]);
                if (position < 0) {
                    if (!once(chunk, ready)) continue;
                    position = i;
                }
                if (posts.length + chunk.length > 128) { posts = null; return; }
                chunk.forEach(function (line) {
                    var marker = line === ready || (line.indexOf(token) === 0 &&
                        /^_[12]_(BEGIN|END)$/.test(line.slice(token.length)));
                    posts.push(marker || rowPattern.test(line) ? line : "?");
                });
            }
        }
        try {
            posts = [];
            var handle = $.RegisterEventHandler("PostConsoleText", output, receive);
            if (handle === false || handle === null) { posts = null; return; }
            detach = function () {
                $.UnregisterEventHandler("PostConsoleText", output, handle === undefined ? receive : handle);
            };
        } catch (_) { posts = null; }
    }

    // Read only this new leaf and its own label descendants. Keep the two
    // views independent. A missing property is different from an empty string.
    function snapshot() {
        var direct, labels = [], size = 0, count = 0;
        try { direct = output.text; } catch (_) {}
        if (typeof direct !== "string") direct = null;
        if (direct && direct.length > 8192) return null;
        function walk(node, depth) {
            var children;
            try { children = node.Children(); } catch (_) {}
            if (!Array.isArray(children)) {
                var n = node.GetChildCount();
                if (!Number.isInteger(n) || n < 0 || n > 48) return false;
                children = [];
                for (var j = 0; j < n; j++) children.push(node.GetChild(j));
            }
            if ((count += children.length) > 48 || depth > 5) return false;
            for (var i = 0; i < children.length; i++) {
                var child = children[i];
                if (!child.IsValid() || child.GetParent() !== node) return false;
                if (child.paneltype === "Label") {
                    var text = child.text;
                    if (typeof text !== "string" || (size += text.length) > 8192) return false;
                    labels.push(text);
                } else if (!walk(child, depth + 1)) return false;
            }
            return true;
        }
        if (!walk(output, 0)) return null;
        return {
            self: direct === null ? null : lines(direct),
            labels: lines(labels.join("\n")),
            posts: posts,
            count: count, labelCount: labels.length
        };
    }

    function once(data, value) {
        var at = data.indexOf(value);
        return at !== -1 && at === data.lastIndexOf(value);
    }

    // Never combine partial observations, player slots, aliases or substrings.
    function decode(data, id) {
        var start = id + "_BEGIN", end = id + "_END", keys = [];
        if (!data || !once(data, start) || !once(data, end)) return "incomplete";
        var first = data.indexOf(start), last = data.indexOf(end);
        if (first >= last) return "invalid-order";
        for (var i = first + 1; i < last; i++) {
            var row = rowPattern.exec(data[i]);
            var name = row && keyName(row[1]);
            if (!name || keys.indexOf(name) >= 0) return "ambiguous";
            keys.push(name);
        }
        return keys.length ? "keys=" + keys.sort().join(",") : "no-rows";
    }

    function query(round) {
        var id = token + "_" + round;
        if (!attached()) return finish("interrupted");
        $.DispatchEvent("CitadelConCommand", "echo " + id + "_BEGIN");
        $.DispatchEvent("CitadelConCommand", "key_findbinding +in_mantle");
        $.DispatchEvent("CitadelConCommand", "echo " + id + "_END");
        later(0.5, function () {
            var sample = snapshot();
            if (!sample) return finish("limit");
            var results = sources.map(function (name) { return decode(sample[name], id); });
            var result = results[0];
            if (results.some(function (v) { return v !== result; })) return finish("disagreement");
            if (result.indexOf("keys=") !== 0) return finish(result);
            if (round === 2) return finish(previous === result ? "repeat-" + result : "changed");
            previous = result;
            query(2);
        });
    }

    function calibrate() {
        var sample = snapshot();
        if (!sample) return finish("limit");
        function state(name) {
            var data = sample[name];
            if (!data) return "unavailable";
            if (!data.length) return "empty";
            if (!once(data, ready)) return "no-marker";
            sources.push(name);
            return "marker";
        }
        var after = contentHeight();
        details += " self=" + state("self") + " labels=" + state("labels") +
            " posts=" + state("posts") + " callbacks=" + received +
            " children=" + sample.count + " labelCount=" + sample.labelCount +
            " height=" + (height === null || after === null ? "-" : height + "/" + after);
        if (!sources.length) return finish("no-marker");
        query(1);
    }

    function baseline() {
        if (!label.IsValid() || label.GetParent() !== host || label.text !== token + "_LOCAL")
            return finish("label-failed");
        details = "local=ok";
        var sample = snapshot();
        if (!sample) return finish("limit");
        if ((sample.self && sample.self.length) || sample.labels.length) return finish("prefilled");
        height = contentHeight();
        watchPosts();
        var result = $.DispatchEvent("CitadelConCommand", "echo " + ready);
        details += " echo=" + (typeof result === "boolean" ? String(result) : "sent");
        later(0.5, calibrate);
    }

    function create(type, parent, id) {
        var props = {
            hittest: "false", hittestchildren: "false", acceptsfocus: "false",
            scrollparenttofitwhenfocused: "false"
        };
        if (type === "ConsoleText") props.AllowOversized = "1";
        var p = $.CreatePanel(type, parent, id, props);
        if (!p || !p.IsValid() || p.GetParent() !== parent) throw Error("unexpected panel");
        p.hittest = p.hittestchildren = false;
        return p;
    }

    function start(remaining) {
        try {
            if (!settings.IsValid()) return;
            if (!visible()) {
                if (remaining > 0) $.Schedule(1, function () { start(remaining - 1); });
                return;
            }
            hints = " bare=" + ["in_mantle", "jump", "use", "amk40_missing"].map(hint).join("/");
            host = create("Panel", settings, "AMK40Host");
            host.enabled = false;
            host.style.ignoreParentFlow = "true";
            host.style.opacity = "0";
            host.style.width = "920px";
            host.style.height = "300px";
            label = create("Label", host, "AMK40Reference");
            label.text = token + "_LOCAL";
            details = "local=created";
            output = create("ConsoleText", host, "AMK40Output");
            output.enabled = false;
            if (output.paneltype !== "ConsoleText") return finish("wrong-type");
            output.style.fontSize = "14px";
            later(0.15, baseline);
        } catch (_) { finish("setup-error"); }
    }
    $.Schedule(0.25, function () { start(300); });
})();
