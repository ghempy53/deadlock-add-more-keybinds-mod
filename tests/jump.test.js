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
    IsValid() { return true; }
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
    SetAcceptsFocus() {}
    SetFocus() {}
    SetPanelEvent(name, fn) { this.handlers[name] = fn; }
    all() { return this.children.flatMap(p => [p, ...p.all()]); }
    FindChildTraverse(id) { return this.all().find(p => p.id === id); }
    FindChildrenWithClassTraverse(cls) { return this.all().filter(p => p.BHasClass(cls)); }
}

function ui(resetInContainer = true) {
    const root = new Panel("root");
    const settings = new Panel("PopupSettings", root);
    const body = new Panel("SettingsBody", settings);
    const mantle = new Panel("MantleBinder", body);
    const container = new Panel("KeybindContainer", mantle);
    new Panel("LabelFXContainer", container);
    new Panel("LabelFXContainer2", container);
    const reset = new Panel("", resetInContainer ? container : body);
    reset.AddClass("SettingsRowResetButton");
    new Panel("AddSecondaryBindingContainer", container);
    for (const slot of [3, 4]) {
        const group = new Panel("AMKSlot" + slot, body);
        new Panel("plus", new Panel("AMKKey" + slot, group));
    }
    const activations = [];
    const commands = [];
    const load = panel => vm.runInNewContext(script, { $: {
        GetContextPanel: () => panel,
        Msg: msg => assert.match(msg, /^\[Jump\] No Bind Hotkey dialog detected/),
        Schedule: (_, fn) => fn(),
        Localize: () => "Saut",
        CreatePanel: (type, parent, id) => new Panel(id || type, parent),
        RegisterKeyBind: (p, key, fn) => p.SetPanelEvent(key, fn),
        RegisterEventHandler: (event, p, fn) => p.SetPanelEvent(event, fn),
        DispatchEvent(event, target, source) {
            if (event === "SetInputFocus") target.focused = true;
            else if (event === "Activated") {
                assert.equal(source, "mouse");
                activations.push(target.id);
                target.handlers.onactivate?.();
            } else commands.push([event, target]);
        }
    } });
    load(settings);

    function open(name = "Jump / mantle") {
        const dialog = new Panel("PopupKeybind", root);
        const find = id => dialog.FindChildTraverse(id);
        new Panel("BindingCommandName", dialog).text = name;
        new Panel("KeyboardLetter", new Panel("PrimaryDisplayGlyph", dialog)).text = "SPACE";
        new Panel("KeyboardLetter", new Panel("SecondaryDisplayGlyph", dialog)).text = "J";
        for (const slot of [3, 4]) {
            const binding = new Panel("AMKBinding" + slot, dialog);
            const field = new Panel("AMKField" + slot, binding);
            new Panel("plus", new Panel("AMKDisplay" + slot, field));
            new Panel("AMKClear" + slot, binding);
        }
        const confirm = new Panel("ConfirmBinding", dialog);
        const nativeConfirm = () => dialog.DeleteAsync(0);
        confirm.SetPanelEvent("onactivate", nativeConfirm);
        new Panel("CancelBinding", dialog).SetPanelEvent("onactivate", () => dialog.DeleteAsync(0));
        load(dialog);
        assert.equal(confirm.handlers.onactivate, nativeConfirm);
        const click = id => {
            const p = find(id);
            assert.ok(p.enabled, id + " enabled");
            p.handlers.Activated?.();
            p.handlers.onactivate();
        };
        const capture = slot => {
            click("AMKField" + slot);
            return find("TextEntry");
        };
        const press = (slot, event) => capture(slot).handlers[event]();
        return { dialog, find, click, capture, press, confirm };
    }
    const key = slot => container.FindChildTraverse("AMKKey" + slot);
    return { root, body, container, reset, open, commands, activations, key };
}

test("assigned keys precede the plus buttons and Reset stays last", () => {
    const u = ui();
    const order = () => u.container.children.slice(2, -1).map(p => p.id);
    assert.deepEqual(order(), ["AddSecondaryBindingContainer", "AMKSlot3", "AMKSlot4"]);
    assert.equal(u.container.children.at(-1), u.reset);
    assert.ok(!u.key(4).GetParent().BHasClass("AMKBound"));
    const d = u.open();
    d.press(4, "mouse_5");
    d.click("ConfirmBinding");
    assert.deepEqual(order(), ["AMKSlot4", "AddSecondaryBindingContainer", "AMKSlot3"]);
    assert.ok(u.key(4).GetParent().BHasClass("AMKBound"));
    assert.ok(!u.key(3).GetParent().BHasClass("AMKBound"));
    const next = u.open();
    next.press(3, "key_w");
    next.click("ConfirmBinding");
    assert.deepEqual(order(), ["AMKSlot3", "AMKSlot4", "AddSecondaryBindingContainer"]);
    assert.ok(u.key(4).GetParent().BHasClass("AMKAfterExtra"));
    assert.equal(u.container.children.at(-1), u.reset);
});

test("clicking either plus opens the stock dialog once and focuses its field", () => {
    const u = ui();
    let dialog;
    u.container.FindChild("LabelFXContainer").SetPanelEvent("onactivate", () => { dialog = u.open(); });
    for (const slot of [3, 4]) {
        u.key(slot).handlers.onactivate();
        const input = dialog.find("TextEntry");
        assert.ok(input.focused);
        assert.equal(input.GetParent(), dialog.find("AMKField" + slot));
        input.handlers.key_l();
        dialog.click("CancelBinding");
    }
    assert.deepEqual(u.activations, ["LabelFXContainer", "LabelFXContainer"]);
    assert.deepEqual(u.commands, []);
    assert.equal(u.open().find("TextEntry"), undefined);
});

test("a parent handling the click opens one dialog and a filled cap can be edited", () => {
    const u = ui();
    let d;
    u.container.SetPanelEvent("onactivate", () => { d = u.open(); });
    u.key(4).handlers.onactivate();
    d.find("TextEntry").handlers.key_i();
    d.click("ConfirmBinding");
    assert.deepEqual(u.activations, ["LabelFXContainer", "KeybindContainer"]);
    assert.deepEqual(u.commands, [["CitadelConCommand", 'bind "i" "+in_mantle"']]);
    u.key(4).handlers.onactivate();
    assert.equal(d.find("TextEntry").GetParent(), d.find("AMKField4"));
    d.click("CancelBinding");
    assert.equal(u.commands.length, 1);
});

test("an unhandled click cannot redirect a later normal Jump edit", () => {
    const u = ui();
    u.key(3).handlers.onactivate();
    assert.equal(u.open().find("TextEntry"), undefined);
    assert.deepEqual(u.commands, []);
});

test("a Reset outside the key container stays in its original row", () => {
    const u = ui(false);
    assert.equal(u.reset.GetParent(), u.body);
    assert.equal(u.container.children.at(-1).id, "AMKSlot4");
    assert.deepEqual(u.commands, []);
});

test("two extra caps join the Jump row and only the Jump dialog gains controls", () => {
    const u = ui();
    assert.equal(u.key(3).GetParent().GetParent(), u.container);
    const other = u.open("Dash");
    assert.equal(other.dialog.BHasClass("AMKJump"), false);
    assert.equal(other.confirm.handlers.Activated, undefined);
    other.click("ConfirmBinding");
    assert.ok(u.open("Saut").dialog.BHasClass("AMKJump"));
    assert.deepEqual(u.commands, []);
});

test("Cancel discards edits and the next dialog starts clean", () => {
    const u = ui();
    const d = u.open();
    d.press(3, "key_l");
    d.click("CancelBinding");
    assert.ok(u.open().find("AMKDisplay3").BHasClass("Empty"));
    assert.deepEqual(u.commands, []);
});

test("Confirm commits both keys, updates the row and remembers the caps on reopen", () => {
    const u = ui();
    const d = u.open();
    d.press(3, "key_l");
    const input = d.capture(4);
    input.text = "I";
    input.handlers.ontextentrychange();
    assert.deepEqual(u.commands, []);
    d.click("ConfirmBinding");
    assert.deepEqual(u.commands, [
        ["CitadelConCommand", 'bind "l" "+in_mantle"'],
        ["CitadelConCommand", 'bind "i" "+in_mantle"']
    ]);
    assert.equal(u.key(3).FindChild("AMKFace").snippet, "AMK_l");
    const next = u.open();
    assert.equal(next.find("AMKDisplay4").FindChild("AMKFace").snippet, "AMK_i");
    next.click("AMKClear3");
    assert.equal(u.commands.length, 2);
    next.click("ConfirmBinding");
    assert.equal(u.commands.length, 3);
    assert.deepEqual(u.commands[2], ["CitadelConCommand", 'unbind "l"']);
    assert.ok(u.key(3).BHasClass("Empty"));
});

test("detects duplicates, both native slots, and other visible bindings", () => {
    const u = ui();
    const other = new Panel("CrouchToggleBinder", u.body);
    other.AddClass("BindingRow");
    new Panel("KeyboardLetter", new Panel("keyboardMainGlyph", other)).text = "L";
    const d = u.open();
    for (const key of ["space", "j", "l"]) {
        d.press(3, "key_" + key);
        assert.ok(d.find("AMKBinding3").BHasClass("AlreadyBound"));
        assert.equal(d.confirm.enabled, false);
    }
    d.press(3, "key_i");
    d.press(4, "key_i");
    assert.equal(d.confirm.enabled, false);
    d.press(4, "mouse_4");
    assert.equal(d.confirm.enabled, true);
    other.AddClass("hasSecondaryBinding");
    new Panel("MouseButtonImage", new Panel("keyboardSecondaryGlyph", other)).AddClass("MouseButton4");
    d.click("ConfirmBinding");
    assert.deepEqual(u.commands, []);
});

test("swapping slots sends no commands", () => {
    const u = ui();
    u.root.SetAttributeString("amk_jump_keys", "i|l");
    const d = u.open();
    d.press(3, "key_l");
    d.press(4, "key_i");
    d.click("ConfirmBinding");
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    assert.deepEqual(u.commands, []);
});

test("pasted text and cached values cannot introduce commands", () => {
    const u = ui();
    u.root.SetAttributeString("amk_jump_keys", 'l";quit|i;quit');
    const d = u.open();
    const input = d.capture(3);
    input.text = 'a";quit';
    input.handlers.ontextentrychange();
    d.click("ConfirmBinding");
    assert.deepEqual(u.commands, []);
});

test("an unchanged dialog leaves native validation and saved keys alone", () => {
    const u = ui();
    u.root.SetAttributeString("amk_jump_keys", "l|i");
    const d = u.open();
    d.confirm.enabled = false;
    d.press(3, "key_j");
    d.press(3, "key_l");
    assert.equal(d.confirm.enabled, false);
    d.confirm.enabled = true;
    d.click("ConfirmBinding");
    assert.deepEqual(u.commands, []);
});

test("losing focus releases capture and a reused dialog cannot bind Jump on Dash", () => {
    const u = ui();
    const d = u.open();
    const input = d.capture(3);
    input.handlers.onblur();
    input.handlers.key_l();
    assert.ok(d.find("AMKDisplay3").BHasClass("Empty"));
    d.press(3, "key_i");
    d.find("BindingCommandName").text = "Dash";
    d.click("ConfirmBinding");
    assert.deepEqual(u.commands, []);
});
