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
    BLoadLayoutSnippet(name) { this.snippet = name; return true; }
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
    glyph(container, "keyboardMainGlyph", "SPACE");
    glyph(container, "keyboardSecondaryGlyph", second);
    const add = new Panel("AddSecondaryBindingContainer", container);
    const plus = new Panel("PlusSign", add);
    const reset = new Panel("Reset", container);
    for (const slot of [3, 4]) {
        new Panel("AMKKey" + slot, new Panel("AMKSlot" + slot, body));
    }
    const commands = [], nativeSaves = [], messages = [];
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
            RegisterEventHandler: (event, target, fn) => target.SetPanelEvent(event, fn),
            DispatchEvent(event, target, index) {
                if (event === "CitadelConCommand") commands.push(target);
                else if (event === "UIPopupButtonClicked") panel.close();
                else if (event === "CitadelCaptureBinding") {
                    assert.equal(target, panel);
                    assert.equal(index, 0);
                    panel.record();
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
        dialog.record = () => {
            assert.equal(native.visible, false, "disarm native Confirm before recording");
            primary.AddClass("Active");
            field.AddClass("ShowCursor");
        };
        load(dialog);
        const click = id => {
            const p = find(id);
            assert.ok(p.enabled && p.visible, id + " must be available");
            p.handlers.onactivate();
        };
        function select(slot) {
            const p = find("AMKField" + slot);
            p.handlers.onmousedown();
            // Model the matching IfHasClassEvent in editor.xml.
            if (p.BHasClass("AMKArmed")) dialog.record();
            tick();
        }
        function type(key) {
            assert.ok(primary.BHasClass("Active"));
            primary.RemoveClass("Active");
            field.RemoveClass("ShowCursor");
            setPrimary(key);
            native.enabled = true; // game re-evaluates its own validation
            tick(0.08);
        }
        const press = (slot, key) => { select(slot); type(key); };
        const face = slot => find("AMKDisplay" + slot).FindChild("AMKFace")?.snippet;
        return {dialog, find, click, select, type, press, face, setPrimary, setSecondary, native, confirm:find("AMKConfirm")};
    }
    add.SetPanelEvent("onactivate", open);
    load(settings);
    function clickPlus() {
        add.handlers.MouseDown();
        return add.handlers.onactivate();
    }
    return {root, row, container, add, plus, reset, body, open, clickPlus, commands, messages, nativeSaves, tick};
}

test("only the original + opens the popup, with no inline or synthetic clicks", () => {
    const u = ui();
    assert.doesNotMatch(read("jump-row.xml"), /TextEntry|<Button|text="\+"/);
    assert.doesNotMatch(script, /DispatchEvent\("Activated"|AMKInline|oninputsubmit/);
    assert.equal(u.add.handlers.onactivate, u.open);
    assert.deepEqual(u.add.children.map(c => c.id), ["AMKSlot3", "AMKSlot4", "PlusSign"]);
    assert.equal(u.container.children.at(-1), u.reset);
    assert.equal(u.plus.hittest, false);
    assert.match(read("extra_jump.css"), /\.hasPrimaryBinding\.hasSecondaryBinding\.AMKExtrasFull .*#PlusSign,/);
    assert.match(read("editor.xml"), /IfHasClassEvent\(AMKArmed, CitadelCaptureBinding\(0\)\)/);
    assert.doesNotMatch(read("editor.xml"), /TextEntry/);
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
    assert.equal(d.face(3), "AMK_l");
    assert.equal(d.find("AMKPrimary").FindChild("AMKFace").snippet, "AMK_space");
    assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "J");
    assert.equal(d.find("AMKPlus4").visible, true);
    d.native.handlers.onactivate();
    assert.equal(d.dialog.closed, undefined);
    d.click("CancelBinding");
    assert.deepEqual(u.commands, []);
    assert.deepEqual(u.nativeSaves, []);
    assert.equal(u.open().face(3), undefined);
});

test("the native plus selects each free slot, disappears at four and returns after clearing", () => {
    const u = ui();
    assert.equal(u.row.BHasClass("AMKHasExtra"), false);
    for (const [slot, key] of [[3, "L"], [4, "I"]]) {
        const d = u.clickPlus();
        assert.ok(d.find("AMKField" + slot).BHasClass("ShowCursor"));
        d.type(key);
        assert.equal(d.face(slot), "AMK_" + key.toLowerCase());
        assert.equal(u.commands.length, slot - 3);
        d.click("AMKConfirm");
        assert.ok(d.dialog.closed);
        assert.ok(u.row.BHasClass("AMKHasExtra"));
        assert.equal(u.row.BHasClass("AMKExtrasFull"), slot === 4);
    }
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"', 'bind "i" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
    const d = u.open();
    assert.equal(d.find("AMKPlus3").visible || d.find("AMKPlus4").visible, false);
    d.click("AMKClear3");
    d.click("AMKConfirm");
    assert.equal(u.commands.at(-1), 'unbind "l"');
    assert.equal(u.row.BHasClass("AMKExtrasFull"), false);
    assert.ok(u.clickPlus().find("AMKField3").BHasClass("ShowCursor"));
});

test("capture can switch to the fourth slot before the previous sample runs", () => {
    const u = ui();
    const d = u.open();
    d.select(3);
    d.press(4, "I");
    assert.equal(d.face(3), undefined);
    assert.equal(d.face(4), "AMK_i");
    d.press(3, "L");
    assert.equal(d.face(4), "AMK_i");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"', 'bind "i" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("cancelled and expired requests cannot arm a later popup", () => {
    const u = ui();
    u.add.handlers.MouseDown();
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
    assert.equal(d.face(3), "AMK_l");
    assert.equal(d.find("AMKPrimary").FindChild("AMKFace").snippet, "AMK_space");
});

test("the same key can be captured after clearing its draft", () => {
    const d = ui().open();
    d.press(3, "L");
    d.click("AMKClear3");
    d.press(3, "L");
    assert.ok(d.confirm.enabled);
    assert.equal(d.face(3), "AMK_l");
});

test("do not discard a pending edit to a native key", () => {
    const u = ui();
    const d = u.open();
    d.setPrimary("Q");
    d.select(3);
    assert.ok(!d.dialog.BHasClass("AMKRecording"));
    assert.ok(!d.find("AMKField3").BHasClass("AMKArmed"));
    d.click("ConfirmBinding");
    assert.equal(u.nativeSaves.length, 1);
    assert.deepEqual(u.commands, []);
});

test("other actions and renamed dialogs never submit Jump keys", () => {
    const u = ui();
    const other = u.open("Dash");
    assert.equal(other.dialog.BHasClass("AMKJump"), false);
    assert.equal(other.find("AMKField3").handlers.onmousedown, undefined);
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
    d.find("PrimaryDisplayGlyph").AddClass("HasModifierKey");
    d.press(3, "L");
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
    u.add.handlers.MouseDown();
    const d = u.open("Jump / mantle", false, true);
    assert.ok(!d.find("PrimaryBindingContainer").BHasClass("Active"));
    d.find("SecondaryBindingContainer").RemoveClass("Active");
    d.setSecondary("L");
    u.tick(0.1);
    assert.equal(d.face(3), "AMK_l");
    assert.equal(d.find("AMKSecondary").FindChild("AMKFace").snippet, "AMK_j");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("if the field activation is missed, retry inside the dialog only", () => {
    const u = ui();
    const d = u.open();
    d.find("AMKField3").handlers.onmousedown();
    u.tick(0.3);
    d.type("L");
    assert.equal(d.face(3), "AMK_l");
    d.click("CancelBinding");
    assert.deepEqual(u.commands, []);
});
