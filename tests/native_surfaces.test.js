const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, read} = require("./panorama.js");
const probe = vm.runInNewContext('"use strict";\n' + read("native_surfaces.js") + "\njumpSurfaces;");
const ids = result => Array.from(result.owners, owner => owner.id);
const names = result => Array.from(result.hints);

test("named descriptors under $.Input work on wrappers refusing enumeration and direct reads", () => {
    let calls = 0;
    const trap = () => { calls++; throw Error("no access"); };
    const opaque = target => new Proxy(target, {ownKeys: trap, get: trap});
    const input = opaque(Object.create({GetCommandForKey: trap}));
    const api = opaque({GetContextPanel: trap, Input: input});
    const store = {id: "SteamRemoteStorage", obj: opaque({Input: {}}), steam: true};
    const out = probe([{id: "$", obj: api}, store], []);
    assert.equal(calls, 0);
    assert.equal(out.owners[1], store);
    assert.equal(out.owners[2].obj, input);
    assert.deepEqual(ids(out), ["$", "SteamRemoteStorage", "$.Input"]);
    assert.deepEqual(names(out), ["$.Input.GetCommandForKey"]);
    assert.equal(out.stats.inspected, 3);
    assert.equal(out.stats.controls, 1);
    assert.equal(out.stats.services, 1);
    assert.equal(out.stats.errors, 0);
});

test("both live binding controls are inspected even when the first has the same type", () => {
    let calls = 0;
    const popup = new Panel("PopupKeybind");
    const first = new Panel("PrimaryBinding", popup), second = new Panel("SecondaryBinding", popup);
    first.paneltype = second.paneltype = "Panel";
    second.GetBindingForKey = () => { calls++; };
    popup.Children = popup.GetSelectedButton = () => { calls++; };
    popup.InputSystem = {GetKeyBindings() { calls++; }};
    const out = probe([], [{id: "popup", obj: popup}, {id: "first", obj: first},
        {id: "second", obj: second}, {id: "duplicate", obj: second}, {id: "missing", obj: null}]);
    assert.deepEqual(ids(out), ["popup", "first", "second", "popup.InputSystem"]);
    assert.ok(out.owners.every(owner => owner.panel));
    assert.deepEqual(names(out), ["second.GetBindingForKey", "popup.InputSystem.GetKeyBindings"]);
    assert.equal(out.stats.panels, 3);
    assert.equal(out.stats.controls, 3);
    assert.equal(out.stats.missing, 1);
    assert.equal(calls, 0);
});

test("native panels can expose additional read signatures on their own prototype only", () => {
    let calls = 0;
    const trap = () => { calls++; };
    const proto = Object.create(null);
    proto.LookupAlternateBinding = trap;
    Object.defineProperty(proto, "GetActionScancode", {get: trap});
    const panel = Object.create(proto);
    panel.FindInputMapping = trap;
    // Neither nested services nor unrelated objects are enumerated.
    panel.Input = new Proxy({QueryHiddenCommand: trap}, {ownKeys: trap});
    panel.config = new Proxy({GetSecretKey: trap}, {ownKeys: trap});
    const out = probe([], [{id: "popup", obj: panel}]);
    assert.deepEqual(names(out), ["popup.FindInputMapping", "popup.LookupAlternateBinding", "popup.GetActionScancode?"]);
    assert.equal(out.stats.getters, 1);
    assert.equal(out.stats.errors, 0);
    assert.equal(calls, 0);
});

test("blocked and shadowing descriptors cannot fall through to inherited services or readers", () => {
    let calls = 0;
    const trap = () => { calls++; };
    const panel = Object.create({InputAPI: {}, Input: {}, GetCommandForKey: trap, GetBindingForKey: trap});
    Object.defineProperty(panel, "InputAPI", {get: trap});
    Object.defineProperty(panel, "GetBindingForKey", {get: trap});
    panel.Input = null;
    const wrapper = new Proxy(panel, {
        ownKeys() { throw Error("blocked"); },
        getOwnPropertyDescriptor(target, name) {
            if (name === "GetCommandForKey") throw Error("blocked");
            return Reflect.getOwnPropertyDescriptor(target, name);
        },
        get: trap
    });
    const out = probe([], [{id: "field", obj: wrapper}]);
    assert.deepEqual(ids(out), ["field"]);
    assert.deepEqual(names(out), ["field.GetBindingForKey?", "field.InputAPI?"]);
    assert.equal(out.stats.getters, 2);
    assert.equal(out.stats.errors, 2);
    assert.equal(calls, 0);
});

test("no panel data, arbitrary property text or mutation methods enter the report", () => {
    let calls = 0;
    const trap = () => { calls++; };
    const panel = Object.assign(Object.create(null), {
        text: "secret", GetInputName: "private command",
        GetBindingForKey: trap, RegisterKeyBind: trap, FindChildInLayoutFile: trap,
        SaveCommand: trap, SetBinding: trap, "GetInput\nsecret": trap,
        ["GetKey" + "a".repeat(64)]: trap, GetTooltip: trap
    });
    Object.defineProperty(panel, "id", {get: trap});
    const out = probe([], [{id: "private panel\n", obj: panel}]);
    assert.deepEqual(names(out), ["target0.GetBindingForKey"]);
    assert.deepEqual(ids(out), ["target0"]);
    assert.equal(out.stats.methods, 8);
    assert.equal(out.stats.suppressed, 7);
    assert.equal(calls, 0);
});

test("a panel wrapper can omit descriptor names and a blocked prototype cannot hide later controls", () => {
    let calls = 0;
    const panel = new Proxy({GetCommandForKey() { calls++; }}, {
        ownKeys: () => [],
        getPrototypeOf() { throw Error("blocked"); },
        get() { calls++; }
    });
    const out = probe([], [{id: "field", obj: panel}, {id: "glyph", obj: {GetBindings() { calls++; }}}]);
    assert.deepEqual(names(out), ["field.GetCommandForKey", "glyph.GetBindings"]);
    assert.equal(out.stats.errors, 1);
    assert.equal(calls, 0);
});

test("cycles are deduplicated and nested service discovery stops after two levels", () => {
    const api = {Input: {KeyBindings: {InputAPI: {}}}, GameUI: {Input: {}}};
    api.Input.InputService = api;
    api.Input.KeyBindings.GetCommandForKey = () => {};
    api.GameUI.Input.Key_LookupBindingEx = () => {};
    const out = probe([{id: "control", obj: api}], []);
    assert.deepEqual(ids(out), ["control", "control.Input", "control.GameUI",
        "control.Input.KeyBindings", "control.GameUI.Input"]);
    assert.deepEqual(names(out), ["control.Input.KeyBindings.GetCommandForKey", "control.GameUI.Input.Key_LookupBindingEx"]);
    assert.equal(out.stats.cutoff, 1);
});

test("large panels and long hint lists cannot displace direct descriptors on later targets", () => {
    const noisy = Object.create(null);
    for (let i = 0; i < 300; i++) noisy["FindKey" + i] = () => {};
    noisy.GetBindingForKey = () => {};
    const out = probe([], [{id: "first", obj: noisy}, {id: "last", obj: {GetCommandForKey() {}}}]);
    assert.deepEqual(names(out).slice(0, 2), ["first.GetBindingForKey", "last.GetCommandForKey"]);
    assert.equal(out.hints.length, 24);
    assert.equal(out.stats.cutoff, 1);
    assert.equal(out.stats.dropped, 256 + 2 - 24);
});

test("cap service expansion, control count and prototype depth, preserving original owners", () => {
    const owners = Array.from({length: 35}, (_, i) => ({id: "api" + i, obj: {Input: {}}}));
    const panels = Array.from({length: 20}, (_, i) => ({id: "field" + i, obj: {}}));
    let deep = {GetBindings() {}};
    for (let i = 0; i < 6; i++) deep = Object.create(deep);
    panels[0].obj = deep;
    const out = probe(owners, panels);
    assert.deepEqual(Array.from(out.owners).slice(0, owners.length), owners);
    assert.equal(out.stats.inspected, 32 + 16 + 16);
    assert.equal(out.stats.panels, 16);
    assert.equal(out.stats.services, 16);
    assert.ok(out.stats.cutoff > 0);
    assert.deepEqual(names(out), []);
});
