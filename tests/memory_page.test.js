const {test} = require("node:test");
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const {page, storage, url, local, html, script} = require("./slot_page");
const account = "a".repeat(32);
const name = "amk.slots." + account + ".mantle";

function open(disk, options) {
    const panel = page(disk, options);
    assert.match(panel.document.title, /^AMK1:ready:[0-9a-f]{16}$/);
    const base = options?.initial ?? url;
    const token = panel.document.title.split(":")[2];
    let next = 10000000;
    function prefix(id) { return "AMK1:" + token + ":" + id + ":"; }
    function request(data, id, profile = account) {
        return base + "#" + prefix(id) + profile + ":mantle:" + data;
    }
    function check(data, expected, profile) {
        const id = next++;
        assert.equal(panel.send(request(data, id, profile)), prefix(id) + expected);
        assert.equal(panel.window.location.href, base);
    }
    return {...panel, prefix, request, check};
}

test("the v1 page pins only the reviewed inline script and restricts outbound requests", () => {
    const digest = createHash("sha256").update(script).digest("base64");
    const policy = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.equal(policy, "default-src 'none'; script-src 'sha256-" + digest + "'; base-uri 'none'; form-action 'none'");
    assert.match(html, /<meta name="referrer" content="no-referrer">/);
    assert.equal(html.match(/<script\b/gi).length, 1);
    assert.doesNotMatch(html, /(?:src|href)\s*=|fetch\(|sendBeacon|XMLHttpRequest|WebSocket|serviceWorker|console\./i);
});

test("local resources require no profile or record access to announce browser availability", () => {
    const disk = storage();
    for (const initial of [local, "file:///C:/Program%20Files/Deadlock/panorama/amk-v1.html",
        "file:///game/citadel/panorama/amk-v1.html"]) {
        open(disk, {initial});
        for (const p of [page(disk, {initial, denied: true}), page(null, {initial})]) {
            assert.equal(p.document.title, "AMK1:denied");
        }
    }
    assert.deepEqual(disk.calls, []);
});

test("packaged and resolved hostless paths strip fragments, ignore reloads and preserve order", () => {
    for (const initial of [local, "file:///C:/Games/Deadlock/panorama/amk-v1.html"]) {
        const disk = storage();
        const p = open(disk, {initial});
        const req = p.request("W:0:c:v", 12345678);
        const reload = page(disk, {initial: req});
        assert.equal(reload.document.title, "AMK1:reloaded");
        assert.equal(reload.window.location.href, initial);
        assert.equal(reload.send(req), "AMK1:reloaded");
        assert.deepEqual(disk.calls, []);
        p.check("R", "READ:0:-:-");
        p.check("W:0:mouse4:v", "ACK:1:mouse4:v");
        open(disk, {initial}).check("R", "READ:1:mouse4:v");
        p.window.history.replaceState = () => { throw Error("private"); };
        assert.equal(p.send(p.request("W:1:-:-", 22222222)), "AMK1:denied");
        assert.equal(disk.records.get(name), "1:1:mouse4:v");
    }
});

test("network shares, unrelated files, extra paths, queries and other protocols are ignored", () => {
    const disk = storage();
    for (const initial of ["file://share/panorama/amk-v1.html", "file:////share/panorama/amk-v1.html",
        "file:///panorama/amk-j52.html", "file:///game/amk-v1.html", "file://{resources}/sub/amk-v1.html",
        "file://{resources}/amk-v1.html", "file://other/amk-v1.html", "file:///panorama/amk-v1.html?a", local + "?",
        "https://example.test/panorama/amk-v1.html", "s2r://panorama/amk-v1.html"]) {
        assert.equal(page(disk, {initial}).document.title, "AMK1:page", initial);
    }
    assert.deepEqual(disk.calls, []);
});

test("embedded, opened, redirected or reloaded documents cannot access storage", () => {
    const disk = storage();
    const req = open(disk).request("W:0:v:b", 12345678);
    const reloaded = page(disk, {initial: req});
    assert.equal(reloaded.document.title, "AMK1:reloaded");
    assert.equal(reloaded.window.location.href, url);
    assert.equal(reloaded.send(req), "AMK1:reloaded");
    for (const options of [{embedded: true}, {opener: {}}, {initial: url + "?query"},
        {initial: url.replace("https:", "http:")}, {initial: url.replace("v1", "j52")},
        {initial: url.replace("ghempy53", "other")}, {crypto: null}]) {
        assert.equal(page(disk, options).send(req), "AMK1:page");
    }
    assert.deepEqual(disk.calls, []);
});

test("wrong document, schema, action, profile or challenge cannot issue a write", () => {
    const disk = storage(), p = open(disk);
    const request = p.request("W:0:v:b", 12345678);
    const ready = p.document.title;
    for (const bad of [open(disk).request("W:0:v:b", 12345678), request.replace("AMK1", "AMK2"),
        request.replace("mantle", "jump"), request.replace("mantle", "mantle%3AR"),
        request.replace(account, ""), request.replace(account, "x".repeat(32)),
        request.replace(account, account + "b"), request.replace(account, "default"),
        request.replace(":12345678:", ":123:"), request + "b".repeat(150)]) {
        assert.equal(p.send(bad), ready);
    }
    assert.deepEqual(disk.calls, []);
    p.check("R", "READ:0:-:-");
    const before = p.document.title;
    assert.equal(p.send(p.request("W:0:v:b", 10000000)), before, "reused request ID");
    assert.deepEqual(disk.calls, [["get", name]]);
});

test("a clean read is passive and a fresh document restores only that account's ordered pair", () => {
    const disk = storage();
    disk.records.set("amk.j52.probe.v1", "3=93214,4=23456");
    const first = open(disk);
    first.check("R", "READ:0:-:-");
    assert.deepEqual(disk.calls, [["get", name]]);
    first.check("W:0:v:b", "ACK:1:v:b");
    assert.deepEqual(disk.calls.slice(1), [["get", name], ["set", name, "1:1:v:b"], ["get", name]]);
    const other = "b".repeat(32);
    const second = open(disk);
    second.check("R", "READ:0:-:-", other);
    second.check("W:0:mouse5:mwheelup", "ACK:1:mouse5:mwheelup", other);
    const restarted = open(disk);
    restarted.check("R", "READ:1:v:b");
    restarted.check("R", "READ:1:mouse5:mwheelup", other);
    assert.equal(disk.records.get("amk.j52.probe.v1"), "3=93214,4=23456");
    assert.equal(disk.records.size, 3);
});

test("replacement, reordering, compaction and clear survive restart and reject stale writers", () => {
    const disk = storage(), old = open(disk), p = open(disk);
    old.check("R", "READ:0:-:-");
    p.check("W:0:space:backspace", "ACK:1:space:backspace");
    old.check("W:0:c:g", "STALE");
    p.check("W:1:backspace:space", "ACK:2:backspace:space");
    p.check("W:2:mouse3:space", "ACK:3:mouse3:space");
    p.check("W:3:mouse3:mwheeldown", "ACK:4:mouse3:mwheeldown");
    p.check("W:4:mwheeldown:-", "ACK:5:mwheeldown:-");
    old.check("R", "READ:5:mwheeldown:-");
    p.check("W:5:-:-", "ACK:6:-:-");
    for (const rev of [0, 5, 7]) old.check("W:" + rev + ":b:c", "STALE");
    assert.equal(disk.records.get(name), "1:6:-:-");
    open(disk).check("R", "READ:6:-:-");
    assert.equal(disk.calls.filter(([op]) => op === "set").length, 6);
});

test("all 43 supported key identities round trip in either slot", () => {
    const disk = storage(), p = open(disk);
    const keys = [..."abcdefghijklmnopqrstuvwxyz0123456789", "space", "backspace",
        "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"];
    let rev = 0;
    for (const key of keys) {
        for (const other of keys) {
            if (key === other) continue;
            p.check("W:" + rev + ":" + key + ":" + other, "ACK:" + (++rev) + ":" + key + ":" + other);
            p.check("R", "READ:" + rev + ":" + key + ":" + other);
        }
    }
});

test("malformed messages, duplicate keys and gaps are rejected before storage access", () => {
    const disk = storage(), p = open(disk);
    for (const request of ["", "R:1", "X:0:b:v", "W:0:b", "W:0:b:v:-", "W:0::v", "W:0:-:v",
        "W:0:v:v", "W:0:space:space", "W:00:v:b", "W:1000000000:v:b", "W:-1:v:b", "W:1e2:v:b",
        "W:0:mouse1:v", "W:0:v:mouse6", "W:0:V:b", "W:0:scancode1:b", "W:0:%61:b", "W:0:v:cmd"]) {
        p.check(request, "INVALID");
    }
    assert.deepEqual(disk.calls, []);
});

test("bad or incompatible records cannot be retrieved or overwritten", () => {
    for (const raw of ["", "private", "1:1:v", "2:1:v:b", "1:0:-:-", "1:1:v:v", "1:1:-:v",
        "1:1:v:b\n", "1:01:v:b", "1:1:mouse1:v", "1:1:v:b:other", "x".repeat(1000)]) {
        const disk = storage(), p = open(disk);
        disk.records.set(name, raw);
        p.check("R", "INVALID");
        p.check("W:1:-:-", "INVALID");
        assert.deepEqual(disk.calls, [["get", name], ["get", name]]);
        assert.equal(disk.records.get(name), raw);
    }
    const disk = storage();
    disk.records.set(name, "1:999999999:v:b");
    open(disk).check("W:999999999:-:-", "STALE");
    assert.equal(disk.records.get(name), "1:999999999:v:b");
});

test("storage failure and lost readback yield no ACK, leak or retry", () => {
    function fail() { throw Error("private detail"); }
    for (const failure of ["getter", "read", "write", "reread", "ignored", "mismatch"]) {
        const disk = storage(), p = open(disk);
        const save = disk.setItem;
        let writes = 0;
        if (failure === "getter") Object.defineProperty(p.window, "localStorage", {get: fail});
        if (failure === "read") disk.getItem = fail;
        disk.setItem = (k, v) => {
            writes++;
            if (failure === "write") fail();
            if (failure !== "ignored") save(k, failure === "mismatch" ? "private" : v);
            if (failure === "reread") disk.getItem = fail;
        };
        p.check("W:0:b:c", ["ignored", "mismatch"].includes(failure) ? "MISMATCH" : "DENIED");
        assert.equal(writes, ["getter", "read"].includes(failure) ? 0 : 1);
    }
});

test("Web Locks serialize operations across documents without queueing busy writes", async () => {
    const disk = storage();
    let busy = false;
    const locks = {
        async request(key, options, callback) {
            assert.equal(key, name);
            assert.equal(options.ifAvailable, true);
            if (busy) return callback(null);
            busy = true;
            try { return await callback({}); }
            finally { busy = false; }
        }
    };
    const a = open(disk, {locks}), b = open(disk, {locks});
    const write = a.send(a.request("W:0:v:b", 11111111));
    const race = b.send(b.request("W:1:-:-", 22222222));
    assert.equal(await write, a.prefix(11111111) + "ACK:1:v:b");
    assert.equal(await race, b.prefix(22222222) + "STALE");
    assert.equal(await b.send(b.request("R", 33333333)), b.prefix(33333333) + "READ:1:v:b");
    locks.request = async () => { throw Error("private"); };
    assert.equal(await a.send(a.request("W:1:-:-", 44444444)), a.prefix(44444444) + "DENIED");
    assert.equal(disk.records.get(name), "1:1:v:b");
});
