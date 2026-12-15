// Run Settings and F7 in separate Panorama contexts. Only the message channel
// and the simulated console output connect them, never a shared panel tree.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { ui, Panel, read } = require("./panorama.js");

const channel = "ClientUI_FireOutput";
const result = key => '[Console] [Player 0] : "' + key + '" = "+in_mantle"';

function lookup(initial = "", consoleLoaded = true) {
    const listeners = new Set();
    const handlers = new Map();
    const timers = [];
    const traffic = [];
    let now = 0;
    function output(message) {
        traffic.push(message);
        for (const fn of [...listeners]) fn(message);
    }
    const bus = {
        RegisterForUnhandledEvent(event, fn) {
            assert.equal(event, channel);
            listeners.add(fn);
            return fn;
        },
        UnregisterForUnhandledEvent(event, fn) {
            assert.equal(event, channel);
            listeners.delete(fn);
        }
    };
    if (consoleLoaded) {
        const consolePanel = new Panel("ConsolePanel", new Panel("EngineConsole"));
        const log = new Panel("ConsoleLog", new Panel("MainContents", consolePanel));
        new Panel("ConsoleText", log).text = undefined;
        vm.runInNewContext(read("jump_console.js"), {$: {
            ...bus,
            GetContextPanel: () => consolePanel,
            RegisterEventHandler(event, target, fn) {
                handlers.set(target.id + event, fn);
                return fn;
            },
            UnregisterEventHandler(event, target, fn) {
                if (handlers.get(target.id + event) === fn) handlers.delete(target.id + event);
            },
            Schedule(delay, fn) { timers.push({when: now + delay, fn}); },
            DispatchEvent(event, message) {
                assert.equal(event, channel);
                output(message);
            }
        }});
    }
    const u = ui(initial, "J", { $: bus, output, Date: {now: () => Math.round(now * 1000)} });
    function advance(seconds) {
        now += seconds;
        u.tick(seconds);
        while (timers.length && timers[0].when <= now) timers.shift().fn();
    }
    function hover() {
        advance(6);
        u.row.handlers.onmouseover();
    }
    function respond(lines, complete = true) {
        const [begin, query, end] = u.commands.filter(cmd => /^(echo |key_findbinding )/.test(cmd)).slice(-3);
        assert.match(begin, /^echo AMK_\d+_\d+_BEGIN$/);
        assert.equal(query, "key_findbinding +in_mantle");
        assert.equal(end, begin.replace("_BEGIN", "_END"));
        const emit = handlers.get("ConsoleTextPostConsoleText");
        emit(0, "[Console] " + begin.slice(5));
        emit(0, lines.join("\r\n"));
        if (complete) emit(0, "[Console] " + end.slice(5));
    }
    const label = slot => {
        const text = u.row.FindChildTraverse("AMKKey" + slot).FindChild("AMKText");
        return text?.visible ? text.FindChild("KeyboardLetter").text : undefined;
    };
    const keys = () => u.root.GetAttributeString("amk_jump_keys", "");
    return {...u, advance, hover, respond, label, keys, output, traffic, handlers, listeners};
}

test("Windows F7 I and L fill the row and native popup without writing any keys", () => {
    const u = lookup();
    const id = u.root.GetAttributeString("amk_jump_lookup", "");
    assert.deepEqual(u.traffic, ["amk.jump.ask:" + id, "amk.jump.ready:" + id]);
    u.respond(['[Console] [Player 0] : "i" = "+in_mantle"', '[Console] [Player 0] : "l" = "+in_mantle"']);
    assert.equal(u.traffic.at(-1), "amk.jump.keys:" + id + ":i|l");
    assert.deepEqual([u.label(3), u.label(4)], ["I", "L"]);
    assert.equal(u.extra.BHasClass("AMKAvailable"), false);
    const d = u.open();
    assert.deepEqual([d.face(3), d.face(4)], ["I", "L"]);
    assert.equal(d.find("AMKPlus3").visible || d.find("AMKPlus4").visible, false);
    d.click("CancelBinding");
    assert.equal(u.commands.length, 3);
    assert.equal(u.handlers.size, 0);
    assert.equal(u.listeners.size, 1, "only the console request listener remains");
});

test("one imported key leaves slot four ready for the next confirmed edit", () => {
    const u = lookup();
    u.respond([result("l")]);
    assert.equal(u.extra.GetAttributeString("slot"), "4");
    const d = u.clickPlus();
    assert.equal(d.face(3), "L");
    assert.ok(d.find("AMKBinding4").BHasClass("Active"));
    d.type("I");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands.slice(3), ['bind "i" "+in_mantle"']);
    assert.deepEqual([u.label(3), u.label(4)], ["L", "I"]);
});

test("no acknowledgement means no F7 commands, even if a matching reply arrives", () => {
    const u = lookup("l|", false);
    const id = u.root.GetAttributeString("amk_jump_lookup", "");
    u.output("amk.jump.ready:AMK_123_456");
    u.output("amk.jump.keys:" + id + ":i|x");
    u.advance(1);
    u.output("amk.jump.ready:" + id);
    assert.deepEqual(u.commands, []);
    assert.equal(u.keys(), "l|");
    assert.equal(u.listeners.size, 0);
});

test("empty, incomplete or late F7 output never erases session keys", () => {
    for (const mode of ["empty", "incomplete", "late"]) {
        const u = lookup("l|i");
        if (mode === "late") u.advance(0.8);
        u.respond(mode === "empty" ? [] : [result("x")], mode !== "incomplete");
        u.advance(1.1);
        assert.equal(u.keys(), "l|i");
        assert.equal(u.handlers.size, 0);
        assert.equal(u.listeners.size, 1);
        assert.equal(u.commands.length, 3);
    }
});

test("invalid replies and untrusted console lines cannot become keys or commands", () => {
    const u = lookup();
    const id = u.root.GetAttributeString("amk_jump_lookup", "");
    u.output("amk.jump.ready:" + id);
    for (const payload of ["", "k|", "i|l|k|f|q", "mouse1", "l;quit", "scancode98", "l|unknown"]) {
        u.output("amk.jump.keys:" + id + ":" + payload);
    }
    assert.equal(u.keys(), "");
    u.respond([
        result("k").replace("Player 0", "Player 1"), result("q").replace('mantle"', 'mantle; quit"'),
        "chat " + result("p"), 'bind "z" "+in_mantle"', result("w").replace("mantle", "mantle_extra"),
        result("scancode15"), result("l"), result("MOUSE4")
    ]);
    assert.equal(u.keys(), "l|mouse4");
    assert.ok(u.row.FindChildTraverse("AMKKey4").FindChildTraverse("MouseButtonImage").BHasClass("MouseButton4"));
    assert.equal(u.commands.length, 3);
});

test("refresh preserves order, excludes native bindings and ignores stale replies", () => {
    const u = lookup("l|i");
    u.respond([result("i"), result("l")]);
    assert.equal(u.keys(), "l|i");
    const stale = u.traffic.at(-1);
    u.hover();
    u.output(stale);
    u.respond([result("SPACE"), result("i")]);
    assert.equal(u.keys(), "i|");
    assert.equal(u.extra.GetAttributeString("slot"), "4");
    u.hover();
    u.respond([result("J"), result("l")]);
    assert.equal(u.keys(), "l|");
    assert.equal(u.commands.length, 9);
    u.hover();
    u.respond([result("SPACE"), result("j"), result("i"), result("l")]);
    assert.equal(u.keys(), "l|i", "native duplicates cannot crowd out I and L");
});

test("a late response cannot replace an open draft or a newer confirmed edit", () => {
    for (const confirm of [true, false]) {
        const u = lookup("l|");
        const d = u.clickPlus();
        d.type("I");
        if (confirm) d.click("AMKConfirm");
        u.respond([result("k")]);
        u.advance(1);
        assert.equal(u.keys(), confirm ? "l|i" : "l|");
        if (!confirm) {
            assert.equal(d.face(4), "I");
            d.click("AMKCancel");
        }
        assert.deepEqual(u.commands.slice(3), confirm ? ['bind "i" "+in_mantle"'] : []);
        assert.equal(u.listeners.size, 1);
    }
});

test("a console response during native editing leaves the draft and cached keys alone", () => {
    const u = lookup("l|");
    const d = u.open();
    d.press(4, "I");
    u.respond([result("k")]);
    assert.equal(u.keys(), "l|");
    assert.deepEqual([d.face(3), d.face(4)], ["L", "I"]);
    d.click("CancelBinding");
    assert.equal(u.commands.length, 3);
});
