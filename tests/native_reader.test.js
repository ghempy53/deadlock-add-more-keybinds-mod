const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {execFileSync} = require("node:child_process");
const {Panel} = require("./panorama.js");

// Exercise the actual assembly, including reused profile and SDK helpers.
// All methods in the fixture are simulated. No game or player files are read.
const source = execFileSync("python3", ["-B", "-c",
    "import build; print(build.discovery_reader(native=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});
const script = new vm.Script('"use strict";\n' + source + '\nmakeJumpReader;');
const jump = "+in_mantle", pair = {i: jump, l: jump};
const arrows = {UPARROW: "+turnup", LEFTARROW: "+turnleft"};
const command = data => key => data[key] ?? "";

function run({globals = {}, panels = [], beforeRepeat, valid = () => true, lexical} = {}) {
    const lines = [], queue = [], results = [];
    const context = vm.createContext(globals);
    context.$ ??= {};
    if (!("GetContextPanel" in context.$)) context.$.GetContextPanel = () => {};
    context.$.Schedule = (seconds, fn) => queue.push({seconds, fn});
    if (lexical) vm.runInContext(lexical, context);
    const reader = script.runInContext(context)(line => lines.push(line));
    reader.twice(() => panels, ["space", "j"], valid, status => results.push(status));
    if (queue.length) {
        assert.equal(queue.length, 1);
        const {seconds, fn} = queue.shift();
        assert.equal(seconds, 0.5);
        beforeRepeat?.(context);
        fn();
    }
    assert.equal(queue.length, 0);
    assert.ok(results.length <= 1);
    const log = lines.join("\n");
    assert.doesNotMatch(log, /private|secret|in_mantle|amk44_marker/i);
    return {status: results[0], log};
}

test("no reader, a verified empty answer and a failed self-check stay distinct", () => {
    const none = run();
    assert.equal(none.status, "no-reader");
    assert.match(none.log, /self context=true nested=true parser=true lookup=true/);
    assert.match(none.log, /pass=2 byKey=0 jobs=0/);
    assert.equal(run({globals: {GetBindingForKey: command(arrows)}}).status, "saved-none");
    const failed = run({globals: {$: {GetContextPanel: null}, Input: {config: {bindings: pair}}}});
    assert.equal(failed.status, "inconclusive");
    assert.match(failed.log, /failure=controls/);
    assert.doesNotMatch(failed.log, /pass=1/);
});

test("non-enumerated $.Input receiver accepts scancodes alone for both controls and assignments", () => {
    const calls = [];
    const data = {scancode82: "+turnup", SCANCODE80: "+turnleft", SCANCODE12: jump,
        scancode15: "  +IN_MANTLE  ", scancode7: "say secret"};
    const input = new Proxy({GetCommandForKey(key) {
        if (this !== input) throw Error("wrong receiver");
        calls.push(key);
        return data[key] ?? false;
    }}, {ownKeys: () => []});
    const out = run({globals: {$: {Input: input}}});
    assert.equal(out.status, "saved-keys-i,l");
    assert.match(out.log, /keyReader=\$\.Input.GetCommandForKey arrows=0\/2 .*scanOnly=3/);
    assert.deepEqual(calls.filter(k => k === "SCANCODE12" || k === "scancode15"),
        ["SCANCODE12", "scancode15", "scancode15", "SCANCODE12"]);
});

test("a lexical key reader can return a mixture of aliases and the known native pair", () => {
    const api = command({downarrow: "+turndown", SCANCODE79: "+turnright", I: jump, i: "+IN_MANTLE",
        SCANCODE15: jump, SPACE: jump, scancode13: jump});
    const out = run({globals: {api}, lexical: "const GetBindingForKey = api;"});
    assert.equal(out.status, "saved-keys-i,l");
    assert.match(out.log, /arrows=1\/1 .*overlap=2 outcome=keys-i,l/);
    // A saved table cannot have the native pair silently removed from it.
    assert.equal(run({globals: {Input: {config: {bindings: {...pair, j: jump}}}}}).status, "inconclusive");
});

test("only the second native control has a reader and neither panel nor child services read files", () => {
    let unwanted = 0;
    const trap = () => { unwanted++; };
    const first = new Panel("PrimaryBinding"), last = new Panel("SecondaryBinding");
    first.paneltype = last.paneltype = "Panel";
    first.Input = {FileToString: trap};
    last.LoadKeyValues = last.LookupInputMapping = trap;
    last.GetBindingForKey = command({...arrows, b: jump, v: jump});
    const out = run({panels: [{id: "first", obj: first}, {id: "last", obj: last}]});
    assert.equal(out.status, "saved-keys-b,v");
    assert.match(out.log, /pass=2 keyReader=last.GetBindingForKey/);
    assert.match(out.log, /files pass=2 readers=0/);
    assert.equal(unwanted, 0);
});

test("shadowing getters and unfamiliar methods are never invoked, errors stay private", () => {
    let unwanted = 0;
    const trap = () => { unwanted++; throw Error("private"); };
    const glyph = Object.create({GetCommandForKey: trap});
    Object.defineProperty(glyph, "GetCommandForKey", {get: trap});
    glyph.QueryInputBindings = trap;
    const api = Object.defineProperty({}, "Input", {get: trap});
    const out = run({globals: {$: api}, panels: [{id: "glyph", obj: glyph}]});
    assert.equal(out.status, "no-reader");
    assert.match(out.log, /glyph.GetCommandForKey\?/);
    assert.equal(unwanted, 0);
    const broken = run({globals: {InputAPI: {GetBindingForKey() { throw Error("secret"); }}}});
    assert.equal(broken.status, "inconclusive");
    assert.match(broken.log, /outcome=error/);
});

test("one physical arrow, invented key hits or inconsistent aliases cannot calibrate", () => {
    for (const [data, reason] of [
        [{uparrow: "+turnup", SCANCODE82: "+turnup"}, "controls-failed"],
        [{...arrows, amk46_missing: "+other"}, "false-positive"],
        [{...arrows, scancode82: "+other"}, "ambiguous"]
    ]) {
        const calls = [];
        const out = run({globals: {GetCommandForKey(key) { calls.push(key); return data[key]; }}});
        assert.equal(out.status, "inconclusive");
        assert.ok(out.log.includes("outcome=" + reason));
        assert.ok(!calls.includes("i"));
    }
});

test("ambiguous, malformed and excess key responses fail closed", () => {
    for (const [extra, reason] of [
        [{I: "+other"}, "ambiguous"], [{scancode12: "+other"}, "ambiguous"],
        [{i: jump + ";say private"}, "ambiguous"], [{b: jump}, "overflow"],
        [{i: {}}, "error"], [{i: "\nprivate"}, "error"], [{i: "x".repeat(1025)}, "error"]
    ]) {
        const out = run({globals: {GetBindingForKey: command({...arrows, ...pair, ...extra})}});
        assert.equal(out.status, "inconclusive");
        assert.ok(out.log.includes("outcome=" + reason));
    }
});

test("a file and an engine reader must agree, including verified empty results", () => {
    for (const bindings of [pair, {}, {b: jump, v: jump}]) {
        const files = [];
        const out = run({globals: {Input: {GetBindingForKey: command({...arrows, ...pair})},
            FileSystem: {FileToString(path) {
                files.push(path);
                if (path === "cfg/amk_j44_control.vcfg")
                    return '"config" { "amk_control" "j44" "bindings" { "b" "+amk44_marker" } }';
                if (path === "cfg/user_keys_0_slot0.vcfg") return {config: {bindings}};
                return null;
            }}}});
        assert.equal(files.length, 10);
        assert.equal(out.status, bindings === pair ? "saved-keys-i,l" : "disagreement");
    }
});

test("one changed or missing source on the repeat invalidates the result", () => {
    for (const change of [env => delete env.Input, env => { env.Input.config.bindings = {v: jump}; }]) {
        const out = run({globals: {Input: {config: {bindings: pair}}}, beforeRepeat: change});
        assert.equal(out.status, "changed");
    }
});

test("an inactive layout drops the callback before or after the scheduled read", () => {
    for (const activeCount of [0, 1]) {
        let checks = 0;
        const out = run({globals: {Input: {config: {bindings: pair}}}, valid: () => ++checks <= activeCount});
        assert.equal(out.status, undefined);
        assert.ok(out.log.includes(activeCount ? "stop=inactive-after-repeat" : "stop=inactive-before-repeat"));
    }
});

test("too many candidate readers skip all lookup jobs", () => {
    let calls = 0;
    const panels = Array.from({length: 9}, (_, i) => ({
        id: "field" + i, obj: {GetCommandForKey() { calls++; }}
    }));
    const out = run({panels});
    assert.equal(out.status, "limit");
    assert.equal(calls, 0);
});

function indexed(other = [], keys = ["SCANCODE15", "I"]) {
    const table = {"+turnup": ["UPARROW"], "+turnleft": ["LEFTARROW"],
        [jump]: keys, "+jump": other};
    return {calls: [], Key_LookupBindingEx(action, user, index, controller) {
        this.calls.push([action, user, index, controller]);
        return table[action]?.[index] ?? null;
    }};
}

test("indexed lookup walks to the end twice and normalizes the SDK result", () => {
    const engine = indexed(["Z"]);
    const out = run({globals: {EngineClient: engine}});
    assert.equal(out.status, "saved-keys-i,l");
    assert.match(out.log, /EngineClient.Key_LookupBindingEx=keys-i,l/);
    assert.deepEqual(engine.calls.filter(call => call[0] === jump).map(call => call.slice(1)),
        [0, 1, 2, 0, 1, 2].map(i => [-1, i, 0]));
});

test("a complete indexed lookup can include both native and both extra keys", () => {
    const engine = indexed([], ["SPACE", "J", "I", "SCANCODE15"]);
    const out = run({globals: {EngineClient: engine}});
    assert.equal(out.status, "saved-keys-i,l");
    assert.equal(engine.calls.filter(call => call[0] === jump).length, 10);
});

test("the separate Jump action must not hide an overlap behind an invalid or incomplete list", () => {
    for (const other of [["I"], ["I", "I"], ["I", {}], ["I", "B", "J"]]) {
        const out = run({globals: {Engine: indexed(other)}});
        assert.equal(out.status, "inconclusive", JSON.stringify(other));
    }
});

test("button lookup uses a separate converter, requires an inverse and reverses the repeat", () => {
    const names = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890", "UPARROW", "LEFTARROW", "SPACE",
        "BACKSPACE", "MOUSE3", "MOUSE4", "MOUSE5", "MWHEELUP", "MWHEELDOWN"];
    for (const good of [true, false]) {
        const codes = [];
        const table = {...arrows, SPACE: jump, J: jump, I: jump, L: jump, D: "say secret"};
        const InputSystem = {
            StringToButtonCode: name => names.indexOf(name) + 150,
            ButtonCodeToString: code => good ? names[code - 150] : "A"
        };
        const GameUIFuncs = {GetBindingForButtonCode(code) {
            codes.push(code);
            return table[names[code - 150]] ?? "";
        }};
        const out = run({globals: {InputSystem, GameUIFuncs}});
        assert.equal(out.status, good ? "saved-keys-i,l" : "inconclusive");
        assert.equal(codes.length, good ? 90 : 0);
        if (good) assert.deepEqual(codes.slice(2, 45), codes.slice(47).reverse());
        else assert.match(out.log, /conversion-failed/);
    }
});

test("lexical services and a config on a live field have independent readers", () => {
    const data = {config: {bindings: pair}};
    const out = run({panels:[{id:"primary", obj:{InputService:data}}],
        lexical: 'const GameUIService = {InputAPI: {config: {bindings:{i:"+in_mantle",l:"+in_mantle"}}}};'});
    assert.equal(out.status, "saved-keys-i,l");
    assert.match(out.log, /primary.InputService.config=keys-i,l/);
    assert.match(out.log, /GameUIService.InputAPI.config=keys-i,l/);
});

test("a blocked profile descriptor is visible even with zero readers", () => {
    const Input = new Proxy({}, {getOwnPropertyDescriptor(obj, k) {
        if (k === "user_keys") throw Error("private");
    }});
    const out = run({globals:{Input}});
    assert.equal(out.status, "no-reader");
    assert.match(out.log, /files pass=2 readers=0 stores=0 caches=0 blocked=1/);
});
