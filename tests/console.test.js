const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { Panel, read } = require("./panorama.js");

const channel = "ClientUI_FireOutput";
const id = "AMK_123_456";
const ask = "amk.jump.ask:" + id;
const ready = "amk.jump.ready:" + id;
const begin = "[Console] " + id + "_BEGIN";
const end = "[Console] " + id + "_END";
const binding = key => '[Console] [Player 0] : "' + key + '" = "+in_mantle"';

function bridge(available = () => true) {
    const engine = new Panel("EngineConsole");
    const panel = new Panel("ConsolePanel", engine);
    const log = new Panel("ConsoleLog", new Panel("MainContents", panel));
    const text = new Panel("ConsoleText", log);
    Object.defineProperty(text, "text", {get() { throw Error("No console history reads"); }});
    const messages = [], timers = [], handlers = new Map();
    let request;
    vm.runInNewContext(read("jump_console.js"), {$: {
        GetContextPanel: () => panel,
        RegisterForUnhandledEvent(event, fn) {
            assert.equal(event, channel);
            assert.equal(request, undefined);
            request = fn;
        },
        RegisterEventHandler(event, target, fn) {
            if (!available(event, target)) throw Error("unsupported event");
            handlers.set(target.id + event, fn);
            return fn;
        },
        UnregisterEventHandler(event, target, fn) {
            if (handlers.get(target.id + event) === fn) handlers.delete(target.id + event);
        },
        Schedule(delay, fn) {
            assert.ok(delay > 0 && delay <= 1);
            timers.push(fn);
        },
        DispatchEvent(event, message) {
            assert.equal(event, channel, "the console script cannot execute engine commands");
            if (message.startsWith("amk.jump.ready:")) assert.ok(handlers.size);
            messages.push(message);
            request(message);
        }
    }});
    return {request, messages, timers, handlers};
}

test("the console waits for a request and returns at most four distinct Jump keys", () => {
    const b = bridge();
    for (const msg of [null, {}, "other_mod", ready, ask + ";quit"]) b.request(msg);
    assert.equal(b.handlers.size, 0);
    assert.deepEqual(b.messages, []);
    b.request(ask);
    b.request(ask);
    assert.deepEqual(b.messages, [ready]);
    const emit = b.handlers.get("EngineConsolePostConsoleText");
    emit(0, binding("x"), begin, binding("i"), binding("I"));
    emit([binding("L"), binding("q"), binding("SPACE"), binding("p"), end].join("\r\n"));
    assert.deepEqual(b.messages, [ready, "amk.jump.keys:" + id + ":i|l|q|space"]);
    assert.equal(b.handlers.size, 0);
    emit(begin, binding("k"), end);
    b.request(ask);
    assert.equal(b.messages.length, 2);
});

test("a single available panel event accepts only whitelisted local Jump bindings", () => {
    const b = bridge((event, target) => event === "AddQueuedConsoleText" && target.id === "ConsoleText");
    b.request(ask);
    const emit = b.handlers.get("ConsoleTextAddQueuedConsoleText");
    emit(begin, binding("j").replace("Player 0", "Player 1"), "chat " + binding("p"),
        binding("t").replace("mantle", "mantle;quit"), binding("mouse1"), binding("scancode99"),
        binding("scancode15"), binding("MOUSE4"), end);
    assert.deepEqual(b.messages, [ready, "amk.jump.keys:" + id + ":l|mouse4"]);
    assert.equal(b.handlers.size, 0);
});

test("missing listeners, empty output, stale markers or timeouts never return keys", () => {
    const missing = bridge(() => false);
    missing.request(ask);
    assert.deepEqual(missing.messages, []);
    for (const lines of [[begin, end], ["AMK_1_2_BEGIN", binding("i"), end], [begin, binding("i")]]) {
        const b = bridge();
        b.request(ask);
        const emit = b.handlers.get("ConsoleLogPostConsoleText");
        emit(...lines);
        b.timers[0]();
        emit(end);
        assert.equal(b.handlers.size, 0);
        assert.deepEqual(b.messages, [ready]);
    }
});

test("a newer request supersedes the old listener and its timeout", () => {
    const b = bridge();
    b.request(ask);
    const old = b.handlers.get("ConsolePanelPostConsoleText");
    old(begin, binding("a"));
    b.request("amk.jump.ask:AMK_124_123");
    b.timers[0]();
    old(end);
    b.handlers.get("ConsolePanelPostConsoleText")("AMK_124_123_BEGIN", binding("l"), "AMK_124_123_END");
    assert.deepEqual(b.messages, [ready, "amk.jump.ready:AMK_124_123", "amk.jump.keys:AMK_124_123:l"]);
    assert.equal(b.handlers.size, 0);
});
