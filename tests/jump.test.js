// Exercise the shipped script against a minimal Panorama panel and event model.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.join(__dirname, "../src", name), "utf8");
const script = read("extra_jump.js");

class Panel {
    constructor(id, parent = null) {
        this.id = id;
        this.parent = parent;
        this.children = [];
        this.classes = new Set();
        this.handlers = {};
        this.attributes = {};
        this.text = "";
        this.enabled = this.visible = true;
        if (parent) parent.children.push(this);
    }
    IsValid() { return !this.closed; }
    GetParent() { return this.parent; }
    GetAttributeString(name, fallback) { return this.attributes[name] ?? fallback; }
    SetAttributeString(name, value) { this.attributes[name] = value; }
    AddClass(cls) { this.classes.add(cls); }
    RemoveClass(cls) { this.classes.delete(cls); }
    SetHasClass(cls, on) { if (on) this.AddClass(cls); else this.RemoveClass(cls); }
    BHasClass(cls) { return this.classes.has(cls); }
    GetChild(i) { return this.children[i]; }
    FindChild(id) { return this.children.find(p => p.id === id); }
    DeleteAsync() { this.parent.children = this.parent.children.filter(p => p !== this); }
    SetParent(parent) { this.DeleteAsync(); this.parent = parent; parent.children.push(this); }
    MoveChildBefore(child, before, offset = 0) {
        assert.equal(child.parent, this);
        assert.equal(before.parent, this);
        child.DeleteAsync();
        this.children.splice(this.children.indexOf(before) + offset, 0, child);
    }
    MoveChildAfter(child, after) { this.MoveChildBefore(child, after, 1); }
    SetPanelEvent(name, fn) { this.handlers[name] = fn; }
    all() { return this.children.flatMap(p => [p, ...p.all()]); }
    FindChildTraverse(id) { return this.all().find(p => p.id === id); }
    FindChildrenWithClassTraverse(cls) { return this.all().filter(p => p.BHasClass(cls)); }
}

function glyph(parent, id, value) {
    const g = new Panel(id, parent);
    const main = new Panel("MainGlyph", g);
    // Deadlock replaces the snippet in MainGlyph as the draft changes.
    function set(key) {
        main.children = [];
        if (key.startsWith("Mouse")) new Panel("MouseButtonImage", main).AddClass(key);
        else if (key) new Panel("KeyboardLetter", main).text = key;
    }
    set(value);
    return set;
}

function ui(keys = "", second = "J") {
    const root = new Panel("root");
    root.SetAttributeString("amk_jump_keys", keys);
    const settings = new Panel("PopupSettings", root);
    const body = new Panel("SettingsBody", settings);
    const row = new Panel("MantleBinder", body);
    const container = new Panel("KeybindContainer", row);
    row.AddClass("BindingRow");
    row.AddClass("hasPrimaryBinding");
    row.SetHasClass("hasSecondaryBinding", !!second);
    const first = new Panel("LabelFXContainer", container);
    const last = new Panel("LabelFXContainer2", container);
    glyph(new Panel("BindingLabelContainer", first), "keyboardMainGlyph", "SPACE");
    glyph(new Panel("BindingLabelContainer2", last), "keyboardSecondaryGlyph", second);
    const extra = new Panel("AMKAdd", body);
    const add = new Panel("AddSecondaryBindingContainer", container);
    const plus = new Panel("PlusSign", add);
    const reset = new Panel("Reset", container);
    for (const slot of [3, 4]) {
        new Panel("AMKKey" + slot, new Panel("AMKSlot" + slot, body));
    }
    const commands = [], nativeSaves = [], messages = [], requests = [];
    let now = 0;
    const queue = [];
    function tick(time = 0) {
        const end = now + time;
        while (queue.length && queue[0].when <= end) {
            const {when, fn} = queue.shift();
            now = when;
            fn();
        }
        now = end;
    }
    function load(panel) {
        vm.runInNewContext(script, { $: {
            GetContextPanel: () => panel,
            Msg: msg => messages.push(msg),
            Schedule(delay, fn) {
                queue.push({when: now + delay, fn});
                queue.sort((a, b) => a.when - b.when);
            },
            Localize: () => "Saut",
            CreatePanel: (type, parent, id) => new Panel(id || type, parent),
            DispatchEvent(event, target, index) {
                if (event === "CitadelConCommand") commands.push(target);
                else if (event === "UIPopupButtonClicked") panel.close();
                else if (event === "CitadelCaptureBinding") {
                    assert.equal(target.id, ["PrimaryBinding", "SecondaryBinding"][index]);
                    requests.push([event, index]);
                    if (!panel.ignoreRequest) panel.record(index);
                } else if (event === "Activated") {
                    assert.equal(index, "mouse");
                    requests.push([event, target.id]);
                    if (!panel.ignoreActivation) target.handlers.onactivate();
                } else assert.fail("Unexpected event " + event);
            }
        } });
        tick();
    }
    function open(name = "Jump / mantle", delayed = false, listenSecond = false) {
        const dialog = new Panel("PopupKeybind", root);
        const find = id => dialog.FindChildTraverse(id);
        dialog.close = () => { dialog.closed = true; dialog.DeleteAsync(); };
        new Panel("BindingCommandName", dialog).text = name;
        const primary = new Panel("PrimaryBindingContainer", dialog);
        const field = new Panel("PrimaryBinding", primary);
        const setPrimary = glyph(field, "PrimaryDisplayGlyph", delayed ? "" : "SPACE");
        new Panel("AMKPrimary", field);
        const secondary = new Panel("SecondaryBindingContainer", dialog);
        secondary.SetHasClass("Hide", !second);
        const secondField = new Panel("SecondaryBinding", secondary);
        const setSecondary = glyph(secondField, "SecondaryDisplayGlyph", second);
        new Panel("AMKSecondary", secondField);
        if (listenSecond) secondary.AddClass("Active");
        const fields = [field, secondField];
        const groups = [primary, secondary];
        for (const id of ["ResetBinding", "AddSecondaryBindingPanel", "AMKConfirm"]) new Panel(id, dialog);
        for (const slot of [3, 4]) {
            const binding = new Panel("AMKBinding" + slot, dialog);
            const f = new Panel("AMKField" + slot, binding);
            new Panel("AMKPlus" + slot, new Panel("AMKDisplay" + slot, f));
            new Panel("AMKClear" + slot, binding);
        }
        const native = new Panel("ConfirmBinding", dialog);
        native.SetPanelEvent("onactivate", () => { nativeSaves.push(name); dialog.close(); });
        new Panel("CancelBinding", dialog).SetPanelEvent("onactivate", dialog.close);
        dialog.record = index => {
            assert.equal(native.visible, false, "disarm native Confirm before recording");
            assert.ok(!groups.some(g => g.BHasClass("Active")), "do not restart a live recorder");
            groups[index].AddClass("Active");
            fields[index].AddClass("ShowCursor");
        };
        fields.forEach((f, i) => f.SetPanelEvent("onactivate", () => dialog.record(i)));
        load(dialog);
        const click = id => {
            const p = find(id);
            assert.ok(p.enabled && p.visible, id + " must be available");
            p.handlers.onactivate();
        };
        function select(slot) {
            click("AMKField" + slot);
            tick();
        }
        function blur() {
            const index = groups.findIndex(g => g.BHasClass("Active"));
            assert.notEqual(index, -1, "expected native capture");
            groups[index].RemoveClass("Active");
            fields[index].RemoveClass("ShowCursor");
            return index;
        }
        function type(key) {
            const index = blur();
            [setPrimary, setSecondary][index](key);
            native.enabled = true; // game re-evaluates its own validation
            tick(0.08);
        }
        const press = (slot, key) => { select(slot); type(key); };
        const face = slot => {
            const text = find("AMKDisplay" + slot).FindChild("AMKText");
            return text?.visible ? text.FindChild("KeyboardLetter").text : undefined;
        };
        return {dialog, find, click, select, type, press, blur, face, setPrimary, setSecondary, native, confirm:find("AMKConfirm")};
    }
    add.SetPanelEvent("onactivate", open);
    first.SetPanelEvent("onactivate", open);
    last.SetPanelEvent("onactivate", () => open("Jump / mantle", false, true));
    load(settings);
    function clickPlus() {
        if (!row.BHasClass("hasSecondaryBinding")) return add.handlers.onactivate();
        assert.ok(extra.BHasClass("AMKAvailable"));
        extra.handlers.onmousedown();
        return extra.parent.handlers.onactivate();
    }
    return {root, row, container, add, plus, first, last, extra, reset, body, open, clickPlus, commands, messages, requests, nativeSaves, tick};
}

test("extra + belongs to the visible second key and keeps its native click handler", () => {
    const u = ui();
    assert.doesNotMatch(read("jump-row.xml"), /TextEntry|<Button|text="\+"/);
    assert.doesNotMatch(script, /AMKInline|oninputsubmit|AddSecondaryBindingContainer/);
    assert.equal(u.add.handlers.onactivate, u.open);
    assert.deepEqual(u.add.children.map(c => c.id), ["PlusSign"]);
    assert.deepEqual(u.last.children.map(c => c.id), ["BindingLabelContainer2", "AMKSlot3", "AMKSlot4", "AMKAdd"]);
    assert.equal(u.container.children.at(-1), u.reset);
    assert.equal(u.extra.handlers.onactivate, undefined);
    assert.match(read("extra_jump.css"), /SettingsRow:hover #MantleBinder.hasPrimaryBinding.hasSecondaryBinding:enabled #AMKAdd.AMKAvailable/);
    assert.doesNotMatch(read("editor.xml"), /TextEntry|AMKArmed/);
});

test("opening either original key keeps both native fields and their Confirm", () => {
    const u = ui();
    const d = u.open();
    assert.ok(d.dialog.BHasClass("AMKJump"));
    assert.ok(!d.dialog.BHasClass("AMKRecording"));
    assert.equal(d.find("AMKPlus3").visible, true);
    assert.equal(d.find("AMKPlus4").visible, false);
    d.click("ConfirmBinding");
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    assert.deepEqual(u.commands, []);
});

test("native + with only one original key leaves selection to the game", () => {
    const u = ui("", "");
    const d = u.clickPlus();
    assert.ok(!d.dialog.BHasClass("AMKRecording"));
    assert.equal(d.find("AMKPlus3").visible, false);
    assert.equal(d.find("AMKPlus4").visible, false);
    d.click("ConfirmBinding");
    assert.equal(u.nativeSaves.length, 1);
});

test("original key → third slot → L → Cancel preserves Space and J", () => {
    const u = ui();
    const d = u.open();
    d.press(3, "L");
    assert.equal(d.face(3), "L");
    assert.equal(d.find("AMKPrimary").FindChildTraverse("KeyboardLetter").text, "SPACE");
    assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "J");
    assert.equal(d.find("AMKPlus4").visible, true);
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
        assert.ok(d.dialog.closed);
        assert.ok(u.row.FindChildTraverse("AMKSlot" + slot).BHasClass("AMKBound"));
        assert.equal(u.extra.BHasClass("AMKAvailable"), slot === 3);
    }
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"', 'bind "i" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
    const d = u.open();
    assert.equal(d.find("AMKPlus3").visible || d.find("AMKPlus4").visible, false);
    d.click("AMKClear3");
    d.click("AMKConfirm");
    assert.equal(u.commands.at(-1), 'unbind "l"');
    assert.ok(u.extra.BHasClass("AMKAvailable"));
    assert.ok(u.clickPlus().find("AMKField3").BHasClass("ShowCursor"));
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

test("cancelled and expired requests cannot arm a later popup", () => {
    const u = ui();
    u.extra.handlers.onmousedown();
    u.tick(1.2);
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
    glyph(other, "keyboardMainGlyph", "L");
    const d = u.open();
    for (const key of ["J", "SPACE", "L"]) {
        d.press(3, key);
        assert.ok(d.find("AMKBinding3").BHasClass("AlreadyBound"));
        assert.equal(d.confirm.enabled, false);
    }
    d.press(3, "I");
    d.press(4, "I");
    assert.equal(d.confirm.enabled, false);
    d.press(4, "MouseButton4");
    assert.equal(d.confirm.enabled, true);
    other.AddClass("hasSecondaryBinding");
    glyph(other, "keyboardSecondaryGlyph", "MouseButton4");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, []);
});

test("native conflicts and invalid inputs never become extra keys", () => {
    for (const [id, cls] of [["PrimaryBindingContainer", "AlreadyBound"], ["PrimaryBinding", "InvalidBinding"]]) {
        const u = ui();
        const d = u.open();
        d.select(3);
        d.find(id).AddClass(cls);
        d.type("L");
        assert.equal(d.face(3), undefined);
        assert.equal(d.confirm.enabled, false);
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

test("a plus click can reuse the secondary recorder Deadlock has already started", () => {
    const u = ui();
    u.extra.handlers.onmousedown();
    const d = u.open("Jump / mantle", false, true);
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
    const d = u.clickPlus();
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

test("losing focus after clearing L cannot copy it over I in slot 4", () => {
    const u = ui("|i");
    const d = u.open();
    d.press(3, "L");
    d.click("AMKClear3");
    d.select(4);
    d.blur();
    u.tick(0.3);
    assert.equal(d.face(4), "I");
    assert.equal(d.confirm.enabled, false);
    assert.equal(d.find("AMKField4").BHasClass("ShowCursor"), false);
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
    assert.match(u.messages.at(-1), /could not start native capture/);
    assert.deepEqual(u.commands, []);
    d.click("CancelBinding");
});

test("assigned extra caps request their own slot and follow the last visible native key", () => {
    const u = ui("l|");
    const cap = u.last.FindChild("AMKSlot3");
    assert.equal(cap.FindChildTraverse("KeyboardLetter").text, "L");
    cap.handlers.onmousedown();
    const d = cap.parent.handlers.onactivate();
    assert.equal(d.find("AMKField3").BHasClass("ShowCursor"), true);
    assert.equal(d.find("AMKField4").BHasClass("ShowCursor"), false);
    d.click("CancelBinding");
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
    u.extra.handlers.onmousedown();
    const d = u.open("Jump / mantle", true);
    u.tick(1.2);
    d.setPrimary("SPACE");
    u.tick(0.2);
    assert.equal(d.dialog.BHasClass("AMKRecording"), false);
    assert.ok(u.messages.some(m => m.includes("native keys did not load")));
    assert.deepEqual(u.commands, []);
});
