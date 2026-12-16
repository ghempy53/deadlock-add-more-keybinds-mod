const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ui, Panel, glyph, bindingRows } = require("./panorama.js");

function stockRow(body, id, ping = false) {
    const wrapper = new Panel("", body);
    wrapper.AddClass("SettingsRow");
    const row = new Panel(id, wrapper);
    if (!ping) row.AddClass("BindingRow");
    row.AddClass("hasPrimaryBinding");
    row.AddClass("hasSecondaryBinding");
    const container = new Panel("KeybindContainer", row);
    const primary = new Panel("BindingLabelContainer", container);
    const or = new Panel("KeybindConjunction", container);
    const secondary = new Panel("BindingLabelContainer2", container);
    const add = new Panel("AddSecondaryBindingContainer", container);
    const reset = new Panel("Reset", wrapper);
    const setFirst = glyph(primary, "keyboardMainGlyph", "W");
    const setSecond = glyph(secondary, "keyboardSecondaryGlyph", "J");
    secondary.FindChild("keyboardSecondaryGlyph").AddClass("customBinding");
    wrapper.SetPanelEvent("onmouseover", () => "tooltip");
    for (const control of [primary, secondary, add, reset]) {
        control.SetPanelEvent("onactivate", () => control.id);
    }
    return {wrapper, row, container, primary, or, secondary, add, reset, setFirst, setSecond};
}

function checkKey(key, active) {
    assert.equal(key.FindChildTraverse("KeyboardKey").style.backgroundColor, active ? "#ACA39500" : "#ACA395");
    assert.equal(key.FindChildTraverse("KeyboardLetter").style.color, active ? "#FFEFD766" : "#10130D");
}

test("both keys on every other Settings binder highlight independently and keep native actions", () => {
    const rows = [];
    const u = ui("", "J", {setup(root) {
        const body = root.FindChildTraverse("SettingsBody");
        for (const [, tag, id, action] of bindingRows()) {
            if (action !== "Mantle") rows.push(stockRow(body, id, tag === "CitadelSettingsPingKeyBinder"));
        }
    }});
    assert.equal(rows.length, 110);
    for (const {row, wrapper, container, primary, secondary, or, add, reset} of rows) {
        assert.equal(wrapper.handlers.onmouseover(), "tooltip");
        row.handlers.onmouseover();
        checkKey(primary, false);
        checkKey(secondary, false);
        primary.handlers.onmouseover();
        checkKey(primary, true);
        checkKey(secondary, false);
        secondary.handlers.onmouseover();
        primary.handlers.onmouseout();
        checkKey(primary, false);
        checkKey(secondary, true);
        secondary.handlers.onmouseout();
        checkKey(secondary, false);
        assert.ok(secondary.FindChild("keyboardSecondaryGlyph").BHasClass("customBinding"));
        for (const panel of [container, or, add, reset]) assert.equal(panel.handlers.onmouseover, undefined);
        for (const panel of [primary, secondary, add, reset]) assert.equal(panel.handlers.onactivate(), panel.id);
        assert.equal(row.FindChildTraverse("AMKAdd"), undefined);
    }
    assert.deepEqual([u.commands, u.requests, u.dialogs], [[], [], []]);
});

test("mouse buttons and wheels keep their idle artwork when the other key is hovered", () => {
    let dash;
    const u = ui("", "J", {setup(root) { dash = stockRow(root.FindChildTraverse("SettingsBody"), "DashBinder"); }});
    u.tick(1);
    for (const name of ["MouseButton1", "MouseButton2", "MouseButton3", "MouseButton4", "MouseButton5",
        "MouseWheelUp", "MouseWheelDown"]) {
        dash.setSecond(name);
        dash.row.handlers.onmouseover();
        const icon = dash.secondary.FindChildTraverse("MouseButtonImage");
        const bg = dash.secondary.FindChildTraverse("MouseButtonBG");
        const asset = name.toLowerCase().replace("button", "");
        function check(active) {
            assert.equal(bg.style.backgroundColor, active ? "#ACA39500" : "#ACA395");
            assert.equal(icon.style.washColor, active ? "#ACA395" : "#10130D");
            assert.ok(icon.style.backgroundImage.includes("/" + asset + (active ? "_dark" : "") + ".vsvg"));
        }
        dash.primary.handlers.onmouseover();
        check(false);
        dash.primary.handlers.onmouseout();
        dash.secondary.handlers.onmouseover();
        check(true);
        dash.secondary.handlers.onmouseout();
        check(false);
    }
});

test("the Settings body can arrive after the first layout tick", () => {
    const u = ui("", "J", {setup(root) { root.FindChildTraverse("SettingsBody").DeleteAsync(); }});
    const {primary} = stockRow(u.body, "MoveForwardBinder");
    u.body.SetParent(u.settings);
    u.tick(1);
    primary.handlers.onmouseover();
    checkKey(primary, true);
    assert.ok(u.primary.handlers.onmouseover);
});

test("late and replacement controls get the same behavior without reattaching on popup open", () => {
    const u = ui();
    const {row, container, primary} = stockRow(u.body, "MoveForwardBinder");
    u.tick(0.2);
    primary.handlers.onmouseover();
    checkKey(primary, true);
    const refresh = row.handlers.onmouseover;
    u.open("Move forward");
    u.tick(1);
    assert.equal(row.handlers.onmouseover, refresh);
    checkKey(primary, true);
    primary.DeleteAsync();
    const next = new Panel(primary.id, container);
    glyph(next, "keyboardMainGlyph", "P");
    row.handlers.onmouseover();
    checkKey(next, false);
    next.handlers.onmouseover();
    primary.handlers.onmouseout();
    checkKey(next, true);
    next.handlers.onmouseout();
    checkKey(next, false);
});

test("a modifier and arrow highlight together while their separator stays neutral", () => {
    const u = ui();
    const {secondary, primary} = stockRow(u.body, "Modified");
    const glyph = secondary.FindChild("keyboardSecondaryGlyph");
    const modifier = new Panel("KeyboardKey", new Panel("ModifierGlyph", glyph));
    modifier.AddClass("KeyboardKeyGlyphContainer");
    const label = new Panel("KeyboardLetter", modifier);
    label.text = "SHIFT";
    const plus = new Panel("ModifierCombinerLabel", glyph);
    plus.text = "+";
    const main = glyph.FindChild("MainGlyph").FindChild("KeyboardKey");
    main.FindChild("KeyboardLetter").DeleteAsync();
    const arrow = new Panel("KeyboardButtonImage", main);
    arrow.AddClass("KeyboardButtonGlyph");
    arrow.AddClass("KeyboardArrowRight");
    u.tick(1);
    for (const active of [false, true, false]) {
        secondary.handlers[active ? "onmouseover" : "onmouseout"]();
        assert.equal(plus.style.color, "#FFEFD766");
        assert.equal(label.style.color, active ? "#FFEFD766" : "#10130D");
        assert.equal(arrow.style.washColor, active ? "#ACA395" : "#10130D");
        assert.equal(main.style.backgroundColor, active ? "#ACA39500" : "#ACA395");
        assert.equal(modifier.style.backgroundColor, main.style.backgroundColor);
        checkKey(primary, false);
    }
});

test("switching to read-only or unbound restores the game's styles on already painted keys", () => {
    const u = ui();
    const {row, container, primary, secondary, setFirst} = stockRow(u.body, "DashBinder");
    setFirst("MouseButton4");
    u.tick(1);
    secondary.handlers.onmouseover();
    checkKey(secondary, true);
    container.AddClass("CannotEdit");
    row.handlers.onmouseover();
    secondary.handlers.onmouseout();
    for (const p of container.all()) assert.deepEqual(p.style, {});
    container.RemoveClass("CannotEdit");
    row.handlers.onmouseover();
    checkKey(secondary, false);
    primary.handlers.onmouseover();
    row.RemoveClass("hasPrimaryBinding");
    row.handlers.onmouseover();
    for (const p of primary.all()) assert.deepEqual(p.style, {});
    checkKey(secondary, false);
});

test("unbound, disabled and read-only controls keep their native faces until editable", () => {
    const u = ui();
    const empty = stockRow(u.body, "Empty");
    empty.row.RemoveClass("hasSecondaryBinding");
    const disabled = stockRow(u.body, "Disabled");
    disabled.row.enabled = false;
    const locked = stockRow(u.body, "Locked");
    locked.container.AddClass("CannotEdit");
    u.tick(1);
    for (const {secondary} of [empty, disabled, locked]) {
        secondary.handlers.onmouseover?.();
        assert.deepEqual(secondary.FindChildTraverse("KeyboardKey").style, {});
        secondary.handlers.onmouseout?.();
    }
    empty.row.AddClass("hasSecondaryBinding");
    disabled.row.enabled = true;
    locked.container.RemoveClass("CannotEdit");
    for (const {row, secondary} of [empty, disabled, locked]) {
        row.handlers.onmouseover();
        secondary.handlers.onmouseover();
        checkKey(secondary, true);
    }
});
