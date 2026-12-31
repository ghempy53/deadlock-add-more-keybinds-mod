// Exercise the shipped script against a minimal Panorama panel and event model.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function read(name) {
    const source = fs.readFileSync(path.join(__dirname, "../src", name), "utf8");
    if (!name.endsWith(".js") || !/\/\/ @(shared|guarded)/.test(source)) return source;
    return execFileSync("python3", ["-B", "-c",
        "import build,sys;sys.stdout.write(build.module_source(sys.argv[1]))", name
    ], {cwd: path.join(__dirname, "../tools"), encoding: "utf8"});
}
const script = read("extra_jump.js");

function bindingRows() {
    // Read the same hash-checked XML as the VPK builder. Only the panel
    // states are simulated. The inventory comes from the shipped layout.
    return JSON.parse(execFileSync("python3", ["-B", "-c", [
        "import build, json, xml.etree.ElementTree as ET",
        "root = ET.fromstring(build.reference('popup_settings'))",
        "print(json.dumps([[section.get('id'), p.tag, p.get('id', ''), p.get('bind')]",
        "    for section in root.iter('PopupSettingsSettingsSubsection')",
        "    for p in section.iter() if p.get('bind')]))"
    ].join("\n")], {cwd: path.join(__dirname, "../tools"), encoding: "utf8"}));
}

class Panel {
    constructor(id, parent = null) {
        this.id = id;
        this.parent = parent;
        this.children = [];
        this.classes = new Set();
        this.handlers = {};
        this.attributes = {};
        this.style = {};
        this.text = "";
        this.enabled = this.visible = true;
        if (parent) parent.children.push(this);
    }
    SetFocus() {
        if (this.id === "AMKEntry") {
            for (let p = this.parent; p; p = p.parent) p.releaseListener?.();
        }
        this.focused = true;
        return true;
    }
    SetAcceptsFocus(value) { this.acceptsFocus = value; }
    BHasKeyFocus() { return !!this.focused; }
    IsValid() { return !this.closed; }
    GetParent() { return this.parent; }
    GetAttributeString(name, fallback) { return this.attributes[name] ?? fallback; }
    SetAttributeString(name, value) { this.attributes[name] = value; }
    AddClass(cls) { this.classes.add(cls); }
    RemoveClass(cls) { this.classes.delete(cls); }
    SetHasClass(cls, on) { if (on) this.AddClass(cls); else this.RemoveClass(cls); }
    BHasClass(cls) { return this.classes.has(cls); }
    Children() { return this.children.slice(); }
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
    ClearPropertyFromCode(name) {
        delete this.style[name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())];
    }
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
        if (key.startsWith("Mouse")) {
            const mouse = new Panel("MouseButton", main);
            new Panel("MouseButtonBG", mouse).AddClass("MouseGlyphBackground");
            const image = new Panel("MouseButtonImage", mouse);
            image.AddClass(key);
            image.AddClass("MouseButtonGlyph");
        } else if (key) {
            const text = new Panel("KeyboardKey", main);
            text.AddClass("KeyboardKeyGlyphContainer");
            new Panel("KeyboardLetter", text).text = key;
        }
    }
    set(value);
    return set;
}

function ui(keys = "", second = "J", globals = {}, source = script) {
    const root = new Panel("root");
    root.SetAttributeString("amk_jump_keys", keys);
    const settings = new Panel("PopupSettings", root);
    const body = new Panel("SettingsBody", settings);
    function mantleBinder(id, parent) {
        const row = new Panel(id, parent);
        row.AddClass("BindingRow");
        row.AddClass("hasPrimaryBinding");
        row.SetHasClass("hasSecondaryBinding", !!second);
        const container = new Panel("KeybindContainer", row);
        const first = new Panel("LabelFXContainer", container);
        const last = new Panel("LabelFXContainer2", container);
        const primary = new Panel("BindingLabelContainer", first);
        const secondary = new Panel("BindingLabelContainer2", last);
        glyph(primary, "keyboardMainGlyph", "SPACE");
        glyph(secondary, "keyboardSecondaryGlyph", second);
        primary.SetPanelEvent("onactivate", () => open("Jump / mantle", false, "Primary"));
        secondary.SetPanelEvent("onactivate", () => open("Jump / mantle", false, "Secondary"));
        // Model delivery to the stock LabelFXContainer enclosing each glyph.
        // Windows must verify that the client actually accepts this event.
        first.SetPanelEvent("onactivate", () => open("Jump / mantle", false, "Primary", true));
        last.SetPanelEvent("onactivate", () => open("Jump / mantle", false, "Secondary", true));
        const add = new Panel("AddSecondaryBindingContainer", container);
        const plus = new Panel("PlusSign", add);
        add.SetPanelEvent("onactivate", open);
        return {row, container, first, last, primary, secondary, add, plus};
    }
    const section = new Panel("SettingsSection", body);
    section.AddClass("SettingsSectionContainer");
    // popup_settings.xml creates a wrapper with a class-only Reset button
    // next to the content. The native key binder has its own sub-tree.
    const wrapper = new Panel("", section);
    wrapper.AddClass("SettingsRow");
    wrapper.AddClass("SettingsRowKeyBinder");
    wrapper.SetHasClass("SettingsRowModified", !!second);
    const content = new Panel("SettingsRowContent", wrapper);
    const reset = new Panel("", wrapper);
    reset.AddClass("SettingsRowResetButton");
    const stock = mantleBinder("MantleBinder", content);
    const {row, add} = stock;
    const extra = new Panel("AMKAdd", content);
    extra.hittestchildren = false;
    const face = new Panel("AMKAddFace", extra);
    face.hittest = false;
    const label = new Panel("", face);
    label.AddClass("ExpandSecondary");
    label.text = "+";
    label.hittest = false;
    function addField(dialog, slot) {
        const binding = new Panel("AMKBinding" + slot, dialog);
        const f = new Panel("AMKField" + slot, binding);
        const value = new Panel("", f);
        value.AddClass("AMKInputValue");
        new Panel("AMKDisplay" + slot, value);
        new Panel("", value).AddClass("KeybinderCursor");
        new Panel("AMKClear" + slot, binding);
        const warning = new Panel("", binding);
        warning.AddClass("AMKConflict");
        warning.text = "Binding conflict:";
    }
    // Keep the old four-field layer off the Settings tree when the script
    // no longer expects one. Its duplicate field ids can mask a missing popup.
    const legacy = source.includes('"AMKRowEditor"');
    const layer = new Panel("AMKRowEditor", legacy ? settings : null);
    new Panel("AMKBackdrop", layer);
    const card = new Panel("AMKCard", layer);
    const popupContent = new Panel("AMKContent", card);
    const fields = new Panel("AMKRowBindings", popupContent);
    for (const slot of [1, 2, 3, 4]) addField(fields, slot);
    const buttons = new Panel("", popupContent);
    for (const id of ["AMKReset", "AMKCancel", "AMKConfirm"]) new Panel(id, buttons);
    new Panel("AMKEntry", layer);
    for (const slot of [3, 4]) {
        const group = new Panel("AMKSlot" + slot, content);
        group.hittest = false;
        group.hittestchildren = true;
        const or = new Panel("", group);
        or.AddClass("AMKOr");
        or.hittest = false;
        const cap = new Panel("AMKKey" + slot, group);
        cap.hittestchildren = false;
        cap.AddClass("AMKCap");
        cap.AddClass("light");
        const text = new Panel("AMKText", cap);
        text.AddClass("KeyboardKeyGlyphContainer");
        new Panel("KeyboardLetter", text);
        const mouse = new Panel("AMKMouse", cap);
        mouse.AddClass("MouseButtonGlyphContainer");
        new Panel("MouseButtonBG", mouse).AddClass("MouseGlyphBackground");
        new Panel("MouseButtonImage", mouse).AddClass("MouseButtonGlyph");
    }
    const commands = [], nativeSaves = [], messages = [], requests = [], dialogs = [], clearedDrafts = [];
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
    function typeEntry(entry, key) {
        assert.ok(entry.visible && entry.focused, "expected text focus in the editor");
        const text = key === "Backspace" ? entry.text.slice(0, -1) : entry.text + key;
        if (text === entry.text) return;
        entry.text = text;
        entry.handlers.ontextentrychange();
        tick();
    }
    function recording(popup) {
        // Earlier builds marked PopupKeybind. The nested fixture also models
        // its separate content panel, the parent of the four binding fields.
        const fields = popup.FindChildTraverse("BindingsContainer");
        return popup.BHasClass("AMKRecording") || !!fields?.GetParent().BHasClass("AMKRecording");
    }
    function activate(panel, target) {
        if (panel.ignoreActivation) return;
        // Stock activation can precede delivery of the new popup layout.
        target.Activated?.(target, "mouse");
        const deliver = () => target.handlers.onactivate();
        if (panel.activationDelay) {
            queue.push({when: now + panel.activationDelay, fn: deliver});
            queue.sort((a, b) => a.when - b.when);
        } else deliver();
    }
    function load(panel) {
        vm.runInNewContext(source, { ...globals, $: {
            GetContextPanel: () => panel,
            RegisterEventHandler(event, target, fn) { target[event] = fn; },
            Msg: msg => messages.push(msg),
            Schedule(delay, fn) {
                queue.push({when: now + delay, fn});
                queue.sort((a, b) => a.when - b.when);
            },
            Localize: token => token === "#Citadel_KeybindConflict" ? "Binding conflict:" :
                token === "#UI_Backspace" ? "BACKSPACE" : token === "#UI_Spacebar" ? "SPACE" : "Saut",
            CreatePanel: (type, parent, id) => new Panel(id || type, parent),
            DispatchEvent(event, target, index) {
                if (event === "CitadelConCommand") {
                    if (globals.onCommand) globals.onCommand(target);
                    else commands.push(target);
                } else if (event === "UIPopupButtonClicked") panel.close();
                else if (event === "CitadelCaptureBinding") {
                    assert.equal(target.id, ["PrimaryBinding", "SecondaryBinding"][index]);
                    requests.push([event, index]);
                    if (!panel.ignoreRequest) panel.record(index);
                } else if (event === "CitadelClearSingleKeybinding") {
                    assert.equal(target.id, "ClearBinding" + (index + 1));
                    assert.equal(target, panel.FindChildTraverse("ClearBinding" + (index + 1)));
                    assert.ok(recording(panel));
                    assert.equal(panel.FindChildTraverse("ConfirmBinding").visible, false);
                    clearedDrafts.push(index);
                    panel.clearDraft(index);
                } else if (event === "CitadelConfirmKeyBind") {
                    assert.equal(target, panel.FindChildTraverse("ConfirmBinding"));
                    assert.ok(target.enabled && target.visible && !recording(panel));
                    panel.confirmBinding();
                } else if (event === "Activated") {
                    assert.equal(index, "mouse");
                    requests.push([event, target.id]);
                    activate(panel, target);
                } else assert.fail("Unexpected event " + event);
            },
            ...globals.$
        } });
        tick();
    }
    function open(name = "Jump / mantle", delayed = false, listening = "", fromRow = false) {
        const dialog = new Panel("PopupKeybind", root);
        const find = id => dialog.FindChildTraverse(id);
        dialog.close = () => { dialog.closed = true; dialog.DeleteAsync(); };
        new Panel("BindingCommandName", dialog).text = name;
        function keyAt(glyph) {
            const mouse = glyph.FindChildTraverse("MouseButtonImage");
            return mouse ? [...mouse.classes][0] : glyph.FindChildTraverse("KeyboardLetter")?.text || "";
        }
        // A new popup reflects any native edit acknowledged by Settings
        // since the fixture was created.
        const primaryKey = fromRow ? keyAt(row.FindChildTraverse("keyboardMainGlyph")) : "SPACE";
        const secondaryKey = fromRow ? keyAt(row.FindChildTraverse("keyboardSecondaryGlyph")) : second;
        const primary = new Panel("PrimaryBindingContainer", dialog);
        const field = new Panel("PrimaryBinding", primary);
        const setPrimary = glyph(field, "PrimaryDisplayGlyph", delayed ? "" : primaryKey);
        new Panel("AMKPrimary", field);
        const secondary = new Panel("SecondaryBindingContainer", dialog);
        secondary.SetHasClass("Hide", !secondaryKey);
        const secondField = new Panel("SecondaryBinding", secondary);
        const setSecondary = glyph(secondField, "SecondaryDisplayGlyph", secondaryKey);
        new Panel("AMKSecondary", secondField);
        if (listening) {
            find(listening + "BindingContainer").AddClass("Active");
            find(listening + "Binding").AddClass("ShowCursor");
        }
        const fields = [field, secondField];
        for (const f of fields) new Panel("", f).AddClass("KeybinderCursor");
        const groups = [primary, secondary];
        for (const id of ["ResetBinding", "AddSecondaryBindingPanel", "AMKConfirm", "ClearBinding1", "ClearBinding2"]) new Panel(id, dialog);
        if (!legacy) new Panel("AMKReset", dialog);
        const values = () => ["Primary", "Secondary"].map(prefix => keyAt(find(prefix + "DisplayGlyph")));
        dialog.clearDraft = index => {
            if (dialog.ignoreClear) return;
            const clear = () => {
                if (index === 0 && dialog.compactDraft) {
                    setPrimary(values()[1]);
                    setSecondary("");
                } else [setPrimary, setSecondary][index]("");
                if (!values()[1] && dialog.collapseSecondary) secondary.AddClass("Hide");
                groups[index].RemoveClass("AlreadyBound");
                fields[index].RemoveClass("AlreadyBound");
                fields[index].RemoveClass("InvalidBinding");
            };
            if (dialog.clearDelay) {
                queue.push({when: now + dialog.clearDelay, fn: clear});
                queue.sort((a, b) => a.when - b.when);
            } else clear();
        };
        for (const slot of [3, 4]) addField(dialog, slot);
        const native = new Panel("ConfirmBinding", dialog);
        dialog.confirmBinding = () => { nativeSaves.push(name); dialog.close(); };
        native.SetPanelEvent("onactivate", dialog.confirmBinding);
        new Panel("CancelBinding", dialog).SetPanelEvent("onactivate", dialog.close);
        dialog.record = index => {
            assert.equal(native.visible, !recording(dialog), "native Confirm belongs only to original edits");
            assert.ok(!groups.some(g => g.BHasClass("Active")), "do not restart a live recorder");
            groups[index].AddClass("Active");
            fields[index].AddClass("ShowCursor");
        };
        fields.forEach((f, i) => f.SetPanelEvent("onactivate", () => dialog.record(i)));
        // A real native listener may release on text focus or keep listening.
        // Other fixtures control the exact blur order with d.blur().
        if (fromRow) dialog.releaseListener = () => {
            if (!settings.retainListener && groups.some(g => g.BHasClass("Active"))) blur();
        };
        globals.setupDialog?.(dialog);
        // Even the flat popup fixture needs the field anchor for slot notices.
        if (!legacy && !find("BindingsContainer")) new Panel("BindingsContainer", dialog);
        load(dialog);
        const click = id => {
            const field = find(id);
            // Pointer clicks reach the field cover even when it is a
            // sibling. Programmatic Activated events still hit the field.
            const sibling = id === "SecondaryBinding" && field.GetParent().FindChild("AMKReturn2");
            const p = sibling?.visible ? sibling :
                field.children.find(child => child.visible && child.BHasClass("AMKReturn")) || field;
            assert.ok(p.enabled && p.visible, id + " must be available");
            assert.notEqual(p.hittest, false, id + " must receive clicks");
            for (let parent = p.GetParent(); parent; parent = parent.GetParent()) {
                assert.notEqual(parent.hittestchildren, false, parent.id + " must allow clicks on " + id);
            }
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
            const entry = find("AMKEntry");
            if (entry?.visible && entry.focused) {
                return typeEntry(entry, key);
            }
            const index = blur();
            if (dialog.rejectDuplicate && key === values()[1 - index]) {
                fields[index].AddClass("InvalidBinding");
                tick(0.08);
                return;
            }
            [setPrimary, setSecondary][index](key);
            native.enabled = true; // game re-evaluates its own validation
            tick(0.08);
        }
        const press = (slot, key) => { select(slot); type(key); };
        const face = slot => {
            const text = find("AMKDisplay" + slot).FindChild("AMKText");
            return text?.visible ? text.FindChild("KeyboardLetter").text : undefined;
        };
        const view = {dialog, find, click, select, type, press, blur, face, setPrimary, setSecondary, native, confirm:find("AMKConfirm")};
        dialogs.push(view);
        return view;
    }
    globals.setup?.(root);
    load(settings);
    const find = id => layer.FindChildTraverse(id);
    const rowEditor = {
        dialog: layer, find, confirm: find("AMKConfirm"),
        click(id) {
            const control = find(id);
            assert.ok(control.enabled && control.visible && control.hittest !== false, id + " must be available");
            control.handlers.onactivate();
            tick();
        },
        select(slot) { this.click("AMKField" + slot); },
        type(key) { typeEntry(find("AMKEntry"), key); },
        face(slot) {
            const text = find("AMKDisplay" + slot).FindChild("AMKText");
            return text?.visible ? text.FindChild("KeyboardLetter").text : undefined;
        }
    };
    function clickRowControl(control) {
        const count = dialogs.length;
        if (legacy) {
            control.handlers.onactivate();
            tick();
            assert.ok(layer.BHasClass("AMKEditing"));
            return rowEditor;
        }
        assert.ok(control.enabled && control.visible && control.hittest !== false);
        control.handlers.onmousedown?.();
        control.handlers.onmouseup?.();
        if (!settings.ignorePhysical) {
            // Follow the actual parent chain. A detached control or a child
            // consuming activation cannot trigger the stock handler.
            let target = control;
            while (target && !target.handlers.onactivate) target = target.GetParent();
            if (target && target.enabled && target.visible) activate(settings, target);
        }
        tick();
        // No implicit open. An ignored or delayed activation has no view yet.
        return dialogs[count];
    }
    function clickPlus() {
        if (!row.BHasClass("hasSecondaryBinding")) return add.handlers.onactivate();
        assert.ok(extra.BHasClass("AMKAvailable"));
        return clickRowControl(extra);
    }
    function clickExtra(slot) {
        const group = row.FindChildTraverse("AMKSlot" + slot);
        assert.ok(group.BHasClass("AMKBound"));
        return clickRowControl(group.FindChild("AMKKey" + slot));
    }
    return {root, settings, ...stock, extra, reset, wrapper, body, open, dialogs, rowEditor, clickPlus, clickExtra,
        commands, messages, requests, nativeSaves, clearedDrafts, tick};
}

// Run the two layouts in different VMs and connect only through a panel.
// Advance the HUD independently so the handshake cannot use a shared JS global.
function hideout(hudScript, root, globals, messages) {
    const hud = new Panel("Hud", root), context = new Panel("Hideout", hud);
    hud.AddClass("InHideout");
    const queue = [];
    let clock = 0;
    vm.runInNewContext(hudScript, {...globals, $: {
        GetContextPanel: () => context, Msg: line => messages.push(line),
        Schedule: (s, fn) => queue.push({at: s + clock, fn}),
        ...globals.$
    }});
    return {hud, tick(seconds) {
        const end = clock + seconds;
        for (let n = 0; queue.length; n++) {
            assert.ok(n < 5000, "bounded scheduling");
            queue.sort((a,b) => a.at - b.at);
            if (queue[0].at > end) break;
            const next = queue.shift();
            clock = next.at;
            next.fn();
        }
        clock = end;
    }};
}
module.exports = {hideout, ui, Panel, glyph, read, script, bindingRows};
