const {test} = require("node:test");
const assert = require("node:assert/strict");
const {ui} = require("./panorama.js");

const names = ["Primary", "Secondary"];
function focus(d, slot) {
    d.click(slot <= 2 ? names[slot - 1] + "Binding" : "AMKField" + slot);
}

function selected(d) {
    return [1, 2, 3, 4].filter(slot => {
        if (slot > 2) return d.find("AMKField" + slot).BHasClass("ShowCursor");
        const name = names[slot - 1];
        if (d.dialog.BHasClass("AMKRecording")) return d.find(name + "BindingContainer").BHasClass("AMKSelected");
        return d.find(name + "Binding").BHasClass("ShowCursor");
    });
}

test("J → 3 → 1 → 4 → 2 moves the cursor each time without committing anything", () => {
    const u = ui();
    const d = u.secondary.handlers.onactivate();
    for (const slot of [3, 1, 4, 2, 1, 3, 2]) {
        focus(d, slot);
        u.tick(0.25);
        assert.deepEqual(selected(d), [slot]);
    }
    d.type("Backspace");
    assert.equal(d.find("AMKSecondary").FindChildTraverse("KeyboardLetter").text, "BACKSPACE");
    assert.equal(d.face(3), undefined);
    assert.equal(d.face(4), undefined);
    d.click("CancelBinding");
    u.tick(1);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    assert.deepEqual([u.primary, u.secondary].map(p => p.FindChildTraverse("KeyboardLetter").text), ["SPACE", "J"]);
});

// Simulate the full mouse gesture separately from activation-only tests.
// Deadlock may drop the capture on press or keep the recorder listening.
function pointer(u, d, slot, release = true) {
    const field = d.find(slot < 3 ? names[slot - 1] + "Binding" : "AMKField" + slot);
    const hit = field.children.find(c => c.BHasClass("AMKReturn")) || field;
    hit.handlers.onmousedown?.();
    if (release && names.some(name => d.find(name + "BindingContainer").BHasClass("Active"))) d.blur();
    u.tick(0.05);
    focus(d, slot);
    u.tick(0.15);
    assert.deepEqual(selected(d), [slot]);
}

// The native key is painted by the keyboard glyph's own stylesheet. A
// conflict flag on the outer popup alone did not turn J red in PR #22.
test("duplicate J follows the actual keycap from slot 3 through 4 to 2", () => {
    for (const route of ["native", "recorder", "plus"]) {
        const u = ui();
        u.secondary.FindChildTraverse("keyboardSecondaryGlyph").AddClass("customBinding");
        const plus = route === "plus";
        const d = plus ? u.clickPlus() : u.secondary.handlers.onactivate();
        const stock = d.find("SecondaryDisplayGlyph");
        if (stock) stock.AddClass("customBinding");
        const select = n => plus ? d.select(n) : pointer(u, d, n, route === "native");
        if (!plus) select(3);
        const second = plus ? d.find("AMKDisplay2") : route === "native" ?
            stock.FindChildTraverse("MainGlyph") : d.find("AMKSecondary");
        const third = d.find("AMKDisplay3");
        d.type("J");
        for (const slot of [3, 4, 2]) {
            if (slot !== 3) select(slot);
            assert.ok(second.BHasClass("AlreadyBound"), route + " J in slot 2, focus " + slot);
            assert.ok(third.BHasClass("AMKConflictKey"));
            assert.equal(d.confirm.enabled, false);
            if (!plus) {
                assert.ok(!d.find("SecondaryBinding").BHasClass("AlreadyBound"));
                assert.ok(!d.find("SecondaryBindingContainer").BHasClass("AlreadyBound"));
            }
        }
        d.type("Backspace");
        assert.ok(!second.BHasClass("AlreadyBound"));
        assert.ok(!third.BHasClass("AMKConflictKey"));
        assert.equal(d.face(3), "J");
        if (route === "native") assert.ok(d.confirm.enabled);
        d.click(plus ? "AMKCancel" : "CancelBinding");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("native conflict paint clears independently and leaves existing game marks alone", () => {
    for (const premarked of [false, true]) {
        const u = ui();
        const d = u.primary.handlers.onactivate();
        const primary = d.find("PrimaryDisplayGlyph").FindChildTraverse("MainGlyph");
        const secondary = d.find("SecondaryDisplayGlyph").FindChildTraverse("MainGlyph");
        if (premarked) primary.AddClass("AlreadyBound");
        pointer(u, d, 4);
        d.type(" ");
        pointer(u, d, 3);
        d.type("J");
        assert.ok(primary.BHasClass("AlreadyBound") && secondary.BHasClass("AlreadyBound"));
        d.click("AMKClear3");
        assert.ok(!secondary.BHasClass("AlreadyBound"));
        assert.ok(primary.BHasClass("AlreadyBound"));
        d.click("AMKClear4");
        assert.equal(primary.BHasClass("AlreadyBound"), premarked);
        d.click("CancelBinding");
    }
});

test("pointer round trips preserve the live stock pair and Confirm after returning to either original", () => {
    for (const source of ["primary", "secondary"]) for (const target of [1, 2]) {
        const u = ui();
        const d = u[source].handlers.onactivate();
        for (const slot of [3, 1, 4, 2, 3, target]) pointer(u, d, slot);
        assert.deepEqual(u.clearedDrafts, []);
        d.type("K");
        const chars = names.map(n => d.find(n + "DisplayGlyph").FindChildTraverse("KeyboardLetter").text);
        assert.deepEqual(chars, target === 1 ? ["K", "J"] : ["SPACE", "K"]);
        d.click("ConfirmBinding");
        assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
        assert.deepEqual(u.commands, []);
    }
});

test("the last clicked slot owns native and text input through duplicate correction", () => {
    for (const release of [true, false]) {
        const u = ui();
        const d = u.secondary.handlers.onactivate();
        pointer(u, d, 3, release);
        d.type("J");
        assert.equal(d.face(3), "J");
        const cap = d.find(release ? "SecondaryDisplayGlyph" : "AMKSecondary");
        assert.ok(cap.BHasClass("AMKConflictKey"));
        pointer(u, d, 2, release);
        assert.ok(cap.BHasClass("AMKConflictKey"));
        d.type("K");
        assert.ok(!cap.BHasClass("AMKConflictKey"));
        assert.equal(d.face(3), "J");
        pointer(u, d, 4, release);
        d.type("Backspace");
        assert.equal(d.face(4), "BACKSPACE");
        d.click("CancelBinding");
        u.tick(1);
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "");
    }
});

test("original and extra keyboard drafts survive switching and require stock validation on Confirm", () => {
    const u = ui();
    const d = u.primary.handlers.onactivate();
    d.type("P");
    pointer(u, d, 3);
    d.type("L");
    pointer(u, d, 2);
    d.type("L");
    assert.equal(d.face(3), "L");
    d.native.handlers.onactivate();
    d.confirm.handlers.onactivate();
    assert.deepEqual([...u.nativeSaves, ...u.commands, ...u.clearedDrafts], []);
    pointer(u, d, 2);
    d.type("K");
    d.native.enabled = false;
    u.tick(0.1);
    d.confirm.handlers.onactivate();
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    d.native.enabled = true;
    u.tick(0.1);
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    assert.deepEqual(u.clearedDrafts, []);
});

test("reselecting an extra slot can still use native mouse capture", () => {
    const u = ui();
    const d = u.secondary.handlers.onactivate();
    pointer(u, d, 3);
    pointer(u, d, 3);
    d.type("MouseWheelUp");
    assert.ok(d.find("AMKDisplay3").FindChildTraverse("MouseButtonImage").BHasClass("MouseWheelUp"));
    pointer(u, d, 1);
    pointer(u, d, 4);
    d.type("MouseButton5");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "mwheelup" "+in_mantle"', 'bind "mouse5" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
});
