// The rejected key is feedback for the editor. It must never become a binding.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui} = require("./panorama");

function editor(revision) {
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + revision + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
}
const current = editor("True");

function launch(via, source = current, initial = "h|") {
    const u = ui(initial, "J", {}, source);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    const d = via === "plus" ? u.clickPlus() : u[via].handlers.onactivate();
    if (d.native) {
        d.find("AddSecondaryBindingPanel").AddClass("Hide");
        d.dialog.compactDraft = d.dialog.collapseSecondary = d.dialog.rejectDuplicate = true;
    }
    function select(slot) {
        if (d.native) {
            d.find("AMKField" + slot).handlers.onmousedown();
            if (["Primary", "Secondary"].some(id => d.find(id + "BindingContainer").BHasClass("Active"))) d.blur();
        }
        d.select(slot);
        u.tick(0.25);
    }
    function untouched() {
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), initial);
    }
    function rejected(slot) {
        const group = d.find("AMKBinding" + slot);
        assert.ok(group.BHasClass("AMKUnsupported"));
        assert.match(group.FindChildrenWithClassTraverse("AMKConflict")[0].text, /Unsupported key/);
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        if (d.native) d.native.handlers.onactivate();
        u.tick(0.2);
        untouched();
    }
    function cancel() {
        d.click(d.native ? "CancelBinding" : "AMKCancel");
        u.tick(0.5);
        untouched();
    }
    return {u, d, select, rejected, cancel};
}

test("J67 control rejects F1 but still displays H", () => {
    const {d, select, rejected, cancel} = launch("secondary", editor(67));
    select(3);
    d.type("F1");
    rejected(3);
    assert.equal(d.face(3), "H");
    cancel();
});

for (const via of ["primary", "secondary", "plus"]) {
    test(via + " entry shows a red F1 keycap until corrected, even after switching fields", () => {
        for (const slot of [3, 4]) {
            const {d, select, rejected, cancel} = launch(via);
            select(slot);
            d.type("F1");
            rejected(slot);
            const cap = d.find("AMKDisplay" + slot);
            assert.equal(d.face(slot), "F1");
            assert.ok(cap.BHasClass("AMKConflictKey"));
            select(7 - slot);
            assert.equal(d.face(slot), "F1");
            rejected(slot);
            select(slot);
            d.type("Y");
            assert.equal(d.face(slot), "Y");
            assert.ok(!cap.BHasClass("AMKConflictKey"));
            assert.ok(!d.find("AMKBinding" + slot).BHasClass("AMKUnsupported"));
            assert.ok(d.confirm.enabled);
            cancel();
        }
    });
}

test("unknown and missing glyphs cannot reuse a previously rejected key or erase the draft", () => {
    for (const key of ["?", "SPACE"]) {
        const {d, select, rejected, cancel} = launch("secondary");
        select(3);
        d.type("Y");
        select(3);
        d.type("F1");
        select(3);
        d.type(key); // Duplicate SPACE produces InvalidBinding without a glyph.
        rejected(3);
        assert.equal(d.face(3), "Y");
        cancel();
    }
});

test("clearing a rejected empty field permits only the other valid edit to save", () => {
    const {u, d, select, rejected} = launch("secondary", current, "");
    select(3);
    d.type("Y");
    select(4);
    d.type("F1");
    rejected(4);
    assert.equal(d.face(4), "F1");
    d.click("AMKClear4");
    assert.equal(d.face(4), undefined);
    assert.equal(d.face(3), "Y");
    assert.ok(d.confirm.enabled);
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(u.nativeSaves, []);
    assert.deepEqual(u.commands, ['bind "y" "+in_mantle"']);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "y|");
});

test("J68 text editor previews one rejected character and never renders pasted text", () => {
    const {d, select, rejected, cancel} = launch("plus", editor(68));
    select(3);
    d.type(";");
    rejected(3);
    assert.equal(d.face(3), ";");
    assert.ok(d.find("AMKDisplay3").BHasClass("AMKConflictKey"));
    d.type("pasted text");
    rejected(3);
    assert.equal(d.face(3), "H");
    d.type("Y");
    assert.equal(d.face(3), "Y");
    assert.ok(d.confirm.enabled);
    cancel();
});

test("cancelling the F1 preview reopens the original H without a warning", () => {
    const {u, d, select, rejected, cancel} = launch("primary");
    select(3);
    d.type("F1");
    rejected(3);
    assert.equal(d.face(3), "F1");
    cancel();
    const reopened = u.secondary.handlers.onactivate();
    assert.equal(reopened.face(3), "H");
    assert.ok(!reopened.find("AMKBinding3").BHasClass("AMKUnsupported"));
    assert.ok(!reopened.find("AMKDisplay3").BHasClass("AMKConflictKey"));
    reopened.click("CancelBinding");
    u.tick(0.5);
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("a late F1 label is only feedback for the same rejected slot", () => {
    for (const switchField of [false, true]) {
        const {u, d, select, rejected, cancel} = launch("secondary");
        select(3);
        d.blur();
        d.find("SecondaryBinding").AddClass("InvalidBinding");
        u.tick(0.04);
        assert.equal(d.confirm.enabled, false);
        if (switchField) d.find("AMKField4").handlers.onactivate();
        d.setSecondary("F1");
        u.tick(0.2);
        rejected(3);
        assert.equal(d.face(3), switchField ? "H" : "F1");
        cancel();
    }
});
