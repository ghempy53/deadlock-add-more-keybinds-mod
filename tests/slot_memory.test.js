// Run the assembled Settings and Bind Hotkey contexts against the real
// page script. Only fake browser storage survives a simulated process exit.
// Delivery, local account exposure and in-game navigation remain Windows assumptions.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel} = require("./panorama");
const {page, storage, local, url: hosted} = require("./slot_page");

function fixture(revision, endpoint, live) {
    const editor = execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + live + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
    const launch = (disk, options) => start(editor, endpoint, disk, options);
    function populated() {
        const u = launch();
        add(u);
        u.tick(1);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
        return u.disk;
    }
    const source = endpoint === hosted ? "https" : "local";
    const status = result => "[Jump] J" + revision + " " + source + "=" + result + " account=READY";
    return {revision, endpoint, launch, populated, status, trusted: "amk" + revision + "_trusted"};
}

const rollback = fixture(53, local, 53);
const warning = "Editing extra keys may overwrite or remove existing console bindings.";
const current = fixture(68, hosted, "True");
function both(name, run) {
    for (const build of [rollback, current]) test("J" + build.revision + " " + name, () => run(build));
}

function start(editor, endpoint, disk = storage(), options = {}) {
    const frames = [], urls = [], held = [];
    let anchor;
    const browser = {
        RegisterEventHandler(event, frame, fn) { frame[event] = fn; },
        CreatePanel(type, parent, id) {
            const frame = new Panel(id, parent);
            if (type !== "CitadelHTMLPanel") return frame;
            const document = page(disk, {initial: endpoint, denied: options.denied});
            frames.push(frame);
            frame.SetURL = url => {
                urls.push(url);
                if (options.blank) return frame.HTMLURLChanged(frame, "about:blank");
                const title = url === endpoint ? document.document.title : document.send(url);
                const reply = value => frame.HTMLTitle(frame, value || title);
                if (options.hold && title.includes(":" + options.hold + ":")) held.push({reply, title});
                else reply();
            };
            return frame;
        },
        ...options.$
    };
    const u = ui("", options.secondary ?? "J", {Game: options.Game, Input: options.Input, $: browser, setup(root) {
        const settings = root.FindChild("PopupSettings");
        settings.paneltype = "PopupSettings";
        settings.id = "";
        anchor = new Panel("AMKLocalAccount", settings);
        anchor.accountid = options.account ?? 42;
        anchor.paneltype = "CitadelUserName";
    }}, editor);
    assert.deepEqual(urls, [], "no browser on startup");
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(options.wait ?? 3);
    return Object.assign(u, {anchor, frames, disk, held, urls, options});
}
const attr = (u, name) => u.root.GetAttributeString(name, "");
const labels = u => [3, 4].map(slot => {
    const group = u.row.FindChildTraverse("AMKSlot" + slot);
    return group.BHasClass("AMKBound") ? group.FindChildTraverse("KeyboardLetter").text : "";
});
const extra = (u, slot) => {
    u.row.FindChildTraverse("AMKKey" + slot).handlers.onactivate();
    u.tick();
    assert.ok(u.rowEditor.dialog.BHasClass("AMKEditing"));
    return u.rowEditor;
};
const writes = disk => disk.calls.filter(([kind]) => kind === "set").map(call => call[2]);
function reopen(u) {
    u.settings.RemoveClass("SettingsPopupVisible");
    u.tick(0.5);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(2);
}
function add(u, first = "v", second = "b") {
    const d = u.clickPlus();
    d.type(first);
    if (second) { d.select(4); d.type(second); }
    d.click("AMKConfirm");
}
both("starts with a passive read, no migration, and no writes before Confirm", ({launch, status, endpoint}) => {
    const u = launch();
    assert.equal(u.frames.length, 1);
    assert.equal(u.frames[0].acceptsFocus, false);
    assert.equal(u.frames[0].hittest, false);
    assert.equal(u.urls[0], endpoint);
    assert.match(u.urls[1].slice(endpoint.length), /^#AMK1:[0-9a-f]{16}:\d{8}:[0-9a-f]{32}:mantle:R$/);
    assert.deepEqual(labels(u), ["", ""]);
    assert.ok(u.messages.includes(status("EMPTY")));
    const d = u.clickPlus();
    assert.equal(d.find("AMKSlotNotice").hittest, false);
    d.type("v");
    d.select(4);
    d.type("v");
    assert.equal(d.confirm.enabled, false);
    d.click("AMKCancel");
    assert.deepEqual(u.commands, []);
    assert.deepEqual(writes(u.disk), []);
    add(u);
    u.tick(1);
    assert.deepEqual(u.commands, ['bind "v" "+in_mantle"', 'bind "b" "+in_mantle"']);
    assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    assert.ok(u.urls.every(url => url === endpoint || url.startsWith(endpoint + "#AMK1:")));
    assert.ok(u.messages.includes(status("SAVED")));
    reopen(u);
    assert.deepEqual(labels(u), ["V", "B"]);
    assert.equal(u.frames.length, 1);
});

both("restores ordered labels to both native buttons and both extra caps without claiming ownership", ({launch, populated, trusted}) => {
    const u = launch(populated());
    assert.deepEqual(labels(u), ["V", "B"]);
    assert.equal(attr(u, "amk_jump_keys"), "");
    assert.equal(attr(u, trusted), "");
    for (const button of [u.primary, u.secondary]) {
        const d = button.handlers.onactivate();
        assert.deepEqual([d.face(3), d.face(4)], ["V", "B"]);
        d.press(4, "N");
        d.click("CancelBinding");
    }
    for (const slot of [3, 4]) {
        const d = extra(u, slot);
        assert.deepEqual([d.face(3), d.face(4)], ["V", "B"]);
        d.click("AMKReset");
        d.click("AMKCancel");
    }
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
});

test("a second Reset click stays inside the extra editor and Cancel preserves restored keys", () => {
    const saved = current.launch();
    add(saved, "y", "h");
    saved.tick(1);
    const u = current.launch(saved.disk);
    const d = extra(u, 3);
    const reset = d.find("AMKReset");
    const faces = () => [1, 2, 3, 4].map(n => d.face(n));
    assert.deepEqual(faces(), ["SPACE", "J", "Y", "H"]);
    d.click("AMKReset");
    function checkDraft() {
        assert.ok(d.dialog.BHasClass("AMKEditing"));
        assert.deepEqual(faces(), ["SPACE", "J", undefined, undefined]);
        assert.equal(reset.enabled, false);
        assert.equal(d.confirm.enabled, true);
    }
    checkDraft();

    // Model a pointer that skips disabled controls. Without a target
    // on the footer this click can reach the full-screen backdrop.
    const footer = reset.GetParent();
    assert.equal(footer, d.confirm.GetParent());
    if (footer.hittest !== false && footer.handlers.onactivate) footer.handlers.onactivate();
    else d.click("AMKBackdrop");
    u.tick(0.5);
    checkDraft();
    d.click("AMKCancel");
    assert.ok(!d.dialog.BHasClass("AMKEditing"));
    assert.deepEqual(labels(u), ["Y", "H"]);

    // Reopening and changing the draft must still re-enable Reset.
    const next = extra(u, 4);
    next.click("AMKReset");
    next.select(3);
    reset.handlers.onactivate(); // A queued activation must not stop a new capture.
    next.type("y");
    assert.equal(next.face(3), "Y");
    assert.equal(reset.enabled, true);
    next.click("AMKReset");
    checkDraft();
    next.click("AMKBackdrop");
    u.tick(1);
    assert.ok(!next.dialog.BHasClass("AMKEditing"));
    assert.deepEqual(labels(u), ["Y", "H"]);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    assert.deepEqual(writes(u.disk), ["1:1:y:h"]);
});

both("reorders untrusted labels, replaces, compacts, preserves provenance, and clears", ({launch, populated, trusted, revision}) => {
    const u = launch(populated());
    const d = extra(u, 3);
    d.type("b");
    d.select(4);
    d.type("v");
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(u.commands, []);
    assert.equal(attr(u, trusted), "");
    const replace = u.secondary.handlers.onactivate();
    replace.press(3, "N");
    replace.click("AMKConfirm");
    u.tick(1);
    assert.equal(attr(u, trusted), "n");
    const clear = extra(u, 3);
    clear.click("AMKClear3");
    clear.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(labels(u), ["V", ""]);
    assert.equal(attr(u, trusted), "");
    const again = launch(u.disk);
    const reset = again.clickPlus();
    assert.equal(reset.face(3), "V");
    reset.click("AMKReset");
    reset.click("AMKConfirm");
    again.tick(1);
    assert.deepEqual(writes(u.disk), ["1:1:v:b", "1:2:b:v", "1:3:n:v", "1:4:v:-", "1:5:-:-"]);
    assert.deepEqual([...u.commands, ...again.commands], revision >= 64 ?
        ['bind "n" "+in_mantle"', 'unbind "b"', 'unbind "n"', 'unbind "v"'] : ['bind "n" "+in_mantle"', 'unbind "n"']);
    assert.deepEqual(labels(launch(u.disk)), ["", ""]);
});

both("restores mouse and wheel glyphs and replaces slot four alone", ({launch, revision}) => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    d.press(3, "MouseButton4");
    d.press(4, "MouseWheelDown");
    d.click("AMKConfirm");
    u.tick(1);
    const again = launch(u.disk);
    const edit = again.secondary.handlers.onactivate();
    for (const [slot, cls] of [[3, "MouseButton4"], [4, "MouseWheelDown"]]) {
        for (const glyph of [edit.find("AMKDisplay" + slot), again.row.FindChildTraverse("AMKKey" + slot)])
            assert.ok(glyph.FindChildTraverse("MouseButtonImage").BHasClass(cls));
    }
    edit.press(4, "MouseWheelUp");
    edit.click("AMKConfirm");
    again.tick(1);
    assert.deepEqual(again.commands, revision >= 64 ?
        ['bind "mwheelup" "+in_mantle"', 'unbind "mwheeldown"'] : ['bind "mwheelup" "+in_mantle"']);
    assert.deepEqual(writes(u.disk), ["1:1:mouse4:mwheeldown", "1:2:mouse4:mwheelup"]);
});

both("account changes isolate records and dismiss old drafts without saving", ({launch, populated, trusted}) => {
    for (const native of [false, true]) {
        const u = launch(populated());
        const d = native ? u.open() : extra(u, 3);
        if (native) d.setSecondary("X");
        else d.type("n");
        u.anchor.accountid = 43;
        if (native) d.native.handlers.onactivate();
        else d.click("AMKConfirm");
        u.tick(1);
        assert.ok(native ? d.dialog.closed : !d.dialog.BHasClass("AMKEditing"));
        assert.deepEqual(labels(u), ["", ""]);
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
        add(u, "x", "");
        u.tick(1);
        assert.deepEqual(labels(launch(u.disk, {account: 43})), ["X", ""]);
        assert.deepEqual(labels(launch(u.disk)), ["V", "B"]);
        u.anchor.accountid = 0;
        u.tick(3);
        assert.deepEqual(labels(u), ["", ""]);
        assert.equal(attr(u, trusted), "");
    }
});

both("a late read cannot disturb a draft, a new Confirm, or a closed view", ({launch, populated, status}) => {
    for (const mode of ["cancel", "confirm", "closed"]) {
        const u = launch(populated(), {hold: "READ"});
        const d = u.clickPlus();
        d.type("x");
        if (mode === "confirm") d.click("AMKConfirm");
        if (mode === "closed") {
            d.click("AMKCancel");
            u.settings.RemoveClass("SettingsPopupVisible");
            u.tick(0.5);
        }
        u.held[0].reply();
        u.tick(1);
        if (mode === "cancel") {
            assert.equal(d.face(3), "X");
            assert.deepEqual(labels(u), ["", ""]);
            d.click("AMKCancel");
            u.tick(1);
            assert.deepEqual(labels(u), ["V", "B"]);
        } else if (mode === "confirm") {
            assert.deepEqual(labels(u), ["X", ""]);
            assert.deepEqual(u.commands, ['bind "x" "+in_mantle"']);
            assert.ok(u.messages.includes(status("STALE")));
        } else assert.deepEqual(labels(u), ["", ""]);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    }
});

both("immediate opening and closing cannot drop a completed Confirm", ({launch}) => {
    for (const wait of [0, 3]) {
        const u = launch(storage(), {wait});
        if (wait) reopen(u);
        add(u);
        u.settings.RemoveClass("SettingsPopupVisible");
        u.tick(3);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    }
});

both("serializes rapid edits and recovers the prior write after a missed ACK", ({launch}) => {
    for (const lost of [false, true]) {
        const u = launch(storage(), {hold: "ACK"});
        add(u);
        u.tick(1);
        const change = extra(u, 4);
        change.type("n");
        change.click("AMKConfirm");
        u.tick(1);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
        u.options.hold = "";
        if (lost) {
            u.tick(8);
            reopen(u);
        }
        u.held[0].reply();
        u.held[0].reply();
        u.tick(1);
        assert.deepEqual(writes(u.disk), ["1:1:v:b", "1:2:v:n"]);
        assert.deepEqual(labels(u), ["V", "N"]);
    }
});

both("fails closed on bad records, unavailable accounts, missing pages and invalid readback", ({launch, status, endpoint}) => {
    for (const mode of ["account", "blank", "denied", "invalid", "schema", "badReply"]) {
        const disk = storage();
        const opts = {account: mode === "account" ? "local" : 42, blank: mode === "blank",
            denied: mode === "denied", hold: mode === "badReply" ? "READ" : ""};
        if (mode === "invalid" || mode === "schema")
            disk.getItem = () => mode === "invalid" ? "1:1:v:v" : "2:1:v:b";
        const u = launch(disk, opts);
        if (mode === "badReply") u.held[0].reply(u.held[0].title.replace("0:-:-", "0:v:b"));
        u.tick(12);
        assert.deepEqual(labels(u), ["", ""]);
        add(u);
        u.tick(2);
        assert.deepEqual(labels(u), ["V", "B"]);
        assert.equal(u.commands.length, 2);
        assert.equal(u.frames.length, mode === "account" && endpoint === hosted ? 0 : 1);
        assert.deepEqual(writes(disk), []);
        if (mode === "account") assert.equal(disk.calls.length, 0);
        if (mode === "blank") {
            assert.ok(u.messages.includes(status("BLANK")));
            opts.blank = false;
            reopen(u);
            assert.deepEqual(writes(disk), ["1:1:v:b"]);
        }
    }
});

both("does not publish an interrupted batch or a known foreign owner", ({launch, populated}) => {
    const calls = [];
    const u = launch(storage(), {$: {DispatchEvent(event, command) {
        if (event !== "CitadelConCommand") return;
        calls.push(command);
        if (calls.length === 2) throw Error("interrupted");
    }}});
    add(u);
    u.tick(1);
    assert.equal(calls.length, 2);
    assert.deepEqual(writes(u.disk), []);
    const occupied = {};
    const v = launch(populated(), {$: {LoadKeyValuesFile: () => ({bindings: occupied})}});
    const d = extra(v, 3);
    d.type("n");
    occupied.n = "+other";
    d.click("AMKConfirm");
    assert.equal(d.confirm.enabled, false);
    assert.deepEqual(v.commands, []);
    assert.deepEqual(writes(v.disk), ["1:1:v:b"]);
});

both("mixed saves require native acknowledgement before publishing extras", ({launch, populated, revision}) => {
    for (const accepted of [false, true]) {
        const u = launch(populated());
        const d = u.open();
        d.setSecondary("X");
        d.click("AMKClear4");
        d.click("AMKConfirm");
        u.tick(0.1);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
        if (accepted) u.row.FindChildTraverse("keyboardSecondaryGlyph").FindChildTraverse("KeyboardLetter").text = "X";
        u.tick(2);
        assert.deepEqual(u.commands, accepted && revision >= 64 ? ['unbind "b"'] : []);
        assert.equal(writes(u.disk).length, accepted ? 2 : 1);
        if (accepted) assert.deepEqual(labels(launch(u.disk)), ["V", ""]);
    }
});

both("a late read cannot interrupt mixed Confirm while the native pair settles", ({launch, populated}) => {
    const u = launch(populated(), {hold: "READ"});
    const d = u.open();
    d.setSecondary("N");
    d.find("AMKField3").handlers.onmousedown();
    d.select(3);
    d.type("x");
    d.click("AMKConfirm");
    u.held[0].reply();
    u.tick(0.3);
    assert.deepEqual(labels(u), ["", ""]);
    u.row.FindChildTraverse("keyboardSecondaryGlyph").FindChildTraverse("KeyboardLetter").text = "N";
    u.tick(1);
    assert.deepEqual(u.commands, ['bind "x" "+in_mantle"']);
    assert.deepEqual(labels(u), ["X", ""]);
    assert.deepEqual(writes(u.disk), ["1:1:v:b"], "preserve unseen disk state until a fresh Confirm");
    add(u, "t", "");
    u.tick(1);
    assert.deepEqual(writes(u.disk), ["1:1:v:b", "1:2:x:t"]);
});

both("native-only controls survive disagreement between popup and Settings contexts", ({launch, populated}) => {
    const Game = {GetLocalPlayerInfo: () => ({account_id: 42})};
    const u = launch(populated(), {account: "local", Game});
    assert.deepEqual(labels(u), ["V", "B"]);
    delete Game.GetLocalPlayerInfo;
    const d = u.open();
    assert.equal(d.dialog.BHasClass("AMKJump"), false);
    d.setSecondary("X");
    d.click("ConfirmBinding");
    assert.equal(u.nativeSaves.length, 1);
    assert.deepEqual(u.commands, []);
    assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
});

for (const revision of [54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67]) test("J68 reads J" + revision + " labels and rolls back without replaying binds", () => {
    const previous = fixture(revision, hosted, revision);
    const disk = previous.populated();
    const u = current.launch(disk);
    assert.ok(u.messages.includes(current.status("FOUND")));
    assert.deepEqual(labels(u), ["V", "B"]);
    const d = extra(u, 3);
    d.type("b");
    d.select(4);
    d.type("v");
    d.click("AMKConfirm");
    u.tick(1);
    const restored = previous.launch(disk);
    assert.ok(restored.messages.includes(previous.status("FOUND")));
    assert.deepEqual(labels(restored), ["B", "V"]);
    assert.deepEqual([...u.commands, ...restored.commands, ...u.nativeSaves, ...restored.nativeSaves], []);
    assert.deepEqual(writes(disk), ["1:1:v:b", "1:2:b:v"]);
});

test("J68 sends only the fixed address before the fragment and logs only storage status", () => {
    const u = current.launch(storage(), {account: 123456789});
    add(u);
    u.tick(1);
    assert.equal(u.urls.length, 3);
    for (const address of u.urls)
        assert.equal(address.split("#")[0], "https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-v1.html");
    const read = /^#AMK1:([a-f0-9]{16}):(\d{8}):([a-f0-9]{32}):mantle:R$/.exec(u.urls[1].slice(hosted.length));
    const write = /^#AMK1:([a-f0-9]{16}):(\d{8}):([a-f0-9]{32}):mantle:W:0:v:b$/.exec(u.urls[2].slice(hosted.length));
    assert.ok(read && write);
    assert.equal(read[1], write[1]);
    assert.notEqual(read[2], write[2]);
    assert.equal(read[3], write[3]);
    assert.deepEqual(u.messages.filter(line => line.includes("[Jump] J68 https=")),
        [current.status("EMPTY"), current.status("SAVED")]);
    for (const value of [read[1], read[3], hosted, "123456789"])
        assert.equal(u.messages.some(line => line.includes(value)), false);
});

test("J68 waits for a stable account before requesting the page and makes no guest record", () => {
    const u = current.launch(storage(), {account: "local", wait: 1.75});
    const skip = "[Jump] J68 https=SKIPPED account=UNAVAILABLE";
    assert.equal(u.messages.includes(skip), false);
    u.tick(0.25);
    assert.ok(u.messages.includes(skip));
    u.tick(20);
    assert.equal(u.messages.filter(line => line === skip).length, 1);
    assert.deepEqual(u.urls, []);
    u.anchor.accountid = 42;
    u.tick(0.25);
    u.anchor.accountid = 43;
    u.tick(0.25);
    assert.deepEqual(u.urls, []);
    u.tick(0.25);
    assert.equal(u.urls[0], hosted);
    assert.ok(u.messages.includes(current.status("EMPTY")));
    assert.deepEqual(writes(u.disk), []);
});

test("J68 rejects a delayed page handshake after account loss, closure or the 12-second deadline", () => {
    for (const mode of ["lost", "closed", "expired", "delayed"]) {
        const u = current.launch(storage(), {hold: "ready", wait: 0.5});
        assert.deepEqual(u.urls, [hosted]);
        assert.equal(u.held.length, 1);
        if (mode === "lost") u.anchor.accountid = 0;
        if (mode === "closed") u.settings.RemoveClass("SettingsPopupVisible");
        u.tick(11.75);
        assert.equal(u.messages.includes(current.status("TIMEOUT")), false);
        if (mode === "expired") {
            u.tick(0.25);
            assert.ok(u.messages.includes(current.status("TIMEOUT")));
        }
        u.held[0].reply();
        u.held[0].reply();
        u.tick(1);
        assert.equal(u.urls.length, mode === "delayed" ? 2 : 1);
        assert.equal(u.disk.calls.length, mode === "delayed" ? 1 : 0);
        assert.deepEqual(u.commands, []);
    }
});

test("J68 abandons an unanswered read after four seconds and ignores its late response", () => {
    const u = current.launch(current.populated(), {hold: "READ", wait: 0.5});
    u.tick(3.75);
    assert.equal(u.messages.includes(current.status("NO_REPLY")), false);
    u.tick(0.25);
    assert.ok(u.messages.includes(current.status("NO_REPLY")));
    u.held[0].reply();
    u.tick(1);
    assert.deepEqual(labels(u), ["", ""]);
    assert.deepEqual(u.commands, []);
    u.options.hold = "";
    reopen(u);
    assert.deepEqual(labels(u), ["V", "B"]);
    assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
});

test("restored Y and H can be duplicated, reordered and cancelled without a write", () => {
    const saved = current.launch();
    add(saved, "y", "h");
    saved.tick(1);
    const u = current.launch(saved.disk);
    const d = extra(u, 3);
    d.type("h");
    assert.equal(d.confirm.enabled, false);
    for (const slot of [3, 4]) assert.ok(d.find("AMKDisplay" + slot).BHasClass("AMKConflictKey"));
    d.select(4);
    d.type("y");
    for (const slot of [3, 4]) assert.ok(!d.find("AMKDisplay" + slot).BHasClass("AMKConflictKey"));
    d.click("AMKCancel");
    reopen(u);
    assert.deepEqual(labels(u), ["Y", "H"]);
    assert.deepEqual(writes(u.disk), ["1:1:y:h"]);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("restored Jump through Space shows the idle J beside Y and H, then cancels without writes", () => {
    const saved = fixture(54, hosted, 54).launch();
    add(saved, "y", "h");
    saved.tick(1);
    const u = current.launch(saved.disk);
    assert.ok(u.messages.includes(current.status("FOUND")));
    assert.deepEqual(labels(u), ["Y", "H"]);
    const d = u.primary.handlers.onactivate();
    u.tick(2);
    assert.ok(d.find("PrimaryBinding").BHasClass("ShowCursor"));
    assert.ok(!d.find("PrimaryBinding").BHasClass("AMKIdleKey"));
    assert.ok(d.find("PrimaryBinding").BHasClass("AMKFocusKey"));
    assert.ok(!d.find("SecondaryBinding").BHasClass("AMKFocusKey"));
    assert.ok(d.find("SecondaryBinding").BHasClass("AMKIdleKey"));
    assert.deepEqual([d.find("AMKPrimary").FindChildTraverse("KeyboardLetter").text,
        d.find("AMKSecondary").FindChildTraverse("KeyboardLetter").text, d.face(3), d.face(4)],
        ["SPACE", "J", "Y", "H"]);
    assert.deepEqual(u.messages.filter(line => line.includes("J68 popup=")), ["[Jump] J68 popup=focus,copy"]);
    d.click("CancelBinding");
    reopen(u);
    assert.deepEqual(labels(u), ["Y", "H"]);
    assert.deepEqual(writes(u.disk), ["1:1:y:h"]);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("unchanged Confirm from each restored slot closes without saving or trusting the labels", () => {
    const saved = current.launch();
    add(saved, "y", "h");
    saved.tick(1);
    const u = current.launch(saved.disk);
    const urls = u.urls.slice();
    for (const slot of [1, 2, 3, 4]) {
        const d = slot < 3 ? (slot === 1 ? u.primary : u.secondary).handlers.onactivate() : extra(u, slot);
        assert.ok(d.confirm.enabled);
        d.click("AMKConfirm");
        u.tick(0.5);
        assert.ok(slot < 3 ? d.dialog.closed : !d.dialog.BHasClass("AMKEditing"));
        assert.deepEqual(labels(u), ["Y", "H"]);
        assert.equal(attr(u, "amk_jump_keys"), "");
        assert.equal(attr(u, current.trusted), "");
    }
    assert.deepEqual(u.urls, urls);
    assert.deepEqual(writes(u.disk), ["1:1:y:h"]);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("one shared notice follows add, reset, reorder and replacement without granting ownership", () => {
    const u = current.launch(current.populated());
    const d = extra(u, 3);
    const note = d.find("AMKSlotNotice");
    assert.equal(note.text, warning);
    d.click("AMKReset");
    assert.equal(note.text, warning);
    d.select(3);
    d.type("b");
    d.select(4);
    d.type("v");
    assert.equal(note.text, warning);
    d.select(4);
    d.type("x");
    assert.equal(note.text, warning);
    d.click("AMKCancel");
    assert.deepEqual(u.commands, []);
    assert.deepEqual(labels(u), ["V", "B"]);
    assert.equal(extra(u, 4).find("AMKSlotNotice").text, warning);
});

test("a partial batch identifies both attempted keys and never replays or crosses accounts", () => {
    const calls = [];
    const u = current.launch(storage(), {$: {DispatchEvent(event, data) {
        if (event !== "CitadelConCommand") return;
        calls.push(data);
        if (calls.length === 2) throw Error("private failure");
    }}});
    const d = u.clickPlus();
    d.type("x");
    d.select(4);
    d.type("y");
    d.click("AMKConfirm");
    assert.match(d.find("AMKSlotNotice").text, /interrupted.*X, Y/);
    d.select(3);
    d.type("n");
    assert.equal(d.confirm.enabled, false);
    d.confirm.handlers.onactivate();
    d.click("AMKCancel");
    assert.match(u.clickPlus().find("AMKSlotNotice").text, /interrupted.*X, Y/);
    u.anchor.accountid = 43;
    u.tick(3);
    assert.doesNotMatch(u.clickPlus().find("AMKSlotNotice").text, /interrupted|private/);
    assert.deepEqual(calls, ['bind "x" "+in_mantle"', 'bind "y" "+in_mantle"']);
    assert.deepEqual(writes(u.disk), []);
});

test("a fresh clear warns about a newer console binding and protects a known later owner", () => {
    const u = current.launch();
    add(u);
    u.tick(1);
    const d = extra(u, 3);
    d.click("AMKClear3");
    assert.equal(d.find("AMKSlotNotice").text, warning);
    const other = new Panel("OtherBinder", u.body);
    other.AddClass("BindingRow");
    other.AddClass("hasPrimaryBinding");
    require("./panorama").glyph(other, "keyboardMainGlyph", "V");
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(u.commands, ['bind "v" "+in_mantle"', 'bind "b" "+in_mantle"']);
    assert.deepEqual(labels(u), ["B", ""]);
});

for (const via of ["primary", "secondary", "extra"]) {
    test("restored Jump through " + via + " removes only Y after Confirm and keeps H", () => {
        const saved = current.launch();
        add(saved, "y", "h");
        saved.tick(1);
        const u = current.launch(saved.disk);
        const open = () => via === "extra" ? extra(u, 3) : u[via].handlers.onactivate();
        const preview = open();
        preview.click("AMKClear3");
        preview.click(via === "extra" ? "AMKBackdrop" : "CancelBinding");
        u.tick(1);
        assert.deepEqual(labels(u), ["Y", "H"]);
        const d = open();
        d.click("AMKClear3");
        assert.equal(d.face(4), "H");
        assert.deepEqual(u.commands, []);
        assert.deepEqual(writes(u.disk), ["1:1:y:h"]);
        d.click("AMKConfirm");
        u.tick(1);
        assert.deepEqual(u.commands, ['unbind "y"']);
        assert.deepEqual(u.nativeSaves, []);
        assert.deepEqual(writes(u.disk), ["1:1:y:h", "1:2:h:-"]);
        const again = current.launch(u.disk);
        assert.deepEqual(labels(again), ["H", ""]);
        assert.deepEqual(again.commands, []);
    });
}

test("restored Reset sends both removals once, only after Confirm", () => {
    const u = current.launch(current.populated());
    const d = extra(u, 4);
    d.click("AMKReset");
    assert.deepEqual(u.commands, []);
    d.click("AMKConfirm");
    d.confirm.handlers.onactivate();
    u.tick(1);
    assert.deepEqual(u.commands, ['unbind "v"', 'unbind "b"']);
    assert.deepEqual(writes(u.disk), ["1:1:v:b", "1:2:-:-"]);
    assert.deepEqual(u.nativeSaves, []);
});

test("restored Reset rechecks the second owner after the first command", () => {
    const calls = [], bindings = {};
    const u = current.launch(current.populated(), {$: {
        LoadKeyValuesFile: () => ({bindings}),
        DispatchEvent(event, data) {
            if (event !== "CitadelConCommand") return;
            calls.push(data);
            bindings.b = "+other";
        }
    }});
    const d = extra(u, 3);
    d.click("AMKReset");
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(calls, ['unbind "v"']);
    assert.deepEqual(labels(u), ["", ""]);
});

function acknowledgeSecondary(u, key) {
    u.row.FindChildTraverse("keyboardSecondaryGlyph").FindChildTraverse("KeyboardLetter").text = key;
    u.tick(2);
}

// Simulate the reported sequence on the broken, fixed and current builds. Supply the native pair
// separately on restart, just as the game does. Check the console commands
// directly because a correct-looking row also hid the bug on J64.
for (const build of [fixture(64, hosted, 64), fixture(65, hosted, 65), fixture(66, hosted, 66), fixture(67, hosted, 67), current]) {
    test("J" + build.revision + " swaps J and Y, restarts, drops J and replaces native Y", () => {
        const saved = build.launch();
        add(saved, "h", "y");
        saved.tick(1);
        assert.deepEqual(saved.commands, ['bind "h" "+in_mantle"', 'bind "y" "+in_mantle"']);
        const u = build.launch(saved.disk);
        const d = u.secondary.handlers.onactivate();
        d.type("Y");
        assert.equal(d.confirm.enabled, false);
        d.press(4, "j");
        assert.equal(d.confirm.enabled, true);
        d.click("AMKConfirm");
        u.tick(0.15);
        assert.equal(u.nativeSaves.length, 1);
        assert.deepEqual(u.commands, []);
        assert.deepEqual(writes(u.disk), ["1:1:h:y"]);
        acknowledgeSecondary(u, "Y");
        const expected = ['bind "j" "+in_mantle"'];
        if (build.revision >= 65) expected.push('unbind "y"');
        assert.deepEqual(u.commands, expected);
        assert.deepEqual(writes(u.disk), ["1:1:h:y", "1:2:h:j"]);

        const again = build.launch(u.disk, {secondary: "Y"});
        assert.deepEqual(labels(again), ["H", "J"]);
        assert.deepEqual(again.commands, []);
        const clear = extra(again, 4);
        clear.click("AMKClear4");
        clear.click("AMKConfirm");
        again.tick(1);
        assert.deepEqual(again.commands, ['unbind "j"']);
        const replace = again.secondary.handlers.onactivate();
        replace.type("J");
        replace.click("ConfirmBinding");
        acknowledgeSecondary(again, "J");
        assert.equal(again.nativeSaves.length, 1);
        assert.deepEqual(again.commands, ['unbind "j"'], "no deferred cleanup or replay");
        assert.deepEqual(labels(again), ["H", ""]);
        assert.deepEqual(writes(again.disk), ["1:1:h:y", "1:2:h:j", "1:3:h:-"]);
    });
}

function promoteV(u) {
    const d = u.open();
    d.setSecondary("V");
    d.click("AMKClear3");
    d.click("AMKConfirm");
    assert.equal(u.nativeSaves.length, 1);
    assert.deepEqual(u.commands, []);
}

test("a fresh Jump assignment can move to native without a replacement extra", () => {
    const u = current.launch();
    add(u);
    u.tick(1);
    assert.equal(attr(u, current.trusted), "v|b");
    u.commands.length = 0;
    promoteV(u);
    acknowledgeSecondary(u, "V");
    assert.deepEqual(u.commands, ['unbind "v"']);
    assert.deepEqual(writes(u.disk), ["1:1:v:b", "1:2:b:-"]);
});

test("cancelling a promoted extra preserves its command and stored label", () => {
    const u = current.launch(current.populated());
    const d = u.open();
    d.setSecondary("V");
    d.click("AMKClear3");
    assert.equal(d.confirm.enabled, true);
    d.click("CancelBinding");
    u.tick(2);
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    assert.deepEqual(labels(u), ["V", "B"]);
});

test("promotion requires timely acknowledgement of the requested pair", () => {
    for (const result of ["timeout", "mismatch"]) {
        const u = current.launch(current.populated());
        promoteV(u);
        if (result === "mismatch") acknowledgeSecondary(u, "N");
        else u.tick(2);
        acknowledgeSecondary(u, "V");
        assert.deepEqual(u.commands, []);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    }
});

test("promotion rechecks other native rows and console owners at acknowledgement", () => {
    for (const owner of ["native", "saved", "live", "ambiguous", "absent"]) {
        const bindings = {}, mapping = {};
        const u = current.launch(current.populated(), {
            $: {LoadKeyValuesFile: () => ({bindings})},
            Input: {GetCommandForKey: key => mapping[key.toLowerCase()]}
        });
        promoteV(u);
        if (owner === "native") {
            const other = new Panel("OtherBinder", u.body);
            other.AddClass("BindingRow");
            other.AddClass("hasPrimaryBinding");
            require("./panorama").glyph(other, "keyboardMainGlyph", "V");
        } else if (owner === "saved") bindings.v = "+other";
        else Object.assign(mapping, {uparrow: "+turnup", leftarrow: "+turnleft",
            v: owner === "live" ? "+other" : owner === "absent" ? "" : undefined});
        acknowledgeSecondary(u, "V");
        assert.deepEqual(u.commands, [], owner);
    }
});

test("a verified Jump owner permits promotion but the reader must confirm cleanup", () => {
    for (const applied of [false, true]) {
        const mapping = {uparrow: "+turnup", leftarrow: "+turnleft", v: "+in_mantle"};
        let u;
        const Input = {GetCommandForKey(key) {
            if (applied && u?.commands.includes('unbind "v"')) mapping.v = "";
            return mapping[key.toLowerCase()];
        }};
        u = current.launch(current.populated(), {Input});
        promoteV(u);
        acknowledgeSecondary(u, "V");
        assert.deepEqual(u.commands, ['unbind "v"']);
        assert.deepEqual(writes(u.disk), applied ? ["1:1:v:b", "1:2:b:-"] : ["1:1:v:b"]);
    }
});

test("a cache value alone cannot authorize console cleanup under a native slot", () => {
    const mapping = {};
    const u = current.launch(storage(), {Input: {GetCommandForKey: key => mapping[key.toLowerCase()]}});
    u.root.SetAttributeString("amk_jump_keys", "v|b");
    promoteV(u);
    Object.assign(mapping, {uparrow: "+turnup", leftarrow: "+turnleft", v: "+in_mantle"});
    acknowledgeSecondary(u, "V");
    assert.deepEqual(u.commands, []);
});

for (const failAt of [1, 2]) {
    test("interrupted Reset at command " + failAt + " cannot replay during a different edit", () => {
        const calls = [];
        const u = current.launch(current.populated(), {$: {DispatchEvent(event, data) {
            if (event !== "CitadelConCommand") return;
            calls.push(data);
            if (calls.length === failAt) throw Error("interruption");
        }}});
        const d = extra(u, 3);
        d.click("AMKReset");
        d.click("AMKConfirm");
        assert.match(d.find("AMKSlotNotice").text, /interrupted/);
        d.click("AMKCancel");
        u.tick(1);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
        const next = failAt === 1 ? extra(u, 4) : u.clickPlus();
        next.type("x");
        next.click("AMKConfirm");
        u.tick(1);
        assert.deepEqual(calls, failAt === 1 ?
            ['unbind "v"', 'bind "x" "+in_mantle"', 'unbind "b"'] :
            ['unbind "v"', 'unbind "b"', 'bind "x" "+in_mantle"']);
        assert.deepEqual(labels(u), [failAt === 1 ? "V" : "B", "X"]);
        assert.match(extra(u, 3).find("AMKSlotNotice").text, /Earlier save interrupted/);
    });
}

test("a later successful X and B save does not replay Y or imply the new save failed", () => {
    const calls = [];
    const u = current.launch(storage(), {$: {DispatchEvent(event, data) {
        if (event !== "CitadelConCommand") return;
        calls.push(data);
        if (calls.length === 2) throw Error("interruption");
    }}});
    add(u, "x", "y");
    u.rowEditor.click("AMKCancel");
    add(u, "b", "");
    u.tick(1);
    assert.deepEqual(writes(u.disk), ["1:1:x:b"]);
    assert.deepEqual(calls, ["x", "y", "b"].map(key => 'bind "' + key + '" "+in_mantle"'));
    assert.match(extra(u, 4).find("AMKSlotNotice").text, /Earlier save interrupted.*X, Y/);
});

test("replacement rechecks a restored key after binding the new input", () => {
    const calls = [], bindings = {};
    const u = current.launch(current.populated(), {$: {
        LoadKeyValuesFile: () => ({bindings}),
        DispatchEvent(event, data) {
            if (event !== "CitadelConCommand") return;
            calls.push(data);
            bindings.v = "+other";
        }
    }});
    const d = extra(u, 3);
    d.type("x");
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(calls, ['bind "x" "+in_mantle"']);
    assert.deepEqual(labels(u), ["X", "B"]);
});

test("a restored clear respects a live foreign owner and an inconclusive live reader", () => {
    for (const v of ["+other", undefined]) {
        const mapping = {uparrow: "+turnup", leftarrow: "+turnleft", v};
        const u = current.launch(current.populated(), {Input: {GetCommandForKey: key => mapping[key.toLowerCase()]}});
        const d = extra(u, 3);
        d.click("AMKClear3");
        d.click("AMKConfirm");
        u.tick(1);
        assert.deepEqual(u.commands, []);
        if (!v) assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    }
});

for (const failAt of [1, 2]) {
    test("an interrupted native swap at command " + failAt + " never replays on reopen", () => {
        const calls = [];
        const disk = current.populated();
        const u = current.launch(disk, {$: {DispatchEvent(event, data) {
            if (event !== "CitadelConCommand") return;
            calls.push(data);
            if (calls.length === failAt) throw Error("interruption");
        }}});
        const d = u.secondary.handlers.onactivate();
        d.type("V");
        d.press(3, "j");
        d.click("AMKConfirm");
        assert.deepEqual(calls, []);
        acknowledgeSecondary(u, "V");
        const expected = ['bind "j" "+in_mantle"', 'unbind "v"'].slice(0, failAt);
        assert.deepEqual(calls, expected);
        reopen(u);
        assert.deepEqual(calls, expected);
        assert.deepEqual(writes(disk), ["1:1:v:b"]);
        const after = current.launch(disk, {secondary: "V"});
        assert.deepEqual(after.commands, []);
        assert.deepEqual(writes(disk), ["1:1:v:b"]);
    });
}
