// Model the difference between an engine-generated key and its sibling in
// Bind Hotkey. These tests do not simulate Panorama's CSS compositor.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {Panel, ui} = require("./panorama");

function build(revision) {
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + revision + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
}
const current = build("True"), archived = build(55);
const names = ["Primary", "Secondary"];
const glyph = (d, name) => d.find(name + "DisplayGlyph");
const field = (d, name) => d.find(name + "Binding");
const main = (d, name) => glyph(d, name).FindChildTraverse("MainGlyph");
function copies(d) {
    return names.map(name => {
        if (!field(d, name).BHasClass("AMKIdleKey")) return null;
        const copy = d.find("AMK" + name);
        assert.equal(copy.GetParent(), field(d, name));
        assert.equal(copy.hittestchildren, false);
        assert.ok(!copy.BHasClass("customBinding"));
        assert.ok(!copy.BHasClass("AMKConflictKey"));
        return copy.FindChild("AMKText").FindChild("KeyboardLetter").text;
    });
}

function launch(shape = "normal", script = current) {
    return ui("", "J", {setupDialog(dialog) {
        const g = dialog.FindChildTraverse("SecondaryDisplayGlyph");
        g.AddClass("customBinding");
        const face = g.FindChildTraverse("KeyboardKey");
        if (shape === "wrapped") face.SetParent(new Panel("Snippet", face.GetParent()));
        if (shape === "renamed") face.id = "KeyboardKey_1";
    }}, script);
}

test("the J55 direct lookup can miss a readable J in a nested snippet", () => {
    const u = launch("wrapped", archived);
    const d = u.primary.handlers.onactivate();
    u.tick(2);
    const g = glyph(d, "Secondary");
    assert.equal(g.FindChildTraverse("KeyboardLetter").text, "J");
    assert.equal(g.FindChildTraverse("KeyboardKey").style.backgroundColor, undefined);
    assert.ok(g.BHasClass("customBinding"));
});

for (const shape of ["normal", "wrapped", "renamed"]) {
    test("native Jump uses the idle sibling through focus changes and repaints (" + shape + ")", () => {
        const u = launch(shape);
        const d = u.primary.handlers.onactivate();
        const g = glyph(d, "Secondary");
        const face = g.FindChildTraverse("KeyboardLetter").GetParent();
        assert.deepEqual(copies(d), [null, "J"]);
        // The engine can reapply a custom fill without replacing the panel.
        face.style.backgroundColor = "#5FE69E";
        u.tick(2);
        assert.deepEqual(copies(d), [null, "J"]);
        assert.equal(face.style.backgroundColor, "#5FE69E");
        assert.ok(g.BHasClass("customBinding"));
        assert.ok(!d.dialog.BHasClass("AMKRecording"));
        for (const name of ["Secondary", "Primary"]) {
            d.blur();
            d.click(name + "Binding");
            u.tick(0.05);
            assert.deepEqual(copies(d), name === "Secondary" ? ["SPACE", null] : [null, "J"]);
        }
        d.blur();
        u.tick(0.05);
        assert.deepEqual(copies(d), ["SPACE", "J"]);
        d.setSecondary("K");
        u.tick(0.05);
        assert.deepEqual(copies(d), ["SPACE", "K"]);
        d.setSecondary("K");
        u.tick(0.05);
        assert.equal(d.find("AMKSecondary").FindChildrenWithClassTraverse("KeyboardKeyGlyphContainer").length, 1);
        d.click("CancelBinding");
        u.tick(0.1);
        assert.deepEqual(copies(d), [null, null]);
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    });
}

test("the native editor keeps conflict, validation and non-text glyphs in control", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    for (const [p, flag] of [[main(d, "Secondary"), "AlreadyBound"],
        [d.find("SecondaryBindingContainer"), "AlreadyBound"], [field(d, "Secondary"), "InvalidBinding"],
        [glyph(d, "Secondary"), "HasModifierKey"], [glyph(d, "Secondary"), "Hide"]]) {
        p.AddClass(flag);
        u.tick(0.05);
        assert.deepEqual(copies(d), [null, null]);
        assert.ok(p.BHasClass(flag));
        p.RemoveClass(flag);
        u.tick(0.05);
        assert.deepEqual(copies(d), [null, "J"]);
    }
    for (const key of ["MouseButton4", "MouseWheelDown", "", "?"]) {
        d.setSecondary(key);
        u.tick(0.05);
        assert.deepEqual(copies(d), [null, null]);
    }
    d.setSecondary("J");
    u.tick(0.05);
    assert.deepEqual(copies(d), [null, "J"]);
    d.dialog.AddClass("Hidden");
    u.tick(0.05);
    assert.deepEqual(copies(d), [null, null]);
    const other = u.open("Dash", false, "Primary");
    u.tick(0.5);
    assert.deepEqual(copies(other), [null, null]);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("a duplicate releases the idle display immediately and correction restores it", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    d.blur();
    u.tick(0.05);
    d.find("AMKField3").handlers.onmousedown();
    d.select(3);
    d.type("j");
    assert.ok(main(d, "Secondary").BHasClass("AlreadyBound"));
    assert.deepEqual(copies(d), ["SPACE", null]);
    assert.equal(d.confirm.enabled, false);
    d.type("y");
    assert.ok(!main(d, "Secondary").BHasClass("AlreadyBound"));
    assert.deepEqual(copies(d), ["SPACE", "J"]);
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("borrowing a listener gives the display back to the four-field editor", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    assert.deepEqual(copies(d), [null, "J"]);
    d.select(3);
    assert.ok(d.dialog.BHasClass("AMKRecording"));
    assert.deepEqual(copies(d), [null, null]);
    assert.equal(d.find("AMKSecondary").FindChildTraverse("KeyboardLetter").text, "J");
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("a stale keyboard snippet never covers a replacement icon or a native warning", () => {
    const u = launch("wrapped");
    const d = u.primary.handlers.onactivate();
    const live = main(d, "Secondary");
    const holder = live.FindChildTraverse("KeyboardLetter").GetParent();
    assert.deepEqual(copies(d), [null, "J"]);
    holder.visible = false;
    u.tick(0.05);
    assert.deepEqual(copies(d), [null, null]);
    const icon = new Panel("KeyboardButtonImage", live);
    icon.AddClass("UnboundKeyboardGlyph");
    holder.visible = true;
    u.tick(0.05);
    assert.deepEqual(copies(d), [null, null]);
    icon.visible = false;
    u.tick(0.05);
    assert.deepEqual(copies(d), [null, "J"]);
    for (const warning of ["BindKeyLeftUnbound", "BindKeyKeepsOtherBind"]) {
        glyph(d, "Secondary").AddClass(warning);
        u.tick(0.05);
        assert.deepEqual(copies(d), [null, null]);
        glyph(d, "Secondary").RemoveClass(warning);
        u.tick(0.05);
        assert.deepEqual(copies(d), [null, "J"]);
    }
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

function focusCopy(d) {
    const primary = field(d, "Primary");
    assert.ok(!field(d, "Secondary").BHasClass("AMKFocusKey"));
    if (!primary.BHasClass("AMKFocusKey")) return null;
    assert.ok(!primary.BHasClass("AMKIdleKey"));
    assert.equal(d.find("AMKPrimary").hittestchildren, false);
    return d.find("AMKPrimary").FindChildTraverse("KeyboardLetter").text;
}

test("focused Space keeps its faded copy on first open and when returning from J", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    assert.equal(focusCopy(d), "SPACE");
    assert.deepEqual(copies(d), [null, "J"]);
    assert.ok(field(d, "Primary").BHasClass("ShowCursor"));
    const original = glyph(d, "Primary");
    assert.ok(!original.BHasClass("customBinding"));
    for (const next of ["Secondary", "Primary"]) {
        d.blur();
        d.click(next + "Binding");
        u.tick(0.05);
        assert.equal(focusCopy(d), next === "Primary" ? "SPACE" : null);
        assert.deepEqual(copies(d), next === "Primary" ? [null, "J"] : ["SPACE", null]);
        assert.ok(glyph(d, "Secondary").BHasClass("customBinding"));
    }
    d.click("CancelBinding");
    u.tick(0.05);
    assert.equal(focusCopy(d), null);
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("Space follows either native focus signal and the Hide animation, then yields to stock", () => {
    for (const signal of ["field", "group", "both"]) {
        for (const hide of [true, false]) {
            const u = launch();
            const d = u.primary.handlers.onactivate();
            const original = glyph(d, "Primary");
            const group = d.find("PrimaryBindingContainer");
            group.SetHasClass("Active", signal !== "field");
            field(d, "Primary").SetHasClass("ShowCursor", signal !== "group");
            original.SetHasClass("Hide", hide);
            u.tick(0.3);
            assert.equal(focusCopy(d), "SPACE");
            assert.equal(original.BHasClass("Hide"), hide);
            group.RemoveClass("Active");
            field(d, "Primary").RemoveClass("ShowCursor");
            u.tick(0.05);
            assert.equal(focusCopy(d), null);
            assert.deepEqual(copies(d), [hide ? null : "SPACE", "J"]);
            d.click("CancelBinding");
            assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        }
    }
});

test("focused Space yields to conflicts, modifiers, other keys and borrowed recorders", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    for (const [p, flag] of [[main(d, "Primary"), "AlreadyBound"],
        [field(d, "Primary"), "InvalidBinding"], [glyph(d, "Primary"), "HasModifierKey"]]) {
        p.AddClass(flag);
        u.tick(0.05);
        assert.equal(focusCopy(d), null);
        p.RemoveClass(flag);
        u.tick(0.05);
        assert.equal(focusCopy(d), "SPACE");
    }
    for (const key of ["K", "MouseButton4", "Backspace", ""]) {
        d.setPrimary(key);
        u.tick(0.05);
        assert.equal(focusCopy(d), null);
    }
    d.setPrimary("Spacebar");
    u.tick(0.05);
    assert.equal(focusCopy(d), "SPACE");
    d.select(3);
    assert.ok(d.dialog.BHasClass("AMKRecording"));
    assert.equal(focusCopy(d), null);
    assert.deepEqual(copies(d), [null, null]);
    d.click("CancelBinding");
    const other = u.open("Dash", false, "Primary");
    u.tick(0.3);
    assert.equal(focusCopy(other), null);
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});
