// Simulate the archived J51 command stream across two independent Panorama layouts.
// These tests cannot model engine storage, cloud sync or gameplay after launch.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, hideout, Panel, glyph} = require("./panorama.js");
const [editor, hud] = JSON.parse(execFileSync("python3", ["-B", "-c", [
    "import build,json",
    "print(json.dumps([f(protected=True, live=51).decode() for f in (build.script_source, build.discovery_hud)]))"
].join("\n")], {cwd: __dirname + "/../tools", encoding: "utf8"}));

const query = "key_findbinding +in_mantle";
const trace = stage => ["echo AMK51_" + stage + "_BEGIN", query, "echo AMK51_" + stage + "_END"];
const binds = ['bind "b" "+in_mantle"', 'bind "v" "+in_mantle"'];
const cache = u => u.root.GetAttributeString("amk_jump_keys", "");

function session({noHud = false, fail = ""} = {}) {
    const samples = [], attempts = [];
    function recorder(list) {
        return {$: {DispatchEvent(event, command) {
            list.push(event === "CitadelConCommand" ? command : event);
            if (command === fail) throw Error("private failure");
        }}};
    }
    // Keep the real fixture's native capture and dismissal events on both popup paths.
    const u = ui("", "J", fail ? recorder(attempts) : {}, editor);
    u.settings.paneltype = u.settings.id;
    u.settings.id = "";
    const h = noHud ? null : hideout(hud, u.root, recorder(samples), u.messages);
    if (h) u.settings.SetParent(new Panel("PopupManager", h.hud));
    function advance(seconds) {
        for (let i = 0; i < Math.round(seconds * 20); ++i) {
            u.tick(0.05);
            h?.tick(0.05);
        }
    }
    function settings(visible) {
        u.settings.SetHasClass("SettingsPopupVisible", visible);
        advance(4);
    }
    return {u, h, samples, commands: fail ? attempts : u.commands, advance, settings};
}

function draft(u, path = "plus") {
    const d = path === "plus" ? u.clickPlus() : u[path].handlers.onactivate();
    if (path !== "plus") d.select(3);
    d.type("b");
    d.select(4);
    d.type("v");
    assert.deepEqual([d.face(3), d.face(4)], ["B", "V"]);
    return d;
}

test("J51 samples only an active Hideout and never replays keys on a fresh launch", () => {
    for (const delayed of [false, true]) {
        const {u, h, samples, advance, settings} = session();
        if (delayed) {
            h.hud.RemoveClass("InHideout");
            // A destroyed HUD may have left a pending close on the same root.
            u.root.SetAttributeString("amk51_batch", "1");
        }
        h.tick(delayed ? 5 : 1.99);
        assert.deepEqual(samples, []);
        h.hud.AddClass("InHideout");
        h.tick(delayed ? 1 : 0.01);
        assert.deepEqual(samples, trace("HIDEOUT"));
        settings(true);
        const d = u.primary.handlers.onactivate();
        assert.deepEqual([d.face(3), d.face(4)], [undefined, undefined]);
        d.click("CancelBinding");
        settings(false);
        advance(10);
        assert.deepEqual(samples, trace("HIDEOUT"));
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
        assert.equal(cache(u), "");
    }
});

for (const path of ["plus", "primary", "secondary"]) {
    test("J51 " + path + " only probes a confirmed batch and the following Settings exit", () => {
        const {u, samples, advance, settings} = session();
        settings(true);
        draft(u, path).click(path === "plus" ? "AMKCancel" : "CancelBinding");
        settings(false);
        assert.deepEqual(u.commands, []);
        assert.equal(cache(u), "");
        assert.deepEqual(samples, trace("HIDEOUT"));

        settings(true);
        const d = draft(u, path);
        assert.deepEqual(u.commands, []);
        d.click("AMKConfirm");
        advance(2);
        assert.deepEqual(u.commands, [...binds, ...trace("SAVE")]);
        assert.equal(cache(u), "b|v");
        assert.deepEqual(samples, trace("HIDEOUT"), "closing Bind Hotkey does not close Settings");
        settings(false);
        assert.deepEqual(samples, [...trace("HIDEOUT"), ...trace("CLOSED")]);

        settings(true);
        const reopened = u.secondary.handlers.onactivate();
        assert.deepEqual([reopened.face(3), reopened.face(4)], ["B", "V"]);
        reopened.click("CancelBinding");
        settings(false);
        assert.deepEqual(samples, [...trace("HIDEOUT"), ...trace("CLOSED")]);
        assert.deepEqual(u.commands, [...binds, ...trace("SAVE")]);
        assert.deepEqual(u.nativeSaves, []);
    });
}

test("J51 extras still save if the Hideout is absent or destroyed before Settings exits", () => {
    for (const noHud of [true, false]) {
        const {u, h, samples, settings} = session({noHud});
        settings(true);
        draft(u).click("AMKConfirm");
        if (h) h.hud.closed = true;
        settings(false);
        assert.deepEqual(samples, noHud ? [] : trace("HIDEOUT"));
        assert.deepEqual(u.commands, [...binds, ...trace("SAVE")]);
        assert.equal(cache(u), "b|v");
    }
});

test("J51 query failures never retry, expose exceptions or change the save", () => {
    const {u, samples, commands, settings, advance} = session({fail: query});
    settings(true);
    draft(u).click("AMKConfirm");
    advance(1);
    settings(false);
    assert.equal(cache(u), "b|v");
    assert.equal(u.rowEditor.dialog.BHasClass("AMKEditing"), false);
    assert.deepEqual(commands, [...binds, ...trace("SAVE").slice(0, 2)]);
    assert.deepEqual(samples, [...trace("HIDEOUT").slice(0, 2), ...trace("CLOSED").slice(0, 2)]);
    assert.deepEqual(u.messages.filter(m => m.includes("incomplete=")),
        ["HIDEOUT", "SAVE", "CLOSED"].map(phase => "[Jump] J51 incomplete=" + phase));
    assert.doesNotMatch(u.messages.join("\n"), /private failure|save=interrupted/);
});

test("J51 samples only a dispatched change and never retries or rolls back a partial save", () => {
    for (const fail of binds) {
        const {u, samples, commands, settings, advance} = session({fail});
        settings(true);
        draft(u).click("AMKConfirm");
        advance(1);
        settings(false);
        const partial = fail === binds[1];
        assert.equal(cache(u), partial ? "b|" : "");
        assert.deepEqual(commands, partial ? [...binds, ...trace("SAVE")] : [binds[0]]);
        assert.deepEqual(samples, partial ? [...trace("HIDEOUT"), ...trace("CLOSED")] : trace("HIDEOUT"));
        assert.match(u.messages.join("\n"), /save=interrupted/);
        assert.doesNotMatch(u.messages.join("\n"), /private failure/);
    }
});

test("J51 does not mark a late conflict or native-only confirmation as a saved extra", () => {
    const {u, samples, settings} = session();
    settings(true);
    const d = draft(u);
    // Another native binding claims the proposed key while Bind Hotkey is open.
    const row = new Panel("OtherBinder", u.body);
    row.AddClass("BindingRow");
    row.AddClass("hasPrimaryBinding");
    glyph(row, "keyboardMainGlyph", "B");
    d.click("AMKConfirm");
    assert.equal(d.confirm.enabled, false);
    d.click("AMKCancel");

    const native = u.open();
    native.setSecondary("X");
    native.click("ConfirmBinding");
    settings(false);
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    assert.deepEqual(u.commands, []);
    assert.deepEqual(samples, trace("HIDEOUT"));
    assert.equal(cache(u), "");
});

test("J51 samples each batch once and coalesces two saves into one Settings exit", () => {
    const {u, samples, advance, settings} = session();
    settings(true);
    for (const key of ["b", "v"]) {
        const d = u.clickPlus();
        d.type(key);
        d.click("AMKConfirm");
        advance(1);
    }
    assert.deepEqual(u.commands, [binds[0], ...trace("SAVE"), binds[1], ...trace("SAVE")]);
    assert.deepEqual(samples, trace("HIDEOUT"));
    assert.equal(cache(u), "b|v");
    u.settings.closed = true;
    advance(5);
    assert.deepEqual(samples, [...trace("HIDEOUT"), ...trace("CLOSED")]);
});

test("J51 stops checking a failed Settings traversal without flooding F7", () => {
    const {u, samples, advance, settings} = session();
    settings(true);
    const find = u.root.FindChildrenWithClassTraverse.bind(u.root);
    let attempts = 0;
    u.root.FindChildrenWithClassTraverse = cls => {
        if (cls !== "SettingsPopupVisible") return find(cls);
        ++attempts;
        throw Error("private traversal");
    };
    draft(u).click("AMKConfirm");
    advance(2);
    settings(false);
    assert.equal(attempts, 1);
    assert.equal(u.messages.filter(m => m.includes("incomplete=CLOSED")).length, 1);
    assert.doesNotMatch(u.messages.join("\n"), /private traversal/);
    assert.deepEqual(samples, trace("HIDEOUT"));
    assert.deepEqual(u.commands, [...binds, ...trace("SAVE")]);
    assert.equal(cache(u), "b|v");
});

test("J51 cannot infer Settings exit from a missing or ambiguous first sample", () => {
    for (const reason of ["missing", "closed too quickly", "ambiguous"]) {
        const {u, samples, settings, advance} = session();
        settings(true);
        draft(u).click("AMKConfirm");
        if (reason === "missing") u.root.FindChildrenWithClassTraverse = () => [];
        if (reason === "ambiguous") {
            const copy = new Panel("PopupSettings", u.root);
            copy.AddClass("SettingsPopupVisible");
            copy.SetAttributeString("amk51_batch", u.root.GetAttributeString("amk51_batch", ""));
        }
        if (reason !== "closed too quickly") advance(1);
        settings(false);
        assert.deepEqual(samples, trace("HIDEOUT"), reason);
        assert.equal(u.messages.filter(m => m.includes("incomplete=CLOSED")).length, 1);
    }
});

test("J51 observes the tagged popup despite a hidden popup appearing first", () => {
    const {u, h, samples, settings, advance} = session();
    const stale = new Panel("PopupSettings", h.hud);
    stale.AddClass("SettingsPopupVisible");
    stale.AddClass("Hidden");
    u.settings.SetParent(h.hud);
    settings(true);
    draft(u).click("AMKConfirm");
    advance(1);
    assert.deepEqual(samples, trace("HIDEOUT"));
    settings(false);
    assert.deepEqual(samples, [...trace("HIDEOUT"), ...trace("CLOSED")]);
});
