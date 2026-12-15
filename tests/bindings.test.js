const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ui, Panel, glyph } = require("./panorama.js");

// The stock keyboard layout declares MainBind and SecondaryBind. Additional
// glyphs are simulated here. Only the game can establish whether it emits them.
function withPrompt(keys, configure) {
    return { setup(root) {
        const source = new Panel("AMKMantleKeys", root.FindChildTraverse("PopupSettings"));
        source.visible = false;
        const keyboard = new Panel("KeyboardBindingComponent", source);
        for (const [i, key] of keys.entries()) {
            const id = ["MainBind", "SecondaryBind"][i] || "Extra" + i;
            const set = glyph(keyboard, id, key);
            keyboard.FindChild(id).setKey = set;
            keyboard.FindChild(id).AddClass("KeyboardGlyph");
        }
        configure?.(keyboard);
    }};
}

test("only the two stock glyphs provide no evidence of extra keys", () => {
    for (const cached of ["", "p|"]) {
        const u = ui(cached, "J", withPrompt(["SPACE", "J"]));
        u.tick(1);
        assert.equal(u.extra.GetAttributeString("slot"), cached ? "4" : "3");
        assert.equal(u.open().face(3), cached ? "P" : undefined);
        assert.deepEqual(u.commands, []);
    }
});

test("additional Mantle glyphs populate the row and both editors without a command", () => {
    for (const pair of [["I", "L"], ["7", "P"]]) {
        const u = ui("", "J", withPrompt(["SPACE", "J", ...pair]));
        assert.equal(u.extra.BHasClass("AMKAvailable"), false);
        const native = u.open();
        for (const [index, key] of pair.entries()) {
            const cap = u.last.FindChild("AMKSlot" + (index + 3));
            assert.equal(cap.FindChildTraverse("KeyboardLetter").text, key);
            assert.equal(native.face(index + 3), key);
        }
        native.click("CancelBinding");
        u.last.FindChild("AMKSlot4").handlers.onactivate();
        u.tick();
        assert.ok(u.rowEditor.find("AMKField4").BHasClass("ShowCursor"));
        assert.deepEqual([u.rowEditor.face(3), u.rowEditor.face(4)], pair);
        u.rowEditor.click("AMKCancel");
        assert.deepEqual(u.commands, []);
        assert.deepEqual(u.nativeSaves, []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "");
    }
});

test("late extra glyphs choose field 4 and a subsequent fourth key hides the plus", () => {
    const u = ui("", "J", withPrompt(["SPACE", "J", "", ""]));
    assert.equal(u.extra.GetAttributeString("slot"), "3");
    u.settings.FindChildTraverse("Extra2").setKey("L");
    u.tick(0.6);
    const d = u.clickPlus();
    assert.equal(d.face(3), "L");
    assert.ok(d.find("AMKBinding4").BHasClass("Active"));
    d.click("AMKCancel");
    u.settings.FindChildTraverse("Extra3").setKey("I");
    u.row.handlers.onmouseover();
    assert.equal(u.extra.BHasClass("AMKAvailable"), false);
    assert.deepEqual(u.commands, []);
});

test("unrelated, partial, hidden, duplicate and modified glyphs cannot seed extra keys", () => {
    for (const keys of [["SPACE", "P", "L"], ["I", "J", "SPACE"], ["I", "L"], ["SPACE", "J", "J", "SPACE"],
        ["SPACE", "J", "I", "L", "P"], ["SPACE", "J", "i;quit"]]) {
        const u = ui("", "J", withPrompt(keys));
        assert.equal(u.open().face(3), undefined);
        assert.deepEqual(u.commands, []);
    }
    const u = ui("", "J", withPrompt(["SPACE", "J", "L", "I", "P", "7"], keyboard => {
        keyboard.FindChild("Extra2").visible = false;
        keyboard.FindChild("Extra3").AddClass("HasModifierKey");
        keyboard.FindChild("Extra4").AddClass("Hide");
        keyboard.FindChild("Extra5").FindChildTraverse("KeyboardLetter").visible = false;
        const gamepad = new Panel("GamePadBindingComponent", keyboard.GetParent());
        glyph(gamepad, "Controller", "B");
        gamepad.FindChild("Controller").AddClass("KeyboardGlyph");
    }));
    assert.equal(u.open().face(3), undefined);
    assert.deepEqual(u.commands, []);
});

test("losing evidence while editing prevents a stale unbind", () => {
    for (const cached of ["", "l|"]) {
        const u = ui(cached, "J", withPrompt(["SPACE", "J", "L"]));
        const d = u.open();
        d.click("AMKClear3");
        u.settings.FindChildTraverse("Extra2").DeleteAsync();
        d.click("AMKConfirm");
        assert.equal(d.confirm.enabled, false);
        assert.deepEqual(u.commands, []);
        assert.deepEqual(u.nativeSaves, []);
    }
});

test("Reset cannot unbind an extra key that changed while the editor was open", () => {
    const u = ui("", "J", withPrompt(["SPACE", "J", "L"]));
    const d = u.clickPlus();
    d.click("AMKReset");
    u.settings.FindChildTraverse("Extra2").setKey("I");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, []);
    assert.equal(d.confirm.enabled, false);
    d.click("AMKCancel");
    const reopened = u.clickPlus();
    assert.equal(reopened.face(3), "I");
    reopened.click("AMKCancel");
});

test("old prompt data cannot resurrect a cleared key after Confirm", () => {
    const u = ui("", "J", withPrompt(["SPACE", "J", "I", "L"]));
    const d = u.open();
    d.click("AMKClear3");
    d.click("AMKConfirm");
    u.tick(1);
    u.row.handlers.onmouseover();
    assert.equal(u.last.FindChild("AMKSlot3").FindChildTraverse("KeyboardLetter").text, "L");
    u.settings.FindChildTraverse("Extra3").visible = false;
    u.row.handlers.onmouseover();
    const next = u.clickPlus();
    assert.equal(next.face(3), "L");
    assert.equal(next.face(4), undefined);
    assert.deepEqual(u.commands, ['unbind "i"']);
});

test("a full prompt arriving just before a plus click refreshes the row instead of capturing", () => {
    const u = ui("", "J", withPrompt(["SPACE", "J", "L", ""]));
    assert.equal(u.extra.GetAttributeString("slot"), "4");
    u.settings.FindChildTraverse("Extra3").setKey("P");
    u.extra.handlers.onmousedown();
    assert.equal(u.extra.BHasClass("AMKAvailable"), false);
    assert.equal(u.last.FindChild("AMKSlot4").FindChildTraverse("KeyboardLetter").text, "P");
    assert.equal(u.rowEditor.dialog.BHasClass("AMKEditing"), false);
    assert.deepEqual(u.commands, []);
});

test("a partial refresh keeps a confirmed replacement until the prompt catches up", () => {
    const u = ui("", "J", withPrompt(["SPACE", "J", "I", "L"]));
    const d = u.open();
    d.press(3, "P");
    d.click("AMKConfirm");
    const third = u.settings.FindChildTraverse("Extra2");
    for (const key of ["", "P", "7"]) {
        third.setKey(key);
        u.row.handlers.onmouseover();
        assert.equal(u.extra.BHasClass("AMKAvailable"), false);
        const labels = [3, 4].map(n => u.last.FindChild("AMKSlot" + n).FindChildTraverse("KeyboardLetter").text);
        assert.deepEqual(labels.sort(), ["L", key || "P"].sort());
    }
    assert.deepEqual(u.commands, ['bind "p" "+in_mantle"', 'unbind "i"']);
});
