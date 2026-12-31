// Model a recorder update between pressing another field and releasing it.
// The Windows report establishes the symptom, not which native update arrived.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel, glyph} = require("./panorama");

function editor(revision) {
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + revision + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
}
const current = editor("True");

function launch(slot, code = current) {
    const u = ui("h|", "J", {}, code);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    const d = u.secondary.handlers.onactivate();
    d.find("AddSecondaryBindingPanel").AddClass("Hide");
    d.dialog.compactDraft = d.dialog.collapseSecondary = d.dialog.rejectDuplicate = true;
    d.find("AMKField" + slot).handlers.onmousedown();
    d.blur();
    d.select(slot);
    u.tick(0.25);
    assert.ok(d.find("AMKField" + slot).BHasClass("ShowCursor"));

    function move(to, signal) {
        const target = (to < 3 ? "AMKReturn" : "AMKField") + to;
        d.find(target).handlers.onmousedown?.();
        if (signal) {
            assert.equal(d.blur(), 1);
            if (signal === "invalid") d.find("SecondaryBinding").AddClass("InvalidBinding");
            else d.setSecondary(signal);
            u.tick(0.1);
            d.find("SecondaryBinding").RemoveClass("InvalidBinding");
        }
        d.click(target);
        u.tick(0.25);
    }
    function cancel() {
        d.click("CancelBinding");
        u.tick(1);
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "h|");
    }
    return {u, d, move, cancel};
}

test("J66 control leaves a stale warning on H when the recorder sees the navigation click", () => {
    const {d, move, cancel} = launch(3, editor(66));
    move(4, "MouseButton1");
    assert.ok(d.find("AMKBinding3").BHasClass("AMKUnsupported"));
    assert.equal(d.confirm.enabled, false);
    cancel();
});

for (const [from, to] of [[3, 4], [4, 3], [3, 1], [3, 2]]) {
    test("clicking from slot " + from + " to " + to + " cannot reject the previous key", () => {
        for (const signal of ["MouseButton1", "invalid", "?"]) {
            const {d, move, cancel} = launch(from);
            move(to, signal);
            assert.deepEqual([d.face(3), d.face(4)], ["H", undefined], signal);
            for (const slot of [3, 4]) {
                assert.equal(d.find("AMKBinding" + slot).BHasClass("AMKUnsupported"), false, signal);
                assert.equal(d.find("AMKField" + slot).BHasClass("ShowCursor"), to === slot);
            }
            if (to < 3) assert.ok(d.find(to === 1 ? "PrimaryBindingContainer" :
                "SecondaryBindingContainer").BHasClass("AMKSelected"));
            assert.ok(d.confirm.enabled, signal);
            if (to >= 3) {
                d.type("K");
                assert.equal(d.face(to), "K");
                assert.ok(d.confirm.enabled);
            }
            cancel();
        }
    });
}

test("navigation cannot bypass a genuine unsupported key or another action's binding", () => {
    for (const key of ["F1", "MouseButton4"]) {
        const {u, d, move, cancel} = launch(3);
        const row = new Panel("DashBinder", u.body);
        row.AddClass("BindingRow");
        row.AddClass("hasPrimaryBinding");
        glyph(row, "keyboardMainGlyph", "MouseButton4");
        d.type(key);
        move(4);
        assert.ok(d.find("AMKBinding3").BHasClass(key === "F1" ? "AMKUnsupported" : "AlreadyBound"));
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        d.native.handlers.onactivate();
        cancel();
    }
});

test("a left click outside the fields cannot become a replacement or erase a veto", () => {
    for (const rejected of [false, true]) {
        const {u, d, cancel} = launch(3);
        if (rejected) {
            d.type("F1");
            d.select(3);
            u.tick(0.25);
        }
        d.type("MouseButton1");
        u.tick(0.6);
        assert.equal(d.face(3), rejected ? "F1" : "H");
        assert.equal(d.find("AMKBinding3").BHasClass("AMKUnsupported"), rejected);
        assert.equal(d.confirm.enabled, !rejected);
        cancel();
    }
});

test("a rejection around activation cannot stick to the next slot or mask its next duplicate", () => {
    for (const phase of ["before press", "before activation", "after activation"]) {
        const {u, d, cancel} = launch(3);
        const target = d.find("AMKField4");
        const recorder = d.find("SecondaryBinding");
        if (phase !== "before press") target.handlers.onmousedown();
        d.blur();
        if (phase === "after activation") d.click(target.id);
        recorder.AddClass("InvalidBinding");
        if (phase === "before press") target.handlers.onmousedown();
        u.tick(0.1);
        if (phase !== "after activation") d.click(target.id);
        u.tick(0.1);
        recorder.RemoveClass("InvalidBinding");
        u.tick(0.6);
        assert.ok(d.confirm.enabled, phase);
        assert.ok(d.find("AMKField4").BHasClass("ShowCursor"), phase);
        d.type("SPACE");
        assert.equal(d.confirm.enabled, false, phase);
        assert.equal(d.face(3), "H");
        assert.equal(d.face(4), undefined);
        cancel();
    }
});

test("a press without activation cannot hide a rejected duplicate or consume a supported button", () => {
    for (const key of ["SPACE", "MouseButton3", "MouseWheelUp"]) {
        const {u, d, cancel} = launch(3);
        d.find("AMKField4").handlers.onmousedown();
        d.type(key);
        u.tick(0.6);
        if (key === "SPACE") {
            assert.equal(d.confirm.enabled, false);
            assert.ok(d.find("AMKBinding3").BHasClass("AMKUnsupported"));
            d.confirm.handlers.onactivate();
        } else {
            assert.ok(d.find("AMKDisplay3").FindChildTraverse("MouseButtonImage").BHasClass(key));
            assert.ok(d.confirm.enabled);
        }
        cancel();
    }
});

test("clicking the trash button for H cannot leave empty slot 4 blocked", () => {
    const {u, d, cancel} = launch(4);
    d.find("AMKClear3").handlers.onmousedown();
    d.blur();
    d.setSecondary("?");
    u.tick(0.1);
    d.click("AMKClear3");
    u.tick(0.6);
    assert.equal(d.face(3), undefined);
    assert.equal(d.find("AMKBinding4").BHasClass("AMKUnsupported"), false);
    assert.ok(d.confirm.enabled);
    cancel();
});
