const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const code = fs.readFileSync(path.join(__dirname, "../src/file_check.js"), "utf8");
const marker = "cfg/amk_j35_probe.vcfg";
const missing = "cfg/amk_j35_absent.vcfg";
const candidates = ["cfg/user_keys_0_slot0.vcfg", "cfg/user_keys.vcfg", "user_keys.vcfg"];
const control = { config: { amk_control: "j35" } };

function start({ dashboard = false, visible = true, methods = {}, globals = {} } = {}) {
    const jobs = [], logs = [];
    let alive = true;
    const panel = Object.freeze({
        FindChildTraverse: id => id === (dashboard ? "Dashboard" : "MantleBinder") ? {} : null,
        BHasClass: name => name === "Hidden" ? !visible : name === "SettingsPopupVisible" && visible,
        IsValid: () => alive
    });
    const $ = Object.freeze({
        GetContextPanel: () => panel,
        Msg: msg => logs.push(msg),
        Schedule: (delay, run) => jobs.push({ delay, run }),
        ...methods
    });
    vm.runInNewContext(code, { $, ...globals }, { timeout: 500 });
    assert.equal(logs.length, 0);
    function tick() {
        const job = jobs.shift();
        job.run();
        return job.delay;
    }
    return { tick, jobs, logs, close: () => { alive = false; }, open: () => { visible = true; } };
}

test("J35 samples a preloaded Settings panel again on first visible open, then stops", () => {
    const visit = start({ visible: false });
    visit.tick();
    assert.match(visit.logs[0], /settings-hidden exists/);
    for (let i = 0; i < 15; ++i) assert.equal(visit.tick(), 1);
    assert.equal(visit.logs.length, 2);
    visit.open();
    visit.tick();
    assert.match(visit.logs[2], /J35 settings exists/);
    assert.equal(visit.jobs.length, 0);
    const idle = start({ visible: false });
    for (let i = 0; i <= 300; ++i) idle.tick();
    assert.equal(idle.logs.length, 2);
    assert.equal(idle.jobs.length, 0);
});

test("J35 separates visible paths from readable data and never treats existence as an assignment", () => {
    const paths = [];
    const visit = start({ methods: { BImageFileExists(path) {
        paths.push(path);
        if (path === missing) return false;
        if (path === "cfg/citadel_hero_settings.lst") throw Error("private exception");
        return true;
    } } });
    assert.equal(visit.tick(), 0.25);
    assert.ok(paths.includes(marker) && paths.includes("cfg/user_keys_0_slot0.vcfg_lastclouded"));
    assert.ok(candidates.every(file => paths.includes(file)));
    assert.ok(paths.every(file => !file.includes("..") && !/^(?:https?:|[/\\])/.test(file)));
    assert.match(visit.logs[0], /J35 settings exists .*marker=1 missing=0 .*hero=error slot=1 user=1 bare=1/);
    assert.equal(visit.logs[1], "[Jump] J35 settings globals=yes readers=0 hints=-");
    assert.equal(visit.jobs.length, 0);
});

test("J35 tests both controls before reading any profile and rejects a resolver returning the same file", () => {
    for (const [positive, negative, expected] of [
        [null, null, "marker-miss"], [{ bindings: { i: "+in_mantle" } }, null, "marker-miss"],
        [control, control, "missing-ambiguous"], [control, "error", "missing-error"],
        ["error", null, "marker-error"]
    ]) {
        const paths = [];
        const visit = start({ methods: { LoadKeyValuesFile(file) {
            paths.push(file);
            const result = file === marker ? positive : negative;
            if (result === "error") throw Error("private path");
            return result;
        } } });
        visit.tick();
        assert.deepEqual(paths, positive === control ? [marker, missing] : [marker]);
        assert.ok(visit.logs[1].endsWith(expected));
        assert.doesNotMatch(visit.logs.join(" "), /private|\+in_mantle/);
    }
});

test("J35 samples the dashboard twice, uses fresh counts, and keeps the three file results independent", () => {
    let active = false;
    const paths = [];
    const api = Object.create({ LoadKeyValues(file) {
        paths.push(file);
        if (file === marker) return control.config;
        if (file === missing) return {};
        if (file === candidates[0]) return active ? { config: { bindings: {
            I: "+in_mantle", L: " +IN_MANTLE ", x: "+jump", extra: "+in_mantle; echo secret"
        } } } : null;
        if (file === candidates[1]) return { bindings: { i: "toggle r_indirectlighting", l: "toggle r_lightingonly" } };
        throw Error("private path");
    } });
    const visit = start({ dashboard: true, globals: { panorama: api } });
    assert.equal(visit.tick(), 0.25);
    assert.match(visit.logs[1], /dashboard panorama.LoadKeyValues calibrated slot=missing user=entries-2\/mantle-0 bare=error/);
    active = true;
    assert.equal(visit.tick(), 6);
    assert.match(visit.logs[4], /dashboard-late panorama.LoadKeyValues calibrated slot=entries-4\/mantle-2 user=entries-2\/mantle-0 bare=error/);
    assert.equal(visit.jobs.length, 0);
    assert.deepEqual(paths, Array(2).fill([marker, missing, ...candidates]).flat());
    assert.doesNotMatch(visit.logs.join(" "), /private|secret|toggle|\+in_mantle|cfg\//i);
});

test("J35 skips untrusted getters, arrays and oversized maps, and only lists unknown APIs", () => {
    let touched = 0;
    const unsafe = () => { touched++; throw Error("private data"); };
    const trap = Object.defineProperty({}, "command", { enumerable: true, get: unsafe });
    const maps = [trap, [], Object.fromEntries(Array.from({ length: 1025 }, (_, i) => [i, ""]))];
    const api = Object.defineProperty({
        ReadSteamRemoteStorageFile: unsafe,
        LoadKeyValuesFile: file => file === marker ? control : file === missing ? null :
            { bindings: maps[candidates.indexOf(file)] }
    }, "GetCommandForKey", { get: unsafe });
    const visit = start({ globals: { Game: api } });
    visit.tick();
    assert.match(visit.logs[1], /slot=shape user=shape bare=oversize/);
    assert.match(visit.logs[2], /readers=1 hints=Game.ReadSteamRemoteStorageFile/);
    assert.equal(touched, 0);
});

test("J35 counts engine results separately, without exposing a single assignment or requiring I and L", () => {
    const keys = [];
    function read(key) {
        keys.push(key);
        return ({ b: "+in_mantle", v: "+in_mantle", x: "+in_mantle; private", z: "+jump" })[key];
    }
    const visit = start({ methods: { GetCommandForKey: read }, globals: { Input: { GetBindingForKey: read } } });
    visit.tick();
    assert.equal(keys.length, 43);
    assert.equal(new Set(keys).size, 43);
    assert.match(visit.logs[1], /GetCommandForKey nonempty-4\/mantle-2/);
    assert.match(visit.logs[2], /readers=1 hints=-/);
    assert.doesNotMatch(visit.logs.join(" "), /private|\+jump|\+in_mantle/);
});

test("J35 stops when the layout closes and does not install input, event or command hooks", () => {
    assert.doesNotMatch(code, /DispatchEvent|Register|CreatePanel|SetAttribute|CitadelConCommand|AsyncWebRequest|\.text\b/);
    for (const closeEarly of [true, false]) {
        const visit = start({ dashboard: true });
        if (!closeEarly) visit.tick();
        const before = visit.logs.slice();
        visit.close();
        visit.tick();
        assert.deepEqual(visit.logs, before);
        assert.equal(visit.jobs.length, 0);
    }
});

test("J35 counts a partial engine scan even when earlier key lookups fail", () => {
    const visit = start({ methods: { GetBindingForKey(key) {
        if (key === "a") throw Error("No binding");
        if (key === "b") return {};
        return key === "l" ? "+in_mantle" : null;
    } } });
    visit.tick();
    assert.match(visit.logs[1], /nonempty-1\/mantle-1\/errors-1\/invalid-1/);
});
