// Exercise the assembled Settings and Bind Hotkey scripts in separate VMs.
// The harness models engine delivery to the actual ancestor, including delays
// and refusals. Only Windows can establish which event the game delivers.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel, glyph} = require("./panorama");

const script = execFileSync("python3", ["-B", "-c",
    "import build,sys;sys.stdout.buffer.write(build.script_source(live=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});

function launch(keys = "h|", options = {}, secondary = "J") {
    const u = ui(keys, secondary, options, script);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(2);
    assert.equal(u.settings.FindChildTraverse("AMKRowEditor"), undefined);
    u.untouched = () => {
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), keys);
    };
    return u;
}

function selected(d, slot) {
    assert.equal(d.dialog.id, "PopupKeybind");
    assert.ok(d.dialog.BHasClass("AMKJump"));
    for (const n of [3, 4])
        assert.equal(d.find("AMKField" + n).BHasClass("ShowCursor"), n === slot);
    if (slot) {
        assert.equal(d.native.visible, false, "scratch recorder cannot save the pair");
        assert.match(d.find("AMKSlotNotice").text, /overwrite or remove existing console bindings/);
    }
}

for (const [keys, button, slot] of [["", 0, 3], ["h|", 0, 4], ["h|", 3, 3],
    ["h|y", 3, 3], ["h|y", 4, 4]]) {
    test("Jump " + (button || "+") + " with [" + keys + "] captures in slot " + slot + " on opening", () => {
        const u = launch(keys);
        assert.equal(u.extra.BHasClass("AMKAvailable"), keys !== "h|y");
        const d = button ? u.clickExtra(button) : u.clickPlus();
        u.tick(0.3);
        selected(d, slot);
        assert.equal(u.dialogs.length, 1);
        d.type("B");
        assert.equal(d.face(slot), "B");
        assert.equal(d.confirm.enabled, true);
        d.click("CancelBinding");
        u.tick(1);
        const next = u.secondary.handlers.onactivate();
        selected(next, null);
        assert.deepEqual([next.face(3), next.face(4)], [keys[0]?.toUpperCase(), keys[2]?.toUpperCase()]);
        next.click("CancelBinding");
        u.untouched();
    });
}

test("one original keeps Deadlock's own + for the second key", () => {
    const u = launch("", {}, "");
    const d = u.clickPlus();
    selected(d, null);
    assert.equal(d.native.visible, true);
    d.click("CancelBinding");
    u.untouched();
});

for (const retained of [false, true]) for (const slot of [0, 3]) {
    test((slot || "+") + " → J → Y changes the real secondary (opening listener retained " + retained + ")", () => {
        const u = launch();
        u.settings.retainListener = retained;
        const d = slot ? u.clickExtra(slot) : u.clickPlus();
        u.tick(0.3);
        selected(d, slot || 4);
        assert.deepEqual(u.clearedDrafts, [1], "preserve Space");
        const hit = d.find("AMKReturn2");
        hit.handlers.onmouseover();
        hit.handlers.onmousedown();
        d.type("MouseButton1"); // recorder consumes the click
        u.tick(2);
        assert.ok(d.find("SecondaryBindingContainer").BHasClass("AMKSelected"));
        d.type("Y");
        assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "Y");
        assert.equal(d.native.visible && d.native.enabled, true);
        assert.deepEqual([d.face(3), d.face(4)], ["H", undefined]);
        assert.equal(u.messages.filter(m => m.includes("Listening for slot 2 ")).length, 1);
        d.click("CancelBinding");
        u.untouched();
    });
}

test("the + path captures mouse input and rejects F1 without authorizing Confirm", () => {
    for (const key of ["MouseButton4", "F1"]) {
        const u = launch();
        const dash = new Panel("DashBinder", u.body);
        dash.AddClass("BindingRow");
        dash.AddClass("hasPrimaryBinding");
        new Panel("title", dash).text = "Dash";
        glyph(dash, "keyboardMainGlyph", "MouseButton4");
        const d = u.clickPlus();
        u.tick(0.25);
        d.type(key);
        const warning = d.find("AMKBinding4").FindChildrenWithClassTraverse("AMKConflict")[0];
        assert.match(warning.text, key === "F1" ? /Unsupported key/ : /Dash/);
        assert.ok(d.find("AMKDisplay4").BHasClass("AMKConflictKey"));
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        d.native.handlers.onactivate();
        assert.ok(d.dialog.IsValid());
        d.click("CancelBinding");
        u.untouched();
    }
});

test("the native ancestor gets at most one backup request when only pointer events arrived", () => {
    const u = launch();
    u.settings.ignorePhysical = true;
    assert.equal(u.clickPlus(), undefined);
    u.extra.handlers.onmouseup();
    u.tick(1.5);
    assert.deepEqual(u.requests.filter(([event]) => event === "Activated"), [["Activated", "LabelFXContainer2"]]);
    assert.equal(u.dialogs.length, 1);
    const d = u.dialogs[0];
    selected(d, 4);
    d.click("CancelBinding");
    u.untouched();
});

test("a slow stock activation opens exactly once and selects against the latest labels", () => {
    const u = launch("");
    u.settings.activationDelay = 0.45;
    assert.equal(u.clickPlus(), undefined);
    u.root.SetAttributeString("amk_jump_keys", "h|");
    u.tick(1.5);
    assert.equal(u.dialogs.length, 1);
    assert.deepEqual(u.requests.filter(([event]) => event === "Activated"), []);
    const d = u.dialogs[0];
    selected(d, 4);
    assert.equal(d.face(3), "H");
    d.click("CancelBinding");
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("an ignored opening expires without affecting the next native click", () => {
    const u = launch();
    u.settings.ignoreActivation = true;
    assert.equal(u.clickPlus(), undefined);
    u.tick(2);
    assert.equal(u.dialogs.length, 0);
    assert.deepEqual(u.requests, [["Activated", "LabelFXContainer2"]]);
    assert.equal(u.row.GetAttributeString("amk69_entry", ""), "");
    u.settings.ignoreActivation = false;
    const d = u.secondary.handlers.onactivate();
    selected(d, null);
    d.click("CancelBinding");
    u.untouched();
});

test("an original press supersedes a pending request before the backup runs", () => {
    for (const button of ["primary", "secondary"]) {
        const u = launch();
        u.settings.ignorePhysical = true;
        u.clickPlus();
        u[button].handlers.onmousedown();
        const d = u[button].handlers.onactivate();
        u.tick(1.5);
        selected(d, null);
        assert.deepEqual(u.requests, []);
        assert.deepEqual(u.clearedDrafts, []);
        d.click("CancelBinding");
        u.untouched();
    }
});

test("a different action never inherits the selection or leaves it for Jump", () => {
    const u = launch();
    u.settings.ignorePhysical = true;
    u.clickPlus();
    const dash = u.open("Dash");
    u.tick(1);
    assert.equal(dash.dialog.BHasClass("AMKJump"), false);
    dash.click("CancelBinding");
    const jump = u.primary.handlers.onactivate();
    selected(jump, null);
    jump.click("CancelBinding");
    assert.deepEqual(u.requests, []);
    u.untouched();
});

test("a hidden, disabled or replaced binder cannot request delayed activation", () => {
    for (const change of [u => u.settings.AddClass("Hidden"), u => u.row.enabled = false,
        u => u.row.DeleteAsync(), u => u.container.AddClass("CannotEdit"),
        u => u.settings.AddClass("lookingAtUnitSpecificBinds")]) {
        const u = launch();
        u.settings.ignorePhysical = true;
        u.clickPlus();
        change(u);
        u.tick(1.5);
        assert.deepEqual(u.requests, []);
        assert.equal(u.dialogs.length, 0);
        u.untouched();
    }
});

test("late original glyphs are ready before auto-selection and Cancel stops scheduled input", () => {
    const u = launch();
    u.settings.ignorePhysical = true;
    u.clickPlus();
    const d = u.open("Jump / mantle", true);
    u.tick(0.35);
    assert.deepEqual(u.requests, []);
    assert.deepEqual(u.clearedDrafts, []);
    d.setPrimary("SPACE");
    u.tick(0.3);
    selected(d, 4);
    d.click("CancelBinding");
    const count = u.requests.length;
    u.tick(1.5);
    assert.equal(u.requests.length, count);
    assert.equal(u.dialogs.length, 1);
    u.untouched();
});

test("a dismissed popup still in the tree does not swallow the next request", () => {
    const u = launch();
    const old = u.secondary.handlers.onactivate();
    old.dialog.AddClass("Hidden");
    u.settings.ignorePhysical = true;
    u.clickPlus();
    u.tick(0.4);
    assert.equal(u.dialogs.length, 2);
    selected(u.dialogs[1], 4);
    u.dialogs[1].click("CancelBinding");
    u.untouched();
});

test("a pending click on an extra cannot select a slot that was cleared before opening", () => {
    const u = launch();
    u.settings.activationDelay = 0.1;
    u.clickExtra(3);
    u.root.SetAttributeString("amk_jump_keys", "|");
    u.tick(0.5);
    selected(u.dialogs[0], null);
    assert.deepEqual(u.clearedDrafts, []);
    u.dialogs[0].click("CancelBinding");
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("the secondary can save from + only after fresh native capture", () => {
    const u = launch();
    const d = u.clickPlus();
    u.tick(0.3);
    selected(d, 4);
    d.native.handlers.onactivate();
    u.untouched();
    d.blur();
    d.click("SecondaryBinding");
    u.tick(0.25);
    d.type("Y");
    u.tick(0.25);
    assert.equal(d.native.visible && d.native.enabled, true);
    d.click("ConfirmBinding");
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    assert.deepEqual(u.commands, []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "h|");
});

test("activation alone and activation after pointer release each make one request", () => {
    for (const pointer of [false, true]) {
        const u = launch();
        if (pointer) {
            u.extra.handlers.onmousedown();
            u.extra.handlers.onmouseup();
        }
        u.extra.Activated();
        u.tick(1);
        assert.equal(u.dialogs.length, 1);
        selected(u.dialogs[0], 4);
        assert.deepEqual(u.requests.filter(([name]) => name === "Activated"), [["Activated", "LabelFXContainer2"]]);
        u.dialogs[0].click("CancelBinding");
        u.untouched();
    }
});

test("an assigned extra remains editable with only one original key", () => {
    const u = launch("h|", {}, "");
    u.settings.ignorePhysical = true;
    u.clickExtra(3);
    u.tick(0.4);
    const d = u.dialogs[0];
    selected(d, 3);
    assert.deepEqual(u.requests[0], ["Activated", "LabelFXContainer"]);
    d.type("Y");
    assert.equal(d.face(3), "Y");
    d.click("CancelBinding");
    u.untouched();
});

test("a quick return to Space after + captures in slot 1 and protects native save", () => {
    const u = launch();
    const d = u.clickPlus();
    u.tick(0.2);
    d.blur();
    d.click("PrimaryBinding");
    u.tick(0.2);
    assert.ok(d.find("PrimaryBindingContainer").BHasClass("AMKSelected"));
    d.type("Y");
    assert.equal(d.find("AMKPrimary").FindChildTraverse("KeyboardLetter").text, "Y");
    assert.equal(d.confirm.enabled, false);
    d.native.handlers.onactivate();
    d.click("CancelBinding");
    u.untouched();
});
