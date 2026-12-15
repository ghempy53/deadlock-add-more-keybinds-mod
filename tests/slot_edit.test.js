const { test } = require("node:test");
const assert = require("node:assert/strict");
const {ui, read} = require("./panorama.js");

const original = ["Primary", "Secondary"];
const keys = ["SPACE", "J", "L", "I"];
const glyph = (d, i) => d.find(original[i] + "DisplayGlyph");
const glyphText = (d, i) => glyph(d, i).FindChildTraverse("KeyboardLetter")?.text || "";

function expectConflicts(d, expected, label) {
    const locked = d.dialog.BHasClass("AMKRecording");
    const caps = [0, 1].map(i => locked ? d.find("AMK" + original[i]) :
        glyph(d, i) || d.find("AMKDisplay" + (i + 1)));
    caps.push(d.find("AMKDisplay3"), d.find("AMKDisplay4"));
    const flagged = caps.flatMap((cap, i) => cap.BHasClass("AMKConflictKey") ? [i + 1] : []);
    assert.deepEqual(flagged, expected, label);
    // Stock glyphs and their copies use different panels for the key face.
    for (const i of [0, 1]) {
        const face = caps[i].FindChildTraverse("MainGlyph") || caps[i];
        assert.equal(face.BHasClass("AlreadyBound"), expected.includes(i + 1), label);
    }
}

function openExtra(u, via, slot) {
    if (via === "row") {
        u.row.FindChildTraverse("AMKKey" + slot).handlers.onactivate();
        u.tick();
        return u.rowEditor;
    }
    const d = u[via].handlers.onactivate();
    d.dialog.rejectDuplicate = d.dialog.compactDraft = d.dialog.collapseSecondary = true;
    d.select(slot);
    return d;
}

test("all six pairs conflict in both directions, block saving and recover on correction", () => {
    for (let to = 1; to <= 4; ++to) for (let from = 1; from <= 4; ++from) {
        if (to === from) continue;
        const native = to <= 2;
        for (const via of native ? ["primary", "secondary"] : ["primary", "secondary", "row"]) {
            const u = ui("l|i");
            const d = native ? u[via].handlers.onactivate() : openExtra(u, via, to);
            const label = via + " slot " + to + " taking slot " + from;
            if (native && via !== original[to - 1].toLowerCase()) {
                d.blur();
                d.click(original[to - 1] + "Binding");
            }
            const key = keys[from - 1];
            d.type(via === "row" && key === "SPACE" ? " " : key);
            expectConflicts(d, [to, from].sort(), label);
            assert.ok(!d.confirm.enabled);
            if (native) {
                assert.ok(d.dialog.BHasClass("AMKDuplicate"));
                d.native.handlers.onactivate();
            }
            d.confirm.handlers.onactivate();
            assert.deepEqual([...u.nativeSaves, ...u.commands], [], label);
            assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
            if (native) d.click(original[to - 1] + "Binding");
            d.type("P");
            expectConflicts(d, [], label);
            assert.ok(!d.dialog.BHasClass("AMKDuplicate"));
            if (native) {
                d.click("ConfirmBinding");
                assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
                assert.deepEqual(u.commands, []);
            } else {
                assert.ok(d.confirm.enabled);
                d.click(via === "row" ? "AMKCancel" : "CancelBinding");
                assert.deepEqual([...u.nativeSaves, ...u.commands], []);
            }
        }
    }
});

test("two simultaneous conflicts, three copies and empty slots update independently", () => {
    const u = ui("l|i");
    const d = openExtra(u, "row", 3);
    d.type("J");
    d.select(4);
    d.type(" ");
    expectConflicts(d, [1, 2, 3, 4]);
    d.type("J");
    expectConflicts(d, [2, 3, 4]);
    d.click("AMKClear3");
    expectConflicts(d, [2, 4]);
    assert.ok(!d.confirm.enabled);
    d.click("AMKClear4");
    expectConflicts(d, []);
    assert.ok(d.confirm.enabled);
    d.click("AMKCancel");
    assert.deepEqual(u.commands, []);
    expectConflicts(openExtra(u, "row", 4), []);
});

test("original Confirm rechecks immediately and never overrides the game's own disabled state", () => {
    const u = ui("l|i");
    const d = u.open();
    d.setSecondary("L");
    d.native.handlers.onactivate(); // before the first scheduled update
    expectConflicts(d, [2, 3]);
    d.native.enabled = false;
    d.setSecondary("Q");
    u.tick(0.1);
    expectConflicts(d, []);
    assert.equal(d.native.enabled, false);
    d.native.handlers.onactivate();
    d.native.enabled = true;
    d.find("SecondaryBinding").AddClass("InvalidBinding");
    d.native.handlers.onactivate();
    assert.deepEqual([...u.commands, ...u.nativeSaves, ...u.clearedDrafts], []);
    d.click("CancelBinding");
    u.tick(1);
    const other = u.open("Dash");
    other.setPrimary("I");
    assert.equal(other.native.handlers.onactivate, other.dialog.confirmBinding);
    other.click("ConfirmBinding");
    assert.deepEqual(u.nativeSaves, ["Dash"]);
});

test("both original slots bind Backspace normally without moving the stock glyph or cursor", () => {
    for (const n of [0, 1]) {
        const u = ui("l|i");
        const d = u[n ? "secondary" : "primary"].handlers.onactivate();
        const field = d.find(original[n] + "Binding");
        assert.equal(glyph(d, n).GetParent(), field);
        assert.equal(field.FindChildrenWithClassTraverse("KeybinderCursor")[0].GetParent(), field);
        assert.ok(field.BHasClass("ShowCursor"));
        d.type("BACKSPACE");
        u.tick(0.4);
        assert.equal(glyphText(d, n), "BACKSPACE");
        assert.equal(glyphText(d, 1 - n), keys[1 - n]);
        assert.deepEqual([...u.requests, ...u.clearedDrafts], []);
        expectConflicts(d, []);
        d.click("ConfirmBinding");
        assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
        assert.deepEqual(u.commands, []);
    }
});

test("Backspace is bindable in either empty or filled extra slot through every route", () => {
    for (const via of ["primary", "secondary", "row"]) for (const slot of [3, 4]) {
        for (const filled of [true, false]) {
            const u = ui(filled ? "l|i" : "");
            const d = via === "row" && !filled ? u.clickPlus() : openExtra(u, via, slot);
            if (via === "row" && !filled && slot === 4) d.select(4);
            d.type("Backspace");
            assert.equal(d.face(slot), "BACKSPACE");
            assert.ok(d.confirm.enabled);
            assert.deepEqual([...u.nativeSaves, ...u.commands], []);
            d.click("AMKConfirm");
            const expected = ['bind "backspace" "+in_mantle"'];
            if (filled) expected.push('unbind "' + keys[slot - 1].toLowerCase() + '"');
            assert.deepEqual(u.commands, expected);
            const next = u.open();
            assert.equal(next.face(filled ? slot : 3), "BACKSPACE");
            next.click("CancelBinding");
        }
    }
});

test("Backspace is subject to the same conflicts and trash controls as any other key", () => {
    const u = ui("backspace|i");
    const d = u.primary.handlers.onactivate();
    d.type("Backspace");
    expectConflicts(d, [1, 3]);
    d.click("CancelBinding");
    const e = openExtra(u, "row", 4);
    e.type("Backspace");
    expectConflicts(e, [3, 4]);
    assert.ok(!e.confirm.enabled);
    e.click("AMKClear4");
    expectConflicts(e, []);
    assert.equal(e.face(3), "BACKSPACE");
    e.click("AMKClear3");
    e.click("AMKConfirm");
    assert.deepEqual(u.commands, ['unbind "backspace"', 'unbind "i"']);
});

test("localized Backspace labels match the same binding without treating Delete or modifiers as Backspace", () => {
    const u = ui("backspace|", "J", {$:{Localize: token => token === "#UI_Backspace" ? "Retour" : token}});
    const d = u.open();
    assert.equal(d.face(3), "Retour");
    d.setSecondary("RETOUR");
    u.tick(0.1);
    expectConflicts(d, [2, 3]);
    glyph(d, 1).AddClass("HasModifierKey");
    u.tick(0.1);
    expectConflicts(d, []);
    glyph(d, 0).AddClass("HasModifierKey");
    u.tick(0.1);
    expectConflicts(d, []); // two unknown glyphs cannot identify a duplicate
    glyph(d, 0).RemoveClass("HasModifierKey");
    d.setPrimary("DELETE");
    u.tick(0.1);
    expectConflicts(d, []);
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("mouse conflicts highlight the correct original and extra, including the locked copy", () => {
    const u = ui("mouse4|i", "MouseWheelDown");
    const d = u.primary.handlers.onactivate();
    d.type("MouseButton4");
    expectConflicts(d, [1, 3]);
    d.click("CancelBinding");
    const e = openExtra(u, "secondary", 4);
    e.type("MouseWheelDown");
    expectConflicts(e, [2, 4]);
    assert.ok(e.find("AMKSecondary").FindChildTraverse("MouseButtonImage").BHasClass("MouseWheelDown"));
    e.click("AMKClear4");
    e.press(4, "MouseButton5");
    expectConflicts(e, []);
    e.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "mouse5" "+in_mantle"', 'unbind "i"']);
});

test("a late native clear cannot become a key or target the next editor", () => {
    for (const cancel of [true, false]) {
        const u = ui("l|i");
        const d = u.primary.handlers.onactivate();
        d.dialog.clearDelay = 0.4;
        d.blur();
        d.select(3);
        d.select(4);
        if (cancel) d.click("CancelBinding");
        u.tick(0.5);
        assert.deepEqual(u.clearedDrafts, [1]);
        if (!cancel) {
            assert.equal(d.face(3), "L");
            assert.equal(d.face(4), "I");
            d.type("Backspace");
            assert.equal(d.face(4), "BACKSPACE");
            d.click("CancelBinding");
        }
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    }
});

test("a clear timeout never starts text entry while the native recorder is listening", () => {
    const u = ui("l|i");
    const d = u.secondary.handlers.onactivate();
    d.dialog.ignoreClear = true;
    d.select(3);
    u.tick(1);
    assert.ok(!d.find("AMKEntry")?.focused);
    assert.ok(!d.find("AMKField3").BHasClass("ShowCursor"));
    assert.ok(!d.confirm.enabled);
    d.type("Backspace");
    assert.deepEqual([d.face(3), d.face(4)], ["L", "I"]);
    d.click("CancelBinding");
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("switching extra fields rejects late input from the previous recorder even after blur", () => {
    for (const blur of [true, false]) {
        const u = ui("l|i");
        const d = u.secondary.handlers.onactivate();
        d.select(3);
        d.blur();
        d.select(4);
        if (blur) d.blur();
        d.setSecondary("Q");
        u.tick(0.12);
        d.confirm.handlers.onactivate();
        assert.deepEqual([d.face(3), d.face(4)], ["L", "I"]);
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        if (!blur) {
            d.type("P");
            assert.equal(d.face(4), "P");
            assert.ok(d.confirm.enabled);
        }
        d.click("CancelBinding");
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    }
});

test("only the cursor fades a conflicting cap, leaving warnings and the cursor itself visible", () => {
    const css = read("extra_jump.css");
    assert.match(css, /\.AMKJump \.AMKExtra \.InputField\.ShowCursor \.AMKCap,\s*\.AMKJump #BindingsContainer \.InputField\.ShowCursor CitadelKeyboardGlyph\s*\{\s*opacity: 0\.05;/);
    assert.doesNotMatch(css, /\.AMKConflictKey[^{}]*\{[^}]*opacity\s*:/);
    assert.match(css, /#BindingsContainer \.AMKConflictKey \.KeyboardKeyGlyphContainer,[^{}]+\.MouseGlyphBackground\s*\{\s*background-color: colorEnemy;/);
    assert.match(css, /\.AMKRecording #BindingsContainer #SecondaryDisplayGlyph \{ opacity: 0;/);
    assert.match(css, /\.AMKJump\.AMKDuplicate #ConfirmBinding,/);
    assert.match(css, /\.AMKJump\.AMKDuplicate #AMKConfirm,/);
    assert.doesNotMatch(css, /\.AMKInputValue[^{}]*\{[^}]*flow-children|\.ShowCursor[^{}]*\{[^}]*margin-right/);
});

test("moving focus from J to an extra slot leaves its visible copy idle until a real conflict", () => {
    const u = ui();
    const d = u.secondary.handlers.onactivate();
    d.find("SecondaryDisplayGlyph").AddClass("customBinding");
    assert.ok(d.find("SecondaryBinding").BHasClass("ShowCursor"));
    d.select(3);
    const copy = d.find("AMKSecondary");
    assert.ok(copy.BHasClass("customBinding"));
    assert.equal(copy.FindChildTraverse("KeyboardLetter").text, "J");
    assert.ok(d.find("AMKField3").BHasClass("ShowCursor"));
    expectConflicts(d, []);
    d.type("J");
    expectConflicts(d, [2, 3]);
    assert.ok(d.find("AMKField3").BHasClass("ShowCursor"));
    d.select(4);
    expectConflicts(d, [2, 3]);
    assert.ok(!d.find("AMKField3").BHasClass("ShowCursor"));
    assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
    d.type("K");
    d.select(3);
    assert.ok(d.find("AMKField3").BHasClass("ShowCursor"));
    d.type("Backspace");
    expectConflicts(d, []);
    d.click("CancelBinding");
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});
