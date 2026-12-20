// Simulate the Settings host. Browser support and its backing store are assumptions
// here. Each launch gets a fresh JS context and only the supplied disk survives.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {runInNewContext} = require("node:vm");
const source = readFileSync(__dirname + "/../src/slot_probe.js", "utf8");
const page = readFileSync(__dirname + "/../src/amk-j52.html", "utf8").match(/<script>([\s\S]*?)<\/script>/)[1];
const bundled = "s2r://panorama/amk-j52.html";
const hosted = "https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-j52.html";

function launch({persistentStorage, optional = true, visible = true} = {}) {
    const messages = [], frames = [], pending = [], attributes = {};
    const panel = {
        visible, IsValid: () => true, GetParent: () => null,
        BHasClass: c => c === "SettingsPopupVisible",
        GetAttributeString: k => attributes[k] || "",
        SetAttributeString(k, v) { attributes[k] = v; }
    };
    const $ = {
        persistentStorage,
        Schedule: (delay, fn) => pending.push(fn),
        Msg: s => messages.push(s.replace("[Jump] J52 storage ", "")),
        RegisterEventHandler(event, frame, fn) {
            if (!optional && event !== "HTMLTitle") throw Error("unknown");
            frame[event] = fn;
        },
        CreatePanel(type, parent, id, props) {
            const frame = {
                type, parent, props, urls: [], style: {}, closed: false,
                SetAcceptsFocus(value) { this.focus = value; },
                SetURL(url) { this.urls.push(url); },
                IsValid() { return !this.closed; },
                DeleteAsync() { this.closed = true; },
                title(s) { this.HTMLTitle(this, s); }
            };
            frames.push(frame);
            return frame;
        }
    };
    const run = runInNewContext(source + "\njumpSlotProbe", {$});
    run(panel);
    return {panel, messages, frames, reopen: () => run(panel), tick(n = 1) {
        while (n-- && pending.length) pending.shift()();
    }};
}

function storage() {
    const disk = new Map();
    return {disk, getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v)};
}

// Use the real page's title and hashchange handler rather than fabricating a success.
function deliver(frame, localStorage) {
    const document = {}, window = {localStorage, location: {hash: ""}};
    window.top = window.self = window;
    window.addEventListener = (event, fn) => { window[event] = fn; };
    runInNewContext(page, {window, document});
    frame.title(document.title);
    frame.title(document.title);
    assert.equal(frame.urls.length, 2, "duplicate ready sent more than one request");
    assert.ok(frame.urls[1].startsWith(frame.urls[0] + "#AMK52:"));
    window.location.hash = frame.urls[1].slice(frame.urls[0].length);
    window.hashchange();
    frame.title(document.title);
    frame.title(document.title);
}

for (const route of ["native", "bundled", "https"]) {
    test("J52 " + route + " keeps the same ordered numbers across isolated contexts", () => {
        const disk = storage();
        let pair;
        for (const phase of ["NEW", "FOUND"]) {
            const u = launch({persistentStorage: route === "native" ? disk : null, visible: false});
            u.tick(3);
            assert.deepEqual([u.frames.length, disk.disk.size], [0, pair ? 1 : 0]);
            u.panel.visible = true;
            u.tick();
            if (route === "https") {
                const first = u.frames[0];
                first.HTMLURLChanged(first, "about:blank");
                u.tick(16);
                assert.ok(first.closed);
                first.title("AMK52:ready");
                assert.deepEqual(first.urls, [bundled]);
                assert.ok(u.messages.includes("bundled=BLANK"));
            }
            if (route !== "native") {
                const f = u.frames.at(-1);
                assert.equal(f.type, "CitadelHTMLPanel");
                assert.equal(f.parent, u.panel);
                assert.deepEqual([f.hittest, f.hittestchildren, f.focus], [false, false, false]);
                assert.deepEqual({...f.props}, {acceptsfocus: "false", hittest: "false", hittestchildren: "false"});
                assert.deepEqual(f.urls, [route === "https" ? hosted : bundled]);
                deliver(f, disk);
                assert.ok(f.closed);
            }
            const reported = disk.getItem("amk.j52.probe.v1");
            assert.match(reported, /^3=[6-9]\d{4},4=[1-4]\d{4}$/);
            pair ??= reported;
            assert.equal(reported, pair);
            const before = u.messages.slice();
            u.reopen();
            u.tick(100);
            assert.deepEqual(u.messages, before);
            assert.equal(u.frames.length, ["native", "bundled", "https"].indexOf(route));
            assert.equal(u.messages.at(-1), route + "=" + phase + " " + pair);
        }
    });
}

test("J52 ignores echoed URLs and stale titles, refuses mismatched acknowledgements", () => {
    const u = launch({optional: false});
    const p = u.frames[0];
    p.title("AMK52:ready");
    const [path, token, pair] = p.urls[1].split("#")[1].split(":");
    p.title(p.urls[1]);
    p.title(path + ":00000000:FOUND:" + pair);
    assert.equal(p.closed, false);
    const different = pair === "3=60000,4=10000" ? "3=60001,4=10000" : "3=60000,4=10000";
    p.title(path + ":" + token + ":NEW:" + different);
    assert.equal(u.messages.at(-1), "bundled=BAD_REPLY");
    const remote = u.frames[1];
    remote.title("AMK52:ready");
    remote.title(remote.urls[1].split("#")[1].split(":3=")[0] + ":FOUND:private");
    assert.equal(u.messages.at(-1), "https=BAD_REPLY");
    assert.doesNotMatch(u.messages.join(" "), /private|NEW|FOUND/);
});

test("J52 closing Settings cancels pending work and a late ready cannot start a fallback", () => {
    const u = launch();
    u.panel.visible = false;
    u.frames[0].title("AMK52:ready");
    u.tick(100);
    assert.equal(u.frames.length, 1);
    assert.deepEqual(u.frames[0].urls, [bundled]);
    assert.equal(u.messages.at(-1), "bundled=CLOSED");
    assert.ok(u.frames[0].closed);
});

test("J52 reports reload and timeout independently of a denied or invalid native record", () => {
    for (const prior of ["malformed", "denied"]) {
        const disk = storage();
        if (prior === "denied") disk.getItem = () => { throw Error("private"); };
        else disk.setItem("amk.j52.probe.v1", prior);
        const u = launch({persistentStorage: disk});
        u.frames[0].title("AMK52:ready");
        u.frames[0].title("AMK52:reloaded");
        u.tick(100);
        assert.deepEqual(u.messages, [prior === "denied" ? "native=DENIED" : "native=INVALID",
            "bundled=RELOADED", "https=TIMEOUT"]);
        assert.deepEqual([...disk.disk.values()], prior === "denied" ? [] : [prior]);
        assert.ok(u.frames.every(f => f.closed));
    }
});
