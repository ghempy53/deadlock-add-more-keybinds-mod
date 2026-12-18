const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, glyph, read} = require("./panorama.js");
const script = read("lookup_check.js");

function run({globals = {}, lexical = "", setup, after, pair = ["Space", "J"], outside = false} = {}) {
    const log = [], queue = [];
    const window = new Panel("Window");
    if (!outside) window.AddClass("connectedToHideout");
    const hud = new Panel("", window);
    hud.paneltype = "CitadelHud";
    const root = new Panel("Hideout", hud);
    root.paneltype = "CitadelHudHideout";
    if (pair) {
        const task = new Panel("SpaceTask", new Panel("hud_sandbox_tutorial", hud));
        const kb = new Panel("KeyboardBindingComponent", task);
        glyph(kb, "MainBind", pair[0]);
        glyph(kb, "SecondaryBind", pair[1]);
    }
    const $ = {
        GetContextPanel: () => root,
        ConstructString() { throw Error("must not run"); },
        Schedule: (delay, cb) => queue.push(cb),
        Msg: message => log.push(message)
    };
    const env = {$, ...globals};
    setup?.(env, hud, window);
    vm.runInNewContext(lexical + "\n" + script, env);
    for (let i = 0; queue.length; i++) {
        assert.ok(i < 605);
        queue.shift()();
        if (!i) after?.(env, hud, window);
    }
    assert.ok(log.every(s => s.startsWith("[Jump] J43 ")));
    return log.join("\n");
}

// These fixtures model the public SDK signatures only. Deadlock's JS wrappers
// and the numeric values they would actually assign are unknown.
function indexed(keys = ["I", "L"], replace = {}) {
    const table = {"+turnup": ["UPARROW"], "+turnleft": ["LEFTARROW"], "+in_mantle": keys, ...replace};
    const calls = [];
    return {calls, Key_LookupBindingEx(command, user, index, controller) {
        this.calls.push([command, user, index, controller]);
        return table[command]?.[index] ?? null;
    }};
}

function numeric(keys = ["I", "L"], offset = 10, overrides = {}) {
    const names = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890", "UPARROW", "LEFTARROW", "SPACE",
        "BACKSPACE", "MOUSE3", "MOUSE4", "MOUSE5", "MWHEELUP", "MWHEELDOWN"];
    const table = {UPARROW: "+turnup", LEFTARROW: "+turnleft", ...overrides};
    const InputSystem = {
        StringToButtonCode: name => names.includes(name) ? names.indexOf(name) + offset : -1,
        ButtonCodeToString: code => names[code - offset]
    };
    const GameUIFuncs = {GetBindingForButtonCode(code) {
        const k = names[code - offset];
        return table[k] ?? (keys.includes(k) ? "+in_mantle" : "");
    }};
    return {InputSystem, GameUIFuncs};
}

test("no interface is distinct from an unbound key and leaves the player alone", () => {
    assert.doesNotMatch(script, /CreatePanel|DispatchEvent|SetPanelEvent|RegisterKeyBind|\.text\s*=|Localize\(|\.Set[A-Z]|LoadLayout|ConsoleCommand|persistentStorage/);
    const text = run();
    assert.match(text, /controls=1\/1/);
    assert.match(text, /indexed=0 code=0 converters=0/);
    assert.match(text, /result=no-reader$/);
    assert.match(run({globals: {Engine: indexed([])}}), /result=no-evidence$/);
});

test("lexical-only engine interface enumerates zero through the end of the keyboard list twice", () => {
    const sdk = indexed(["SCANCODE15", "SCANCODE12"]);
    const text = run({globals: {sdk}, lexical: "const EngineClient = sdk;"});
    assert.match(text, /EngineClient.Key_LookupBindingEx=keys-i,l/);
    assert.match(text, /result=one-way-keys-i,l$/);
    const calls = sdk.calls.filter(([cmd]) => cmd === "+in_mantle");
    assert.deepEqual(calls.map(call => call.slice(1)), [0,1,2,0,1,2].map(n => [-1,n,0]));
});

test("a prototype on a native HUD type and nested converters can independently agree", () => {
    const proto = indexed(["B", "V"]);
    const env = numeric(["B", "V"]);
    const text = run({globals: {panorama: env}, setup(g, hud) {
        const panel = new Panel("hintsPanel", hud);
        panel.paneltype = "CitadelHudHints";
        panel.calls = proto.calls;
        Object.setPrototypeOf(panel, Object.create(Panel.prototype, {
            Key_LookupBindingEx: {value: proto.Key_LookupBindingEx}
        }));
    }});
    assert.match(text, /CitadelHudHints.Key_LookupBindingEx=keys-b,v/);
    assert.match(text, /result=both-keys-b,v$/);
});

test("button-code conversion is independent of SDL numbering and unrelated assignments stay private", () => {
    for (const offset of [4, 11, 127]) {
        const data = numeric(["I", "L"], offset, {F: "private command argument"});
        const text = run({globals: data});
        assert.match(text, /result=one-way-keys-i,l$/);
        assert.doesNotMatch(text, /private/);
    }
    const {GameUIFuncs} = numeric();
    assert.match(run({globals: {GameUIFuncs}}), /indexed=0 code=1 converters=0[\s\S]*result=no-reader/);
});

test("fixed public names can resolve without property enumeration", () => {
    const table = indexed(["MOUSE3"]);
    const api = new Proxy({}, {get(target, prop) { return table[prop]; }});
    assert.match(run({globals: {InputService: api}}), /one-way-keys-mouse3/);
});

test("skips accessors, unrelated methods and arbitrary return data", () => {
    let calls = 0;
    const InputService = {
        get Key_LookupBindingEx() { ++calls; throw Error(); },
        GetBinding() { ++calls; },
        GetCommandForKey() { ++calls; }
    };
    const text = run({globals: {InputService}, lexical: "Object.defineProperty(globalThis,'Engine',{get(){throw Error('private')}});"});
    assert.match(text, /skipped=Engine/);
    assert.match(text, /InputService.Key_LookupBindingEx\?/);
    assert.match(text, /result=no-reader/);
    assert.equal(calls, 0);
    const failed = run({globals: {Engine: {Key_LookupBindingEx() { throw Error("private"); }}}});
    assert.match(failed, /Key_LookupBindingEx=error/);
    assert.doesNotMatch(failed, /private/);
});

test("the arrow and fake controls must be correct before asking for Jump", () => {
    for (const wrong of [{"+turnup": []}, {"+turnleft": ["X"]}, {"+amk43_missing": ["A"]}]) {
        const Engine = indexed(["I", "L"], wrong);
        assert.match(run({globals: {Engine}}), /controls-failed/);
        assert.ok(!Engine.calls.some(call => call[0] === "+in_mantle"));
    }
});

test("an unsupported, repeated, shared, or oversize response cannot qualify", () => {
    for (const [keys, why] of [
        [["I", "SCANCODE12"], "repeated"], [["I", "L", "B"], "overflow"],
        [["UPARROW"], "overlap"], [["I;private"], "invalid"], [[{}], "invalid"]
    ]) {
        const text = run({globals: {Engine: indexed(keys)}});
        assert.ok(text.includes("=" + why));
        assert.match(text, /result=no-evidence$/);
        assert.doesNotMatch(text, /private/);
    }
    assert.match(run({globals: {Engine: indexed(["I"], {"+jump": ["I"]})}}), /shared-jump/);
});

test("no inference from the two existing UI keys or a missing native pair", () => {
    assert.match(run({globals: {Engine: indexed(["SPACE", "J"])}}), /result=native-overlap/);
    assert.match(run({globals: {Engine: indexed(["L", "B"])}, pair: ["B", "V"]}), /result=native-overlap/);
    assert.match(run({globals: {Engine: indexed()}, pair: null}), /result=unverified-keys-i,l/);
});

test("numeric ambiguity, broken converters, wrong controls and compound commands fail closed", () => {
    const data = numeric();
    data.InputSystem.ButtonCodeToString = () => "A";
    assert.match(run({globals: data}), /conversion-failed/);
    const bad = run({globals: numeric(["B"], 4, {C: "+in_mantle; private"})});
    assert.match(bad, /ambiguous/);
    assert.doesNotMatch(bad, /private/);
    assert.match(run({globals: numeric(["B"], 4, {LEFTARROW: "wrong"})}), /controls-failed:leftarrow/);
    assert.match(run({globals: numeric(["F", "G", "H"])}), /overflow/);
});

test("require repeatability and distinguish disagreement from an empty result", () => {
    const globals = {Engine: indexed(), ...numeric(["B", "V"])};
    assert.match(run({globals}), /result=disagreement/);
    assert.match(run({globals: {Engine: indexed(), ...numeric([])}}), /result=disagreement/);
    assert.match(run({globals, after(g) { g.Engine = indexed(["B"]); }}), /result=changed/);
    assert.match(run({globals, after(g) { delete g.Engine; }}), /result=readers-changed/);
});

test("bound the traversal, wait for the actual Hideout and stop on departure", () => {
    const text = run({setup(g, hud) {
        for (let i = 0; i < 520; i++) new Panel("filler", hud);
        const late = new Panel("hintsPanel", hud);
        late.paneltype = "CitadelHudHints";
        Object.assign(late, indexed(["B"]));
    }});
    assert.match(text, /hudTypes=\d+\+/);
    assert.match(text, /one-way-keys-b$/);
    assert.match(run({outside: true}), /stop=outside/);
    assert.match(run({after(g, hud, window) { window.RemoveClass("connectedToHideout"); }}), /stop=left/);
    assert.match(run({outside: true, after(g, hud) { hud.id = "Hud"; hud.AddClass("InHideout"); }}), /result=no-reader/);
});

test("a panel exposing only indexed children can supply a non-enumerable SDK reader", () => {
    const text = run({setup(g, hud) {
        hud.Children = null;
        hud.GetChildCount = () => hud.children.length;
        const reader = new Panel("unlisted", hud);
        reader.paneltype = "HudPerfStatsBasics";
        Object.defineProperty(reader, "Key_LookupBindingEx", {
            value: indexed(["X"]).Key_LookupBindingEx
        });
        reader.calls = [];
    }});
    assert.match(text, /HudPerfStatsBasics.Key_LookupBindingEx=keys-x/);
    assert.match(text, /one-way-keys-x/);
});

test("a stale mapping or different lookup on a second pass is never reported as stable", () => {
    const env = numeric();
    const codes = [];
    const fn = env.GameUIFuncs.GetBindingForButtonCode;
    env.GameUIFuncs.GetBindingForButtonCode = code => {
        codes.push(code);
        return fn(code);
    };
    const result = run({globals: env, after(g, hud) {
        hud.FindChildTraverse("SecondaryBind").FindChildTraverse("KeyboardLetter").text = "R";
    }});
    assert.deepEqual(codes.slice(2, 45), codes.slice(47).reverse());
    assert.equal(codes.length, 90);
    assert.match(result, /result=changed/);
});

test("the two other SDK code readers must use the same verified conversion", () => {
    for (const key of ["GetBindingForButton", "Key_BindingForKey"]) {
        const {InputSystem, GameUIFuncs} = numeric(["SPACE", "Z"], 53);
        const globals = {InputSystem, KeyBindings: {[key]: GameUIFuncs.GetBindingForButtonCode}};
        assert.match(run({globals, pair: ["R", "V"]}), /result=one-way-keys-space,z$/);
    }
});
