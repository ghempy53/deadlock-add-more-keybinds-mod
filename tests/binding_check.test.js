const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { ui, Panel, glyph, script } = require("./panorama.js");

const build = check => execFileSync("python3", ["-B", "-c",
    "import build, sys; sys.stdout.buffer.write(build.script_source(" + (check ? "True" : "False") + "))"
], { cwd: path.join(__dirname, "../tools"), encoding: "utf8" });
const experiment = build(true);
const response = key => '[Console] [Player 0] : "' + key + '" = "+in_mantle"';
const observed = [response("i"), response("l")];

// Simulate possible recipients separately. Windows has only confirmed the
// content printed in F7, not that an event sends it to any of these listeners.
function client({output, available, setup, cached, extra, second = "J"} = {}) {
    const listeners = new Set(), sent = [], history = [];
    let requests = 0, start;
    function register(event, cb, panel) {
        const name = (panel ? panel.id + "." : "") + event;
        if (available && !available.includes(name)) throw Error("unavailable");
        const handle = { name, cb };
        listeners.add(handle);
        history.push(handle);
        return handle;
    }
    function fire(name, ...args) {
        for (const s of listeners) if (s.name === name) s.cb(...args);
    }
    const u = ui(cached, second, {
        ...extra,
        setup(root) {
            for (const id of ["AMKMantleKeys", "AMKMantleMulti"]) {
                const kb = new Panel("KeyboardBindingComponent", new Panel(id, root.FindChildTraverse("PopupSettings")));
                for (const [slot, key] of [["MainBind","SPACE"],["SecondaryBind",second]]) {
                    glyph(kb, slot, key);
                    kb.FindChild(slot).AddClass("KeyboardGlyph");
                }
            }
            setup?.(root);
        },
        $: {
            RegisterForUnhandledEvent: register,
            UnregisterForUnhandledEvent: (e, h) => listeners.delete(h),
            RegisterEventHandler: (e, p, cb) => register(e, cb, p),
            UnregisterEventHandler: (e, p, h) => listeners.delete(h),
            DispatchEvent(name, command) {
                sent.push([name, command]);
                if (command === "key_findbinding +in_mantle") requests++;
                if (/_BEGIN$/.test(command)) start = "[Console] " + command.slice(5);
                if (/_END$/.test(command)) {
                    const end = "[Console] " + command.slice(5);
                    output?.({fire, start, end, requests});
                }
            }
        }
    }, experiment);
    return Object.assign(u, {sent, history, listeners, hover: () => u.row.handlers.onmouseover(),
        check() {
            assert.equal(listeners.size, 0);
            for (const [event, command] of sent) {
                assert.equal(event, "CitadelConCommand");
                assert.match(command, /^(?:echo AMK_\d+_\d+_1(?:_2)?_(?:BEGIN|END)|key_findbinding \+in_mantle)$/);
            }
            return u.root.GetAttributeString("amk_jump_keys", "");
        }
    });
}

function batch(lines = observed, name = "JSConsoleOutput") {
    return ({fire, start, end}) => fire(name, 0, [start, ...lines, end].join("\r\n"));
}

test("normal build excludes the lookup experiment byte for byte", () => {
    assert.equal(build(false), script);
    assert.doesNotMatch(script, /key_findbinding|JSConsoleOutput/);
});

test("visible Settings automatically queries once and shows verified extras in the row and both editors", () => {
    const c = client({
        setup(root) {
            root.FindChildTraverse("MantleBinder").actuallayoutheight = 48;
            root.FindChildTraverse("PopupSettings").actuallayoutwidth = 1152;
            root.FindChildTraverse("PopupSettings").AddClass("SettingsPopupVisible");
        },
        output: batch()
    });
    c.tick(0.41);
    assert.equal(c.root.GetAttributeString("amk_jump_keys"), "");
    c.tick(1);
    assert.equal(c.check(), "i|l");
    assert.equal(c.extra.BHasClass("AMKAvailable"), false);
    for (const [slot, key] of [[3,"I"],[4,"L"]]) {
        assert.equal(c.last.FindChild("AMKSlot" + slot).FindChildTraverse("KeyboardLetter").text, key);
    }
    for (const button of [c.primary, c.secondary]) {
        const d = button.handlers.onactivate();
        assert.deepEqual([d.face(3), d.face(4)], ["I","L"]);
        d.click("CancelBinding");
    }
    c.last.FindChild("AMKSlot4").handlers.onactivate();
    assert.deepEqual([c.rowEditor.face(3), c.rowEditor.face(4)], ["I","L"]);
    c.rowEditor.click("AMKCancel");
    c.hover(); c.tick(2);
    assert.equal(c.sent.length, 6);
    assert.equal(c.check(), "i|l");
});

test("the existing EngineConsole can supply individual lines even if unhandled events never fire", () => {
    const c = client({
        setup(root) { new Panel("EngineConsole", root); },
        available: ["EngineConsole.PostConsoleText"],
        output({fire,start,end,requests}) {
            const lines = [response("P"), response("scancode36"), response("space"), response("j")];
            for (const line of [start, ...(requests === 1 ? lines : lines.reverse()), end]) {
                fire("EngineConsole.PostConsoleText", "Console", line);
            }
        }
    });
    assert.equal(c.sent.length, 0);
    c.hover(); c.tick(1);
    assert.equal(c.check(), "7|p");
});

test("failed delivery leaves working keys alone and a late response cannot change the row", () => {
    const c = client();
    c.hover(); c.tick(1); c.hover();
    assert.equal(c.sent.length, 3);
    for (const s of c.history) s.cb([c.sent[0][1].slice(5), ...observed, c.sent[2][1].slice(5)].join("\n"));
    assert.equal(c.check(), "");
    assert.ok(c.messages.some(m => m.includes("[Jump] Lookup no-reply")));
    assert.ok(c.extra.BHasClass("AMKAvailable"));
});

test("missing listeners, hidden Settings, and session edits cause no queries", () => {
    for (const opts of [{available: []}, {cached:"p|7"}, {cached:"|"},
        {setup(root) { root.FindChildTraverse("PopupSettings").AddClass("Hidden"); }}]) {
        const c = client(opts);
        c.hover(); c.tick(2);
        assert.equal(c.check(), opts.cached || "");
        assert.deepEqual(c.sent, []);
    }
});

test("query boundaries, player, command and slot capacity are mandatory", () => {
    for (const output of [
        batch(['[Player 1] : "k" = "+in_mantle"']),
        batch(['[Player 0] : "f" = "+in_mantle; other"']),
        batch([...observed,response("o")]), batch([...observed,response("scancode999")]),
        ({fire,start,end}) => { fire("JSConsoleOutput", start, ...observed); fire("PostConsoleText", end); },
        ({fire,start,end}) => fire("JSConsoleOutput", start+"x",...observed,end),
        ({fire,start,end}) => fire("JSConsoleOutput", ...observed,start,end),
        args => { batch()(args); batch([response("p")], "PostConsoleText")(args); },
        args => batch(args.requests === 1 ? observed : [response("k")])(args)
    ]) {
        const c = client({output});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "");
    }
});

test("lookup cannot replace an active draft, old row, changed native key or confirmed edit", () => {
    for (const change of [
        c => c.clickPlus(), c => c.open(), c => c.row.DeleteAsync(),
        c => { c.row.FindChildTraverse("KeyboardLetter").text = "W"; },
        c => c.settings.AddClass("Hidden"),
        c => { c.root.SetAttributeString("amk_jump_keys","k|"); }
    ]) {
        const c = client({output:batch()});
        c.hover(); c.tick(0.45);
        change(c);
        const expected = c.root.GetAttributeString("amk_jump_keys");
        c.tick(1);
        assert.equal(c.check(), expected);
    }
});

test("no room for a native conflict and no unrelated console or property values in logs", () => {
    let reads = 0;
    const Game = Object.defineProperty({}, "GetKeyBinding", {get() { reads++; return "private"; }});
    const c = client({
        setup(root) {
            const other = new Panel("Other", root.FindChildTraverse("SettingsBody"));
            other.AddClass("BindingRow");
            glyph(other, "keyboardMainGlyph", "I");
        },
        output: batch(["unrelated private text", ...observed]), extra: {Game}
    });
    c.hover(); c.tick(1);
    assert.equal(c.check(), "");
    assert.equal(reads, 0);
    assert.ok(c.messages.some(m => m.includes("native-conflict") && m.includes("Game.GetKeyBinding")));
    assert.doesNotMatch(c.messages.join(" "), /private/);
});

test("preloaded layouts with a size do not start listening until Settings is visible", () => {
    const c = client({setup(root) {
        root.FindChildTraverse("MantleBinder").actuallayoutheight = 48;
        root.FindChildTraverse("PopupSettings").actuallayoutwidth = 1152;
    }});
    c.tick(4);
    assert.deepEqual(c.sent, []);
    assert.deepEqual(c.history, []);
});

test("partial, oversized and empty replies cannot be combined with a successful stream", () => {
    for (const partial of [
        ({fire,start}) => fire("PostConsoleText",start,response("p")),
        ({fire,start,end}) => fire("PostConsoleText",start,"x".repeat(8193),end),
        batch([], "PostConsoleText")
    ]) {
        const c = client({output(args) { batch()(args); partial(args); }});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "");
    }
});

test("removing a previously detected key rechecks ownership before any edits", () => {
    for (const mode of ["changed", "cancelled", "edited", "missing", "unchanged"]) {
        const c = client({output(args) {
            if (args.requests <= 2) return batch()(args);
            if (mode === "missing") return;
            batch(mode === "changed" ? [response("l")] : observed)(args);
        }});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "i|l");
        c.last.FindChild("AMKSlot3").handlers.onactivate();
        const d = c.rowEditor;
        d.click("AMKClear3");
        d.click("AMKConfirm");
        c.tick(0.42);
        if (mode === "cancelled") d.click("AMKCancel");
        if (mode === "edited") d.click("AMKClear4");
        c.tick(0.5);
        assert.equal(c.listeners.size, 0);
        const writes = c.sent.filter(([,command]) => /^(un)?bind /.test(command));
        assert.deepEqual(writes, mode === "unchanged" ? [["CitadelConCommand", 'unbind "i"']] : []);
    }
});
