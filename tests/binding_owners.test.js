const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {execFileSync} = require("node:child_process");

// Use the packaged reader, with synthetic services and no player data.
const source = execFileSync("python3", ["-B", "-c",
    "import build; print(build.discovery_reader(protected=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});
const script = new vm.Script('"use strict";\n' + source + '\nmakeJumpReader;');
const jump = "+in_mantle", other = "say PRIVATE";
const arrows = {UPARROW: "+turnup", LEFTARROW: "+turnleft"};
const commands = data => key => data[key] ?? "";

function fixture(globals = {}, panels = [], lexical) {
    const pending = [], lines = [];
    const context = vm.createContext(globals);
    context.$ ??= {};
    if (!("GetContextPanel" in context.$)) context.$.GetContextPanel = () => {};
    context.$.Schedule = (_, task) => pending.push(task);
    if (lexical) vm.runInContext(lexical, context);
    const reader = script.runInContext(context)(line => {
        assert.doesNotMatch(line, /private|in_mantle|amk44_marker/i);
        lines.push(line);
    });
    return {
        lines,
        read: (keys = null, live = false) => ({...reader.owners(keys, panels, live)}),
        both(beforeRepeat) {
            let result;
            reader.twice(() => panels, ["space", "j"], () => true, (status, map) => {
                assert.equal(Object.getPrototypeOf(map), null);
                result = {status, map: {...map}};
            });
            beforeRepeat?.();
            pending.shift()?.();
            return result;
        }
    };
}

test("saved-none still protects foreign commands without an extra key scan", () => {
    let calls = 0;
    const data = {...arrows, I: other};
    const api = fixture({GetCommandForKey(name) {
        if (name === "I") calls++;
        return data[name];
    }});
    assert.deepEqual(api.both(), {status: "saved-none", map: {i: "other"}});
    assert.equal(calls, 2);
    assert.deepEqual(api.read(), {i: "other"});
    assert.equal(calls, 3);
    assert.deepEqual(fixture().both(), {status: "no-reader", map: {}});
    assert.deepEqual(fixture({$: {GetContextPanel: null}}).both(), {status: "inconclusive", map: {}});
});

test("whole-scan disagreement and a disappearing reader retain the foreign veto", () => {
    const globals = {Input: {config: {bindings: {scancode12: jump, l: jump}}},
        Engine: {Input: {GetCommandForKey: commands({...arrows, I: other, L: jump})}}};
    const api = fixture(globals);
    const map = {i: "other", l: "jump"};
    assert.deepEqual(api.read(), map);
    assert.deepEqual(api.both(), {status: "disagreement", map});
    assert.deepEqual(api.both(() => delete globals.Engine.Input), {status: "changed", map});
    assert.deepEqual(api.read(), {i: "jump", l: "jump"});
    assert.deepEqual(api.read(null, true), {});
});

test("a requested-key refresh checks aliases and calibrates the nested receiver each time", () => {
    const data = {SCANCODE80: "+turnleft", scancode82: "+turnup", scancode25: other};
    const calls = [];
    const nested = {GetBindingForKey(key) {
        assert.equal(this, nested);
        calls.push(key);
        return data[key];
    }};
    const api = fixture({}, [{id: "slot", obj: {InputService: {KeyBindings: nested}}}]);
    assert.deepEqual(api.read(["v", "v", "not-a-key", "constructor"]), {v: "other"});
    assert.ok(calls.includes("SCANCODE25") && calls.includes("v"));
    assert.ok(!calls.includes("not-a-key") && !calls.includes("a") && !calls.includes("scancode4"));
    assert.equal(calls.filter(key => key === "v").length, 1);
    data.scancode25 = "  +IN_MANTLE ";
    assert.deepEqual(api.read(["v"], true), {v: "jump"});
    data.scancode25 = null;
    assert.deepEqual(api.read(["v"], true), {v: "absent"});
    assert.deepEqual(api.read(["v"]), {});
    delete data.scancode25;
    assert.deepEqual(api.read(["v"], true), {v: "unknown"});
    data.v = other;
    delete data.SCANCODE80;
    assert.deepEqual(api.read(["v"]), {});
    assert.deepEqual(api.lines, []);
});

test("partial alias failures preserve known vetoes and cannot verify a replacement", () => {
    const api = fixture({Input: {GetCommandForKey(key) {
        if (key === "scancode12" || key === "SCANCODE15") throw Error("PRIVATE");
        return {...arrows, I: other, l: jump, V: {}, b: null}[key];
    }}});
    assert.deepEqual(api.read(["i", "l", "v", "b"], true),
        {i: "other", l: "unknown", v: "unknown", b: "absent"});
    assert.deepEqual(api.read(), {i: "other"});
});

test("a compound, conflicting alias or independent Jump command is foreign", () => {
    for (const data of [{i: jump, I: other}, {I: jump, SCANCODE12: other},
        {i: jump + ";" + other}, {i: "+jump"}]) {
        const api = fixture({fn: commands({...arrows, ...data})}, [], "const GetCommandForKey = fn;");
        assert.deepEqual(api.read(["i"]), {i: "other"});
        assert.deepEqual(api.read(["i"], true), {i: "other"});
    }
});

test("indexed evidence requires arrows and termination, never proves absence", () => {
    const lists = {"+turnup": ["UPARROW"], "+turnleft": ["LEFTARROW"],
        [jump]: ["SPACE", "J", "SCANCODE12", "L"], "+jump": ["N"]};
    const api = fixture({Game: {Key_LookupBindingEx(cmd, user, index, joystick) {
        assert.equal(user, -1);
        assert.equal(joystick, 0);
        return lists[cmd]?.[index] ?? null;
    }}});
    assert.deepEqual(api.both(), {status: "saved-keys-i,l",
        map: {space: "jump", j: "jump", i: "jump", l: "jump", n: "other"}});
    assert.deepEqual(api.read(["i", "n", "v"], true), {i: "jump", n: "other"});
    lists["+jump"] = ["I"];
    assert.deepEqual(api.read(["i"]), {i: "other"});
    lists[jump] = [];
    assert.deepEqual(api.read(["i", "l"], true), {i: "other"});
    lists[jump] = ["I", "I"];
    lists["+jump"] = [];
    assert.deepEqual(api.read(["i"], true), {});
    lists[jump] = ["I"];
    lists["+turnup"] = ["B"];
    assert.deepEqual(api.read(["i"], true), {});
});

test("a separate button converter must round trip before any owner is reported", () => {
    const names = ["", "UPARROW", "LEFTARROW", "I", "L", "V"];
    const values = [null, "+turnup", "+turnleft", other, jump, null];
    const input = {StringToButtonCode: name => names.indexOf(name), ButtonCodeToString: code => names[code]};
    const api = fixture({Input: input, Engine: {Key_BindingForKey: code => values[code]}});
    assert.deepEqual(api.read(["i", "l", "v"], true), {i: "other", l: "jump", v: "absent"});
    assert.deepEqual(api.read(), {i: "other", l: "jump"});
    values[4] = undefined;
    assert.deepEqual(api.read(["l", "v"], true), {l: "unknown", v: "absent"});
    input.ButtonCodeToString = code => code === 3 ? "N" : names[code];
    assert.deepEqual(api.read(["i"], true), {});
});

test("checked file and cache ownership never become live verification", () => {
    let fileCalls = 0, validMarker = true;
    const api = fixture({Input: {user_keys: {config: {bindings: {b: other}}}},
        FileSystem: {FileToString(path) {
            fileCalls++;
            if (validMarker && path === "cfg/amk_j44_control.vcfg")
                return {amk_control: "j44", bindings: {b: "+amk44_marker"}};
            if (path === "cfg/user_keys_0_slot0.vcfg")
                return '"config" { "bindings" { "scancode12" "say PRIVATE" "L" "+in_mantle" } }';
            return null;
        }}});
    assert.deepEqual(api.read(), {b: "other", i: "other", l: "jump"});
    const calls = fileCalls;
    assert.deepEqual(api.read(["i", "b", "l"], true), {});
    assert.equal(fileCalls, calls);
    validMarker = false;
    assert.deepEqual(api.read(), {b: "other"});
});

test("a duplicate profile alias blocks preview without hiding a foreign owner", () => {
    const bindings = {i: jump, SCANCODE12: other, l: other};
    const api = fixture({Input: {config: {bindings}}});
    const map = {i: "other", l: "other"};
    assert.deepEqual(api.both(), {status: "inconclusive", map});
    assert.deepEqual(api.read(), map);
    assert.deepEqual(api.read(null, true), {});
});

test("no getter, unsupported method, panel file call or raw error can supply an owner", () => {
    let calls = 0;
    const trap = () => { calls++; throw Error("PRIVATE"); };
    const target = Object.create({GetBindingForKey: trap});
    Object.defineProperty(target, "GetBindingForKey", {get: trap});
    target.QueryCommand = target.LoadKeyValuesFile = trap;
    const bindings = Object.defineProperty({}, "i", {get: trap});
    const api = fixture({Input: {config: {bindings}, GetCommandForKey() { throw Error("PRIVATE"); }}},
        [{id: "slot", obj: target}]);
    assert.deepEqual(api.read(), {});
    assert.deepEqual(api.both().map, {});
    assert.equal(calls, 0);
});
