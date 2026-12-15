const { test } = require("node:test");
const assert = require("node:assert/strict");
const {ui, read} = require("./panorama.js");

const original = ["Primary", "Secondary"];
const glyphText = (d, n) => d.find(original[n] + "DisplayGlyph").FindChildTraverse("KeyboardLetter")?.text || "";
const active = (d, n) => d.find(original[n] + "Binding").BHasClass("ShowCursor");
function expectOriginalCursor(d, n) {
    const field = d.find(original[n] + "Binding");
    const glyph = d.find(original[n] + "DisplayGlyph");
    const value = glyph.GetParent();
    assert.equal(value.GetParent(), field);
    assert.ok(value.BHasClass("AMKInputValue") && value.BHasClass("AMKNativeValue"));
    assert.equal(value.GetChild(0), glyph);
    assert.ok(value.GetChild(1).BHasClass("KeybinderCursor"));
    assert.equal(value.hittest, false);
    assert.ok(active(d, n));
    assert.ok(!active(d, 1 - n));
    assert.ok(d.native.visible);
}

test("each original keeps its native key and caret, clears just its draft on Backspace and accepts the replacement", () => {
    for (const n of [0, 1]) {
        const u = ui("l|i");
        const d = u[n ? "secondary" : "primary"].handlers.onactivate();
        expectOriginalCursor(d, n);
        assert.ok(d.find(original[n] + "BindingContainer").BHasClass("AMKHasValue"));
        assert.equal(glyphText(d, n), n ? "J" : "SPACE");
        assert.deepEqual(u.clearedDrafts, []);
        d.type("Backspace");
        u.tick(0.2);
        expectOriginalCursor(d, n);
        assert.equal(glyphText(d, n), "");
        assert.equal(glyphText(d, 1 - n), n ? "SPACE" : "J");
        assert.ok(!d.find(original[n] + "BindingContainer").BHasClass("AMKHasValue"));
        assert.deepEqual(u.clearedDrafts, [n]);
        d.type("K");
        assert.equal(glyphText(d, n), "K");
        assert.equal(glyphText(d, 1 - n), n ? "SPACE" : "J");
        d.click("ConfirmBinding");
        assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
        assert.deepEqual(u.commands, []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    }
});

test("native first-slot compaction and collapsed secondary never replace the survivor", () => {
    for (const n of [0, 1]) for (const auto of [true, false]) {
        const u = ui();
        const d = u.open("Jump / mantle", false, original[n]);
        d.dialog.compactDraft = d.dialog.collapseSecondary = true;
        d.dialog.captureOnExpand = auto;
        d.dialog.clearDelay = 0.06;
        d.type("BACKSPACE");
        u.tick(0.35);
        assert.deepEqual(u.clearedDrafts, [n]);
        assert.equal(u.requests.filter(r => r[0] === "CitadelShowSecondaryBinding").length, 1);
        assert.equal(u.requests.filter(r => r[0] === "CitadelCaptureBinding").length, auto ? 0 : 1);
        expectOriginalCursor(d, 1);
        d.type("P");
        assert.equal(glyphText(d, 0), n ? "SPACE" : "J");
        assert.equal(glyphText(d, 1), "P");
        d.click("CancelBinding");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    }
});

test("reselecting an original field uses its current draft and direct replacement stays native", () => {
    const u = ui();
    const d = u.primary.handlers.onactivate();
    d.type("P");
    d.click("SecondaryBinding");
    u.tick(0.05);
    expectOriginalCursor(d, 1);
    d.type("K");
    d.click("PrimaryBinding");
    u.tick(0.05);
    expectOriginalCursor(d, 0);
    assert.equal(glyphText(d, 0), "P");
    d.type("Backspace");
    u.tick(0.22);
    assert.equal(glyphText(d, 1), "K");
    d.type("MouseButton4");
    assert.ok(d.find("PrimaryDisplayGlyph").FindChildTraverse("MouseButtonImage").BHasClass("MouseButton4"));
    d.click("CancelBinding");
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("only a newly captured bare Backspace can clear an original and only Jump gets the cursor grouping", () => {
    for (const mode of ["other", "modifier", "blur", "already", "no-capture", "unrecognized", "cancel"]) {
        const u = ui("", mode === "already" ? "BACKSPACE" : "J");
        const d = u.open(mode === "other" ? "Dash" : "Jump / mantle", false, mode === "no-capture" ? "" : "Secondary");
        if (mode === "other") assert.equal(d.find("AMKNativeValue1"), undefined);
        if (mode === "modifier") d.find("SecondaryDisplayGlyph").AddClass("HasModifierKey");
        if (mode === "cancel") d.click("CancelBinding");
        else if (mode === "no-capture") d.setSecondary("BACKSPACE");
        else if (mode === "blur" || mode === "already") d.blur();
        else d.type(mode === "unrecognized" ? "?" : "BACKSPACE");
        u.tick(0.5);
        assert.deepEqual([...u.clearedDrafts, ...u.requests, ...u.commands, ...u.nativeSaves], [], mode);
    }
});

test("no delayed native recapture after Cancel, a changed selection, or a failed clear", () => {
    for (const mode of ["cancel", "switch", "ignore", "hidden"]) {
        const u = ui();
        const d = u.primary.handlers.onactivate();
        d.dialog.clearDelay = 0.15;
        d.dialog.ignoreClear = mode === "ignore";
        d.type("BACKSPACE");
        if (mode === "cancel") d.click("CancelBinding");
        if (mode === "hidden") d.dialog.AddClass("Hidden");
        if (mode === "switch") d.click("SecondaryBinding");
        u.tick(1);
        assert.deepEqual(u.clearedDrafts, [0]);
        assert.deepEqual([...u.requests, ...u.commands, ...u.nativeSaves], []);
    }
});

test("existing extras stay visible and Backspace reopens the same empty field through each entry path", () => {
    for (const route of ["row", "primary", "secondary"]) for (const slot of [3, 4]) {
        const u = ui("l|i");
        if (route === "row") {
            u.last.FindChild("AMKSlot" + slot).handlers.onactivate();
            u.tick();
        }
        const d = route === "row" ? u.rowEditor : u[route].handlers.onactivate();
        if (route !== "row") d.select(slot);
        const group = d.find("AMKBinding" + slot);
        const field = d.find("AMKField" + slot);
        assert.ok(group.BHasClass("AMKHasValue"));
        assert.ok(!group.BHasClass("AlreadyBound"));
        assert.ok(field.BHasClass("ShowCursor"));
        assert.equal(d.face(slot), slot === 3 ? "L" : "I");
        d.type("Backspace");
        u.tick(0.15);
        assert.equal(d.face(slot), undefined);
        assert.equal(d.face(7 - slot), slot === 3 ? "I" : "L");
        assert.ok(!group.BHasClass("AMKHasValue"));
        assert.ok(field.BHasClass("ShowCursor"));
        assert.equal(d.confirm.enabled, false);
        d.type("N");
        assert.equal(d.face(slot), "N");
        assert.ok(d.confirm.enabled);
        d.click(route === "row" ? "AMKCancel" : "CancelBinding");
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("direct mouse replacement of a filled extra still works without Backspace", () => {
    const u = ui("l|i");
    const d = u.primary.handlers.onactivate();
    d.press(3, "MouseWheelDown");
    d.select(3);
    assert.ok(d.find("AMKBinding3").BHasClass("AMKHasValue"));
    assert.ok(d.find("AMKDisplay3").FindChildTraverse("MouseButtonImage").BHasClass("MouseWheelDown"));
    d.type("MouseButton5");
    assert.ok(d.find("AMKDisplay3").FindChildTraverse("MouseButtonImage").BHasClass("MouseButton5"));
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "mouse5" "+in_mantle"', 'unbind "l"']);
    assert.deepEqual(u.nativeSaves, []);
    assert.match(read("extra_jump.css"), /\.AMKRecording \.AMKNativeValue,/);
});

test("native Backspace can arrive during a fast click or just after the cursor stops", () => {
    for (const fast of [true, false]) {
        const u = ui();
        const d = u.open();
        const field = d.find("SecondaryBinding");
        field.handlers.onmousedown();
        d.click("SecondaryBinding");
        if (fast) d.type("Backspace");
        else {
            u.tick(0.05);
            d.blur();
            u.tick(0.05);
            d.setSecondary("BACKSPACE");
        }
        u.tick(0.25);
        assert.deepEqual(u.clearedDrafts, [1]);
        expectOriginalCursor(d, 1);
        assert.equal(glyphText(d, 0), "SPACE");
        assert.equal(glyphText(d, 1), "");
        d.click("CancelBinding");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("a stale or rejected Backspace cannot erase a different slot or an original", () => {
    for (const mode of ["stale", "invalid-extra", "invalid-native", "other-key", "late"]) {
        const u = ui("l|i");
        const d = u.primary.handlers.onactivate();
        if (mode === "stale" || mode === "invalid-extra") d.select(3);
        d.blur();
        if (mode === "stale") d.select(4);
        if (mode.startsWith("invalid")) d.find("PrimaryBinding").AddClass("InvalidBinding");
        if (mode === "other-key") d.setSecondary("K");
        if (mode === "late") u.tick(.3);
        d.setPrimary("BACKSPACE");
        u.tick(.5);
        assert.equal(glyphText(d, 0), "BACKSPACE");
        assert.deepEqual([d.face(3), d.face(4)], ["L", "I"]);
        assert.deepEqual([...u.clearedDrafts, ...u.nativeSaves, ...u.commands], []);
        d.click("CancelBinding");
    }
});

test("Backspace in a filled extra with a late native clear stays on the requested slot", () => {
    const u = ui("i|l");
    const d = u.secondary.handlers.onactivate();
    d.dialog.ignoreClear = true;
    d.press(3, "P");
    d.select(4);
    u.tick(0.4);
    assert.ok(d.find("AMKEntry").focused);
    assert.equal(d.face(4), "L");
    d.type("Backspace");
    assert.equal(d.face(4), undefined);
    d.type("Q");
    assert.deepEqual([d.face(3), d.face(4)], ["P", "Q"]);
    d.click("CancelBinding");
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "i|l");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});
