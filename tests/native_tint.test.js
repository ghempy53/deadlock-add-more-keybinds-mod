// Archived J55 painted the engine-owned face. See native_idle.test.js for J56.
// Model the nested keyboard label that the native popup instantiates. The
// game paints custom bindings green inside that layout. These checks cover
// direct panel overrides, not the final color composited by Panorama.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel} = require("./panorama");

const script = execFileSync("python3", ["-B", "-c",
    "import build,sys;sys.stdout.buffer.write(build.script_source(live=55))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});
const gray = "#ACA395", green = "#5FE69E";
const glyph = (d, name) => d.find(name + "DisplayGlyph");
const main = (d, name) => glyph(d, name).FindChildTraverse("MainGlyph");
const face = (d, name) => main(d, name).FindChildTraverse("KeyboardKey");
const colors = d => ["Primary", "Secondary"].map(n => face(d, n)?.style.backgroundColor);

function launch() {
    return ui("", "J", {
        setupDialog(dialog) {
            dialog.FindChildTraverse("SecondaryDisplayGlyph").AddClass("customBinding");
        }
    }, script);
}

test("native Jump paints only the selected key green across a direct Space/J focus switch", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    assert.deepEqual(colors(d), [green, gray]);
    u.tick(2);
    assert.deepEqual(colors(d), [green, gray]);
    const custom = glyph(d, "Secondary");
    assert.ok(custom.BHasClass("customBinding"));
    for (const next of ["Secondary", "Primary"]) {
        d.blur();
        d.click(next + "Binding");
        u.tick(0.05);
        assert.deepEqual(colors(d), next === "Secondary" ? [gray, green] : [green, gray]);
    }
    d.blur();
    u.tick(0.05);
    assert.deepEqual(colors(d), [gray, gray]);
    assert.ok(custom.BHasClass("customBinding"));
    const faces = [face(d, "Primary"), face(d, "Secondary")];
    d.click("CancelBinding");
    u.tick(0.1);
    for (const f of faces) assert.equal(f.style.backgroundColor, undefined);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("native tint follows replacements and leaves mouse, modifier and non-Jump glyphs alone", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    const previous = face(d, "Secondary");
    d.setSecondary("J");
    u.tick(0.05);
    assert.notEqual(face(d, "Secondary"), previous);
    assert.equal(previous.style.backgroundColor, undefined);
    assert.deepEqual(colors(d), [green, gray]);
    const modifier = new Panel("ModifierGlyph", glyph(d, "Secondary"));
    const key = new Panel("KeyboardKey", modifier);
    glyph(d, "Secondary").AddClass("HasModifierKey");
    u.tick(0.05);
    assert.equal(key.style.backgroundColor, undefined);
    assert.equal(face(d, "Secondary").style.backgroundColor, undefined);
    glyph(d, "Secondary").RemoveClass("HasModifierKey");
    d.setSecondary("MouseButton4");
    u.tick(0.05);
    assert.deepEqual(main(d, "Secondary").FindChildTraverse("MouseButtonBG").style, {});
    d.setSecondary("J");
    u.tick(0.05);
    assert.deepEqual(colors(d), [green, gray]);
    d.dialog.AddClass("Hidden");
    u.tick(0.05);
    assert.deepEqual(colors(d), [undefined, undefined]);
    const other = u.open("Dash", false, "Primary");
    u.tick(1);
    assert.deepEqual(colors(other), [undefined, undefined]);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("native tint yields to engine rejections and duplicate feedback, then recovers", () => {
    const u = launch();
    const d = u.secondary.handlers.onactivate();
    assert.deepEqual(colors(d), [gray, green]);
    for (const [panel, flag] of [[main(d, "Secondary"), "AlreadyBound"],
        [d.find("SecondaryBinding"), "InvalidBinding"], [d.find("SecondaryBindingContainer"), "AlreadyBound"]]) {
        panel.AddClass(flag);
        u.tick(0.05);
        assert.ok(panel.BHasClass(flag));
        assert.equal(face(d, "Secondary").style.backgroundColor, undefined);
        panel.RemoveClass(flag);
        u.tick(0.05);
        assert.equal(face(d, "Secondary").style.backgroundColor, green);
    }
    d.type("SPACE");
    assert.deepEqual(colors(d), [undefined, undefined]);
    assert.ok(d.dialog.BHasClass("AMKDuplicate"));
    assert.ok(main(d, "Primary").BHasClass("AlreadyBound"));
    d.click("SecondaryBinding");
    d.type("J");
    assert.deepEqual(colors(d), [gray, gray]);
    assert.ok(!d.dialog.BHasClass("AMKDuplicate"));
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("borrowing a native recorder releases its tint without recoloring the visible copies", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    const first = face(d, "Primary"), second = face(d, "Secondary");
    assert.deepEqual(colors(d), [green, gray]);
    d.select(3);
    assert.ok(d.dialog.BHasClass("AMKRecording"));
    for (const f of [first, second]) assert.equal(f.style.backgroundColor, undefined);
    for (const name of ["AMKPrimary", "AMKSecondary"])
        assert.equal(d.find(name).FindChild("AMKText").style.backgroundColor, undefined);
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("a duplicate entered in an extra field releases native tint before the next sample", () => {
    const u = launch();
    const d = u.primary.handlers.onactivate();
    d.blur();
    u.tick(0.05);
    d.find("AMKField3").handlers.onmousedown();
    d.select(3);
    d.type("j");
    assert.ok(main(d, "Secondary").BHasClass("AlreadyBound"));
    assert.deepEqual(colors(d), [gray, undefined]);
    // The duplicate keeps text focus for the correction.
    d.type("y");
    assert.ok(!main(d, "Secondary").BHasClass("AlreadyBound"));
    assert.deepEqual(colors(d), [gray, gray]);
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});
