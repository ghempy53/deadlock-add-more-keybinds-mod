// Panorama supplies two Confirm controls in the native Jump popup. Model
// the game's disabled state independently of which control our CSS shows.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui} = require("./panorama");

function editor(revision) {
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + revision + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
}
const current = editor("True"), legacy = editor(68);

function launch(keys = "y|h", enabled = false, source = current) {
    const u = ui(keys, "J", {setupDialog(dialog) {
        dialog.FindChild("ConfirmBinding").enabled = enabled;
    }}, source);
    u.settings.AddClass("SettingsPopupVisible");
    return u;
}

function custom(d, enabled = true) {
    assert.ok(d.dialog.BHasClass("AMKConfirmReady") || d.dialog.BHasClass("AMKRecording") ||
        d.dialog.BHasClass("AMKDuplicate") || d.dialog.BHasClass("AMKEditing"),
    "the mod's Confirm must be visible");
    assert.equal(d.confirm.enabled, enabled);
}
function noChanges(u) {
    u.tick(0.5);
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "y|h");
}

for (const via of ["primary", "secondary"]) {
    test("unchanged Confirm through " + via + " works even when the engine disables its button", () => {
        for (const enabled of [false, true]) {
            const u = launch("y|h", enabled);
            const d = u[via].handlers.onactivate();
            custom(d);
            assert.equal(d.native.enabled, enabled);
            d.blur();
            d.click(via === "primary" ? "SecondaryBinding" : "PrimaryBinding");
            u.tick(0.08);
            custom(d);
            assert.equal(d.native.enabled, enabled);
            d.click("AMKConfirm");
            assert.ok(d.dialog.closed);
            noChanges(u);
        }
    });

    test("Confirm stays available from " + via + " through either extra capture path", () => {
        for (const release of [true, false]) {
            const u = launch();
            const d = u[via].handlers.onactivate();
            for (const slot of [3, 4]) {
                d.find("AMKField" + slot).handlers.onmousedown();
                if (release && slot === 3) d.blur();
                d.select(slot);
                u.tick(0.25);
                assert.ok(d.dialog.BHasClass("AMKRecording") && !d.native.visible);
                assert.deepEqual(u.clearedDrafts, release ? [1] : [1, 0]);
                assert.deepEqual(u.requests, release ? [["CitadelCaptureBinding", 1]] : []);
                custom(d);
            }
            d.click("AMKConfirm");
            assert.ok(d.dialog.closed);
            noChanges(u);
        }
    });
}

test("J68 extra editor keeps Confirm enabled while selecting unchanged fields", () => {
    for (const keys of ["", "y|h"]) {
        const u = launch(keys, false, legacy);
        if (keys) {
            u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
            u.tick();
        } else u.clickPlus();
        const d = u.rowEditor;
        for (const slot of [1, 2, 3, 4]) {
            d.select(slot);
            custom(d);
        }
        d.click("AMKConfirm");
        assert.ok(!d.dialog.BHasClass("AMKEditing"));
        assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), keys);
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("a valid extra edit can be confirmed after focusing another empty field", () => {
    for (const row of [true, false]) {
        const u = launch("");
        const d = row ? u.clickPlus() : u.primary.handlers.onactivate();
        if (!row) d.select(3);
        d.type("Y");
        d.select(4);
        custom(d);
        d.click("AMKConfirm");
        u.tick(1);
        assert.deepEqual(u.commands, ['bind "y" "+in_mantle"']);
        assert.deepEqual(u.nativeSaves, []);
    }
});

test("native invalid and occupied states veto both controls even before the next sample", () => {
    for (const flag of ["AlreadyBound", "InvalidBinding"]) {
        const u = launch("y|h", true);
        const d = u.open();
        d.find("SecondaryBinding").AddClass(flag);
        d.confirm.handlers.onactivate();
        d.native.handlers.onactivate();
        custom(d, false);
        assert.ok(!d.dialog.closed);
        u.tick(0.08);
        d.find("SecondaryBinding").RemoveClass(flag);
        u.tick(0.08);
        custom(d);
        d.click("CancelBinding");
        noChanges(u);
    }
});

test("a duplicate blocks Confirm until corrected, including when the correction restores the original", () => {
    const u = launch();
    const d = u.secondary.handlers.onactivate();
    d.press(3, "H");
    custom(d, false);
    d.confirm.handlers.onactivate();
    assert.ok(!d.dialog.closed);
    d.type("Y");
    custom(d);
    d.click("AMKConfirm");
    assert.ok(d.dialog.closed);
    noChanges(u);
});

test("a pending recorder result cannot save the previous draft", () => {
    for (const release of [true, false]) {
        const u = launch("");
        const d = u.primary.handlers.onactivate();
        d.find("AMKField3").handlers.onmousedown();
        if (release) d.blur();
        d.press(3, "Y");
        d.select(4);
        const index = d.blur();
        assert.equal(index, release ? 1 : 0);
        (index ? d.setSecondary : d.setPrimary)("Y");
        d.confirm.handlers.onactivate();
        u.tick(0.2);
        custom(d, false);
        assert.ok(!d.dialog.closed);
        d.click("CancelBinding");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    }
});

test("real native changes require engine approval and unrelated popups stay stock", () => {
    const u = launch();
    const d = u.open();
    d.setSecondary("X");
    u.tick(0.1);
    assert.ok(!d.dialog.BHasClass("AMKConfirmReady"));
    assert.equal(d.native.enabled, false);
    d.confirm.handlers.onactivate();
    d.native.handlers.onactivate();
    noChanges(u);
    d.native.enabled = true;
    u.tick(0.1);
    d.click("ConfirmBinding");
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    const other = u.open("Dash");
    assert.ok(!other.dialog.BHasClass("AMKConfirmReady"));
    assert.equal(other.native.handlers.onactivate, other.dialog.confirmBinding);
    assert.equal(other.native.enabled, false);
});

test("J68 original fields stop text capture without stranding the extra draft", () => {
    const u = launch("", false, legacy);
    const d = u.clickPlus();
    d.type("!");
    custom(d, false);
    d.type("Y");
    custom(d);
    for (const original of [1, 2]) {
        d.select(4);
        d.select(original);
        const entry = d.find("AMKEntry");
        assert.equal(entry.visible, false);
        entry.text = "~k";
        entry.handlers.ontextentrychange();
        assert.deepEqual([1, 2, 3, 4].map(i => d.face(i)), ["SPACE", "J", "Y", undefined]);
        custom(d);
    }
    d.click("AMKCancel");
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
});

test("changing an original to an occupied key cannot reach Bind Anyway", () => {
    const u = launch("y|h", true);
    const d = u.open();
    d.setSecondary("K");
    d.find("SecondaryBindingContainer").AddClass("AlreadyBound");
    d.native.handlers.onactivate();
    custom(d, false);
    d.confirm.handlers.onactivate();
    assert.ok(!d.dialog.closed);
    noChanges(u);
});

test("a rejection that clears between samples cannot leave Confirm stuck gray", () => {
    const u = launch();
    const d = u.open();
    const field = d.find("SecondaryBinding");
    field.AddClass("InvalidBinding");
    d.confirm.handlers.onactivate();
    custom(d, false);
    field.RemoveClass("InvalidBinding");
    u.tick(0.1);
    custom(d);
    d.click("AMKConfirm");
    assert.ok(d.dialog.closed);
    noChanges(u);
});

test("a superseded popup cannot dismiss or submit over the current editor", () => {
    for (const changed of [false, true]) {
        const u = launch("y|h", true);
        const prior = u.open();
        if (changed) prior.setPrimary("K");
        const current = u.secondary.handlers.onactivate();
        u.tick(0.1);
        prior.confirm.handlers.onactivate();
        prior.native.handlers.onactivate();
        assert.ok(!prior.dialog.closed && !current.dialog.closed);
        noChanges(u);
        current.click("AMKConfirm");
        assert.ok(current.dialog.closed);
    }
});

test("mixed Confirm waits for an active native listener to settle even if the engine button is enabled", () => {
    const u = launch("y|h", true);
    const d = u.open();
    d.setSecondary("K");
    d.click("AMKClear4");
    d.click("PrimaryBinding");
    u.tick(0.1);
    custom(d);
    d.confirm.handlers.onactivate();
    assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    d.blur();
    u.tick(0.1);
    d.click("AMKConfirm");
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    assert.deepEqual(u.commands, []);
});
