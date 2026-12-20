// Run the shipped inline script. A shared map models browser persistence only.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {runInNewContext} = require("node:vm");

const html = readFileSync(__dirname + "/../src/amk-j52.html", "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const key = "amk.j52.probe.v1";
const sample = "3=93214,4=23456";
const other = "3=60000,4=49999";
const request = "#AMK52:12345678:" + sample;

function openPage(disk, {initial = "", embedded = false, fail = ""} = {}) {
    const calls = [];
    const document = {title: html.match(/<title>([^<]+)<\/title>/)[1]};
    let listener;
    const window = {
        location: {hash: initial},
        addEventListener(name, fn) {
            assert.equal(name, "hashchange");
            listener = fn;
        },
        get localStorage() {
            if (fail === "getter") throw Error("private storage detail");
            return {
                getItem(k) {
                    calls.push(["get", k]);
                    if (fail === "read" || (fail === "reread" && calls.length > 1)) throw Error("blocked");
                    return disk.get(k) ?? null;
                },
                setItem(k, value) {
                    calls.push(["set", k, value]);
                    if (fail === "write") throw Error("quota");
                    if (fail !== "ignored") disk.set(k, fail === "changed" ? other : value);
                }
            };
        }
    };
    window.self = window;
    window.top = embedded ? {} : window;
    runInNewContext(script, {window, document});
    return {document, calls, send(hash) {
        window.location.hash = hash;
        listener?.();
        return document.title;
    }};
}

test("J52 page accepts one subsequent challenge, reads before writing, and preserves order on restart", () => {
    const disk = new Map([["unrelated", "untouched"]]);
    const first = openPage(disk, {initial: "#AMK52:87654321:" + other});
    assert.equal(first.document.title, "AMK52:reloaded");
    assert.deepEqual(first.calls, []);
    assert.equal(first.send(request), "AMK52:12345678:NEW:" + sample);
    assert.equal(first.send("#AMK52:00000001:" + other), "AMK52:12345678:NEW:" + sample);
    assert.deepEqual(first.calls, [["get", key], ["set", key, sample], ["get", key]]);
    const second = openPage(disk);
    assert.equal(second.send("#AMK52:00000001:" + other), "AMK52:00000001:FOUND:" + sample);
    assert.deepEqual(second.calls, [["get", key]]);
    assert.deepEqual([...disk], [["unrelated", "untouched"], [key, sample]]);
});

test("J52 page ignores framed loads, stale messages and invalid numbers", () => {
    const disk = new Map();
    const frame = openPage(disk, {embedded: true});
    assert.equal(frame.send(request), "AMK52:page");
    assert.deepEqual(frame.calls, []);
    const page = openPage(disk);
    for (const hash of ["", request.slice(1), request.replace("52", "51"),
        request.replace("12345678", "1234567"), request.replace("12345678", "123456789"),
        request.replace("12345678", "a2345678"), request.replace("3=", "3%3D"),
        request.replace("93214", "53214"), request.replace("4=23456", "4=53456"),
        request.replace("4=23456", "4=03456"), request.replace("93214", "932140"),
        request.replace("93214", "9321"), request.replace("3=", "4="), request + "\n",
        request + ":stale"]) {
        assert.equal(page.send(hash), "AMK52:ready");
    }
    assert.deepEqual(page.calls, []);
    assert.equal(page.send("#AMK52:00000000:3=99999,4=10000"), "AMK52:00000000:NEW:3=99999,4=10000");
});

test("J52 never echoes or replaces a malformed record", () => {
    for (const value of ["", "unrelated", "4=23456,3=93214", "3=23456,4=93214", sample + "\n"]) {
        const disk = new Map([[key, value]]);
        const page = openPage(disk);
        assert.equal(page.send(request), "AMK52:12345678:INVALID");
        assert.deepEqual(page.calls, [["get", key]]);
        assert.equal(disk.get(key), value);
    }
});

test("J52 reports denied or unverified storage without retrying a write", () => {
    for (const fail of ["getter", "read", "write", "reread", "ignored", "changed"]) {
        const page = openPage(new Map(), {fail});
        const status = ["ignored", "changed"].includes(fail) ? "MISMATCH" : "DENIED";
        assert.equal(page.send(request), "AMK52:12345678:" + status);
        page.send("#AMK52:11111111:" + other);
        assert.equal(page.calls.filter(([op]) => op === "set").length, ["getter", "read"].includes(fail) ? 0 : 1);
    }
});
