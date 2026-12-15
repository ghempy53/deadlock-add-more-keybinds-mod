// Feed the real Jump script simulated Panorama output. These tests check
// parsing and UI behavior, not which readers a specific game build exposes.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ui, Panel } = require("./panorama.js");

const result = key => '[Console] [Player 0] : "' + key + '" = "+in_mantle"';
const label = (u, slot) => u.row.FindChildTraverse("AMKKey" + slot).FindChildTraverse("KeyboardLetter")?.text;

function lookup(initial = "", options = {}) {
    let output;
    const listeners = new Map();
    const clock = {time: 0, now() { return this.time; }};
    const u = ui(initial, "J", {
        Date: clock,
        setup(root) {
            if (options.events) return;
            output = new Panel("ConsoleText", root);
            output.text = result("k") + "\n"; // old history is never authoritative
        },
        $: options.events ? {
            RegisterForUnhandledEvent(name, handler) {
                listeners.set(name, handler);
                return handler;
            },
            UnregisterForUnhandledEvent(name, handler) {
                assert.equal(handler, listeners.get(name));
                listeners.delete(name);
            }
        } : {}
    });
    function respond(lines, complete = true) {
        const [begin, query, end] = u.commands.slice(-3);
        assert.equal(query, "key_findbinding +in_mantle");
        assert.match(begin, /^echo AMK_\d+_\d+_BEGIN$/);
        assert.equal(end, begin.replace("_BEGIN", "_END"));
        const chunk = ["[Console] " + begin.slice(5), ...lines];
        if (complete) chunk.push("[Console] " + end.slice(5));
        if (output) output.text += chunk.join("\r\n") + "\n";
        else for (const line of chunk) listeners.get("PostConsoleText")?.(0, line);
        u.tick(0.45);
    }
    function hover() {
        clock.time += 6000;
        u.row.handlers.onmouseover();
    }
    return { ...u, respond, listeners, hover };
}

test("the Windows F7 result fills the row and popup automatically and hides both pluses", () => {
    const u = lookup();
    u.respond(['[Console] [Player 0] : "i" = "+in_mantle"', '[Console] [Player 0] : "l" = "+in_mantle"']);
    assert.deepEqual([label(u, 3), label(u, 4)], ["I", "L"]);
    assert.equal(u.extra.BHasClass("AMKAvailable"), false);
    const d = u.open();
    assert.deepEqual([d.face(3), d.face(4)], ["I", "L"]);
    assert.equal(d.find("AMKPlus3").visible || d.find("AMKPlus4").visible, false);
    assert.equal(d.dialog.BHasClass("AMKRecording"), false);
    d.click("CancelBinding");
    assert.equal(u.commands.length, 3);
});

test("one extra jumps straight to slot four and only the newly confirmed key is bound", () => {
    const u = lookup();
    u.respond([result("l")]);
    assert.equal(u.extra.GetAttributeString("slot"), "4");
    const d = u.clickPlus();
    assert.equal(d.face(3), "L");
    assert.ok(d.find("AMKBinding4").BHasClass("Active"));
    d.type("I");
    d.click("AMKConfirm");
    assert.deepEqual(u.commands.slice(3), ['bind "i" "+in_mantle"']);
    assert.deepEqual([label(u, 3), label(u, 4)], ["L", "I"]);
});

test("live events only accept exact local Jump commands and release listeners after lookup", () => {
    const u = lookup("", {events: true});
    u.respond([
        result("j"), result("SPACE"), result("k").replace("Player 0", "Player 1"),
        result("q").replace('mantle"', 'mantle; quit"'), "chat " + result("p"),
        'bind "z" "+in_mantle"', result("w").replace("mantle", "mantle_extra"),
        result("scancode15"), result("l"), result("MOUSE4"), result("x")
    ]);
    assert.equal(u.listeners.size, 0);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|mouse4");
    assert.ok(u.row.FindChildTraverse("AMKKey4").FindChildTraverse("MouseButtonImage").BHasClass("MouseButton4"));
    assert.equal(u.commands.length, 3);
});

test("an empty result is distinct from incomplete, unsupported, or failed lookup", () => {
    const u = lookup("l|i");
    u.respond([result("x")], false);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    u.hover();
    u.respond(["Unknown command: key_findbinding"]);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    u.hover();
    u.respond([]);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "|");
    assert.equal(u.extra.GetAttributeString("slot"), "3");
    assert.ok(!u.commands.some(cmd => /^(un)?bind /.test(cmd)));
    const missing = ui("l|", "J", {$: {
        RegisterForUnhandledEvent() { throw Error("no such event"); },
        UnregisterForUnhandledEvent() {},
        LoadKeyValuesFile() { throw Error("no such file"); }
    }});
    assert.equal(label(missing, 3), "L");
    assert.deepEqual(missing.commands, []);
});

test("saved KeyValues are optional and restricted to the player's Jump bindings", () => {
    const paths = [];
    const u = ui("", "J", {$: {
        LoadKeyValuesFile(path) {
            paths.push(path);
            return {config: {bindings: {j: "+in_mantle", k: "+use", scancode12: "+in_mantle",
                scancode15: "+in_mantle", q: "+in_mantle;quit"}}};
        }
    }});
    assert.deepEqual(paths, ["cfg/user_keys_0_slot0.vcfg"]);
    assert.deepEqual([label(u, 3), label(u, 4)], ["I", "L"]);
    assert.deepEqual(u.commands, []);
});

test("refresh retains slot order and tracks console changes without writing keys", () => {
    const u = lookup("l|i");
    u.respond([result("i"), result("l")]);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
    u.hover();
    u.respond([result("i")]);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "i|");
    assert.equal(label(u, 3), "I");
    assert.equal(u.extra.GetAttributeString("slot"), "4");
    assert.equal(u.commands.length, 6);
});

test("a late lookup never replaces a draft, nor a newer confirmed edit", () => {
    for (const confirm of [true, false]) {
        const u = lookup("l|", {events: true});
        const d = u.clickPlus();
        d.type("I");
        const commands = u.commands.slice();
        if (confirm) d.click("AMKConfirm");
        const emit = u.listeners.get("PostConsoleText");
        emit(commands[0].slice(5), result("k"), commands[2].slice(5));
        u.tick(0.4);
        assert.equal(u.listeners.size, 0);
        assert.equal(u.root.GetAttributeString("amk_jump_keys"), confirm ? "l|i" : "l|");
        if (!confirm) {
            assert.equal(d.face(4), "I");
            d.click("CancelBinding");
        }
    }
});

test("no console output stops listening and preserves the current labels", () => {
    const u = lookup("l|", {events: true});
    u.tick(1);
    assert.equal(u.listeners.size, 0);
    assert.equal(label(u, 3), "L");
    assert.equal(u.commands.length, 3);
});

test("a native console panel can deliver results without a readable text property", () => {
    const handlers = new Map();
    const u = ui("", "J", {
        setup(root) {
            const owner = new Panel("DevConsole", root);
            owner.AddClass("ConsolePanel");
            const main = new Panel("MainContents", owner);
            new Panel("ConsoleText", new Panel("ConsoleLog", main)).text = undefined;
        },
        $: {
            RegisterEventHandler(name, target, callback) {
                handlers.set(target.id + name, callback);
                return callback;
            },
            UnregisterEventHandler(name, target, callback) {
                assert.equal(handlers.get(target.id + name), callback);
                handlers.delete(target.id + name);
            }
        }
    });
    const emit = handlers.get("DevConsolePostConsoleText");
    emit(u.commands[0].slice(5), "> key_findbinding +in_mantle", result("i"), u.commands[2].slice(5));
    u.tick(1);
    assert.equal(handlers.size, 0);
    assert.equal(label(u, 3), "I");
    assert.equal(u.extra.GetAttributeString("slot"), "4");
});

test("a stale saved file never wins over session edits or a successful live result", () => {
    const paths = [];
    const u = ui("", "J", {$: {
        LoadKeyValuesFile(path) {
            paths.push(path);
            if (path.includes("slot0")) throw Error("unavailable");
            return {bindings: {l: "+in_mantle"}};
        }
    }, Date: {now: () => paths.length * 10000}});
    assert.deepEqual(paths, ["cfg/user_keys_0_slot0.vcfg", "cfg/user_keys.vcfg"]);
    const d = u.clickPlus();
    d.type("I");
    d.click("AMKConfirm");
    u.row.handlers.onmouseover();
    assert.equal(paths.length, 2);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "l|i");
});
