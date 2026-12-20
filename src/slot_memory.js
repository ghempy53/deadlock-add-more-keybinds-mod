// J53. Only Settings owns the browser. Bind Hotkey has a separate script
// context, so a completed Confirm hands the latest ordered pair to Settings
// through the UI root. No page response ever enters the command path.
function memoryGet(name) { return root.GetAttributeString("amk53_mem_" + name, ""); }
function memorySet(name, value) { root.SetAttributeString("amk53_mem_" + name, value); }

function memorySession() {
    if (!root.IsValid()) return "!";
    var owner = root.FindChildTraverse("MantleBinder");
    while (owner && owner.id !== "PopupSettings" && owner.paneltype !== "PopupSettings" &&
            !owner.BHasClass("SettingsPopupVisible")) owner = owner.GetParent();
    var account = memoryAccount(owner);
    // A click can precede the first visible Settings tick. Initialize an
    // untouched session here, but leave account transitions to the watcher.
    if (account && !memoryGet("epoch") && !root.GetAttributeString(cache, "")) {
        memorySet("account", account);
        memorySet("epoch", "1");
    }
    // A stale popup must fail even after switching away and back.
    return account === memoryGet("account") ? memoryGet("epoch") : "!";
}

function memoryDecode(raw) {
    var pair = raw.split("|");
    return pair.length === 2 && compact(pair).join("|") === raw ? pair : null;
}

function memoryPair() {
    if (!memoryGet("account")) return null;
    return memoryDecode(memoryGet("labels"));
}

function memoryConfirm(values) {
    var raw = values.join("|");
    if (memoryGet("account") && memorySession() !== "!" && memoryDecode(raw))
        memorySet("pending", raw);
}

function memoryWatch(row, layer, sync, editing) {
// @hosted
    // The only network destination. Per-account requests stay in the
    // fragment after the hosted page has issued a fresh challenge.
    var url = "https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-v1.html";
// @original
    // Use the VPK entry path without a network host. This package never
    // navigates to a hosted page. A blank navigation is not an empty record.
    var url = "file:///panorama/amk-v1.html";
// @endhosted
    var frame, prefix, request, ticks, failure, read, deferred;
    var sequence = 10000000, attempted = false, wasVisible = false, refresh = false;
    var candidate, samples = 0, waitEdit, waitTicks;

    function report(status) {
// @hosted
        $.Msg("[Jump] J54 https=" + status + " account=" + (memoryGet("account") ? "READY" : "UNAVAILABLE"));
// @original
        $.Msg("[Jump] J53 local=" + status + " account=" + (memoryGet("account") ? "READY" : "UNAVAILABLE"));
// @endhosted
    }
    function dispose() {
        var old = frame;
        frame = request = prefix = read = null;
        try { if (old && old.IsValid()) old.DeleteAsync(0); } catch (_) {}
    }
    function stop(status) {
        dispose();
        report(status);
    }
    function current() {
        return panel.IsValid() && root.IsValid() && row.IsValid() &&
            root.FindChildTraverse("MantleBinder") === row && memorySession() !== "!";
    }
    function send(pair) {
        var id = String(sequence++);
        var rev = memoryGet("revision");
        var command = pair ? "W:" + rev + ":" + (pair[0] || "-") + ":" + (pair[1] || "-") : "R";
        request = { tag: prefix + id + ":", pair: pair, revision: rev };
        if (pair) memorySet("flight", (Number(rev) + 1) + ":" + pair.join("|"));
        ticks = 16;
        failure = "NO_REPLY";
        try { frame.SetURL(url + "#" + request.tag + memoryGet("account") + ":mantle:" + command); }
        catch (_) { stop("SEND_FAILED"); }
    }
    function receive(reply) {
        var sent = request;
        request = null;
        if (/^(INVALID|DENIED|MISMATCH|STALE)$/.test(reply)) return stop(reply);
        var parts = reply.split(":");
        if (parts.length !== 4 || parts[0] !== (sent.pair ? "ACK" : "READ") ||
                !/^(0|[1-9][0-9]{0,8})$/.test(parts[1]) ||
                !parts.slice(2).every(function (key) { return key === "-" || allowed(key); }))
            return stop("BAD_REPLY");
        var raw = (parts[2] === "-" ? "" : parts[2]) + "|" + (parts[3] === "-" ? "" : parts[3]);
        if (!memoryDecode(raw) || (parts[1] === "0" && raw !== "|")) return stop("BAD_REPLY");
        if (sent.pair) {
            if (Number(parts[1]) !== Number(sent.revision) + 1 || raw !== sent.pair.join("|"))
                return stop("BAD_REPLY");
            memorySet("flight", "");
            memorySet("revision", parts[1]);
            // Never consume a second Confirm while acknowledging the first.
            if (memoryGet("pending") === raw) memorySet("pending", "");
            report("SAVED");
            return;
        }

        // A lost write acknowledgement can be reconciled by reading, never
        // by submitting a stale revision over a different record.
        var pending = memoryGet("pending");
        var recovered = memoryGet("flight") === parts[1] + ":" + raw;
        memorySet("flight", "");
        memorySet("revision", parts[1]);
        read = true;
        if (pending && pending === raw && parts[1] !== "0") memorySet("pending", "");
        else if (pending && !recovered && (sent.revision || "0") !== parts[1]) {
            // An unseen record changed independently. Preserve both the
            // disk record and session display. Require a fresh Confirm.
            memorySet("pending", "");
            return report("STALE");
        }
        if (!pending && !root.GetAttributeString(cache, "")) deferred = raw;
        report(parts[1] === "0" ? "EMPTY" : raw === "|" ? "CLEARED" : "FOUND");
    }
    function connect() {
        attempted = true;
        failure = "TIMEOUT";
// @hosted
        if (!memoryGet("account") || !current()) return report("SKIPPED");
        ticks = 48;
// @original
        ticks = 24;
// @endhosted
        try {
            var browser = frame = $.CreatePanel("CitadelHTMLPanel", panel, "AMK53Storage", {
                acceptsfocus: "false", hittest: "false", hittestchildren: "false"
            });
            browser.hittest = browser.hittestchildren = false;
            if (browser.SetAcceptsFocus) browser.SetAcceptsFocus(false);
            browser.style.ignoreParentFlow = "true";
            browser.style.width = browser.style.height = "2px";
            browser.style.opacity = "0.01";
            $.RegisterEventHandler("HTMLTitle", browser, function (_, value) {
                if (frame !== browser || typeof value !== "string" || !current()) return;
                if (value === "AMK1:reloaded") return stop("RELOADED");
                if (value === "AMK1:denied") return stop("DENIED");
                if (!prefix && value === "AMK1:page") failure = "PAGE_ONLY";
                if (!prefix && /^AMK1:ready:[0-9a-f]{16}$/.test(value)) {
                    prefix = "AMK1:" + value.slice(11) + ":";
                    if (!memoryGet("account")) return stop("READY");
                    return send(null);
                }
                if (request && value.indexOf(request.tag) === 0)
                    receive(value.slice(request.tag.length));
            });
            try {
                $.RegisterEventHandler("HTMLURLChanged", browser, function (_, address) {
                    if (browser === frame && !prefix && address === "about:blank" && failure === "TIMEOUT")
                        failure = "BLANK";
                });
            } catch (_) {}
            browser.SetURL(url);
        } catch (_) { stop("PANEL_FAILED"); }
    }

    function switchAccount(account) {
        dispose();
        deferred = null;
        attempted = false;
        memorySet("epoch", String(Number(memoryGet("epoch")) + 1));
        memorySet("account", account);
        ["pending", "flight", "revision", "labels"].forEach(function (name) { memorySet(name, ""); });
        [cache, beforeSave, "amk53_trusted"].forEach(function (name) { root.SetAttributeString(name, ""); });
        row.SetAttributeString(previewName, "");
        row.SetAttributeString("amk53_wait", "");
        refreshRow(["", ""]);
        refresh = true;
    }

    return function () {
        if (root.FindChildTraverse("MantleBinder") !== row) return dispose();
        var visible = panel.visible && panel.BHasClass("SettingsPopupVisible") &&
            !panel.BHasClass("Hidden") && !panel.BHasClass("lookingAtUnitSpecificBinds");
        var pending = memoryGet("pending");
        // Give a completed Confirm time to finish even if Settings just hid.
        if (visible && !wasVisible && !frame) {
            attempted = false;
            samples = 0;
        }
        wasVisible = visible;
        if (!visible && (!pending || (!frame && attempted))) {
            if (frame) dispose();
            if (!pending) attempted = false;
            if (panel.visible && panel.BHasClass("SettingsPopupVisible") && !panel.BHasClass("Hidden")) {
                var active = memoryAccount(panel);
                if (active !== memoryGet("account")) switchAccount(active);
            }
            return;
        }
        var account = memoryAccount(panel);
        if (account !== memoryGet("account")) {
            switchAccount(account);
            pending = "";
        }
        samples = candidate === account ? samples + 1 : 1;
        candidate = account;

        // Hold a late read until dismissal. An explicit session save, even
        // a clear or a partial batch, takes priority over this display hint.
        if (deferred && root.GetAttributeString(cache, "")) {
            if (pending && deferred !== "|" && pending !== deferred) {
                memorySet("pending", "");
                report("STALE");
            }
            deferred = null;
        }
        // A mixed Confirm outlives the popup. Its owner has ~1s to observe
        // the native pair. Bound this hold even if the callback disappears.
        var wait = row.GetAttributeString("amk53_wait", "");
        if (waitEdit !== wait) { waitEdit = wait; waitTicks = 6; }
        var saving = wait && wait === row.GetAttributeString("amk53_edit", "") && waitTicks-- > 0;
        if ((refresh || deferred) && visible && !saving && !editing()) {
            if (deferred) memorySet("labels", deferred);
            deferred = null;
            refresh = false;
            sync();
        }
        if (frame && !frame.IsValid()) return stop("LOST");
        if (frame && (!prefix || request) && --ticks <= 0) return stop(failure);
        if (!frame && !attempted && (visible || pending) && samples >= (account ? 2 : 8) &&
                (!memoryGet("revision") || pending)) connect();
        pending = memoryGet("pending");
        if (frame && read && !request && pending && current()) {
            var pair = memoryDecode(pending);
            if (!pair) return stop("INVALID");
            send(pair);
        }
    };
}
