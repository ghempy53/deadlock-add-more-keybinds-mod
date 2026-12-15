const {test} = require("node:test");
const assert = require("node:assert/strict");
const {ui} = require("./panorama.js");

function cap(d, slot) {
    return d.find("AMKDisplay" + slot) || d.find(slot === 1 ? "AMKPrimary" : "AMKSecondary");
}

function visibleKeys(d) {
    return [1, 2, 3, 4].map(slot => {
        const text = cap(d, slot).FindChild("AMKText");
        return text?.visible ? text.FindChild("KeyboardLetter").text : undefined;
    });
}

function conflicts(d) {
    return [1, 2, 3, 4].filter(slot => cap(d, slot).BHasClass("AMKConflictKey"));
}

test("an inactive red J can take focus from slot 4 and receive a correction in slot 2", () => {
    for (const plus of [false, true]) {
        const u = ui();
        const d = plus ? u.clickPlus() : u.secondary.handlers.onactivate();
        if (!plus) d.select(3);
        d.type("J");
        assert.deepEqual(conflicts(d), [2, 3]);
        d.select(4);
        d.click(plus ? "AMKField2" : "SecondaryBinding");
        u.tick(0.4);
        assert.deepEqual(conflicts(d), [2, 3]);
        d.type("K");
        assert.deepEqual(visibleKeys(d), ["SPACE", "K", "J", undefined]);
        assert.deepEqual(conflicts(d), []);
        // A staged native replacement cannot be saved as an extras-only edit.
        d.confirm.handlers.onactivate();
        if (!plus) d.native.handlers.onactivate();
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        d.click(plus ? "AMKCancel" : "CancelBinding");
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "");
    }
});

test("switching back during a delayed recorder clear never assigns the key to an extra", () => {
    for (const cancelEarly of [false, true]) {
        const u = ui("l|i");
        const d = u.secondary.handlers.onactivate();
        d.dialog.clearDelay = 0.08;
        d.dialog.compactDraft = d.dialog.collapseSecondary = true;
        d.select(4);
        d.click("PrimaryBinding");
        d.click("SecondaryBinding");
        if (cancelEarly) d.click("CancelBinding");
        u.tick(0.5);
        if (!cancelEarly) {
            d.type("L");
            assert.deepEqual(visibleKeys(d), ["SPACE", "L", "L", "I"]);
            assert.deepEqual(conflicts(d), [2, 3]);
            assert.equal(d.confirm.enabled, false);
            d.click("CancelBinding");
        }
        const next = u.primary.handlers.onactivate();
        u.tick(0.5);
        assert.deepEqual([next.face(3), next.face(4)], ["L", "I"]);
        assert.ok(next.find("PrimaryBinding").BHasClass("ShowCursor"));
        next.click("CancelBinding");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    }
});

test("a queued blur from slot 3 cannot cancel a return to slot 1 or leak across Cancel", () => {
    for (const plus of [false, true]) {
        const u = ui();
        const d = plus ? u.clickPlus() : u.primary.handlers.onactivate();
        if (!plus) d.select(3);
        d.type("J");
        const entry = d.find("AMKEntry");
        entry.focused = false;
        entry.handlers.onblur();
        d.click(plus ? "AMKField1" : "PrimaryBinding");
        u.tick(0.2);
        d.type("Backspace");
        assert.deepEqual(visibleKeys(d), ["BACKSPACE", "J", "J", undefined]);
        assert.deepEqual(conflicts(d), [2, 3]);
        d.click(plus ? "AMKCancel" : "CancelBinding");
        const next = u.clickPlus();
        u.tick(0.4);
        assert.deepEqual(visibleKeys(next), ["SPACE", "J", undefined, undefined]);
        assert.deepEqual(conflicts(next), []);
        assert.ok(next.find("AMKField3").BHasClass("ShowCursor"));
        next.click("AMKCancel");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    }
});

test("a late recorder glyph cannot replace a different original after switching from slot 4", () => {
    const u = ui("l|i");
    const d = u.secondary.handlers.onactivate();
    d.select(4);
    d.blur();
    d.click("PrimaryBinding");
    u.tick();
    d.setSecondary("Q");
    u.tick(0.15);
    assert.deepEqual(visibleKeys(d), ["SPACE", "J", "L", "I"]);
    d.type("I");
    assert.deepEqual(visibleKeys(d), ["I", "J", "L", "I"]);
    assert.deepEqual(conflicts(d), [1, 4]);
    d.click("CancelBinding");
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("restoring the original Space after a conflict preserves the pending extra edit", () => {
    for (const plus of [false, true]) {
        const u = ui();
        const d = plus ? u.clickPlus() : u.secondary.handlers.onactivate();
        if (!plus) d.select(3);
        d.type("L");
        d.click(plus ? "AMKField1" : "PrimaryBinding");
        u.tick(0.2);
        d.type("J");
        assert.deepEqual(conflicts(d), [1, 2]);
        d.confirm.handlers.onactivate();
        if (!plus) d.native.handlers.onactivate();
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        d.type(" ");
        assert.deepEqual(visibleKeys(d), ["SPACE", "J", "L", undefined]);
        assert.deepEqual(conflicts(d), []);
        d.click("AMKConfirm");
        assert.deepEqual(u.commands, ['bind "l" "+in_mantle"']);
        assert.deepEqual(u.nativeSaves, []);
    }
});
