// Model a physical press that releases Valve's listener before activation.
// A synthetic activation alone always bypassed the J61 keyboard-only path.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel, glyph} = require("./panorama");

function source(version) {
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + version + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
}
const script = source("True");
function launch(via, code = script) {
    const u = ui("y|h", "J", {}, code);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    const d = u[via].handlers.onactivate();
    d.find("AddSecondaryBindingPanel").AddClass("Hide");
    d.dialog.compactDraft = d.dialog.collapseSecondary = d.dialog.rejectDuplicate = true;
    function select(slot) {
        d.find("AMKField" + slot).handlers.onmousedown();
        if (["Primary", "Secondary"].some(name => d.find(name + "BindingContainer").BHasClass("Active"))) d.blur();
        d.select(slot);
        u.tick(0.25);
    }
    function cancel() {
        d.click("CancelBinding");
        u.tick(1);
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "y|h");
    }
    return {u, d, select, cancel};
}

test("J61 control: the first physical click only focused a text field", () => {
    const {u, d, select, cancel} = launch("primary", source(61));
    select(3);
    assert.ok(d.find("AMKEntry").visible && d.find("AMKEntry").BHasKeyFocus());
    assert.deepEqual([...u.requests, ...u.clearedDrafts], []);
    cancel();
});

for (const via of ["primary", "secondary"]) {
    for (const slot of [3, 4]) {
        test(via + " to slot " + slot + " records mouse and wheel with one click", () => {
            for (const key of ["MouseButton3", "MouseButton4", "MouseButton5", "MouseWheelUp", "MouseWheelDown"]) {
                const {u, d, select, cancel} = launch(via);
                const owner = new Panel("ExistingBinder", u.body);
                owner.AddClass("BindingRow");
                owner.AddClass("hasPrimaryBinding");
                new Panel("title", owner).text = "Existing action";
                glyph(owner, "keyboardMainGlyph", key);
                select(slot);
                assert.deepEqual(u.clearedDrafts, [1]);
                assert.deepEqual(u.requests, [["CitadelCaptureBinding", 1]]);
                assert.ok(!d.native.visible && d.confirm.enabled);
                assert.equal(d.find("PrimaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "SPACE");
                d.type(key);
                const cap = d.find("AMKDisplay" + slot);
                assert.ok(cap.FindChildTraverse("MouseButtonImage").BHasClass(key));
                assert.ok(cap.BHasClass("AMKMouseKey") && cap.BHasClass("AMKConflictKey"));
                assert.equal(d.face(slot === 3 ? 4 : 3), slot === 3 ? "H" : "Y");
                assert.ok(!d.confirm.enabled);
                d.native.handlers.onactivate();
                d.confirm.handlers.onactivate();
                cancel();
            }
        });
    }
    test(via + " keeps both directions of the J/Y swap editable until Cancel", () => {
        for (const originalFirst of [true, false]) {
            const {u, d, select, cancel} = launch(via);
            function second() {
                if (d.find("PrimaryBindingContainer").BHasClass("Active")) d.blur();
                if (!d.find("SecondaryBindingContainer").BHasClass("Active")) {
                    d.find("SecondaryBinding").handlers.onmousedown();
                    d.click("SecondaryBinding");
                }
                d.type("Y");
                u.tick(0.2);
            }
            function third() {
                select(3);
                if (!originalFirst) d.find("AddSecondaryBindingPanel").RemoveClass("Hide");
                d.type("J");
                u.tick(0.2);
            }
            (originalFirst ? second : third)();
            assert.ok(!d.confirm.enabled && d.find("AMKDisplay3").BHasClass("AMKConflictKey"));
            assert.ok(d.find("SecondaryDisplayGlyph").BHasClass("AMKConflictKey"));
            assert.ok(!d.find("SecondaryBindingContainer").BHasClass("Hide"));
            assert.ok(d.find("AddSecondaryBindingPanel").BHasClass("Hide"));
            (originalFirst ? third : second)();
            assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "Y");
            assert.deepEqual([d.face(3), d.face(4)], ["J", "H"]);
            assert.ok(!d.find("AMKDisplay3").BHasClass("AMKConflictKey"));
            assert.ok(!d.find("SecondaryDisplayGlyph").BHasClass("AMKConflictKey"));
            assert.ok(d.confirm.enabled && d.native.visible && !d.dialog.BHasClass("AMKRecording"));
            assert.deepEqual(u.clearedDrafts, originalFirst ? [] : [1]);
            cancel();
        }
    });
}

test("a temporary native mouse value cannot reach the stock save path", () => {
    const {u, d, select} = launch("secondary");
    select(3);
    d.type("MouseWheelUp");
    assert.equal(d.native.visible, false);
    d.native.handlers.onactivate();
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(u.nativeSaves, []);
    assert.deepEqual(u.commands, ['bind "mwheelup" "+in_mantle"']);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "mwheelup|h");
});

test("a duplicate from a declined native edit never makes the real pair writable", () => {
    const {d, select, cancel} = launch("primary");
    select(3);
    d.find("SecondaryBindingContainer").AddClass("AlreadyBound");
    d.type("J");
    assert.ok(d.dialog.BHasClass("AMKRecording"));
    assert.ok(!d.native.visible && !d.confirm.enabled);
    d.native.handlers.onactivate();
    cancel();
});

test("a fresh secondary edit can follow a different extra capture", () => {
    const {u, d, select, cancel} = launch("primary");
    select(3);
    d.type("K");
    assert.ok(!d.native.visible);
    d.click("SecondaryBinding");
    u.tick(0.2);
    d.type("V");
    u.tick(0.2);
    assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "V");
    assert.equal(d.face(3), "K");
    assert.ok(!d.find("SecondaryBindingContainer").BHasClass("Hide"));
    assert.deepEqual(u.clearedDrafts, [1, 1]);
    assert.ok(d.confirm.enabled && d.native.visible);
    cancel();
});

test("a duplicate rejected without a glyph must never submit either draft", () => {
    const {d, select, cancel} = launch("primary");
    select(3);
    d.type("SPACE");
    assert.ok(!d.confirm.enabled && !d.native.visible);
    d.native.handlers.onactivate();
    d.confirm.handlers.onactivate();
    cancel();
});

test("a late secondary glyph before blur cannot authorize a mixed save", () => {
    const {u, d, select, cancel} = launch("primary");
    select(3);
    d.type("K");
    d.click("SecondaryBinding");
    u.tick(0.2);
    d.setSecondary("V");
    u.tick(0.04);
    d.blur();
    u.tick(0.15);
    assert.ok(!d.native.visible && !d.confirm.enabled);
    d.native.handlers.onactivate();
    d.confirm.handlers.onactivate();
    cancel();
});
