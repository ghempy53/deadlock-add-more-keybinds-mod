// Mirror the stock ancestor relationships that matter to the popup styles.
// The simulator can observe class and keycap changes, not Panorama's animation.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel, glyph} = require("./panorama");

function editor(version) {
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.buffer.write(build.script_source(live=" + version + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
}
const current = editor("True"), rollback = editor(61);
function both(name, run) {
    test("J61 " + name, () => run(rollback));
    test("Current " + name, () => run(current));
}

const steady = "AMKSteadyCapture";
const borrowed = [["PopupKeybind", "AddClass", steady]];

function launch(keys = "y|h", setup, source = current) {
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
        dialog.FindChild("AMKReset")?.SetParent(footer);
        setup?.(dialog);
        const confirm = footer.FindChild("ConfirmBinding");
        const initiallyEnabled = confirm.enabled;
        // Record even transient changes that a final-state check would miss.
        for (const p of [dialog, shadow, paper, content]) {
            for (const method of ["AddClass", "RemoveClass"]) {
                p[method] = cls => {
                    if (cls === steady || (p !== content && cls.startsWith("AMK"))) {
                        mutations.push([p.id || [...p.classes][0], method, cls]);
                    }
                    if (cls === steady && method === "AddClass") {
                        // The guard must precede the first changes to the native controls.
                        assert.ok(dialog.IsValid() && confirm.visible);
                        assert.equal(confirm.enabled, initiallyEnabled);
                        assert.ok(!content.BHasClass("AMKRecording"));
                        assert.ok(!fields.FindChildTraverse("AMKReturn1"));
                        for (const id of ["ClearBinding1", "ClearBinding2", "AddSecondaryBindingPanel", "ResetBinding"]) {
                            const control = content.FindChildTraverse(id);
                            assert.notEqual(control.hittest, false, id);
                            assert.notEqual(control.hittestchildren, false, id);
                        }
                    }
                    Panel.prototype[method].call(p, cls);
                };
            }
        }
    }}, source);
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
        both(via + " to H marks only the first native capture with the listener " +
                (release ? "released" : "retained"), source => {
            const u = launch("y|h", dialog => {
                // Deadlock can disable Confirm while listening for an original key.
                if (!release) dialog.FindChildTraverse("ConfirmBinding").enabled = false;
            }, source);
            const owner = new Panel("CameraOutBinder", u.body);
            owner.AddClass("BindingRow");
            owner.AddClass("hasPrimaryBinding");
            new Panel("title", owner).text = "Move Hideout Camera Out";
            glyph(owner, "keyboardMainGlyph", "MouseWheelDown");

            const d = u[via].handlers.onactivate();
            const content = d.find("BindingsContainer").GetParent();
            assert.ok(content.BHasClass("AMKJump") && content.BHasClass("AMKConfirmReady"));
            assert.equal(d.confirm.GetParent().GetParent(), content);
            assert.deepEqual(u.mutations, []);
            d.dialog.collapseSecondary = true;
            const field = d.find("AMKField4");
            field.handlers.onmousedown();
            if (release) d.blur();
            d.select(4);
            u.tick(0.1);
            const waitingForSecondClick = source === rollback && release;
            assert.equal(content.BHasClass("AMKRecording"), !waitingForSecondClick);
            assert.deepEqual(u.mutations, waitingForSecondClick ? [] : borrowed);
            const hidden = watchLetters(d);

            if (source === rollback) {
                field.handlers.onmousedown();
                assert.deepEqual(u.mutations, release ? [] : borrowed);
                d.select(4);
            }
            u.tick(0.1);
            assert.deepEqual(hidden, []);
            assert.deepEqual(u.mutations, borrowed);
            assert.ok(content.BHasClass("AMKRecording") && content.BHasClass("AMKKeepSecondary"));
            assert.ok(!content.BHasClass("AMKConfirmReady"));
            const secondaryOnly = source === current && release;
            assert.deepEqual(u.clearedDrafts, secondaryOnly ? [1] : [1, 0]);
            assert.deepEqual(u.requests, release ? [["CitadelCaptureBinding", secondaryOnly ? 1 : 0]] : []);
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
            assert.deepEqual(u.mutations, borrowed);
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
    assert.deepEqual(u.mutations, borrowed);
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
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
        assert.deepEqual(u.mutations, borrow ? borrowed : []);
        assert.ok(!next.dialog.BHasClass(steady));
    }
});

function selectH(release, source) {
    const u = launch("y|h", null, source);
    const d = u.secondary.handlers.onactivate();
    const field = d.find("AMKField4");
    field.handlers.onmousedown();
    if (release) d.blur();
    d.select(4);
    u.tick(0.2);
    assert.ok(field.BHasClass("ShowCursor"));
    return {u, d, field};
}

test("a changed original keeps extra clicks on the text path without marking the popup", () => {
    const u = launch();
    const d = u.secondary.handlers.onactivate();
    d.type("V");
    d.select(4);
    d.select(4);
    u.tick(0.5);
    assert.ok(d.find("AMKEntry").BHasKeyFocus());
    d.click("CancelBinding");
    assert.deepEqual([...u.mutations, ...u.clearedDrafts, ...u.requests, ...u.commands, ...u.nativeSaves], []);
});

// J61 requested mouse capture on reselection. J62 requests it on the
// first activation after the original listener releases.
function pressForCapture(source) {
    if (source === rollback) {
        const prior = selectH(true, source);
        prior.field.handlers.onmousedown();
        return prior;
    }
    const u = launch();
    const d = u.secondary.handlers.onactivate();
    const field = d.find("AMKField4");
    field.handlers.onmousedown();
    d.blur();
    return {u, d, field};
}

both("a late H activation cannot mark a cancelled or replaced popup", source => {
    for (const replace of [false, true]) {
        const {u, d, field} = pressForCapture(source);
        assert.deepEqual(u.mutations, []);
        if (replace) u.primary.handlers.onactivate();
        else d.click("CancelBinding");
        field.handlers.onactivate();
        u.tick(1);
        assert.deepEqual([...u.mutations, ...u.clearedDrafts, ...u.requests, ...u.commands, ...u.nativeSaves], []);
    }
});

both("reselecting H never drops the active slot while waiting for native capture", source => {
    const routes = source === rollback ? ["retained", "released", "blurred"] : ["retained", "released"];
    for (const route of routes) {
        const {u, d, field} = selectH(route !== "retained", source);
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
        const secondaryOnly = source === current && route === "released";
        assert.deepEqual(u.clearedDrafts, secondaryOnly ? [1] : [1, 0]);
        assert.deepEqual(u.requests, route === "retained" ? [] : [["CitadelCaptureBinding", secondaryOnly ? 1 : 0]]);
        assert.ok(!d.find("AMKField3").BHasClass("ShowCursor"));
        d.type("MouseWheelDown");
        assert.ok(d.find("AMKDisplay4").FindChildTraverse("MouseButtonImage").BHasClass("MouseWheelDown"));
        assert.ok(!field.BHasClass("ShowCursor"));
        d.click("CancelBinding");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

both("dragging off H after blur or timing out a capture releases the highlight", source => {
    for (const activate of [false, true]) {
        const {u, d, field} = pressForCapture(source);
        const entry = d.find("AMKEntry");
        entry.focused = false;
        entry.handlers.onblur();
        u.tick(0.05);
        if (activate) {
            d.dialog.ignoreRequest = d.dialog.ignoreActivation = true;
            field.handlers.onactivate();
        }
        u.tick(1);
        const secondaryOnly = source === current;
        assert.deepEqual(u.requests, activate ? [
            ["CitadelCaptureBinding", secondaryOnly ? 1 : 0],
            ["Activated", secondaryOnly ? "SecondaryBinding" : "PrimaryBinding"]
        ] : []);
        assert.deepEqual(u.mutations, activate ? borrowed : []);
        assert.ok(!field.BHasClass("ShowCursor"));
        assert.ok(!d.find("AMKBinding4").BHasClass("Active"));
        assert.equal(d.face(4), "H");
        d.click("CancelBinding");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

both("changing slots or closing a pending recorder never reactivates H", source => {
    for (const action of ["switch", "cancel", "replace"]) {
        const {u, d, field} = pressForCapture(source);
        d.dialog.clearDelay = 0.08;
        field.handlers.onactivate();
        u.tick(0.05);
        assert.deepEqual(u.clearedDrafts, [1]);
        assert.deepEqual(u.requests, []);
        d.confirm.handlers.onactivate();
        assert.ok(!d.dialog.closed);
        if (action === "switch") d.select(3);
        if (action === "cancel") d.click("CancelBinding");
        const next = action === "replace" && u.primary.handlers.onactivate();
        u.tick(0.55);
        if (action === "switch") {
            assert.ok(!field.BHasClass("ShowCursor"));
            assert.ok(d.find("AMKField3").BHasClass("ShowCursor"));
            assert.deepEqual(u.requests, [["CitadelCaptureBinding", source === current ? 1 : 0]]);
            assert.deepEqual(u.clearedDrafts, source === current ? [1] : [1, 0]);
            d.click("CancelBinding");
        } else {
            assert.deepEqual(u.clearedDrafts, [1]);
            assert.deepEqual(u.requests, []);
            if (next) next.click("CancelBinding");
        }
        assert.deepEqual(u.mutations, borrowed);
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

both("a superseded popup cannot reclaim focus on a press, retry or late text event", source => {
    for (const phase of ["press", "activate", "retry", "text"]) {
        const u = launch("y|h", null, source);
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
            // A pending native edit still needs the text fallback on J62.
            if (source === current) d.setSecondary("V");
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
        assert.deepEqual([...u.commands, ...u.requests, ...u.nativeSaves, ...u.clearedDrafts, ...u.mutations], []);
    }
});

test("native notice warns about console overwrites and removals and Cancel leaves the opening pair intact", () => {
    const u = launch();
    const d = u.open();
    const note = d.find("AMKSlotNotice");
    assert.equal(note.text, "Editing extra keys may overwrite or remove existing console bindings.");
    assert.equal(note.hittest, false);
    d.press(3, "MouseWheelDown");
    assert.equal(note.text, "Editing extra keys may overwrite or remove existing console bindings.");
    d.click("CancelBinding");
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "y|h");
});

test("native extra Reset clears only the draft, stays disabled on repeat and cancels cleanly", () => {
    const u = launch("y|h");
    const d = u.clickExtra(4);
    u.tick(0.25);
    const content = d.find("BindingsContainer").GetParent();
    assert.ok(content.BHasClass("AMKRecording"));
    assert.deepEqual(u.mutations, borrowed);
    assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
    const reset = d.find("AMKReset");
    assert.equal(reset.GetParent(), d.confirm.GetParent());
    assert.equal(d.find("ResetBinding").hittest, false);
    d.click("AMKReset");
    assert.equal(reset.enabled, false);
    reset.handlers.onactivate(); // A queued second press must not reach stock Reset.
    u.tick(0.5);
    assert.ok(!d.dialog.closed && d.confirm.enabled);
    assert.deepEqual([d.face(3), d.face(4)], [undefined, undefined]);
    assert.equal(d.find("ResetBinding").hittest, false);
    d.click("CancelBinding");
    u.tick(0.5);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "y|h");
    const again = u.clickExtra(3);
    u.tick(0.25);
    assert.deepEqual([again.face(3), again.face(4)], ["Y", "H"]);
    assert.ok(again.find("AMKReset").enabled);
    again.click("CancelBinding");
});
