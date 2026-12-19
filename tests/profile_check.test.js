const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, read} = require("./panorama.js");
const script = read("profile_check.js");
const control = "cfg/amk_j44_control.vcfg", absent = "cfg/amk_j44_absent.vcfg";
const bare = "user_keys.vcfg", local = "cfg/user_keys_0_slot0.vcfg", legacy = "cfg/user_keys.vcfg";
const marker = '"config"\n{\n\t"amk_control" "j44"\n\t"bindings"\n\t{\n\t\t"b" "+amk44_marker"\n\t}\n}\n';
const jump = "+in_mantle";
const sample = '"config"\r\n{\r\n\t"bindings"\r\n\t{\r\n\t\t"i"  "+in_mantle"\r\n\t\t"l"  "+in_mantle"\r\n\t}\r\n}\r\n';

function run({globals = {}, lexical = "", setup, between, outside} = {}) {
    const lines = [], queue = [];
    const window = new Panel("Window");
    if (!outside) window.AddClass("InHideout");
    const hud = new Panel("Hud", window), root = new Panel("Hideout", hud);
    const $ = {GetContextPanel: () => root, Schedule: (s, fn) => queue.push(fn), Msg: s => lines.push(s)};
    const env = {$, ...globals};
    setup?.(env, hud, window);
    vm.runInNewContext(lexical + "\n" + script, env);
    for (let i = 0; queue.length; i++) {
        assert.ok(i < 605, "must finish");
        queue.shift()();
        if (!i) between?.(env, hud, window);
    }
    assert.ok(lines.every(s => s.startsWith("[Jump] J44 ")));
    const output = lines.join("\n");
    assert.doesNotMatch(output, /private|amk44_marker|in_mantle|say secret/i);
    return output;
}

function files(data, overrides) {
    const entries = {[control]: marker, [local]: data, ...overrides};
    const calls = [];
    return {calls, FileToString(path) { this.calls.push(path); return entries[path]; }};
}

function steam(data) {
    const calls = [];
    return {
        calls,
        FileExists(path) { calls.push(path); return path === bare; },
        GetFileSize(path) { calls.push(path); return path === bare ? data.length : 0; }
    };
}

test("empty game surfaces distinguish no reader from an empty binding table", () => {
    const log = run();
    assert.match(log, /context=true parser=true/);
    assert.match(log, /readers=0 stores=0 caches=0/);
    assert.match(log, /result=no-reader$/);
    assert.match(run({globals: {FileSystem: files({bindings: {}})}}), /result=saved-none$/);
});

test("full KV1, two controls before reads, fixed paths and reversed second pass", () => {
    const reader = files("\ufeff// profile\n" + sample);
    const log = run({globals: {FileSystem: reader}});
    assert.deepEqual(reader.calls, [control, absent, local, bare, legacy, control, absent, legacy, bare, local]);
    assert.match(log, /FileSystem.FileToString.slot=keys-i,l/);
    assert.match(log, /result=saved-keys-i,l$/);
});

test("lexical globals can expose either a service or the file function itself", () => {
    for (const lexical of ["const FileSystem = api;", "const LoadKeyValues = api.FileToString.bind(api);"]) {
        const api = files({config: {bindings: {P: "say secret", b: jump, SCANCODE25: " +IN_MANTLE "}}});
        assert.match(run({globals: {api}, lexical}), /result=saved-keys-b,v$/);
    }
});

test("every supported key pair survives a mixed scancode and name round trip", () => {
    const scan = "abcdefghijklmnopqrstuvwxyz1234567890";
    const keys = [...scan, "space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"];
    let pairs = 0;
    for (const [index, a] of keys.entries()) {
        const id = index < scan.length ? "scancode" + (index + 4) : a;
        for (const b of keys.slice(index + 1)) {
            const text = '"config" { "bindings" { "' + id + '" "+in_mantle" "' + b + '" "+in_mantle" } }';
            const output = run({globals: {FileSystem: files(text)}});
            assert.ok(output.endsWith("result=saved-keys-" + [a, b].sort().join(",")), output);
            pairs++;
        }
    }
    assert.equal(pairs, 903);
});

test("a nested service exposing a second name for one function runs it once per path", () => {
    const data = files({bindings: {scancode42: jump, MWHEELUP: jump}});
    const reader = new Proxy(data, {get: (target, name) => name === "LoadKeyValuesFile" ?
        target.FileToString : name === "FileToString" ? null : target[name]});
    const $ = Object.create({FileSystem: reader});
    const log = run({globals: {Engine: $}});
    assert.equal(data.calls.length, 10);
    assert.match(log, /Engine.FileSystem.LoadKeyValuesFile.slot=keys-backspace,mwheelup/);
    assert.match(log, /result=saved-keys-backspace,mwheelup$/);
});

test("native storage methods are hints only, even on a HUD child", () => {
    let calls = 0;
    const log = run({setup(env, hud) {
        const child = new Panel("Example", hud);
        child.paneltype = "CitadelExample";
        child.GetProfileStorage = () => { calls++; };
        const other = new Panel("Ignore", hud);
        other.paneltype = "CitadelPopupSettings";
        other.GetUserConfig = () => { calls++; };
        hud.Children = undefined;
        hud.GetChildCount = () => 2;
        hud.GetChild = i => [child, other][i];
    }});
    assert.equal(calls, 0);
    assert.match(log, /CitadelExample.GetProfileStorage/);
    assert.doesNotMatch(log, /CitadelPopupSettings/);
    assert.match(log, /result=no-reader$/);
});

test("fixed service config and legacy cache agree without invoking inherited getters", () => {
    const globals = {ProfileStorage: {config: {bindings: {i: jump, L: jump}}}, KeyValueCache: {[legacy]: sample}};
    const log = run({globals, lexical:
        'Object.defineProperty(Object.prototype, "FileToString", {get() { $.Msg("unexpected getter"); }});'});
    assert.match(log, /caches=2/);
    assert.match(log, /result=saved-keys-i,l$/);
});

test("no user files after failed controls, including ignored names and cached fallback", () => {
    for (const replacement of [{[control]: sample}, {[control]: marker.replace('"+amk44_marker"', '"wrong"')},
        {[control]: null}, {[absent]: marker}, {[absent]: sample}]) {
        const reader = files(sample, replacement);
        const log = run({globals: {FileSystem: reader}});
        assert.ok(reader.calls.every(path => path === control || path === absent));
        assert.doesNotMatch(log, /saved-|keys-i,l/);
    }
});

test("Steam storage metadata is distinct from content, native buffer reads never run", () => {
    const store = steam("x".repeat(95));
    let touched = 0;
    store.FileRead = store.ReadSteamRemoteStorageFile = store.ReadFile = () => { touched++; };
    const log = run({globals: {Steam: {RemoteStorage: store}}});
    assert.equal(touched, 0);
    assert.match(log, /Steam.RemoteStorage.metadata=bytes-95/);
    assert.match(log, /result=no-table$/);
    assert.deepEqual(store.calls, Array(2).fill(["amk_j44_absent.vcfg", "amk_j44_absent.vcfg", bare, bare]).flat());
});

test("Steam-only text route checks the negative control, size and exact returned contents", () => {
    const store = steam(sample);
    const reads = [];
    store.FileToString = name => { reads.push(name); return name === bare ? sample : null; };
    assert.match(run({globals: {ISteamRemoteStorage: store}}), /result=saved-keys-i,l$/);
    assert.deepEqual(reads, ["amk_j44_absent.vcfg", bare, "amk_j44_absent.vcfg", bare]);
    store.GetFileSize = name => name === bare ? sample.length + 1 : 0;
    assert.match(run({globals: {SteamRemoteStorage: store}}), /size-mismatch/);
    store.FileToString = () => sample;
    assert.match(run({globals: {SteamRemoteStorage: store}}), /false-positive/);
    store.FileExists = () => true;
    assert.match(run({globals: {SteamRemoteStorage: store}}), /failed-control/);
});

test("a fixed profile cache can be inspected without opening arbitrary keys or getters", () => {
    let accesses = 0;
    const trap = {get() { accesses++; throw Error("private"); }};
    const cache = Object.create(null, {
        "user_keys.vcfg": {value: {config: {bindings: {I: jump, scancode15: jump}}}},
        "user_keys.vcfg_lastclouded": trap, LoadKeyValuesFile: trap,
        FileToString: trap, user_keys: trap, ServerProfile: trap
    });
    const log = run({globals: {KeyValueCache: cache}, setup({$}) {
        Object.defineProperty($, "SteamRemoteStorage", trap);
    }});
    assert.equal(accesses, 0);
    assert.match(log, /caches=1/);
    assert.match(log, /result=saved-keys-i,l$/);
});

test("a changed profile, disappeared service or contradictory paths never give a stable result", () => {
    const globals = {FileSystem: files(sample)};
    assert.match(run({globals, between(env) { env.FileSystem = files({bindings: {b: jump}}); }}), /result=changed$/);
    assert.match(run({globals, between(env) { env.FileSystem = null; }}), /result=changed$/);
    for (const data of [{bindings: {b: jump}}, {bindings: {}}]) {
        const log = run({globals: {FileSystem: files(sample, {[bare]: data})}});
        assert.match(log, /result=disagreement$/);
    }
});

test("malformed, ambiguous, truncated and over-capacity data cannot supply a pair", () => {
    const bindings = {i: jump, l: jump};
    for (const input of [
        sample + "junk", sample.slice(0, -3), sample + sample, '#base "private"\n' + sample,
        sample.replace('"l"', '"I"'), sample.replace('"l"', '"K"'), sample.replace('"l"', '"scancode12"'),
        " ".repeat(65536) + sample, {config: {bindings}, CONFIG: {}}, {bindings, Bindings: {}},
        {bindings: new Map([["i", jump]])}, {bindings: {...bindings, scancode012: "+jump"}},
        {bindings: {...bindings, "i\0": "+jump"}}, {bindings: {...bindings, m: jump}},
        {bindings: {...bindings, mouse2: jump}}, {bindings: {...bindings, x: jump + "; say secret"}},
        {bindings: {...bindings, space: "private", scancode44: "private"}},
        {bindings: {...bindings, get x() { throw Error("private"); }}}
    ]) {
        const log = run({globals: {FileSystem: files(input)}});
        assert.match(log, /result=inconclusive$/, log);
    }
});

test("no matching commands, filenames, or quantities alone can identify a key", () => {
    const log = run({globals: {FileSystem: files({bindings: {i: "+jump", l: "-in_mantle", p: "say secret"}})}});
    assert.match(log, /result=saved-none$/);
});

test("neither an inactive Hideout nor a change of HUD permits a second pass", () => {
    const reader = files(sample), globals = {FileSystem: reader};
    assert.match(run({globals, outside: true}), /stop=outside$/);
    assert.equal(reader.calls.length, 0);
    assert.match(run({globals, between(env, hud, window) { window.RemoveClass("InHideout"); }}), /stop=left$/);
    assert.equal(reader.calls.length, 5);
});

test("no commands, UI edits, file writes, input hooks or console readers", () => {
    assert.doesNotMatch(script, /DispatchEvent|ConsoleCommand|CreatePanel|SetPanelEvent|RegisterEventHandler|SetHasClass|FileWrite|WriteFile|\.text\b|eval\(|new Function/);
    assert.doesNotMatch(script, /\b95\b|["']i,l["']/);
});
