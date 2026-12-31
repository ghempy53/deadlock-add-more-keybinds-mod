// Reproduce the Windows J67 path. The outgoing recorder can see the
// click, but the slot 2 activation can be missing or late.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel} = require("./panorama");

function source(revision) {
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + revision + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
}
const current = source("True");

function launch(slot, via = "secondary", code = current) {
    const u = ui("h|", "J", {setupDialog(dialog) {
        // The stock input is the first control in a horizontal row.
        const field = dialog.FindChildTraverse("SecondaryBinding");
        const row = new Panel("", field.GetParent());
        row.AddClass("BindingRow");
        field.SetParent(row);
    }}, code);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    const d = u[via].handlers.onactivate();
    d.find("AddSecondaryBindingPanel").AddClass("Hide");
    d.dialog.compactDraft = d.dialog.collapseSecondary = d.dialog.rejectDuplicate = true;
    for (let n = 3; n <= slot; ++n) {
        d.find("AMKField" + n).handlers.onmousedown();
        d.blur();
        d.select(n);
        u.tick(0.25);
    }
    const hit = d.find("AMKReturn2");
    const field = d.find("SecondaryBinding");
    const selected = () => d.find("SecondaryBindingContainer").BHasClass("AMKSelected");
    const starts = () => u.messages.filter(line => line.includes("Listening for slot 2 ")).length;
    function cancel() {
        d.click("CancelBinding");
        u.tick(1);
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
        assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "h|");
    }
    return {u, d, hit, field, selected, starts, cancel};
}

test("J67 control loses the return click and never starts slot 2", () => {
    const {u, d, hit, selected, starts, cancel} = launch(4, "secondary", source(67));
    hit.handlers.onmousedown();
    d.type("MouseButton1");
    u.tick(2);
    assert.equal(starts(), 0);
    assert.ok(!selected());
    cancel();
});

for (const via of ["primary", "secondary"]) for (const slot of [3, 4]) {
    test(via + " to " + slot + " to J accepts Y after one click", () => {
        for (const order of ["press only", "silent release", "consumed", "delayed activation",
                             "normal", "late blur", "late click", "click before blur", "repeat activation"]) {
            const {u, d, hit, field, selected, starts, cancel} = launch(slot, via);
            hit.handlers.onmouseover();
            if (order !== "consumed") hit.handlers.onmousedown();
            if (["late blur", "late click", "click before blur", "repeat activation"].includes(order)) {
                d.click("SecondaryBinding");
                u.tick(0.04);
                if (order === "late click") d.type("MouseButton1");
                else {
                    if (order === "click before blur") {
                        d.setSecondary("MouseButton1");
                        u.tick(0.08);
                    }
                    d.blur();
                    if (order === "repeat activation") {
                        u.tick(0.06);
                        d.click("SecondaryBinding");
                    }
                }
            } else if (order === "normal" || order === "silent release") {
                d.blur();
                if (order === "normal") {
                    d.click("SecondaryBinding");
                }
            } else {
                d.type("MouseButton1");
                if (order === "delayed activation") d.click("SecondaryBinding");
            }
            u.tick(2);
            assert.ok(selected(), order);
            assert.equal(starts(), 1, order);
            assert.ok(!d.find("AMKField" + slot).BHasClass("ShowCursor"), order);
            assert.ok(!d.native.visible);
            d.type("Y");
            u.tick(0.2);
            assert.equal(field.FindChildTraverse("KeyboardLetter").text, "Y", order);
            assert.ok(d.native.visible && d.native.enabled, order);
            assert.equal(hit.visible, false, order);
            assert.deepEqual([d.face(3), d.face(4)], ["H", undefined]);
            cancel();
        }
    });
}

test("the physical return target is outside the active recorder and fits only its field", () => {
    const {hit, field, cancel} = launch(3);
    assert.equal(hit.GetParent(), field.GetParent());
    assert.ok(hit.BHasClass("InputField") && hit.BHasClass("AMKReturn"));
    cancel();
});

test("hover, a click elsewhere and supported mouse inputs cannot select J", () => {
    for (const input of ["hover", "elsewhere", "MouseButton3", "MouseWheelUp", "F1"]) {
        const {u, d, hit, starts, cancel} = launch(4);
        hit.handlers.onmouseover();
        if (input === "elsewhere") {
            hit.handlers.onmouseout();
            d.type("MouseButton1");
        } else if (input !== "hover") {
            hit.handlers.onmousedown();
            d.type(input);
        }
        u.tick(1);
        assert.equal(starts(), 0, input);
        if (input === "hover") assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
        if (input === "F1") assert.equal(d.face(4), "F1");
        if (input.startsWith("Mouse")) {
            assert.ok(d.find("AMKDisplay4").FindChildTraverse("MouseButtonImage").BHasClass(input));
        }
        cancel();
    }
});

test("return intent cannot survive another selection or cancellation", () => {
    for (const close of [true, false]) {
        const {u, d, hit, starts, cancel} = launch(3);
        hit.handlers.onmousedown();
        d.blur();
        if (close) cancel();
        else {
            d.select(4);
            u.tick(0.5);
            assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
            cancel();
        }
        assert.equal(starts(), 0);
    }
});

test("J68 control: clicking J in the + editor only stops input", () => {
    const u = ui("h|", "J", {}, source(68));
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    const d = u.clickPlus();
    u.tick(0.25);
    assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
    d.select(2);
    assert.ok(!d.find("AMKField4").BHasClass("ShowCursor"));
    assert.ok(!d.find("AMKField2").BHasClass("ShowCursor"));
    assert.equal(d.find("AMKEntry").visible, false);
    assert.deepEqual([1, 2, 3, 4].map(d.face), ["SPACE", "J", "H", undefined]);
    d.click("AMKCancel");
    u.tick(1);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});

test("delayed mouse input while pointing at J still goes to the listening extra", () => {
    for (const button of ["MouseButton3", "MouseWheelDown"]) {
        const {u, d, hit, starts, cancel} = launch(3);
        hit.handlers.onmouseover();
        hit.handlers.onmousedown();
        d.blur();
        u.tick(0.05);
        d.setSecondary(button);
        u.tick(0.25);
        assert.equal(starts(), 0);
        assert.ok(d.find("AMKDisplay3").FindChildTraverse("MouseButtonImage").BHasClass(button));
        cancel();
    }
});

test("a click delivered in the activation frame is cleared before listening", () => {
    const {u, d, hit, selected, cancel} = launch(4);
    hit.handlers.onmousedown();
    d.click("SecondaryBinding");
    d.blur();
    d.setSecondary("MouseButton1");
    u.tick(0.3);
    assert.ok(selected());
    d.type("Y");
    assert.ok(d.native.visible && d.native.enabled);
    assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "Y");
    cancel();
});

test("a native replacement requires a fresh listener even when focus release fails", () => {
    for (const release of [true, false]) {
        const {u, d, hit, cancel} = launch(3);
        const entry = d.find("AMKEntry");
        entry.SetFocus = () => { if (release) d.blur(); return release; };
        hit.handlers.onmousedown();
        d.click("SecondaryBinding");
        u.tick(0.3);
        d.type("Y");
        assert.equal(d.native.visible, release);
        if (!release) {
            assert.equal(d.confirm.enabled, false);
            d.native.handlers.onactivate();
            d.confirm.handlers.onactivate();
        }
        cancel();
    }
});
