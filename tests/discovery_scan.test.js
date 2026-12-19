const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, read} = require("./panorama.js");
const source = read("discovery_scan.js");

function run(setup, {owners = [], active = () => true} = {}) {
    const tasks = [], lines = [], hud = new Panel("Hud"), root = new Panel("Hideout", hud);
    const $ = {Schedule(delay, fn) {
        assert.ok(delay > 0);
        tasks.push(fn);
    }};
    let slices = 0, completions = 0;
    setup(hud, root, $);
    const scan = vm.runInNewContext('"use strict";\n' + source + '\nscanJumpSurfaces;', {$, Set: undefined});
    scan(hud, root, [{id: "$", obj: $}, ...owners], () => active(slices),
        text => lines.push(text), () => completions++);
    while (tasks.length) {
        assert.ok(++slices < 750, "bounded traversal");
        tasks.shift()();
    }
    assert.equal(completions, 1);
    return {text: lines.join("\n"), slices, methods: lines.filter(s => s.startsWith("methods="))
        .flatMap(s => s.slice(8).split(","))};
}

function child(parent, type) {
    const panel = new Panel("private-id", parent);
    panel.paneltype = type;
    return panel;
}

test("J44 layout repeats cannot crowd out a late binding reader", () => {
    const {text, slices, methods} = run((hud, root, $) => {
        $.BImageFileExists = () => {};
        for (let i = 0; i < 640; i++) {
            const p = child(hud, "CitadelTest" + i);
            p.FindChildInLayoutFile = p.FindPanelInThisOrParentLayoutFile = () => {};
            p.GetProfileStorage = () => {};
        }
        child(hud, "CitadelLate").GetBindingForButtonCode = () => {};
    });
    assert.ok(slices > 0);
    assert.match(text, /scan=done services=1 panels=643 types=641/);
    assert.match(text, /hints=2 generic=1281 duplicates=639 dropped=0/);
    assert.deepEqual(methods, ["CitadelTest0.GetProfileStorage", "CitadelLate.GetBindingForButtonCode"]);
});

test("prioritize late high-value methods before trimming an oversubscribed log", () => {
    const {methods, text} = run(hud => {
        for (let i = 0; i < 44; i++) child(hud, "HudEarly" + i)["OpenFile" + i] = () => {};
        const late = child(hud, "CitadelLate");
        late.GetUserSettings = late.GetProfileStorage = late.Key_LookupBindingEx = () => {};
    });
    assert.equal(methods.length, 32);
    assert.deepEqual(methods.slice(0, 3).sort(), ["CitadelLate.GetProfileStorage", "CitadelLate.GetUserSettings",
        "CitadelLate.Key_LookupBindingEx"]);
    assert.match(text, /hints=47 generic=0 duplicates=0 dropped=15/);
});

test("mark unread getters, omit data, mutations and excluded trees", () => {
    let calls = 0;
    const trap = () => { calls++; };
    const wrapper = Object.create({ReadFile: trap, GetKeyBindings: trap});
    Object.defineProperty(wrapper, "ReadFile", {get: trap});
    Object.defineProperty(wrapper, "LoadKeyValuesFile", {value: trap});
    const {text, methods} = run(hud => {
        const regular = child(hud, "CitadelNormal");
        regular.FilePath = "private-filename";
        regular.SetKeyBinding = regular.WriteFile = trap;
        Object.defineProperty(regular, "GetCloudStorage", {get: trap});
        Object.defineProperty(regular, "text", {get: trap});
        for (const type of ["TextEntry", "CitadelChat", "HTML", "Popup", "Console", "CitadelSettings"]) {
            const excluded = child(hud, type);
            excluded.Children = trap;
            excluded.GetUserConfig = trap;
        }
    }, {owners: [{id: "Engine", obj: wrapper}]});
    assert.equal(calls, 0);
    assert.match(text, /skipped=6 errors=0/);
    assert.doesNotMatch(text, /private/);
    assert.deepEqual(methods, ["Engine.LoadKeyValuesFile", "Engine.GetKeyBindings",
        "Engine.ReadFile?", "CitadelNormal.GetCloudStorage?"]);
});

test("named descriptors missing from ownKeys still surface without direct access", () => {
    let calls = 0;
    const api = new Proxy({FileRead() { calls++; }, GetKeybindForCommand() { calls++; },
        GetKeybindCommand() { calls++; }, LoadKeyValues3File() { calls++; }}, {
        ownKeys: () => [],
        get() { calls++; }
    });
    const {methods} = run(() => {}, {owners: [{id: "SteamRemoteStorage", obj: api}]});
    assert.equal(calls, 0);
    assert.deepEqual(methods, ["SteamRemoteStorage.LoadKeyValues3File", "SteamRemoteStorage.GetKeybindForCommand",
        "SteamRemoteStorage.GetKeybindCommand", "SteamRemoteStorage.FileRead"]);
});

test("a blocked wrapper or descriptor does not hide the next named service method", () => {
    const api = new Proxy({GetKeybindCommand() {}}, {
        ownKeys() { throw Error("private"); },
        getOwnPropertyDescriptor(obj, key) {
            if (key === "FileRead") throw Error("private");
            return Object.getOwnPropertyDescriptor(obj, key);
        }
    });
    const {text, methods} = run(() => {}, {owners: [{id: "Engine", obj: api}]});
    assert.deepEqual(methods, ["Engine.GetKeybindCommand"]);
    assert.match(text, /errors=2/);
    assert.doesNotMatch(text, /private/);
});

test("many distinct native wrappers yield even on a small tree", () => {
    const {slices} = run(hud => {
        for (let i = 0; i < 42; i++) child(hud, "CitadelWrapper" + i);
    });
    assert.ok(slices >= 2);
});

test("skip a failed inspection while continuing into its descendants and siblings", () => {
    const {text, methods} = run(hud => {
        const bad = child(hud, "CitadelOpaque");
        child(bad, "CitadelInside").GetUserConfig = () => {};
        hud.children[1] = new Proxy(bad, {ownKeys() { throw Error("private"); }});
        child(hud, "CitadelGone").closed = true;
        child(hud, "CitadelSibling").GetBindingForKey = () => {};
    });
    assert.match(text, /skipped=1 errors=1/);
    assert.doesNotMatch(text, /private/);
    assert.ok(methods.includes("CitadelInside.GetUserConfig"));
    assert.ok(methods.includes("CitadelSibling.GetBindingForKey"));
});

test("wide indexed children yield before cancellation and stop immediately on leaving", () => {
    let reads = 0;
    const {text, slices} = run(hud => {
        hud.Children = undefined;
        hud.GetChildCount = () => 10000;
        hud.GetChild = () => { reads++; return hud; };
    }, {active: n => n === 0});
    assert.equal(slices, 1);
    assert.ok(reads > 0 && reads < 128);
    assert.match(text, /scan=cancelled/);
});

test("hard limit reports incomplete coverage but still inspects already queued panels", () => {
    const {text, methods} = run(hud => {
        for (let i = 0; i < 8189; i++) child(hud, "Panel");
        child(hud, "HudEnd").FileToString = () => {};
        child(hud, "HudOverflow").GetProfileStorage = () => {};
    });
    assert.match(text, /scan=limit services=1 panels=8192 .*capped=true/);
    assert.deepEqual(methods, ["HudEnd.FileToString"]);
});

test("cycles and repeated links are bounded independently of distinct panel count", () => {
    let reads = 0;
    const {text} = run(hud => {
        hud.Children = undefined;
        hud.GetChildCount = () => Number.MAX_SAFE_INTEGER;
        hud.GetChild = () => { reads++; return hud; };
    });
    assert.equal(reads, 16384);
    assert.match(text, /scan=limit services=1 panels=2 .*capped=true/);
});
