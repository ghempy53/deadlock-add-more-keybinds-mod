// Exercise the shipped script against a minimal Panorama panel and event model.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.join(__dirname, "../src", name), "utf8");
const xml = read("editor.xml") + read("jump-row.xml");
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
    SetFocus() {}
    SetPanelEvent(name, fn) { this.handlers[name] = fn; }
    all() { return this.children.flatMap(p => [p, ...p.all()]); }
    FindChildTraverse(id) { return this.all().find(p => p.id === id); }
    FindChildrenWithClassTraverse(cls) { return this.all().filter(p => p.BHasClass(cls)); }
}

function ui(session = new Panel("root"), blocked = false) {
    const ctx = new Panel("PopupSettings", session);
    const dispatch = [];
    for (const [, id] of xml.matchAll(/id="(AMK\w+)"/g)) {
        assert.ok(!ctx.FindChildTraverse(id), "unique ID " + id);
        new Panel(id, ctx);
    }
    const panel = name => ctx.FindChildTraverse("AMK" + name);
    const click = name => {
        const p = panel(name);
        assert.ok(p && p.visible && p.enabled, "active " + name);
        p.handlers.onactivate();
    };
    const type = text => {
        panel("Input").text = text;
        panel("Input").handlers.ontextentrychange();
    };
    const $ = {
        GetContextPanel: () => ctx,
        Msg: msg => assert.match(msg, /Settings ready|Requested/),
        Schedule: (_, fn) => fn(),
        DispatchEvent: (...args) => {
            if (blocked && args[0] === "CitadelConCommand") throw new Error("Unavailable");
            dispatch.push(args);
        },
        CreatePanel: (_, parent, id) => new Panel(id, parent)
    };
    vm.runInNewContext(script, { $ });
    return { panel, click, type, dispatch, ctx, session };
}

test("existing L and I can be labelled without writing or replaying binds", () => {
    const u = ui();
    u.click("Slot3"); u.type("l"); u.click("Existing");
    u.click("Slot4"); u.click("Key_i"); u.click("Existing");
    assert.deepEqual(u.dispatch, []);
    const reopened = ui(u.session);
    assert.equal(reopened.panel("Value3").text, "L");
    assert.equal(reopened.panel("Value4").text, "I");
    assert.deepEqual(reopened.dispatch, []);
    reopened.click("Slot4"); reopened.click("Forget");
    assert.equal(reopened.panel("Value4").text, "+");
    assert.deepEqual(reopened.dispatch, []);
    assert.equal(ui().panel("Value3").text, "+");
});

test("assign and clear send only confirmed, exact commands", () => {
    const u = ui();
    u.click("Slot3"); u.click("Key_l"); u.click("Apply");
    assert.deepEqual(u.dispatch, []);
    u.click("Apply");
    u.click("Slot4"); u.type("I"); u.click("Apply"); u.click("Apply");
    u.click("Slot3"); u.click("Clear"); u.click("Cancel");
    assert.equal(u.dispatch.length, 2);
    u.click("Slot3"); u.click("Clear"); u.click("Clear");
    assert.deepEqual(u.dispatch, [
        ["CitadelConCommand", 'bind "l" "+in_mantle"'],
        ["CitadelConCommand", 'bind "i" "+in_mantle"'],
        ["CitadelConCommand", 'unbind "l"']
    ]);
    assert.equal(u.panel("Value3").text, "+");
    assert.equal(u.panel("Value4").text, "I");
});

test("changing keys cancels confirmation and duplicate slots are blocked", () => {
    const u = ui();
    u.click("Slot3"); u.type("l"); u.click("Apply");
    u.type("i"); u.click("Apply"); u.click("Backdrop");
    assert.deepEqual(u.dispatch, []);
    u.click("Slot4"); u.type("l"); u.click("Existing");
    u.click("Slot3"); u.type("L");
    assert.equal(u.panel("Apply").enabled, false);
    assert.equal(u.panel("Existing").enabled, false);
    assert.match(u.panel("Message").text, /other extra/);
});

test("visible primary and secondary bindings are checked again on confirmation", () => {
    const u = ui();
    const native = new Panel("CrouchToggleBinder", u.ctx);
    native.AddClass("BindingRow");
    native.AddClass("hasSecondaryBinding");
    new Panel("title", native).text = "Toggle Crouch";
    const first = new Panel("keyboardMainGlyph", native);
    new Panel("KeyboardLetter", new Panel("MainGlyph", first)).text = "L";
    u.click("Slot4"); u.type("l");
    assert.match(u.panel("Message").text, /Toggle Crouch/);
    assert.equal(u.panel("Apply").enabled, false);
    u.click("Key_mouse4"); u.click("Apply");
    const second = new Panel("keyboardSecondaryGlyph", native);
    new Panel("MouseButtonImage", new Panel("MainGlyph", second)).AddClass("MouseButton4");
    u.click("Apply");
    assert.equal(u.panel("Apply").enabled, false);
    assert.deepEqual(u.dispatch, []);
    u.click("Cancel");
    first.AddClass("HasModifierKey");
    u.click("Slot4"); u.type("l");
    assert.equal(u.panel("Apply").enabled, true);
});

test("keyboard input and cached labels cannot introduce commands", () => {
    const session = new Panel("root");
    session.SetAttributeString("amk_jump_labels_v1", 'l";quit|i;quit');
    const u = ui(session);
    assert.equal(u.panel("Value3").text, "+");
    assert.equal(u.panel("Value4").text, "+");
    u.click("Slot4"); u.type('a";quit;');
    assert.equal(u.panel("Apply").enabled, false);
    u.type('a";quit;i'); u.click("Apply"); u.click("Apply");
    assert.deepEqual(u.dispatch, [["CitadelConCommand", 'bind "i" "+in_mantle"']]);
});

test("when dispatch throws, keep the slot unchanged and allow manual copy", () => {
    const u = ui(undefined, true);
    u.click("Slot3"); u.click("Key_mwheeldown"); u.click("Apply"); u.click("Apply");
    assert.equal(u.panel("Value3").text, "+");
    assert.match(u.panel("Message").text, /F7/);
    u.click("Copy");
    assert.equal(u.dispatch[0][0], "CopyStringToClipboard");
    assert.equal(u.dispatch[0][1], 'bind "mwheeldown" "+in_mantle"');
});
