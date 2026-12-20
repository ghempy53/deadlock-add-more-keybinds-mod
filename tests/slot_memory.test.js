// Run the assembled Settings and Bind Hotkey contexts against the real
// page script. Only fake browser storage survives a simulated process exit.
// Delivery, local account exposure and file: access are Windows assumptions.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel} = require("./panorama");
const {page, storage, local} = require("./slot_page");

const editor = execFileSync("python3", ["-B", "-c",
    "import build,sys;sys.stdout.buffer.write(build.script_source(live=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});

function launch(disk = storage(), options = {}) {
    const frames = [], urls = [], held = [];
    let anchor;
    const browser = {
        RegisterEventHandler(event, frame, fn) { frame[event] = fn; },
        CreatePanel(type, parent, id) {
            const frame = new Panel(id, parent);
            if (type !== "CitadelHTMLPanel") return frame;
            const document = page(disk, {initial: local, denied: options.denied});
            frames.push(frame);
            frame.SetURL = url => {
                urls.push(url);
                if (options.blank) return frame.HTMLURLChanged(frame, "about:blank");
                const title = url === local ? document.document.title : document.send(url);
                const reply = value => frame.HTMLTitle(frame, value || title);
                if (options.hold && title.includes(":" + options.hold + ":")) held.push({reply, title});
                else reply();
            };
            return frame;
        },
        ...options.$
    };
    const u = ui("", "J", {Game: options.Game, Input: options.Input, $: browser, setup(root) {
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
function populated() {
    const u = launch();
    add(u);
    u.tick(1);
    assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    return u.disk;
}

test("J53 starts locally with a passive read, no migration, and no writes before Confirm", () => {
    const u = launch();
    assert.equal(u.frames.length, 1);
    assert.equal(u.frames[0].acceptsFocus, false);
    assert.equal(u.frames[0].hittest, false);
    assert.equal(u.urls[0], local);
    assert.match(u.urls[1].slice(local.length), /^#AMK1:[0-9a-f]{16}:\d{8}:[0-9a-f]{32}:mantle:R$/);
    assert.deepEqual(labels(u), ["", ""]);
    assert.ok(u.messages.includes("[Jump] J53 local=EMPTY account=READY"));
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
    assert.ok(u.urls.every(url => url === local || url.startsWith(local + "#AMK1:")));
    assert.ok(u.messages.includes("[Jump] J53 local=SAVED account=READY"));
    reopen(u);
    assert.deepEqual(labels(u), ["V", "B"]);
    assert.equal(u.frames.length, 1);
});

test("J53 restores ordered labels to both native buttons and both extra caps without claiming ownership", () => {
    const u = launch(populated());
    assert.deepEqual(labels(u), ["V", "B"]);
    assert.equal(attr(u, "amk_jump_keys"), "");
    assert.equal(attr(u, "amk53_trusted"), "");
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

test("J53 reorders untrusted labels, replaces, compacts, preserves provenance, and clears", () => {
    const u = launch(populated());
    const d = extra(u, 3);
    d.type("b");
    d.select(4);
    d.type("v");
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(u.commands, []);
    assert.equal(attr(u, "amk53_trusted"), "");
    const replace = u.secondary.handlers.onactivate();
    replace.press(3, "N");
    replace.click("AMKConfirm");
    u.tick(1);
    assert.equal(attr(u, "amk53_trusted"), "n");
    const clear = extra(u, 3);
    clear.click("AMKClear3");
    clear.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(labels(u), ["V", ""]);
    assert.equal(attr(u, "amk53_trusted"), "");
    const again = launch(u.disk);
    const reset = again.clickPlus();
    assert.equal(reset.face(3), "V");
    reset.click("AMKReset");
    reset.click("AMKConfirm");
    again.tick(1);
    assert.deepEqual(writes(u.disk), ["1:1:v:b", "1:2:b:v", "1:3:n:v", "1:4:v:-", "1:5:-:-"]);
    assert.deepEqual([...u.commands, ...again.commands], ['bind "n" "+in_mantle"', 'unbind "n"']);
    assert.deepEqual(labels(launch(u.disk)), ["", ""]);
});

test("J53 restores mouse and wheel glyphs and replaces slot four alone", () => {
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
    assert.deepEqual(again.commands, ['bind "mwheelup" "+in_mantle"']);
    assert.deepEqual(writes(u.disk), ["1:1:mouse4:mwheeldown", "1:2:mouse4:mwheelup"]);
});

test("J53 account changes isolate records and dismiss old drafts without saving", () => {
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
        assert.equal(attr(u, "amk53_trusted"), "");
    }
});

test("J53 a late read cannot disturb a draft, a new Confirm, or a closed view", () => {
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
            assert.ok(u.messages.includes("[Jump] J53 local=STALE account=READY"));
        } else assert.deepEqual(labels(u), ["", ""]);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    }
});

test("J53 immediate opening and closing cannot drop a completed Confirm", () => {
    for (const wait of [0, 3]) {
        const u = launch(storage(), {wait});
        if (wait) reopen(u);
        add(u);
        u.settings.RemoveClass("SettingsPopupVisible");
        u.tick(3);
        assert.deepEqual(writes(u.disk), ["1:1:v:b"]);
    }
});

test("J53 serializes rapid edits and recovers the prior write after a missed ACK", () => {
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

test("J53 fails closed on bad records, unavailable accounts, missing pages and invalid readback", () => {
    for (const mode of ["account", "blank", "denied", "invalid", "schema", "badReply"]) {
        const disk = storage();
        const opts = {account: mode === "account" ? "local" : 42, blank: mode === "blank",
            denied: mode === "denied", hold: mode === "badReply" ? "READ" : ""};
        if (mode === "invalid" || mode === "schema")
            disk.getItem = () => mode === "invalid" ? "1:1:v:v" : "2:1:v:b";
        const u = launch(disk, opts);
        if (mode === "badReply") u.held[0].reply(u.held[0].title.replace("0:-:-", "0:v:b"));
        u.tick(8);
        assert.deepEqual(labels(u), ["", ""]);
        add(u);
        u.tick(2);
        assert.deepEqual(labels(u), ["V", "B"]);
        assert.equal(u.commands.length, 2);
        assert.equal(u.frames.length, 1);
        assert.deepEqual(writes(disk), []);
        if (mode === "account") assert.equal(disk.calls.length, 0);
        if (mode === "blank") {
            assert.ok(u.messages.includes("[Jump] J53 local=BLANK account=READY"));
            opts.blank = false;
            reopen(u);
            assert.deepEqual(writes(disk), ["1:1:v:b"]);
        }
    }
});

test("J53 does not publish an interrupted batch or a known foreign owner", () => {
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

test("J53 mixed saves require native acknowledgement before publishing extras", () => {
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
        assert.deepEqual(u.commands, []);
        assert.equal(writes(u.disk).length, accepted ? 2 : 1);
        if (accepted) assert.deepEqual(labels(launch(u.disk)), ["V", ""]);
    }
});

test("J53 a late read cannot interrupt mixed Confirm while the native pair settles", () => {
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

test("J53 native-only controls survive disagreement between popup and Settings contexts", () => {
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
