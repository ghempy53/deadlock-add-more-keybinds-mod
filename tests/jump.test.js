const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ui, Panel, glyph, read } = require("./panorama.js");

test("only the hovered Jump key shows the stock dark inset and gray text across all four slots", () => {
    let other;
    const u = ui("i|l", "J", {setup(root) {
        const row = root.FindChildTraverse("MantleBinder");
        row.FindChildTraverse("keyboardSecondaryGlyph").AddClass("customBinding");
        other = new Panel("OtherBinder", row.GetParent());
        glyph(other, "keyboardSecondaryGlyph", "J");
        other.FindChild("keyboardSecondaryGlyph").AddClass("customBinding");
    }});
    const keys = [u.primary, u.secondary, u.row.FindChildTraverse("AMKKey3"), u.row.FindChildTraverse("AMKKey4")];
    function check(active) {
        keys.forEach((key, i) => {
            const face = key.FindChildrenWithClassTraverse("KeyboardKeyGlyphContainer")[0];
            assert.equal(face.style.backgroundColor, i === active ? "#ACA39500" : "#ACA395");
            assert.equal(face.style.transitionDuration, "0s");
            const letter = face.FindChildTraverse("KeyboardLetter");
            assert.equal(letter.style.color, i === active ? "#FFEFD766" : "#10130D");
            assert.equal(letter.style.transitionDuration, "0s");
            assert.equal(letter.text, ["SPACE","J","I","L"][i]);
        });
    }
    check(-1);
    u.row.handlers.onmouseover();
    check(-1);
    for (const panel of [u.wrapper, u.first, u.last, u.reset, u.extra, ...u.row.FindChildrenWithClassTraverse("AMKOr")]) {
        assert.equal(panel.handlers.onmouseover, undefined);
    }
    for (const key of keys.slice(2)) {
        const group = key.GetParent();
        assert.ok(!group.hittest && group.hittestchildren && !key.hittestchildren);
        assert.equal(group.handlers.onactivate, undefined);
        assert.equal(group.FindChildrenWithClassTraverse("AMKOr")[0].hittest, false);
    }
    for (const [i, key] of keys.entries()) {
        key.handlers.onmouseover();
        u.row.handlers.onmouseover();
        u.tick(0.3);
        check(i);
        key.handlers.onmouseout();
        check(-1);
    }
    keys[1].handlers.onmouseover();
    keys[0].handlers.onmouseover();
    keys[1].handlers.onmouseout(); // A late leave must not clear Space.
    check(0);
    keys[0].handlers.onmouseout();
    check(-1);
    assert.ok(u.secondary.FindChildTraverse("keyboardSecondaryGlyph").BHasClass("customBinding"));
    assert.deepEqual(other.FindChildTraverse("KeyboardKey").style, {});
    assert.deepEqual(u.commands, []);
});

test("native and extra mouse keys switch only the hovered icon to gray over the inset", () => {
    const u = ui("mouse5|mwheelup", "MouseButton4");
    const keys = [u.secondary, u.row.FindChildTraverse("AMKKey3"), u.row.FindChildTraverse("AMKKey4")];
    for (const current of keys) {
        current.handlers.onmouseover();
        for (const key of keys) {
            const bg = key.FindChildTraverse("MouseButtonBG");
            assert.equal(bg.style.backgroundColor, key === current ? "#ACA39500" : "#ACA395");
            assert.equal(bg.style.washColor, "none");
            assert.equal(key.FindChildTraverse("MouseButtonImage").style.washColor, key === current ? "#ACA395" : "#10130D");
        }
        current.handlers.onmouseout();
        assert.equal(current.FindChildTraverse("MouseButtonBG").style.backgroundColor, "#ACA395");
        assert.equal(current.FindChildTraverse("MouseButtonImage").style.washColor, "#10130D");
    }
});

test("extra keycaps use the binding inset and the dark mouse artwork only on the pointed key", () => {
    const css = read("extra_jump.css").split("/* Only the native Jump dialog")[0];
    assert.match(css, /\.AMKSlot \.InputField \.Background\s*\{[^}]*background-color: #000000bf;[^}]*brightness: 0\.75;/);
    assert.match(css, /\.AMKSlot \.InputField \.Border\s*\{\s*brightness: 1;/);
    for (const name of ["MouseButton3", "MouseButton4", "MouseButton5", "MouseWheelUp", "MouseWheelDown"]) {
        const image = name.replace("Button", "").toLowerCase() + "_dark.vsvg";
        const rule = css.split("}").find(rule => rule.includes(".AMKSlot .AMKCap:hover ." + name + " "));
        assert.ok(rule?.includes("panorama/images/glyphs/" + image), name);
    }
});

test("late extra key targets attach once and open only their own slot on a full click", () => {
    let key;
    const u = ui("i|l", "J", {setup(root) {
        key = root.FindChildTraverse("AMKKey4");
        key.id = "";
    }});
    assert.equal(key.handlers.onactivate, undefined);
    key.id = "AMKKey4";
    u.tick(0.1);
    for (const slot of [3, 4]) {
        const cap = u.row.FindChildTraverse("AMKKey" + slot);
        for (const event of ["onmouseover", "onmousedown", "onmouseup", "onactivate", "onmouseout"]) {
            cap.handlers[event]();
        }
        u.tick();
        assert.ok(u.rowEditor.find("AMKField" + slot).BHasClass("ShowCursor"));
        u.rowEditor.click("AMKCancel");
    }
    assert.equal(u.messages.filter(line => line.includes("Opened extra key editor")).length, 2);
    assert.deepEqual(u.commands, []);
});

test("extra row glyphs are in Settings before moving, keep their padding, and switch in place", () => {
    const u = ui("i|l", "J", {$: {CreatePanel() { assert.fail("the row recreated a glyph inside the binder"); }}});
    const cap = u.row.FindChildTraverse("AMKKey3");
    const text = cap.FindChild("AMKText"), mouse = cap.FindChild("AMKMouse");
    assert.ok(text.visible && !mouse.visible);
    u.root.SetAttributeString("amk_jump_keys", "mwheelup|l");
    u.row.handlers.onmouseover();
    assert.ok(mouse.visible && !text.visible && mouse.FindChild("MouseButtonImage").BHasClass("MouseWheelUp"));
    u.root.SetAttributeString("amk_jump_keys", "backspace|l");
    u.row.handlers.onmouseover();
    assert.ok(text.visible && !mouse.visible);
    assert.equal(text.FindChild("KeyboardLetter").text, "BACKSPACE");
    const css = read("extra_jump.css");
    assert.match(css, /\.AMKSlot \.KeyboardKeyGlyphContainer Label\s*\{[^}]*padding: 4px 16px 2px 16px;[^}]*font-family: block;/);
    assert.doesNotMatch(css, /\.SettingsRow:hover[^{}]*\.AMKSlot[^{]*\{[^}]*brandGreen/);
});

test("a replacement native snippet picks up hover and returns to gray on leave", () => {
    const u = ui();
    const face = u.secondary.FindChildTraverse("KeyboardKey");
    u.secondary.handlers.onmouseover();
    assert.equal(face.style.backgroundColor, "#ACA39500");
    const main = face.GetParent();
    face.DeleteAsync();
    const replacement = new Panel("", main);
    replacement.AddClass("KeyboardKeyGlyphContainer");
    const arrow = new Panel("KeyboardButtonImage", replacement);
    arrow.AddClass("KeyboardButtonGlyph");
    u.tick(0.6);
    assert.equal(replacement.style.backgroundColor, "#ACA39500");
    assert.equal(arrow.style.washColor, "#ACA395");
    u.secondary.handlers.onmouseout();
    assert.equal(replacement.style.backgroundColor, "#ACA395");
    assert.equal(arrow.style.washColor, "#10130D");
});

test("a single fixed-size plus follows the extra keys and leaves Reset in its native wrapper", () => {
    const u = ui();
    assert.equal(u.add.handlers.onactivate, u.open);
    assert.deepEqual(u.add.children.map(c => c.id), ["PlusSign"]);
    assert.deepEqual(u.last.children.map(c => c.id), ["BindingLabelContainer2", "AMKSlot3", "AMKSlot4", "AMKAdd"]);
    assert.equal(u.wrapper.children.at(-1), u.reset);
    assert.equal(u.row.GetParent().id, "SettingsRowContent");
    assert.equal(u.reset.GetParent(), u.row.GetParent().GetParent());
    assert.ok(u.reset.BHasClass("SettingsRowResetButton"));
    assert.equal(u.body.FindChildrenWithClassTraverse("BindingRow").length, 1);
    assert.equal(u.rowEditor.dialog.GetParent(), u.settings);
    // Inspect both generated layouts. Only archived releases use a Button
    // that consumes activation to open the separate Settings editor.
    const layout = unified => require("node:child_process").execFileSync("python3", ["-B", "-c",
        "import build; print(build.patch('popup_settings', memory=True, unified=" + unified + "))"
    ], {cwd: __dirname + "/../tools", encoding: "utf8"});
    const legacy = layout("False"), current = layout("True");
    assert.doesNotMatch(legacy + current, /AMKOpen/);
    assert.match(legacy, /<Button id="AMKAdd" hittestchildren="false">/);
    assert.match(current, /<Panel id="AMKAdd" hittestchildren="false">/);
    assert.doesNotMatch(current, /AMKRowEditor/);
    const css = read("extra_jump.css");
    assert.match(css, /#AMKAdd \{\s*width: 34px;/);
    assert.match(css, /SettingsRow:hover #MantleBinder.hasPrimaryBinding.hasSecondaryBinding:enabled #AMKAdd.AMKAvailable/);
    assert.match(css, /#AMKRowEditor #AMKConfirm \{ visibility: visible;/);
});

test("only the passive panel paints the stock plus background and the button keeps the click", () => {
    const u = ui();
    const face = u.extra.FindChild("AMKAddFace");
    assert.equal(face.hittest, false);
    assert.equal(u.extra.hittestchildren, false);
    assert.equal(face.FindChildrenWithClassTraverse("ExpandSecondary")[0].text, "+");
    const css = read("extra_jump.css");
    assert.match(css, /#AMKAdd \{\s*width: 34px;[^}]*background-image: none;\s*background-color: none;/);
    assert.match(css, /#AMKAddFace \{\s*width: 100%;\s*height: 100%;\s*background-color: offWhite&0a;/);
    assert.match(css, /#AMKAdd:hover #AMKAddFace \{ background-color: offWhite&22; \}/);
    assert.match(css, /#AMKAdd \.ExpandSecondary \{[^}]*color: offWhite&66;/);
    assert.match(css, /#AMKAdd:hover Label \{ color: white; \}/);
    assert.ok(u.clickPlus().find("AMKField3").BHasClass("ShowCursor"));
});

test("only the outer Jump Reset is suppressed below four keys, including missing native keys", () => {
    const rules = read("extra_jump.css").split("}").filter(rule => rule.includes(".SettingsRowResetButton"));
    assert.equal(rules.length, 1);
    assert.match(rules[0], /#SettingsBody \.SettingsSectionContainer \.SettingsRow\.SettingsRowKeyBinder\.AMKJumpPartial \.SettingsRowResetButton \{\s*visibility: collapse;\s*$/);
    for (const [keys, second] of [["", ""], ["", "J"], ["l|", "J"], ["i|l", ""], ["i|l", "J"]]) {
        let dash;
        const u = ui(keys, second, { setup(root) {
            dash = new Panel("", root.FindChildTraverse("SettingsSection"));
            for (const cls of ["SettingsRow", "SettingsRowKeyBinder", "SettingsRowModified"]) dash.AddClass(cls);
            new Panel("", dash).AddClass("SettingsRowResetButton");
        } });
        const full = !!second && keys === "i|l";
        assert.equal(u.wrapper.BHasClass("AMKJumpPartial"), !full);
        assert.equal(u.wrapper.BHasClass("SettingsRowModified"), !!second);
        assert.equal(dash.BHasClass("AMKJumpPartial"), false);
        assert.equal(u.root.FindChildrenWithClassTraverse("AMKJumpPartial").length, full ? 0 : 1);
        assert.deepEqual(u.commands, []);
    }
});

test("drafts and cancellation leave the outer Reset alone, native edits update it on hover", () => {
    const u = ui("l|");
    const d = u.clickPlus();
    d.type("I");
    assert.ok(u.wrapper.BHasClass("AMKJumpPartial"));
    d.click("AMKCancel");
    assert.ok(u.wrapper.BHasClass("AMKJumpPartial"));
    const full = ui("l|i");
    const popup = full.open();
    popup.click("AMKClear4");
    popup.click("CancelBinding");
    assert.equal(full.wrapper.BHasClass("AMKJumpPartial"), false);
    for (const cls of ["hasPrimaryBinding", "hasSecondaryBinding"]) {
        full.row.RemoveClass(cls);
        full.row.handlers.onmouseover();
        assert.ok(full.wrapper.BHasClass("AMKJumpPartial"));
        full.row.AddClass(cls);
        full.row.handlers.onmouseover();
        assert.equal(full.wrapper.BHasClass("AMKJumpPartial"), false);
    }
    assert.deepEqual([...u.commands, ...full.commands], []);
});

test("the Jump add label has the full button width for the stock plus", () => {
    const label = read("extra_jump.css").match(/#AMKAdd \.ExpandSecondary\s*\{([^}]*)\}/)[1];
    const style = Object.fromEntries(label.split(";").filter(s => s.trim()).map(s => s.split(":").map(v => v.trim())));
    assert.equal(style.width, "100%");
    assert.equal(style.padding, "0px");
    assert.equal(style["font-family"], "block");
    assert.equal(style["text-align"], "center");
    assert.equal(style["text-overflow"], "shrink");
});

test("switching 3 → 4 → 3 leaves empty fields blank in both editors", () => {
    assert.doesNotMatch(read("editor.xml"), /AMKPlus|text="\+"/);
    for (const direct of [true, false]) {
        const u = ui();
        const d = direct ? u.clickPlus() : u.primary.handlers.onactivate();
        if (!direct) d.select(3);
        for (const [index, current] of [3, 4, 3].entries()) {
            if (index) d.select(current);
            for (const slot of [3, 4]) {
                assert.equal(d.find("AMKField" + slot).BHasClass("ShowCursor"), current === slot);
                assert.equal(d.find("AMKDisplay" + slot).children.some(child => child.visible), false);
                assert.equal(d.find("AMKClear" + slot).enabled, false);
            }
            assert.equal(d.confirm.enabled, false);
        }
        d.type("L");
        assert.equal(d.face(3), "L");
        d.select(4);
        assert.equal(d.face(3), "L");
        d.click("AMKClear3");
        d.select(4);
        assert.equal(d.find("AMKDisplay3").children.some(child => child.visible), false);
        d.click(direct ? "AMKCancel" : "CancelBinding");
        assert.deepEqual(u.commands, []);
        assert.deepEqual(u.nativeSaves, []);
    }
});

test("opening either original key keeps both native fields and their Confirm", () => {
    const u = ui();
    for (const housing of [u.primary, u.secondary]) {
        const d = housing.handlers.onactivate();
        assert.ok(d.dialog.BHasClass("AMKJump"));
        assert.ok(!d.dialog.BHasClass("AMKRecording"));
        assert.equal(d.face(3), undefined);
        assert.equal(d.face(4), undefined);
        d.click("ConfirmBinding");
    }
    assert.deepEqual(u.nativeSaves, ["Jump / mantle", "Jump / mantle"]);
    assert.deepEqual(u.commands, []);
});

test("filled fields keep the original key behind the centered cursor when switching slots", () => {
    const css = read("extra_jump.css");
    assert.match(css, /\.AMKExtra \.InputField\.ShowCursor \.AMKCap,\s*[^{}]*CitadelKeyboardGlyph\s*\{\s*opacity: 0\.05;/);
    assert.doesNotMatch(css, /\.AMKInputValue\s*\{[^}]*flow-children: right|AMKNativeValue/);
    for (const direct of [true, false]) {
        const u = ui("l|i");
        if (direct) {
            u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
            u.tick();
        }
        const d = direct ? u.rowEditor : u.secondary.handlers.onactivate();
        for (const n of [3, 4, 3]) {
            d.select(n);
            for (const slot of [3, 4]) {
                assert.equal(d.find("AMKBinding" + slot).BHasClass("Active"), slot === n);
                assert.equal(d.find("AMKField" + slot).BHasClass("ShowCursor"), slot === n);
            }
            assert.ok(!d.find("AMKDisplay" + n).BHasClass("AMKConflictKey"));
            assert.deepEqual([d.face(3), d.face(4)], ["L", "I"]);
        }
        d.click(direct ? "AMKCancel" : "CancelBinding");
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
        assert.deepEqual(u.commands, []);
    }
});

test("the plus editor previews L and I, then Reset clears only those drafts", () => {
    const u = ui();
    const d = u.clickPlus();
    const reset = d.find("AMKReset");
    assert.equal(reset.enabled, false);
    d.type("L");
    d.select(4);
    d.type("I");
    assert.deepEqual([1, 2, 3, 4].map(n => d.face(n)), ["SPACE", "J", "L", "I"]);
    assert.ok(d.confirm.enabled && reset.enabled);
    d.click("AMKReset");
    assert.deepEqual([1, 2, 3, 4].map(n => d.face(n)), ["SPACE", "J", undefined, undefined]);
    assert.ok(!reset.enabled && !d.confirm.enabled);
    d.select(3);
    d.type("J");
    assert.ok(d.find("AMKBinding3").BHasClass("AlreadyBound"));
    d.click("AMKReset");
    assert.ok(!d.find("AMKBinding3").BHasClass("AlreadyBound"));
    d.click("AMKCancel");
    assert.deepEqual(u.commands, []);
    assert.deepEqual(u.nativeSaves, []);
});

test("reset during capture leaves saved keys intact through Cancel, Escape and backdrop dismissal", () => {
    const u = ui("l|");
    for (const dismiss of ["AMKCancel", "Escape", "AMKBackdrop"]) {
        const d = u.clickPlus();
        assert.equal(d.face(3), "L");
        assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
        d.click("AMKReset");
        assert.ok(d.confirm.enabled);
        assert.equal(d.face(3), undefined);
        assert.ok(!d.find("AMKField4").BHasClass("ShowCursor"));
        assert.ok(!d.find("AMKEntry").visible);
        assert.ok(u.last.FindChild("AMKSlot3").BHasClass("AMKBound"));
        if (dismiss === "Escape") d.dialog.handlers.oncancel();
        else d.click(dismiss);
        d.confirm.handlers.onactivate();
        u.tick(1);
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|");
    }
    assert.deepEqual(u.commands, []);
    assert.deepEqual(u.nativeSaves, []);
});

test("confirming a reset clears only saved extras, leaving the native Reset alone", () => {
    const u = ui("l|i");
    u.row.FindChildTraverse("AMKKey4").handlers.onactivate();
    u.tick();
    const d = u.rowEditor;
    d.click("AMKReset");
    assert.deepEqual(u.commands, []);
    assert.equal(u.extra.BHasClass("AMKAvailable"), false);
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['unbind "l"', 'unbind "i"']);
    assert.deepEqual(u.nativeSaves, []);
    assert.equal(u.extra.GetAttributeString("slot"), "3");
    const native = u.primary.handlers.onactivate();
    assert.equal(native.find("AMKReset"), undefined);
    assert.ok(native.find("ResetBinding").enabled);
    assert.equal(native.face(3), undefined);
    assert.equal(native.face(4), undefined);
});

test("release and activation open one editor without dispatching a fake click", () => {
    const u = ui();
    u.extra.handlers.onmouseup();
    u.tick();
    const d = u.rowEditor;
    assert.ok(d.dialog.BHasClass("AMKEditing"));
    assert.equal(d.face(1), "SPACE");
    assert.equal(d.face(2), "J");
    assert.notEqual(d.find("AMKField1").hittest, false);
    assert.equal(typeof d.find("AMKField1").handlers.onactivate, "function");
    assert.equal(d.find("AMKClear2").enabled, false);
    assert.ok(d.find("AMKBinding3").BHasClass("Active"));
    d.type("l");
    u.extra.handlers.onactivate();
    assert.equal(d.face(3), "L", "a second event must not discard the draft");
    assert.equal(d.confirm.enabled, true);
    assert.deepEqual(u.requests, []);
    assert.equal(u.dialogs.length, 0);
    assert.deepEqual(u.commands, []);
    d.click("AMKCancel");
    assert.ok(!d.dialog.BHasClass("AMKEditing"));
    assert.equal(u.open().face(3), undefined);
});

test("the editor handles switching fields, rejects invalid input and blocks duplicates", () => {
    const u = ui();
    const d = u.clickPlus();
    d.type("ab");
    d.type(";");
    assert.equal(d.face(3), undefined);
    assert.equal(d.confirm.enabled, false);
    d.type("J");
    assert.ok(d.find("AMKBinding3").BHasClass("AlreadyBound"));
    assert.equal(d.confirm.enabled, false);
    d.select(3);
    d.type("7");
    d.select(4);
    d.type("7");
    assert.equal(d.confirm.enabled, false);
    d.select(4);
    d.type("I");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "7" "+in_mantle"', 'bind "i" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("disabled, read-only and full rows cannot start another binding", () => {
    const u = ui("l");
    u.row.enabled = false;
    u.extra.handlers.onmouseup();
    u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    assert.ok(!u.rowEditor.dialog.BHasClass("AMKEditing"));
    u.row.enabled = true;
    u.container.AddClass("CannotEdit");
    u.extra.handlers.onactivate();
    u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    assert.ok(!u.rowEditor.dialog.BHasClass("AMKEditing"));
    assert.deepEqual(u.commands, []);
    const full = ui("i|l");
    full.extra.handlers.onactivate();
    assert.ok(!full.rowEditor.dialog.BHasClass("AMKEditing"));
});

test("native + with only one original key leaves selection to the game", () => {
    const u = ui("", "");
    const d = u.clickPlus();
    assert.ok(!d.dialog.BHasClass("AMKRecording"));
    assert.equal(d.face(3), undefined);
    assert.equal(d.face(4), undefined);
    d.click("ConfirmBinding");
    assert.equal(u.nativeSaves.length, 1);
});

test("original key → third slot → L → Cancel preserves Space and J", () => {
    const u = ui();
    const d = u.open();
    d.press(3, "L");
    assert.equal(d.face(3), "L");
    assert.equal(d.find("AMKPrimary").FindChildTraverse("KeyboardLetter").text, "SPACE");
    assert.equal(d.find("AMKSecondary").FindChildTraverse("KeyboardLetter").text, "J");
    assert.equal(d.face(4), undefined);
    d.native.handlers.onactivate();
    assert.equal(d.dialog.closed, undefined);
    d.click("CancelBinding");
    assert.deepEqual(u.commands, []);
    assert.deepEqual(u.nativeSaves, []);
    assert.equal(u.open().face(3), undefined);
});

test("one extra plus selects each free slot, disappears at four and returns after clearing", () => {
    const u = ui();
    assert.equal(u.extra.GetAttributeString("slot"), "3");
    for (const [slot, key] of [[3, "L"], [4, "I"]]) {
        const d = u.clickPlus();
        assert.ok(d.find("AMKField" + slot).BHasClass("ShowCursor"));
        d.type(key);
        assert.equal(d.face(slot), key);
        assert.equal(u.commands.length, slot - 3);
        d.click("AMKConfirm");
        assert.ok(!d.dialog.BHasClass("AMKEditing"));
        assert.ok(u.row.FindChildTraverse("AMKSlot" + slot).BHasClass("AMKBound"));
        assert.equal(u.extra.BHasClass("AMKAvailable"), slot === 3);
        assert.equal(u.wrapper.BHasClass("AMKJumpPartial"), slot === 3);
    }
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"', 'bind "i" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
    const d = u.open();
    assert.equal(d.face(3), "L");
    assert.equal(d.face(4), "I");
    d.click("AMKClear3");
    d.click("AMKConfirm");
    assert.equal(u.commands.at(-1), 'unbind "l"');
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "i|");
    assert.equal(u.last.FindChild("AMKSlot3").FindChildTraverse("KeyboardLetter").text, "I");
    assert.equal(u.last.FindChild("AMKSlot4").BHasClass("AMKBound"), false);
    assert.ok(u.wrapper.BHasClass("AMKJumpPartial"));
    assert.ok(u.extra.BHasClass("AMKAvailable"));
    assert.equal(u.extra.GetAttributeString("slot"), "4");
    const reopened = u.clickPlus();
    assert.equal(reopened.face(3), "I");
    assert.ok(reopened.find("AMKField4").BHasClass("ShowCursor"));
    reopened.click("AMKCancel");
});

test("capture can switch to the fourth slot before the previous sample runs", () => {
    const u = ui();
    const d = u.open();
    d.select(3);
    d.press(4, "I");
    assert.equal(d.face(3), undefined);
    assert.equal(d.face(4), "I");
    d.press(3, "L");
    assert.equal(d.face(4), "I");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"', 'bind "i" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("cancel, backdrop and Escape discard drafts without arming later dialogs", () => {
    const u = ui();
    const edit = u.clickPlus();
    edit.type("L");
    edit.click("AMKBackdrop");
    assert.ok(!edit.dialog.BHasClass("AMKEditing"));
    const next = u.clickPlus();
    assert.equal(next.face(3), undefined);
    next.find("AMKEntry").handlers.oncancel();
    assert.ok(!next.dialog.BHasClass("AMKEditing"));
    next.confirm.handlers.onactivate();
    const d = u.open();
    assert.ok(!d.dialog.BHasClass("AMKRecording"));
    d.select(3);
    d.click("CancelBinding");
    d.setPrimary("L");
    u.tick(2);
    assert.deepEqual(u.commands, []);
    assert.equal(d.face(3), undefined);
});

test("late native glyphs never count as new keystrokes", () => {
    const u = ui();
    const d = u.open("Saut", true);
    d.setPrimary("SPACE");
    u.tick(0.2);
    d.press(3, "L");
    assert.equal(d.face(3), "L");
    assert.equal(d.find("AMKPrimary").FindChildTraverse("KeyboardLetter").text, "SPACE");
});

test("the same key can be captured after clearing its draft", () => {
    const d = ui().open();
    d.press(3, "L");
    d.click("AMKClear3");
    d.press(3, "L");
    assert.ok(d.confirm.enabled);
    assert.equal(d.face(3), "L");
});

test("do not discard a pending edit to a native key", () => {
    const u = ui();
    const d = u.open();
    d.setPrimary("Q");
    d.select(3);
    assert.ok(!d.dialog.BHasClass("AMKRecording"));
    assert.equal(u.requests.length, 0);
    d.click("ConfirmBinding");
    assert.equal(u.nativeSaves.length, 1);
    assert.deepEqual(u.commands, []);
});

test("other actions and renamed dialogs never submit Jump keys", () => {
    const u = ui();
    const other = u.open("Dash");
    assert.equal(other.dialog.BHasClass("AMKJump"), false);
    assert.equal(other.find("AMKField3").handlers.onactivate, undefined);
    other.click("ConfirmBinding");
    const d = u.open();
    d.press(3, "L");
    d.find("BindingCommandName").text = "Dash";
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, []);
});

test("duplicate, occupied and reserved keys block extra confirmation", () => {
    const u = ui();
    const other = new Panel("Crouch", u.body);
    other.AddClass("BindingRow");
    other.AddClass("hasPrimaryBinding");
    glyph(other, "keyboardMainGlyph", "L");
    const d = u.open();
    for (const key of ["J", " ", "L"]) {
        d.press(3, key);
        assert.equal(d.face(3), key === " " ? "SPACE" : key);
        assert.ok(d.find("AMKBinding3").BHasClass("AlreadyBound"));
        assert.equal(d.confirm.enabled, false);
    }
    d.press(3, "I");
    d.press(4, "I");
    assert.equal(d.confirm.enabled, false);
    d.click("AMKClear4");
    d.press(4, "MouseButton4");
    assert.equal(d.confirm.enabled, true);
    other.AddClass("hasSecondaryBinding");
    glyph(other, "keyboardSecondaryGlyph", "MouseButton4");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, []);
});

test("the blinking cursor is a sibling of the faded red conflict keycap", () => {
    assert.match(read("editor.xml"), /class="AMKInputValue">\s*<Panel id="AMKDisplay\$slot" class="AMKCap" \/>\s*<Panel class="KeybinderCursor" \/>/);
    const d = ui("l|").clickPlus();
    d.type("L");
    assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
    assert.ok(d.find("AMKDisplay4").BHasClass("AMKConflictKey"));
    assert.ok(d.find("AMKBinding4").BHasClass("AlreadyBound"));
});

test("Backspace can replace either duplicate as a binding through all three routes", () => {
    for (const via of ["plus", "primary", "secondary"]) for (const slot of [3, 4]) {
        const u = ui();
        const d = via === "plus" ? u.clickPlus() : u[via].handlers.onactivate();
        if (via !== "plus") d.select(3);
        d.type("L");
        d.select(4);
        d.type("L");
        if (slot === 3) d.select(slot);
        const other = 7 - slot;
        for (const n of [3, 4]) {
            assert.equal(d.face(n), "L");
            assert.ok(d.find("AMKDisplay" + n).BHasClass("AMKConflictKey"));
            assert.equal(d.find("AMKField" + n).BHasClass("ShowCursor"), n === slot);
        }
        assert.equal(d.confirm.enabled, false);
        d.type("Backspace");
        assert.equal(d.face(slot), "BACKSPACE");
        assert.equal(warning(d, slot) + warning(d, other), "");
        assert.ok(d.confirm.enabled);
        assert.deepEqual(u.commands, []);
        assert.equal(d.face(other), "L");
        assert.ok(!d.find("AMKField" + slot).BHasClass("ShowCursor"));
        d.click("AMKConfirm");
        assert.deepEqual(u.commands.sort(), ['bind "backspace" "+in_mantle"', 'bind "l" "+in_mantle"']);
        assert.deepEqual(u.nativeSaves, []);
    }
});

test("direct replacement survives recursive text events and ignores late blur and cancellation", () => {
    const u = ui("l|");
    const entry = u.rowEditor.find("AMKEntry");
    let value = "";
    Object.defineProperty(entry, "text", {
        get() { return value; },
        set(next) { value = next; entry.handlers.ontextentrychange?.(); }
    });
    const d = u.clickPlus();
    d.type("L");
    assert.equal(d.face(4), "L");
    assert.equal(warning(d, 4), "Binding conflict:");
    entry.focused = false;
    entry.handlers.onblur();
    entry.text = "";
    u.tick();
    assert.equal(d.face(4), "L");
    assert.equal(d.confirm.enabled, false);
    d.select(4);
    d.type("I");
    assert.equal(d.face(4), "I");
    assert.equal(d.confirm.enabled, true);
    d.select(4);
    d.type("L");
    entry.handlers.oncancel();
    entry.text = "P";
    u.tick(0.5);
    assert.deepEqual(u.commands, []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|");
});

test("opening from either key or plus flags both L drafts until slot 4 changes to I", () => {
    for (const via of ["plus", "primary", "secondary"]) {
        const u = ui();
        const direct = via === "plus";
        const d = direct ? u.clickPlus() : u[via].handlers.onactivate();
        if (!direct) {
            d.dialog.rejectDuplicate = true;
            d.select(3);
        }
        d.type("L");
        d.select(4);
        d.type("L");
        assert.deepEqual([d.face(3), d.face(4)], ["L", "L"], via);
        for (const n of [3, 4]) assert.ok(d.find("AMKBinding" + n).BHasClass("AlreadyBound"), via);
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        d.select(4);
        d.type("I");
        assert.deepEqual([d.face(3), d.face(4)], ["L", "I"]);
        for (const n of [3, 4]) assert.ok(!d.find("AMKBinding" + n).BHasClass("AlreadyBound"));
        assert.equal(d.confirm.enabled, true);
        d.click(direct ? "AMKCancel" : "CancelBinding");
        assert.deepEqual(u.commands, []);
        assert.deepEqual(u.nativeSaves, []);
    }
});

test("a native conflict without a new glyph blocks partial saves until resolved", () => {
    const u = ui();
    const d = u.secondary.handlers.onactivate();
    d.press(3, "L");
    d.select(4);
    d.find("PrimaryBinding").AddClass("AlreadyBound");
    d.blur();
    u.tick(0.4);
    assert.equal(d.face(4), undefined);
    assert.ok(d.find("AMKBinding4").BHasClass("AlreadyBound"));
    assert.equal(d.confirm.enabled, false);
    d.confirm.handlers.onactivate();
    assert.deepEqual(u.commands, []);
    d.click("AMKClear4");
    assert.ok(!d.find("AMKBinding4").BHasClass("AlreadyBound"));
    assert.equal(d.confirm.enabled, true);
    d.click("CancelBinding");
    assert.deepEqual(u.commands, []);
});

test("native conflict feedback can precede or follow its key without showing the previous draft", () => {
    for (const timing of ["first", "last", "missing"]) {
        const u = ui("l|i");
        const d = u.secondary.handlers.onactivate();
        d.select(4);
        d.blur();
        if (timing === "last") d.setSecondary("P");
        else d.find("SecondaryBinding").AddClass("AlreadyBound");
        u.tick(0.04);
        assert.equal(d.confirm.enabled, false);
        if (timing === "last") d.find("SecondaryBinding").AddClass("AlreadyBound");
        if (timing === "first") d.setSecondary("P");
        u.tick(0.25);
        assert.equal(warning(d, 4), "Binding conflict:");
        assert.equal(d.face(4), timing === "missing" ? undefined : "P");
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
        d.type("Q");
        assert.equal(d.face(4), "Q");
        assert.ok(d.confirm.enabled);
        d.click("CancelBinding");
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    }
});

test("reopening either assigned extra and correcting the duplicate leaves Cancel safe", () => {
    for (const slot of [3, 4]) {
        const u = ui("l|i");
        u.row.FindChildTraverse("AMKKey" + slot).handlers.onactivate();
        u.tick();
        const d = u.rowEditor;
        d.type(d.face(7 - slot));
        for (const n of [3, 4]) assert.ok(d.find("AMKBinding" + n).BHasClass("AlreadyBound"));
        assert.equal(d.confirm.enabled, false);
        d.select(slot);
        d.type("P");
        assert.equal(d.confirm.enabled, true);
        for (const n of [3, 4]) assert.ok(!d.find("AMKBinding" + n).BHasClass("AlreadyBound"));
        d.click("AMKCancel");
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
        assert.deepEqual([...u.clearedDrafts, ...u.commands, ...u.nativeSaves], []);
    }
});

test("switching or cancelling during a delayed native draft clear cannot redirect a key", () => {
    for (const via of ["primary", "secondary"]) for (const cancel of [true, false]) {
        const u = ui();
        const d = u[via].handlers.onactivate();
        d.dialog.rejectDuplicate = true;
        d.dialog.compactDraft = true;
        d.press(4, "L");
        assert.deepEqual(u.clearedDrafts, [1, 0]);
        d.dialog.clearDelay = 0.08;
        d.select(3);
        d.select(4);
        d.select(3);
        if (cancel) d.click("CancelBinding");
        u.tick(0.3);
        assert.deepEqual(u.clearedDrafts, [1, 0, via === "primary" ? 0 : 1]);
        assert.equal(u.requests.length, cancel ? 0 : 1);
        if (!cancel) {
            assert.ok(d.find("AMKBinding3").BHasClass("Active"));
            assert.deepEqual([d.face(3), d.face(4)], [undefined, "L"]);
            d.type("L");
            assert.deepEqual([d.face(3), d.face(4)], ["L", "L"]);
            assert.equal(d.confirm.enabled, false);
            d.click("CancelBinding");
        }
        assert.deepEqual([u.primary, u.secondary].map(p => p.FindChildTraverse("KeyboardLetter").text), ["SPACE", "J"]);
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("ignored and late clears switch to text input without copying L or a shifted J", () => {
    for (const via of ["primary", "secondary"]) for (const ignore of [true, false]) {
        const u = ui();
        const d = u[via].handlers.onactivate();
        d.dialog.rejectDuplicate = d.dialog.compactDraft = true;
        d.press(3, "L");
        d.dialog.ignoreClear = ignore;
        d.dialog.clearDelay = 0.32;
        d.select(4);
        u.tick(0.45);
        assert.deepEqual([d.face(3), d.face(4)], ["L", undefined]);
        assert.ok(d.find("AMKEntry").visible && d.find("AMKEntry").focused);
        assert.equal(d.confirm.enabled, false);
        d.type(";");
        assert.equal(warning(d, 4), "Unsupported key");
        assert.equal(d.confirm.enabled, false);
        d.type("L");
        assert.equal(warning(d, 4), "Binding conflict:");
        assert.deepEqual([d.face(3), d.face(4)], ["L", "L"]);
        assert.ok(d.find("AMKBinding4").BHasClass("AlreadyBound"));
        assert.equal(d.confirm.enabled, false);
        d.press(4, "I");
        assert.equal(d.confirm.enabled, true);
        d.click("CancelBinding");
        assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    }
});

test("native extras still capture matching mouse or wheel inputs and reject the duplicate", () => {
    for (const key of ["MouseButton4", "MouseWheelDown"]) {
        const u = ui();
        const d = u.secondary.handlers.onactivate();
        d.dialog.rejectDuplicate = true;
        d.press(3, key);
        d.press(4, key);
        for (const n of [3, 4]) {
            assert.ok(d.find("AMKBinding" + n).BHasClass("AlreadyBound"));
            assert.ok(d.find("AMKDisplay" + n).FindChildTraverse("MouseButtonImage").BHasClass(key));
        }
        assert.equal(d.confirm.enabled, false);
        d.click("CancelBinding");
        assert.deepEqual(u.commands, []);
    }
});

test("a new occupied native glyph is shown for correction but rejected keys cannot be saved", () => {
    for (const [id, cls] of [["PrimaryBindingContainer", "AlreadyBound"], ["PrimaryBinding", "InvalidBinding"]]) {
        const u = ui();
        const d = u.open();
        d.select(3);
        d.find(id).AddClass(cls);
        d.type("L");
        assert.equal(d.face(3), cls === "AlreadyBound" ? "L" : undefined);
        if (cls === "AlreadyBound") {
            assert.ok(d.find("AMKField3").BHasClass("ShowCursor"));
            d.type("L");
            assert.equal(warning(d, 3), "Binding conflict:");
        }
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        d.click("AMKClear3");
        assert.equal(d.face(3), undefined);
        assert.equal(warning(d, 3), "");
        assert.deepEqual(u.commands, []);
    }
});

test("untrusted cached values, modifiers and arbitrary glyph text cannot become commands", () => {
    const u = ui('l";quit|i;quit');
    const d = u.open();
    d.press(3, 'a";quit');
    d.select(3);
    const active = ["Primary", "Secondary"].find(name => d.find(name + "BindingContainer").BHasClass("Active"));
    d.find(active + "DisplayGlyph").AddClass("HasModifierKey");
    d.type("L");
    assert.equal(d.face(3), undefined);
    assert.equal(warning(d, 3), "Unsupported key");
    assert.equal(d.confirm.enabled, false);
    assert.deepEqual(u.commands, []);
});

test("swapping the two extras sends no console commands", () => {
    const u = ui("i|l");
    const d = u.open();
    d.press(3, "L");
    d.press(4, "I");
    d.click("AMKConfirm");
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    assert.deepEqual(u.commands, []);
});

test("a third field click can reuse the secondary recorder Deadlock has already started", () => {
    const u = ui();
    const d = u.open("Jump / mantle", false, "Secondary");
    d.select(3);
    assert.ok(!d.find("PrimaryBindingContainer").BHasClass("Active"));
    d.find("SecondaryBindingContainer").RemoveClass("Active");
    d.setSecondary("L");
    u.tick(0.1);
    assert.equal(d.face(3), "L");
    assert.equal(d.find("AMKSecondary").FindChildTraverse("KeyboardLetter").text, "J");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("if the field activation is missed, retry inside the dialog only", () => {
    const u = ui();
    const d = u.open();
    d.dialog.ignoreRequest = true;
    d.select(3);
    u.tick(0.3);
    assert.deepEqual(u.requests, [["CitadelCaptureBinding", 0], ["Activated", "PrimaryBinding"]]);
    d.type("L");
    assert.equal(d.face(3), "L");
    d.click("CancelBinding");
    assert.deepEqual(u.commands, []);
});

test("reselecting a field keeps the secondary recorder and displays the typed letter", () => {
    const u = ui();
    const d = u.open("Jump / mantle", false, "Secondary");
    d.select(3);
    d.select(3);
    u.tick(1.1);
    assert.ok(d.find("AMKBinding3").BHasClass("Active"));
    d.type("L");
    assert.deepEqual(u.requests, []);
    assert.equal(d.face(3), "L");
    assert.match(u.messages.at(-1), /Slot 3 received L from native field 2/);
    d.click("CancelBinding");
    assert.deepEqual(u.commands, []);
});

test("a change from the other native field is noticed even between frames", () => {
    const u = ui();
    const d = u.open();
    d.select(3);
    d.blur();
    u.tick(0.08);
    d.setSecondary("L");
    u.tick(0.08);
    assert.equal(d.face(3), "L");
    assert.equal(d.face(4), undefined);
    d.click("CancelBinding");
    assert.deepEqual(u.nativeSaves, []);
});

test("a single cached key occupies slot 3 and survives losing focus after clearing slot 4", () => {
    const u = ui("|i");
    const d = u.open();
    assert.equal(d.face(3), "I");
    assert.equal(d.face(4), undefined);
    d.press(4, "L");
    d.click("AMKClear4");
    d.select(3);
    d.blur();
    u.tick(0.3);
    assert.equal(d.face(3), "I");
    assert.equal(d.confirm.enabled, false);
    assert.equal(d.find("AMKField3").BHasClass("ShowCursor"), false);
    assert.deepEqual(u.commands, []);
});

test("a rejected key with an unchanged glyph exits capture without enabling Confirm", () => {
    const u = ui();
    const d = u.open();
    d.select(3);
    d.find("PrimaryBinding").AddClass("InvalidBinding");
    u.tick(0.1);
    assert.equal(d.find("AMKBinding3").BHasClass("Active"), false);
    assert.equal(d.confirm.enabled, false);
    assert.match(u.messages.at(-1), /rejected/);
});

test("a missed native activation does not display a fake blinking cursor", () => {
    const u = ui();
    const d = u.open();
    d.dialog.ignoreRequest = d.dialog.ignoreActivation = true;
    d.select(3);
    u.tick(1);
    assert.equal(d.find("AMKField3").BHasClass("ShowCursor"), false);
    // A read-only probe may finish after capture fails.
    assert.deepEqual(u.messages.filter(message => message.includes("could not start native capture")),
        ["[Jump] Slot 3 could not start native capture."]);
    assert.deepEqual(u.commands, []);
    d.click("CancelBinding");
});

test("assigned extra caps request their own slot and follow the last visible native key", () => {
    const u = ui("l|");
    const cap = u.last.FindChild("AMKSlot3");
    assert.equal(cap.FindChildTraverse("KeyboardLetter").text, "L");
    cap.FindChild("AMKKey3").handlers.onactivate();
    u.tick();
    assert.deepEqual(u.requests, []);
    const d = u.rowEditor;
    assert.equal(d.find("AMKField3").BHasClass("ShowCursor"), true);
    assert.equal(d.find("AMKField4").BHasClass("ShowCursor"), false);
    d.click("AMKCancel");
    u.row.RemoveClass("hasSecondaryBinding");
    u.row.handlers.onmouseover();
    assert.equal(cap.parent, u.first);
    u.row.AddClass("hasSecondaryBinding");
    u.row.handlers.onmouseover();
    assert.equal(cap.parent, u.last);
    assert.equal(u.last.children.at(-1), u.extra);
});

test("mouse icons and plain text replace each other without leaving stale labels", () => {
    const d = ui("l|").open();
    d.press(3, "MouseButton4");
    assert.equal(d.face(3), undefined);
    const mouse = d.find("AMKDisplay3").FindChild("AMKMouse");
    assert.ok(mouse.visible && mouse.FindChild("MouseButtonImage").BHasClass("MouseButton4"));
    d.press(3, "MouseWheelDown");
    assert.ok(!mouse.FindChild("MouseButtonImage").BHasClass("MouseButton4"));
    assert.ok(mouse.FindChild("MouseButtonImage").BHasClass("MouseWheelDown"));
    d.press(3, "I");
    assert.equal(mouse.visible, false);
    assert.equal(d.face(3), "I");
});

test("a late popup with no primary key loaded cannot record initial Space as an extra", () => {
    const u = ui();
    const d = u.open("Jump / mantle", true);
    u.tick(1.2);
    d.setPrimary("SPACE");
    u.tick(0.2);
    assert.equal(d.dialog.BHasClass("AMKRecording"), false);
    assert.ok(u.messages.some(m => m.includes("native keys did not load")));
    assert.deepEqual(u.commands, []);
});

test("a physical press alone opens the dialog and retries focus before showing a cursor", () => {
    const u = ui();
    const d = u.rowEditor;
    const entry = d.find("AMKEntry");
    let tries = 0;
    entry.SetFocus = () => entry.focused = ++tries === 3;
    u.extra.handlers.onmousedown();
    u.tick();
    assert.ok(d.dialog.BHasClass("AMKEditing"));
    assert.equal(entry.acceptsFocus, true);
    assert.equal(d.find("AMKField3").BHasClass("ShowCursor"), false);
    u.tick(0.1);
    assert.ok(d.find("AMKField3").BHasClass("ShowCursor"));
    d.type("L");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"']);
});

test("failed focus and blur clear the cursor, and closing Settings discards the overlay", () => {
    const u = ui();
    const d = u.rowEditor;
    const entry = d.find("AMKEntry");
    entry.SetFocus = () => false;
    u.clickPlus();
    u.tick(0.4);
    assert.equal(d.find("AMKField3").BHasClass("ShowCursor"), false);
    assert.equal(entry.visible, false);
    assert.match(u.messages.at(-1), /Could not focus slot 3/);
    entry.SetFocus = () => entry.focused = true;
    d.select(3);
    entry.focused = false;
    entry.handlers.onblur();
    u.tick();
    assert.equal(d.find("AMKField3").BHasClass("ShowCursor"), false);
    d.select(3);
    d.type("L");
    u.settings.AddClass("Hidden");
    u.tick(0.2);
    assert.ok(!d.dialog.BHasClass("AMKEditing"));
    u.settings.RemoveClass("Hidden");
    assert.equal(u.clickPlus().face(3), undefined);
    assert.deepEqual(u.commands, []);
});

function warning(d, slot) {
    const group = d.find("AMKBinding" + slot);
    return group.BHasClass("AlreadyBound") || group.BHasClass("AMKUnsupported") ?
        group.FindChildrenWithClassTraverse("AMKConflict")[0].text : "";
}

test("unsupported text stays on the selected slot, survives blur and allows an immediate retry", () => {
    for (const slot of [3, 4]) {
        const u = ui();
        const d = u.clickPlus();
        const other = 7 - slot;
        d.select(other);
        d.type("P");
        d.select(slot);
        for (const key of [";", "ab", "é", "K"]) {
            d.type(key);
            assert.equal(warning(d, slot), "Unsupported key");
            assert.equal(warning(d, other), "");
            assert.equal(d.confirm.enabled, false);
        }
        const entry = d.find("AMKEntry");
        entry.focused = false;
        entry.handlers.onblur();
        u.tick();
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        assert.deepEqual(u.commands, []);
        d.select(slot);
        d.type(";");
        d.type("P");
        assert.equal(warning(d, slot), "Binding conflict:");
        assert.equal(warning(d, other), "Binding conflict:");
        d.select(slot);
        d.type("7");
        assert.equal(warning(d, slot), "");
        assert.equal(warning(d, other), "");
        assert.equal(d.confirm.enabled, true);
        d.click("AMKCancel");
        assert.deepEqual(u.commands, []);
    }
});

test("unsupported replacements never unbind a saved key or let another field save early", () => {
    for (const via of ["primary", "secondary"]) for (const slot of [3, 4]) {
        for (const bad of ["F1", "MouseButton1", "?"]) {
            const u = ui("l|i");
            const d = u[via].handlers.onactivate();
            d.press(7 - slot, "P");
            assert.equal(d.confirm.enabled, true);
            d.press(slot, bad);
            assert.equal(warning(d, slot), "Unsupported key");
            assert.equal(warning(d, 7 - slot), "");
            assert.equal(d.face(slot), slot === 3 ? "L" : "I");
            assert.equal(d.confirm.enabled, false);
            d.confirm.handlers.onactivate();
            d.native.handlers.onactivate();
            assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
            d.press(slot, "7");
            assert.equal(warning(d, slot), "");
            assert.equal(d.confirm.enabled, true);
            d.click("CancelBinding");
            assert.deepEqual([...u.commands, ...u.nativeSaves], []);
        }
    }
});

test("an invalid native recording with no glyph belongs to the requested extra slot", () => {
    const u = ui();
    const d = u.secondary.handlers.onactivate();
    d.select(3);
    d.find("SecondaryBinding").AddClass("InvalidBinding");
    d.blur();
    u.tick(0.2);
    assert.equal(warning(d, 3), "Unsupported key");
    assert.equal(warning(d, 4), "");
    d.press(4, "P");
    assert.equal(d.confirm.enabled, false);
    d.click("AMKClear3");
    assert.equal(warning(d, 3), "");
    assert.equal(d.confirm.enabled, true);
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "p" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("unsupported warnings clear independently, on Reset and on reopening a saved extra", () => {
    const u = ui("i|l");
    u.row.FindChildTraverse("AMKKey4").handlers.onactivate();
    u.tick();
    const d = u.rowEditor;
    d.type(";");
    d.select(3);
    d.type("=");
    d.click("AMKClear4");
    assert.equal(warning(d, 4), "");
    assert.equal(warning(d, 3), "Unsupported key");
    assert.equal(d.confirm.enabled, false);
    d.click("AMKReset");
    assert.equal(warning(d, 3), "");
    assert.equal(d.confirm.enabled, true);
    d.select(3);
    d.type(";");
    d.click("AMKCancel");
    u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    u.tick();
    assert.equal(warning(d, 3), "");
    assert.equal(warning(d, 4), "");
    assert.deepEqual([d.face(3), d.face(4)], ["I", "L"]);
    assert.deepEqual(u.commands, []);
});
