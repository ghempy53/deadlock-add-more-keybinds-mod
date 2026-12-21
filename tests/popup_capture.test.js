// Mirror the stock ancestor relationships that matter to the popup styles.
// The simulator can observe class and keycap changes, not Panorama's animation.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel, glyph} = require("./panorama");

const current = execFileSync("python3", ["-B", "-c",
    "import build,sys;sys.stdout.buffer.write(build.script_source(live=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});

function launch(keys = "y|h", setup) {
    const mutations = [];
    const u = ui(keys, "J", {setupDialog(dialog) {
        function child(parent, cls) {
            const p = new Panel("", parent);
            p.AddClass(cls);
            return p;
        }
        dialog.paneltype = "PopupKeybind";
        dialog.AddClass("PopupPanel");
        const shadow = child(dialog, "PopupBackgroundShadow");
        const paper = child(dialog, "PopupBackground");
        const content = child(dialog, "PopupContent");
        dialog.FindChild("BindingCommandName").SetParent(content);
        const fields = new Panel("BindingsContainer", content);
        for (const [i, name] of ["Primary", "Secondary"].entries()) {
            const group = dialog.FindChild(name + "BindingContainer");
            group.SetParent(fields);
            const row = child(group, "BindingRow");
            group.FindChild(name + "Binding").SetParent(row);
            dialog.FindChild("ClearBinding" + (i + 1)).SetParent(child(row, "ButtonWrapper"));
            if (!i) dialog.FindChild("AddSecondaryBindingPanel").SetParent(fields);
        }
        for (const slot of [3, 4]) dialog.FindChild("AMKBinding" + slot).SetParent(fields);
        const footer = child(content, "Buttons");
        for (const id of ["ResetBinding", "CancelBinding", "ConfirmBinding", "AMKConfirm"]) {
            dialog.FindChild(id).SetParent(footer);
        }
        // Record even transient changes that a final-state check would miss.
        for (const p of [dialog, shadow, paper]) {
            for (const method of ["AddClass", "RemoveClass"]) {
                p[method] = cls => {
                    if (cls.startsWith("AMK")) mutations.push([p.id || [...p.classes][0], method, cls]);
                    Panel.prototype[method].call(p, cls);
                };
            }
        }
        setup?.(dialog);
    }}, current);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    return {...u, mutations};
}

function watchLetters(d) {
    const hidden = [];
    for (const [i, id] of ["AMKPrimary", "AMKSecondary", "AMKDisplay3", "AMKDisplay4"].entries()) {
        const text = d.find(id).FindChild("AMKText");
        assert.equal(text.FindChild("KeyboardLetter").text, ["SPACE", "J", "Y", "H"][i]);
        let visible = text.visible;
        assert.ok(visible);
        Object.defineProperty(text, "visible", {
            get() { return visible; },
            set(value) {
                if (visible && !value) hidden.push(id);
                visible = value;
            }
        });
    }
    return hidden;
}

for (const via of ["primary", "secondary"]) {
    for (const release of [true, false]) {
        test(via + " to H twice keeps changes inside the popup content with the listener " +
                (release ? "released" : "retained"), () => {
            const u = launch();
            const owner = new Panel("CameraOutBinder", u.body);
            owner.AddClass("BindingRow");
            owner.AddClass("hasPrimaryBinding");
            new Panel("title", owner).text = "Move Hideout Camera Out";
            glyph(owner, "keyboardMainGlyph", "MouseWheelDown");

            const d = u[via].handlers.onactivate();
            const content = d.find("BindingsContainer").GetParent();
            assert.ok(content.BHasClass("AMKJump") && content.BHasClass("AMKConfirmReady"));
            assert.equal(d.confirm.GetParent().GetParent(), content);
            d.dialog.collapseSecondary = true;
            const field = d.find("AMKField4");
            field.handlers.onmousedown();
            if (release) d.blur();
            d.select(4);
            u.tick(0.1);
            assert.equal(content.BHasClass("AMKRecording"), !release);
            const hidden = watchLetters(d);

            field.handlers.onmousedown();
            d.select(4);
            u.tick(0.1);
            assert.deepEqual(hidden, []);
            assert.ok(content.BHasClass("AMKRecording") && content.BHasClass("AMKKeepSecondary"));
            assert.ok(!content.BHasClass("AMKConfirmReady"));
            assert.deepEqual(u.clearedDrafts, [1, 0]);
            assert.ok(d.find("SecondaryBindingContainer").BHasClass("Hide"));
            assert.ok(!d.native.visible && d.confirm.enabled);
            d.type("MouseWheelDown");
            assert.deepEqual(hidden, ["AMKDisplay4"]);
            assert.ok(d.find("AMKDisplay4").FindChildTraverse("MouseButtonImage").BHasClass("MouseWheelDown"));
            const warning = d.find("AMKBinding4").FindChildrenWithClassTraverse("AMKConflict")[0];
            assert.match(warning.text, /Move Hideout Camera Out/);
            assert.equal(d.confirm.enabled, false);
            d.native.handlers.onactivate();
            d.confirm.handlers.onactivate();
            assert.ok(!d.dialog.closed);
            d.click("CancelBinding");
            u.tick(0.5);
            assert.deepEqual(u.mutations, []);
            assert.deepEqual([...u.nativeSaves, ...u.commands], []);
            assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "y|h");
        });
    }
}

test("the nested footer submits an extra edit only on explicit Confirm", () => {
    const u = launch();
    const d = u.secondary.handlers.onactivate();
    d.press(4, "V");
    assert.ok(d.confirm.enabled);
    d.native.handlers.onactivate();
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    d.click("AMKConfirm");
    u.tick(0.5);
    assert.ok(d.dialog.closed);
    assert.deepEqual(u.commands, ['bind "v" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "y|v");
    assert.deepEqual(u.mutations, []);
});

test("a corrected original goes through native Confirm in the nested popup", () => {
    const u = launch();
    const d = u.secondary.handlers.onactivate();
    const content = d.find("BindingsContainer").GetParent();
    d.type("Y");
    assert.ok(content.BHasClass("AMKDuplicate"));
    d.native.handlers.onactivate();
    assert.deepEqual(u.nativeSaves, []);
    d.click("SecondaryBinding");
    d.type("V");
    assert.ok(!content.BHasClass("AMKDuplicate"));
    d.click("ConfirmBinding");
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    assert.deepEqual([...u.commands, ...u.mutations], []);
});

test("the popup reader can preview an untouched pair but never a borrowed recorder", () => {
    for (const borrow of [false, true]) {
        const u = launch("", dialog => {
            dialog.Input = {GetCommandForKey: key => ({
                UPARROW: "+turnup", LEFTARROW: "+turnleft", b: "+in_mantle", v: "+in_mantle"
            })[key]};
        });
        const d = u.primary.handlers.onactivate();
        if (borrow) {
            // Keep the pair identical through both reads. The recording flag
            // alone must disqualify it as a source of preview labels.
            d.dialog.ignoreClear = true;
            d.select(4);
        }
        u.tick(1);
        d.click("CancelBinding");
        u.tick(0.5);
        const next = u.secondary.handlers.onactivate();
        assert.deepEqual([next.face(3), next.face(4)], borrow ? [undefined, undefined] : ["B", "V"]);
        next.click("CancelBinding");
        assert.deepEqual([...u.nativeSaves, ...u.commands, ...u.mutations], []);
    }
});

function selectH(release = true) {
    const u = launch();
    const d = u.secondary.handlers.onactivate();
    const field = d.find("AMKField4");
    field.handlers.onmousedown();
    if (release) d.blur();
    d.select(4);
    u.tick(0.2);
    assert.ok(field.BHasClass("ShowCursor"));
    return {u, d, field};
}

test("reselecting H never drops the active slot while waiting for native capture", () => {
    for (const route of ["retained", "released", "blurred"]) {
        const {u, d, field} = selectH(route !== "retained");
        const group = d.find("AMKBinding4");
        const dropped = [];
        for (const [p, cls] of [[field, "ShowCursor"], [group, "Active"]]) {
            assert.ok(p.BHasClass(cls));
            p.RemoveClass = name => {
                if (name === cls && p.BHasClass(name)) dropped.push(name);
                Panel.prototype.RemoveClass.call(p, name);
            };
        }
        d.dialog.clearDelay = 0.08;
        field.handlers.onmousedown();
        if (route === "blurred") {
            const entry = d.find("AMKEntry");
            entry.focused = false;
            entry.handlers.onblur();
            u.tick(0.05);
        }
        field.handlers.onactivate();
        u.tick(0.55);
        assert.deepEqual(dropped, [], route);
        assert.deepEqual(u.clearedDrafts, [1, 0]);
        assert.equal(u.requests.length, route === "retained" ? 0 : 1);
        assert.ok(!d.find("AMKField3").BHasClass("ShowCursor"));
        d.type("MouseWheelDown");
        assert.ok(d.find("AMKDisplay4").FindChildTraverse("MouseButtonImage").BHasClass("MouseWheelDown"));
        assert.ok(!field.BHasClass("ShowCursor"));
        d.click("CancelBinding");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("dragging off H after blur or timing out a capture releases the highlight", () => {
    for (const activate of [false, true]) {
        const {u, d, field} = selectH();
        field.handlers.onmousedown();
        const entry = d.find("AMKEntry");
        entry.focused = false;
        entry.handlers.onblur();
        u.tick(0.05);
        if (activate) {
            d.dialog.ignoreRequest = d.dialog.ignoreActivation = true;
            field.handlers.onactivate();
        }
        u.tick(1);
        assert.equal(u.requests.length, activate ? 2 : 0);
        assert.ok(!field.BHasClass("ShowCursor"));
        assert.ok(!d.find("AMKBinding4").BHasClass("Active"));
        assert.equal(d.face(4), "H");
        d.click("CancelBinding");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("changing slots or closing a pending recorder never reactivates H", () => {
    for (const action of ["switch", "cancel", "replace"]) {
        const {u, d, field} = selectH();
        d.dialog.clearDelay = 0.08;
        field.handlers.onmousedown();
        field.handlers.onactivate();
        u.tick(0.05);
        if (action === "switch") d.select(3);
        if (action === "cancel") d.click("CancelBinding");
        const next = action === "replace" && u.primary.handlers.onactivate();
        u.tick(0.55);
        if (action === "switch") {
            assert.ok(!field.BHasClass("ShowCursor"));
            assert.ok(d.find("AMKField3").BHasClass("ShowCursor"));
            assert.equal(u.requests.length, 1);
            d.click("CancelBinding");
        } else {
            assert.deepEqual(u.clearedDrafts, [1]);
            assert.deepEqual(u.requests, []);
            if (next) next.click("CancelBinding");
        }
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("a superseded popup cannot reclaim focus on a press, retry or late text event", () => {
    for (const phase of ["press", "activate", "retry", "text"]) {
        const u = launch();
        const d = u.secondary.handlers.onactivate();
        const field = d.find("AMKField4");
        if (phase !== "press") {
            field.handlers.onmousedown();
            d.blur();
        }
        const entry = d.find("AMKEntry");
        let attempts = 0;
        if (entry) {
            entry.focused = false;
            entry.SetFocus = () => {
                attempts++;
                entry.focused = phase !== "retry" || attempts > 1;
                return entry.focused;
            };
        }
        if (phase === "retry" || phase === "text") {
            d.select(4);
            assert.equal(attempts, 1);
        }
        const next = u.primary.handlers.onactivate();
        if (phase === "press") field.handlers.onmousedown();
        if (phase === "activate") field.handlers.onactivate();
        if (phase === "text") {
            entry.text += "v";
            entry.handlers.ontextentrychange();
        }
        u.tick(0.2);
        assert.ok(next.find("PrimaryBinding").BHasClass("ShowCursor"));
        assert.equal(d.find("AMKEntry"), entry, phase);
        assert.equal(attempts, phase === "retry" || phase === "text" ? 1 : 0, phase);
        assert.equal(field.BHasClass("ShowCursor"), phase === "text", phase);
        assert.equal(d.face(4), "H", phase);
        assert.ok(!d.confirm.focused);
        next.click("CancelBinding");
        assert.deepEqual([...u.commands, ...u.requests, ...u.nativeSaves, ...u.clearedDrafts], []);
    }
});
