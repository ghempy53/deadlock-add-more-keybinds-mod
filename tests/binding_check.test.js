const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { ui, Panel, glyph, script } = require("./panorama.js");

const build = (check, replay = false) => execFileSync("python3", ["-B", "-c",
    "import build, sys; sys.stdout.buffer.write(build.script_source(" + (check ? "True" : "False") +
    ", replay_32=" + (replay ? "True" : "False") + "))"
], { cwd: path.join(__dirname, "../tools"), encoding: "utf8" });
const experiment = build(true);
const archived = build(true, true);
const response = key => '[Console] [Player 0] : "' + key + '" = "+in_mantle"';
const observed = [response("i"), response("l")];

// Simulate possible recipients separately. Windows has only confirmed the
// content printed in F7, not that an event sends it to any of these listeners.
function client({output, available, setup, cached, extra, api, result, second = "J", onConfig, replay} = {}) {
    const configRequests = [];
    const listeners = new Set(), sent = [], history = [], modeQueries = [];
    let requests = 0, start;
    function register(event, cb, panel) {
        const name = (panel ? panel.id + "." : "") + event;
        if (available && !available.includes(name)) throw Error("unavailable");
        // The visibility listener belongs to the Settings panel. All
        // console subscriptions below must still disconnect after a query.
        if (event === "CitadelSettingsVisibilityChanged" && panel.id === "PopupSettings") {
            assert.equal(panel.handlers[event], undefined);
            panel.handlers[event] = cb;
            return;
        }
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
            ...api,
            DispatchEvent(name, command) {
                if (typeof command === "string" && command.startsWith("amk_jump_read_v32 ")) {
                    configRequests.push([name, command]);
                    return onConfig?.(...command.split(" ").slice(1).map(Number));
                }
                if (command === "citadel_use_ui_keybindings") {
                    modeQueries.push(name);
                    return;
                }
                sent.push([name, command]);
                if (command === "key_findbinding +in_mantle") {
                    requests++;
                    return result?.(requests);
                }
                if (/_BEGIN$/.test(command)) start = "[Console] " + command.slice(5);
                if (/_END$/.test(command)) {
                    const end = "[Console] " + command.slice(5);
                    output?.({fire, start, end, requests});
                }
            }
        }
    }, replay ? archived : experiment);
    return Object.assign(u, {sent, history, listeners, modeQueries, configRequests, hover: () => u.row.handlers.onmouseover(),
        check() {
            assert.equal(listeners.size, 0);
            for (const [event, cmd] of configRequests) {
                assert.equal(event, "CitadelConCommand");
                assert.match(cmd, /^amk_jump_read_v32 [1-9]\d{0,3} [1-9]\d? (?:0|[1-9]\d?)$/);
                const [tag, a, b] = cmd.split(" ").slice(1).map(Number);
                assert.ok(tag <= 4095 && a <= 43 && b <= 43 && a !== b);
            }
            for (const [event, command] of sent) {
                assert.equal(event, "CitadelConCommand");
                assert.match(command, /^(?:echo AMK_\d+_\d+_1(?:_2(?:_3)?)?_(?:BEGIN|END)|key_findbinding \+in_mantle)$/);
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
    assert.doesNotMatch(script, /key_findbinding|JSConsoleOutput|J24|AMKBindingFormats|J28|J29|J30|J31|J32|amk_jump_read|watchJumpSettings/);
});

function visibility(c, open, signal = true) {
    c.settings.SetHasClass("SettingsPopupVisible", open);
    c.settings.SetHasClass("Hidden", !open);
    if (signal) c.settings.handlers.CitadelSettingsVisibilityChanged();
}

test("J29 refreshes on every opening after a Windows-style no-reply, never on repeated focus or hover", () => {
    let send = notifications;
    const c = client({output: args => send(args)});
    c.tick(90);
    assert.equal(c.sent.length, 0);
    for (const [source, expected] of [
        [notifications, ""], [batch(), "i|l"], [notifications, "i|l"],
        [batch([response("7"),response("l")]), "l|7"], [batch([response("p")]), "p|"],
        [batch([]), "|"], [batch(), "i|l"]
    ]) {
        send = source;
        visibility(c, true);
        c.tick(1.1);
        assert.equal(c.check(), expected, c.messages.join("\n"));
        const sent = c.sent.length;
        for (let j = 0; j < 4; j++) {
            c.hover();
            c.body.handlers.onfocus();
            c.settings.handlers.ondescendantblur();
            c.settings.handlers.CitadelSettingsVisibilityChanged();
            c.tick(0.15);
        }
        const d = c.primary.handlers.onactivate();
        assert.deepEqual([d.face(3), d.face(4)], [0,1].map(i => expected.split("|")[i]?.toUpperCase() || undefined));
        d.click("CancelBinding");
        c.settings.handlers.ondescendantfocus();
        c.tick(1);
        visibility(c, false);
        c.tick(10);
        assert.equal(c.sent.length, sent);
        noHints(c);
    }
    assert.equal(c.modeQueries.length, 7);
    assert.equal(c.sent.length, 36);
    assert.equal(c.messages.filter(line => line.includes("J17 targets=")).length, 1);
    assert.match(c.messages.join("\n"), /J29 open=7 discovery=found-2/);
});

test("J29 starts the close watcher even if hover arrived before the visible class", () => {
    const c = client({available: ["JSConsoleOutput"], output: batch()});
    c.tick(1);
    c.hover();
    for (let n = 1; n <= 2; n++) {
        visibility(c, true, false);
        c.body.handlers.onfocus();
        c.tick(1);
        assert.equal(c.modeQueries.length, n);
        assert.equal(c.check(), "i|l");
        visibility(c, false, false);
        c.tick(0.35);
    }
});

test("J29 a close during Confirm cancels a delayed removal in either editor", () => {
    for (const native of [true, false]) for (const immediate of [true, false]) {
        const c = client({output:batch()});
        visibility(c,true);
        c.tick(1);
        if (!native) c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
        const editor = native ? c.open() : c.rowEditor;
        editor.click("AMKClear3");
        editor.click("AMKConfirm");
        c.tick(0.45);
        assert.equal(c.listeners.size, 3);
        if (immediate) {
            visibility(c, false);
            c.tick(0.002);
            visibility(c, true);
        } else {
            c.settings.RemoveClass("SettingsPopupVisible");
        }
        c.tick(1.3);
        assert.equal(c.check(), "i|l");
        assert.equal(c.rowEditor.dialog.BHasClass("AMKEditing"),false);
        if (!native && immediate) assert.equal(c.modeQueries.length,2);
    }
});

test("J29 live results take precedence over a stale prompt in the row and editor", () => {
    for (const [lines, expected] of [[observed,"i|l"], [[response("p"),response("7")],"7|p"]]) {
        const c = client({output:batch(lines), setup(root) {
            const kb = root.FindChildTraverse("AMKMantleMulti").FindChildTraverse("KeyboardBindingComponent");
            for (const key of ["I","L"]) {
                glyph(kb,key,key);
                kb.FindChild(key).AddClass("KeyboardGlyph");
            }
        }});
        visibility(c,true);
        c.tick(1);
        c.hover();
        const d = c.primary.handlers.onactivate();
        assert.deepEqual([d.face(3),d.face(4)], expected.toUpperCase().split("|"));
        d.click("CancelBinding");
        assert.equal(c.root.GetAttributeString("amk_jump_detected",""), expected);
        assert.equal(c.check(), expected);
    }
});

test("J29 removing a prompt-only key without live confirmation sends no unbind", () => {
    const c = client({output:notifications, setup(root) {
        const kb = root.FindChildTraverse("AMKMantleMulti").FindChildTraverse("KeyboardBindingComponent");
        glyph(kb,"I","I");
        kb.FindChild("I").AddClass("KeyboardGlyph");
    }});
    visibility(c,true);
    c.tick(1);
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.rowEditor.click("AMKClear3");
    c.rowEditor.click("AMKConfirm");
    c.tick(1);
    assert.equal(c.check(), "");
    assert.equal(c.rowEditor.dialog.BHasClass("AMKEditing"),true);
});

test("J29 removing and then manually rebinding the same key clears its discovery flag", () => {
    const c = client({output(args) { if (args.requests <= 4) batch()(args); }});
    c.hover();
    c.tick(1);
    for (const slot of [3,4]) {
        c.row.FindChildTraverse("AMKKey" + slot).handlers.onactivate();
        c.rowEditor.click("AMKClear" + slot);
        c.rowEditor.click("AMKConfirm");
        c.tick(1);
        assert.equal(c.root.GetAttributeString("amk_jump_detected", ""), "l");
        if (slot === 3) {
            c.clickPlus().type("I");
            c.rowEditor.click("AMKConfirm");
        }
    }
    assert.deepEqual(c.sent.map(([,cmd]) => cmd).filter(cmd => /^(un)?bind /.test(cmd)),
        ['unbind "i"', 'bind "i" "+in_mantle"', 'unbind "i"']);
});

test("J29 close watcher and focus fallback work without the optional visibility event", () => {
    const c = client({available: ["JSConsoleOutput"], output: batch()});
    c.tick(5);
    for (const wake of [c.body.handlers.onfocus, c.settings.handlers.ondescendantfocus]) {
        wake(); // event can precede the class change
        visibility(c, true, false);
        c.tick(1.1);
        assert.equal(c.check(), "i|l");
        visibility(c, false, false);
        c.tick(0.25);
    }
    assert.equal(c.modeQueries.length, 2);
});

test("J29 a reused layout waits for late native keys without another focus event", () => {
    const c = client({output:batch()});
    c.tick(30);
    for (let n = 1; n <= 2; n++) {
        c.row.RemoveClass("hasPrimaryBinding");
        visibility(c,true);
        c.tick(0.65);
        assert.equal(c.modeQueries.length, n-1);
        c.row.AddClass("hasPrimaryBinding");
        c.tick(1.3);
        assert.equal(c.modeQueries.length, n);
        assert.equal(c.check(), "i|l");
        visibility(c,false);
        c.tick(10);
    }
});

test("J29 closing mid-read disconnects the previous visit even on immediate reopen", () => {
    for (const delay of [0.2,0.55]) {
        let send = batch();
        const c = client({output: args => send(args)});
        visibility(c, true);
        c.tick(delay);
        assert.equal(c.listeners.size, 3);
        const stale = [...c.listeners];
        visibility(c, false);
        assert.equal(c.listeners.size, 0);
        noHints(c);
        send = batch([response("p"),response("7")]);
        visibility(c, true);
        c.tick(0.12);
        for (const listener of stale) listener.cb("old reply");
        c.tick(1);
        assert.equal(c.check(), "7|p");
        assert.equal(c.modeQueries.length, 2);
        noHints(c);
    }
});

test("J29 refresh keeps manual slot order, tracks only imported keys and ignores stale sources", () => {
    for (const [options, expected, imported] of [
        [{output:batch()}, "l|i", ""],
        [{output:batch([response("i"),response("7")])}, "i|7", "7"],
        [{output:notifications}, "l|i", ""],
        [{output:batch(["[Console] Unknown command"])}, "l|i", ""],
        [{output:batch([response("p"),response("q"),response("r")])}, "l|i", ""],
        [{output:args => batch(args.requests === 1 ? [] : observed)(args)}, "l|i", ""],
        [{api:{LoadKeyValuesFile: () => ({bindings:{p:"+in_mantle"}})}}, "l|i", ""],
        [{output:args => batch([response("p")],args.requests === 1 ? "JSConsoleOutput" : "PostConsoleText")(args),
            api:{LoadKeyValuesFile: () => ({bindings:{p:"+in_mantle"}})}}, "l|i", ""]
    ]) {
        const c = client({cached:"l|i", ...options});
        visibility(c, true);
        c.tick(1);
        assert.equal(c.check(), expected, c.messages.join("\n"));
        assert.equal(c.root.GetAttributeString("amk_jump_detected", ""), imported);
        assert.equal(c.modeQueries.length, 1);
    }
});

test("J29 opening an editor during discovery invalidates even a result arriving after Cancel", () => {
    for (const native of [true, false]) {
        const c = client({output: batch()});
        visibility(c, true);
        c.tick(0.52);
        if (native) c.primary.handlers.onactivate().click("CancelBinding");
        else c.clickPlus().click("AMKCancel");
        c.tick(1);
        assert.equal(c.check(), "");
        assert.match(c.messages.join("\n"), /J29 open=1 discovery=changed/);
    }
});

test("J29 cannot resurrect a manual clear or duplicate a promoted native key", () => {
    const c = client({cached:"|", api:{LoadKeyValuesFile: () => ({bindings:{i:"+in_mantle"}})}});
    visibility(c, true);
    c.tick(1);
    assert.equal(c.check(), "|");
    const promoted = client({cached:"i|l", output:notifications});
    visibility(promoted, true);
    promoted.tick(1);
    promoted.row.FindChildTraverse("keyboardSecondaryGlyph").FindChildTraverse("KeyboardLetter").text = "I";
    promoted.body.handlers.onfocus();
    promoted.tick(0.1);
    assert.equal(promoted.row.FindChildTraverse("AMKKey3").FindChildTraverse("KeyboardLetter").text, "L");
    promoted.row.FindChildTraverse("keyboardMainGlyph").FindChildTraverse("KeyboardLetter").text = "SHIFT";
    promoted.hover();
    const d = promoted.primary.handlers.onactivate();
    assert.deepEqual([d.face(3),d.face(4)], ["L",undefined]);
    d.click("CancelBinding");
    assert.equal(promoted.check(), "i|l");
    assert.equal(promoted.modeQueries.length, 1);
});

test("late Settings entry discovers keys without hovering Jump or changing a binding", () => {
    for (const event of ["onfocus", "onmouseover"]) {
        const c = client({setup(root) {
            const settings = root.FindChildTraverse("PopupSettings");
            settings.AddClass("Hidden");
            new Panel("SettingsContainer", settings);
        }, output: batch([response("p"), response("7")])});
        c.tick(20);
        assert.equal(c.sent.length, 0);
        c.settings.RemoveClass("Hidden");
        const enter = event === "onfocus" ? c.body : c.settings.FindChild("SettingsContainer");
        enter.handlers[event]();
        c.settings.AddClass("SettingsPopupVisible");
        c.tick(1.2);
        assert.equal(c.check(), "7|p");
        assert.deepEqual([3,4].map(n => c.row.FindChildTraverse("AMKKey" + n).FindChildTraverse("KeyboardLetter").text),
            ["7","P"]);
        for (const button of [c.primary, c.secondary]) {
            const editor = button.handlers.onactivate();
            assert.deepEqual([editor.face(3),editor.face(4)], ["7","P"]);
            editor.click("CancelBinding");
        }
        for (let i = 0; i < 10; i++) enter.handlers[event]();
        c.tick(2);
        assert.equal(c.sent.length, 6);
        assert.equal(c.check(), "7|p");
    }
});

test("a delayed Settings check cancels on close and respects an open draft", () => {
    const c = client({output: batch()});
    c.tick(1);
    c.body.handlers.onfocus();
    c.settings.AddClass("Hidden");
    c.tick(2);
    assert.equal(c.sent.length, 0);
    c.settings.RemoveClass("Hidden");
    c.settings.AddClass("SettingsPopupVisible");
    c.body.handlers.onfocus();
    const draft = c.clickPlus();
    draft.type("P");
    c.tick(2);
    assert.equal(draft.face(3), "P");
    assert.equal(c.sent.length, 0);
    draft.click("AMKCancel");
    c.body.handlers.onfocus();
    c.tick(2);
    assert.equal(c.check(), "i|l");
});

test("Settings entry places extras after the last assigned key even when the pair loads late", () => {
    for (const cached of ["", "i|l"]) {
        const c = client({cached, output: batch()});
        c.tick(20);
        c.settings.AddClass("SettingsPopupVisible");
        for (const hasSecond of [false, true]) {
            c.row.SetHasClass("hasSecondaryBinding", hasSecond);
            c.body.handlers.onfocus();
            c.tick(1);
            assert.equal(c.check(), "i|l");
            const host = hasSecond ? c.last : c.first;
            assert.equal(host.FindChild("AMKSlot3").FindChildTraverse("KeyboardLetter").text, "I");
            assert.equal(host.FindChild("AMKSlot4").FindChildTraverse("KeyboardLetter").text, "L");
        }
        assert.equal(c.sent.length, 6);
    }
});

test("closing Settings between the two reads discards the lookup and allows a fresh check", () => {
    const c = client({output: batch()});
    c.tick(1);
    c.settings.AddClass("SettingsPopupVisible");
    c.body.handlers.onfocus();
    c.tick(0.55);
    c.settings.RemoveClass("SettingsPopupVisible");
    c.tick(1);
    assert.equal(c.check(), "");
    c.settings.AddClass("SettingsPopupVisible");
    c.body.handlers.onfocus();
    c.tick(1);
    assert.equal(c.check(), "i|l");
});

test("experimental build can bind Backspace and cancel both original and extra Jump drafts", () => {
    const c = ui("i|l", "J", {}, experiment);
    const d = c.secondary.handlers.onactivate();
    d.type("BACKSPACE");
    c.tick(0.22);
    assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "BACKSPACE");
    assert.deepEqual(c.clearedDrafts, []);
    d.click("CancelBinding");
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.tick();
    assert.equal(c.rowEditor.face(3), "I");
    c.rowEditor.type("Backspace");
    assert.equal(c.rowEditor.face(3), "BACKSPACE");
    c.rowEditor.select(3);
    c.rowEditor.type("N");
    assert.equal(c.rowEditor.face(3), "N");
    c.rowEditor.click("AMKCancel");
    assert.equal(c.root.GetAttributeString("amk_jump_keys"), "i|l");
    assert.deepEqual([...c.nativeSaves, ...c.commands.filter(cmd => /^(un)?bind /.test(cmd))], []);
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
    c.row.FindChildTraverse("AMKKey4").handlers.onactivate();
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
            other.AddClass("hasPrimaryBinding");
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
    for (const mode of ["changed", "cancelled", "edited", "reset", "unsupported", "missing", "unchanged"]) {
        const c = client({output(args) {
            if (args.requests <= 2) return batch()(args);
            if (mode === "missing") return;
            batch(mode === "changed" ? [response("l")] : observed)(args);
        }});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "i|l");
        c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
        const d = c.rowEditor;
        d.click("AMKClear3");
        d.click("AMKConfirm");
        c.tick(0.42);
        if (mode === "cancelled") d.click("AMKCancel");
        if (mode === "edited") d.click("AMKClear4");
        if (mode === "reset") d.click("AMKReset");
        if (mode === "unsupported") { d.select(4); d.type(";"); }
        c.tick(0.5);
        assert.equal(c.listeners.size, 0);
        const writes = c.sent.filter(([,command]) => /^(un)?bind /.test(command));
        assert.deepEqual(writes, mode === "unchanged" ? [["CitadelConCommand", 'unbind "i"']] : []);
    }
});

const queued = "AddQueuedConsoleText";
function lookupReport(c) {
    const logs = c.messages.filter(m => m.startsWith("[Jump] Lookup "));
    assert.equal(logs.length, 1);
    return logs[0];
}

test("PR 15 Windows lookup leaves the row and the draft alone when only F7 sees the keys", () => {
    // All three F7 windows printed both rows. Only these notifications
    // reached Settings, so the simulation must never feed it the F7 text.
    for (const count of [4, 3, 4]) {
        const c = client({
            setup(root) { root.FindChildTraverse("PopupSettings").AddClass("SettingsPopupVisible"); },
            output({fire}) {
                for (let i = 0; i < count; i++) fire(queued);
            }
        });
        c.tick(1);
        assert.equal(c.check(), "");
        assert.ok(lookupReport(c).includes("no-reply panels=- js,post,queue=1/0,1/0,1/" + count +
            " queueArgs=none queueText=0 queueHits=0/0/0 queueParsed=0/0/0 readers=-"));
        c.hover();
        assert.ok(c.messages.some(m => m.includes("row=space,j collapsed=2[space,j] multi=2[space,j] extras=-")));
        const d = c.clickPlus();
        assert.ok(d.find("AMKBinding3").BHasClass("Active"));
        assert.deepEqual([d.face(1), d.face(2), d.face(3), d.face(4)], ["SPACE", "J", undefined, undefined]);
        assert.equal(d.confirm.enabled, false);
        d.click("AMKCancel");
        c.hover();
        c.tick(1);
        assert.equal(c.sent.length, 3);
        assert.equal(c.root.GetAttributeString("amk_jump_detected", ""), "");
        assert.equal(c.check(), "");
    }
});

test("four queue notifications alone never imply a key or trigger a second query", () => {
    let reads = 0;
    const opaque = {
        get text() { reads++; throw Error("private getter"); },
        get message() { reads++; return "private"; },
        toString() { reads++; throw Error("private string"); },
        privateField: "private"
    };
    for (const [args, shape, texts] of [
        [[], "none", 0], [[17], "number", 0], [[opaque], "object", 0],
        [["private", null, true], "string+null+boolean", 4], [[""], "string", 0]
    ]) {
        const c = client({output({fire}) {
            for (let n = 0; n < 4; n++) fire(queued, ...args);
        }});
        c.hover(); c.tick(2);
        assert.equal(c.check(), "");
        assert.equal(c.sent.length, 3);
        const log = lookupReport(c);
        assert.ok(log.includes("no-reply panels=- js,post,queue=1/0,1/0,1/4"));
        assert.ok(log.includes("queueArgs=" + shape + " queueText=" + texts + " queueHits=0/0/0 queueParsed=0/0/0"));
        assert.doesNotMatch(log, /private|17|LayoutFile/);
        assert.equal(reads, 0);
    }
});

test("four individual queued lines per read can seed both fields after two complete reads", () => {
    for (const wrap of [line => line, line => ({text: line}), line => ({message: line})]) {
        const c = client({output({fire,start,end,requests}) {
            for (const line of [start, ...(requests === 1 ? observed : observed.slice().reverse()), end]) {
                fire(queued, 0, wrap("\x01" + line.replace("[Console] ", "[Console] \x03") + "\0\n"));
            }
        }});
        c.hover(); c.tick(0.41);
        assert.equal(c.root.GetAttributeString("amk_jump_keys"), "");
        c.tick(1);
        assert.equal(c.check(), "i|l");
        assert.match(lookupReport(c), /found-2 .*1\/8 queueArgs=number\+(object|string) queueText=8 queueHits=2\/4\/2 queueParsed=2\/4\/2/);
        const d = c.secondary.handlers.onactivate();
        assert.deepEqual([d.face(3), d.face(4)], ["I", "L"]);
    }
});

test("a batch with color codes and carriage returns works with a different pair of keys", () => {
    const c = client({output({fire,start,end}) {
        const lines = [start, response("R"), response("scancode35"), end];
        fire(queued, {message: lines.map(line =>
            "\x1b[33m" + line.replace("[Console] ", "[Console] \x1b[1;32m") + "\x1b[0m").join("\r")});
    }});
    c.hover(); c.tick(1);
    assert.equal(c.check(), "6|r");
});

test("the queue summary distinguishes wrapped marker text from an exact frame without printing it", () => {
    const c = client({output({fire,start,end}) {
        for (const line of [start, ...observed, end]) fire(queued, "private chat " + line);
    }});
    c.hover(); c.tick(1);
    assert.equal(c.check(), "");
    assert.match(lookupReport(c), /no-reply .*queueText=4 queueHits=1\/2\/1 queueParsed=0\/0\/0/);
    assert.doesNotMatch(lookupReport(c), /private|AMK_|in_mantle|Player 0/);
});

test("do not assemble replies from mixed argument positions, fields, damaged rows or other players", () => {
    for (const output of [
        ({fire,start,end}) => { fire(queued, start); fire(queued, 0, observed[0]); fire(queued, end); },
        ({fire,start,end}) => { fire(queued, {text:start}); fire(queued, {message:observed[0]}); fire(queued, {text:end}); },
        ({fire,start,end}) => { fire(queued, start); fire(queued, observed[0]); fire(queued, 0, end); },
        ({fire,start,end}) => fire(queued, Object.create({text: [start,...observed,end].join("\n")})),
        ({fire,start,end}) => fire(queued, {text: {message: [start,...observed,end].join("\n")}}),
        batch([observed[0], observed[1].replace("Player 0", "Player 1")], queued),
        batch([observed[0], observed[1].replace("_mantle", "_man\0tle")], queued),
        batch([observed[0], observed[1].replace('"l"', '"l\x01"')], queued),
        batch([observed[0], 'unrecognized "l" = "+in_mantle"'], queued),
        batch([observed[0], "x".repeat(8193)], queued)
    ]) {
        const c = client({output});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "");
        assert.equal(c.sent.length, 3);
    }
});

test("a rejected change to a detected key blocks Confirm before any removal query or writes", () => {
    const c = client({output: batch(observed, queued)});
    c.hover(); c.tick(1);
    assert.equal(c.check(), "i|l");
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.tick();
    const d = c.rowEditor;
    d.type(";");
    d.select(4);
    d.type("7");
    assert.equal(d.confirm.enabled, false);
    d.confirm.handlers.onactivate();
    c.tick(1);
    assert.equal(c.sent.length, 6);
    assert.equal(c.check(), "i|l");
    d.click("AMKCancel");
});

// The PR #16 client only reported empty queue callbacks, even though the
// corresponding four lines were readable in F7. Never pass those lines to JS.
function notifications({fire}) {
    for (let i = 0; i < 4; ++i) fire(queued);
}

function hints(render) {
    let pass = 0;
    return {
        CreatePanel(type, parent, id) {
            const p = new Panel(id || type, parent);
            if (id?.endsWith("_Hints")) {
                pass++;
                p.style = {};
            } else if (parent.id.endsWith("_Hints") && type === "Label") {
                assert.equal(parent.hittest, false);
                assert.equal(parent.hittestchildren, false);
                assert.equal(parent.style.opacity, "0");
                assert.equal(parent.style.ignoreParentFlow, "true");
                let label;
                Object.defineProperty(p, "text", {
                    get() { return label; },
                    set(value) {
                        const keys = render(value, pass, id);
                        if (!Array.isArray(keys)) { label = keys ?? value; return; }
                        label = "";
                        keys.forEach((key, i) => {
                            glyph(p, "k" + i, key);
                            p.FindChild("k" + i).AddClass("KeyboardGlyph");
                        });
                    }
                });
            }
            return p;
        },
        Localize(token) { return token; }
    };
}

function noHints(c) {
    assert.equal(c.root.all().filter(p => /_Hints$/.test(p.id)).length, 0);
}

// Use the actual snippet's action strings. The engine's response to those
// strings is simulated independently for each render and each new client.
const formats = JSON.parse(execFileSync("python3", ["-B", "-c", [
    "import json, xml.etree.ElementTree as ET",
    "root = ET.parse('src/binding-check.xml')",
    "print(json.dumps([[p.tag, p.attrib] for p in root.find('Panel')]))"
].join("\n")], {cwd: path.join(__dirname, ".."), encoding: "utf8"}));

function prompts(render) {
    const api = hints(() => undefined);
    const create = api.CreatePanel;
    let pass = 0;
    api.CreatePanel = function (...args) {
        const p = create(...args);
        if (p.id.endsWith("_Hints")) pass++;
        p.BLoadLayoutSnippet = function (name) {
            if (name !== "AMKBindingFormats") return;
            for (const [tag, fields] of formats) {
                const prompt = tag === "CitadelBinding";
                const panel = new Panel(fields.id, this);
                const kb = prompt ? new Panel("KeyboardBindingComponent", panel) : panel;
                const keys = render(prompt ? fields.action : fields.text, pass, kb) ?? (prompt ? ["",""] : []);
                if (!keys) continue;
                for (const [i, key] of keys.entries()) {
                    const slot = ["MainBind", "SecondaryBind"][i] || "Other" + i;
                    glyph(kb, slot, key);
                    kb.FindChild(slot).AddClass("KeyboardGlyph");
                    if (key === "HIDDEN") kb.FindChild(slot).visible = false;
                }
            }
        };
        return p;
    };
    return api;
}

test("J28 uses the current prompt pair on a fresh Settings open without receiving any F7 text", () => {
    for (const [action, keys, expected] of [["+in_mantle", ["P","7"], "7|p"],
            ["in_mantle", ["L","I"], "i|l"], ["in_mantle", ["",""], ""]]) {
        const api = prompts((name, pass) => {
            if (name === "Mantle") return ["SPACE","J"];
            if (name === action) return pass === 1 ? keys : keys.slice().reverse();
            return ["",""];
        });
        const c = client({api, output: notifications});
        c.tick(10);
        c.settings.AddClass("SettingsPopupVisible");
        c.body.handlers.onfocus();
        c.tick(0.5);
        assert.equal(c.root.GetAttributeString("amk_jump_keys"), "");
        c.tick(0.6);
        assert.equal(c.check(), expected, c.messages.join("\n"));
        assert.equal(c.sent.length, expected ? 6 : 3);
        noHints(c);
        if (!expected) continue;
        const labels = expected.toUpperCase().split("|");
        assert.deepEqual([3,4].map(n => c.row.FindChildTraverse("AMKKey" + n).FindChildTraverse("KeyboardLetter").text), labels);
        const d = c.primary.handlers.onactivate();
        assert.deepEqual([d.face(3),d.face(4)], labels);
        d.click("CancelBinding");
        c.row.FindChildTraverse("AMKKey4").handlers.onactivate();
        assert.deepEqual([c.rowEditor.face(3),c.rowEditor.face(4)], labels);
        c.rowEditor.click("AMKCancel");
        assert.equal(c.check(), expected);
        assert.match(c.messages.join("\n"), /J28 prompt(Command|Bare).*result=candidate/);
    }
});

test("J28 accepts two controlled expansions through localized or compiled labels", () => {
    for (const token of ["%+in_mantle%", "[%+in_mantle%]", "{g:citadel_binding:'in_mantle'}", "xml"]) {
        const api = token === "xml" ? prompts(name => {
            if (name === "{g:citadel_binding:'Mantle'}") return ["SPACE","J"];
            if (name === "{g:citadel_binding:'in_mantle'}") return ["7","P"];
        }) : hints(text => text === "native" ? ["SPACE","J"] : undefined);
        api.Localize = input => input === "{g:citadel_binding:'Mantle'}" ? "native" :
            input === token ? (input.startsWith("[") ? "[P, 7]" : "P / 7") : input;
        const c = client({api, available: []});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "7|p", c.messages.join("\n"));
        noHints(c);
    }
});

test("J28 rejects placeholders, native aliases, incomplete or inconsistent prompt pairs", () => {
    for (const [native, command, control, bare, next] of [
        [["SPACE","Q"], ["I","L"]], [[], ["I","L"]], [null, ["I","L"], ["P","7"]],
        [null, ["SPACE","J"]], [null, ["I","J"]], [null, ["I",""]], [null, ["I","I"]],
        [null, ["I","F11"]], [null, ["I","L","P"]], [null, ["I","L","HIDDEN"]],
        [null, ["","I","L"]], [null, ["I","","L"]], [null, ["I","L",""]],
        [null, ["I","L"], ["",""], ["7","P"]], [null, ["I","L"], ["",""], [], ["I","P"]]
    ]) {
        const api = prompts((name, pass) => {
            if (name === "Mantle") return native || ["SPACE","J"];
            if (name === "+in_mantle") return pass === 2 && next ? next : command;
            if (name === "in_mantle") return bare;
            if (name === "+amk_unassigned_control") return control;
        });
        const c = client({api, output: notifications});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "", c.messages.join("\n"));
        assert.equal(c.root.GetAttributeString("amk_jump_detected",""), "");
        noHints(c);
    }
});

test("J28 refuses a hidden keyboard component or a missing localization control", () => {
    const hidden = prompts((name, pass, kb) => {
        if (name === "Mantle") return ["SPACE","J"];
        if (name === "+in_mantle") {
            kb.visible = false;
            return ["I","L"];
        }
    });
    const local = hints(text => text === "native" ? ["SPACE","J"] : undefined);
    local.Localize = input => input === "{g:citadel_binding:'Mantle'}" ? "native" :
        input === "%+in_mantle%" ? "P / 7" : input === "%+amk_unassigned_control%" ? null : input;
    for (const api of [hidden, local]) {
        const c = client({api, output: notifications});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "", c.messages.join("\n"));
        noHints(c);
    }
});

test("J28 discards a bare name when the full command returned different keys", () => {
    function render(input) {
        if (input === "{g:citadel_binding:'Mantle'}") return ["SPACE","J"];
        if (input === "{g:citadel_binding:'+in_mantle'}") return ["I","L"];
        if (input === "{g:citadel_binding:'in_mantle'}") return ["P","7"];
    }
    for (const api of [prompts(render), hints(render)]) {
        const c = client({api, output: notifications});
        c.hover(); c.tick(1);
        assert.equal(c.check(), "");
        assert.match(c.messages.join("\n"), /J29 open=1 discovery=disagreement/);
        noHints(c);
    }
});

test("one default Jump key still permits console discovery without filling native slot 2", () => {
    const c = client({second: "", output: batch()});
    c.hover();
    c.tick(1);
    assert.equal(c.check(), "i|l");
    assert.equal(c.row.BHasClass("hasSecondaryBinding"), false);
    assert.equal(c.first.FindChild("AMKSlot3").FindChildTraverse("KeyboardLetter").text, "I");
    assert.equal(c.first.FindChild("AMKSlot4").FindChildTraverse("KeyboardLetter").text, "L");
    const d = c.primary.handlers.onactivate();
    assert.equal(d.find("PrimaryDisplayGlyph").FindChildTraverse("KeyboardLetter").text, "SPACE");
    assert.equal(d.find("SecondaryDisplayGlyph").FindChildTraverse("KeyboardLetter"), undefined);
    assert.deepEqual([d.face(3), d.face(4)], ["I","L"]);
    d.click("CancelBinding");
    for (let i = 0; i < 5; i++) c.hover();
    assert.equal(c.messages.filter(line => line.includes("J24 hover promptExtras=")).length, 1);
});

test("removal ignores an inactive stale secondary glyph and stops on either slot changing assignment", () => {
    for (const change of ["", "hasSecondaryBinding", "hasPrimaryBinding"]) {
        const c = client({second: "I", output: batch()});
        c.row.RemoveClass("hasSecondaryBinding");
        c.hover(); c.tick(1);
        assert.equal(c.check(), "i|l");
        c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
        c.rowEditor.click("AMKClear3");
        c.rowEditor.click("AMKConfirm");
        c.tick(0.45);
        if (change) c.row.SetHasClass(change, !c.row.BHasClass(change));
        c.tick(0.5);
        assert.equal(c.listeners.size, 0);
        assert.deepEqual(c.sent.filter(([,cmd]) => /^(un)?bind /.test(cmd)),
            change ? [] : [["CitadelConCommand", 'unbind "i"']]);
    }
});

test("the native pair must stay stable even when the second key appears mid-lookup", () => {
    const c = client({second: "", output: batch()});
    c.hover();
    c.tick(0.45);
    c.row.AddClass("hasSecondaryBinding");
    c.tick(0.6);
    assert.equal(c.check(), "");
});

test("J24 separates console-only, user-confirmed, and reopened cached keys without extra commands", () => {
    const c = client({output: notifications});
    c.hover(); c.tick(1);
    assert.equal(c.check(), "");
    assert.ok(c.messages.includes("[Jump] J24 hover promptExtras=- session=- priorLookup=- shown=-"));
    const d = c.clickPlus();
    d.type("I");
    d.select(4);
    d.type("L");
    d.click("AMKConfirm");
    c.tick(0.2);
    assert.ok(c.messages.includes("[Jump] J24 confirm promptExtras=- session=i,l priorLookup=- shown=i,l"));
    assert.deepEqual(c.sent.slice(3).map(entry => entry[1]), ['bind "i" "+in_mantle"', 'bind "l" "+in_mantle"']);

    const reopened = client({cached:"i|l"});
    reopened.row.FindChildTraverse("keyboardSecondaryGlyph").AddClass("customBinding");
    reopened.secondary.FindChildTraverse("KeyboardKey").id = "";
    reopened.row.actualuiscale_x = 4 / 3;
    for (const [id, width] of [["BindingLabelContainer",111], ["BindingLabelContainer2",52], ["AMKKey3",5], ["AMKKey4",11]]) {
        reopened.row.FindChildTraverse(id).actuallayoutwidth = width;
    }
    reopened.hover(); reopened.hover(); reopened.tick(1);
    assert.deepEqual(reopened.messages.filter(line => line.includes("J24")), [
        "[Jump] J24 hover promptExtras=- session=i,l priorLookup=- shown=i,l",
        "[Jump] J24 hover widthsPx=111,52,5,11 scale=" + 4 / 3 + " native=stock,custom"
    ]);
    assert.equal(reopened.check(), "i|l");
    assert.deepEqual(reopened.sent, []);
    const found = client({output: batch()});
    found.hover(); found.tick(1);
    assert.ok(found.messages.includes("[Jump] J24 lookup promptExtras=- session=i,l priorLookup=i,l shown=i,l"));
    assert.equal(found.check(), "i|l");
});

test("J24 sends formatter diagnostics after the console listeners disconnect", () => {
    const counts = [];
    let c;
    c = client({api: {
        ...hints(() => undefined),
        Msg(line) {
            if (!line.includes("J24 format=")) return;
            counts.push(c.listeners.size);
            for (const stream of c.listeners) if (stream.name === "JSConsoleOutput") stream.cb(line);
        }
    }});
    c.hover();
    c.tick(1);
    assert.deepEqual(counts, [0, 0, 0]);
    assert.equal(c.check(), "");
});

test("J24 compares the positive and negative controls without trusting new label routes", () => {
    const api = hints((text, pass, id) => {
        if (id === "AMK_directNative") return ["SPACE", "J"];
    });
    const create = api.CreatePanel;
    api.Localize = token => token.includes("+in_mantle") ? "N, P" : token;
    api.CreatePanel = function (...args) {
        const p = create(...args);
        p.BLoadLayoutSnippet = function (name) {
            if (name !== "AMKBindingFormats") return;
            assert.equal(name, "AMKBindingFormats");
            assert.equal(this.id, "AMKFormats");
            for (const [suffix, values] of [["Native", ["SPACE","J"]], ["Command", ["I","L"]], ["Control", []]]) {
                const label = new Panel("AMKXml" + suffix, this);
                for (const value of values) {
                    glyph(label, value, value);
                    label.FindChild(value).AddClass("KeyboardGlyph");
                }
            }
        };
        return p;
    };
    const c = client({api, output: notifications});
    c.hover(); c.tick(1);
    assert.deepEqual(c.messages.filter(line => line.includes("J24 format=")), [
        "[Jump] J24 format=direct native=glyphs-2[space,j] command=literal control=literal",
        "[Jump] J24 format=local native=literal command=text[n,p] control=literal",
        "[Jump] J24 format=xml native=glyphs-2[space,j] command=glyphs-2[i,l] control=empty"
    ]);
    assert.equal(c.check(), "");
    assert.equal(c.sent.length, 3);
    assert.equal(c.extra.BHasClass("AMKAvailable"), true);
    noHints(c);
});

test("J17 reports the PR 16 split without leaking content, writing settings, or leaving hidden labels", () => {
    let getter = 0;
    const InputAPI = Object.create(Object.defineProperty({}, "LookupAction", {
        get() { getter++; return "private"; }
    }));
    const c = client({
        extra: {InputAPI}, output: notifications,
        api: hints((text, pass, id) => {
            if (id === "AMK_first") return ["SPACE"];
            if (id === "AMK_hint") return ["SPACE", "J"];
            if (id === "AMK_base") return "unrelated private localized prose";
        })
    });
    assert.deepEqual(c.modeQueries, []);
    c.hover(); c.tick(1); c.hover();
    assert.deepEqual(c.modeQueries, ["CitadelConCommand"]);
    assert.equal(c.sent.length, 3);
    assert.equal(c.check(), "");
    noHints(c);
    const report = c.messages.join("\n");
    assert.match(report, /J17 api InputAPI=LookupAction/);
    assert.match(report, /J17 pass=1 .*dispatch=undefined.*first=glyphs-1\[space\].*hint=glyphs-2\[space,j\].*base=text.*config=unavailable/);
    assert.match(report, /J17 done=no-reply passes=1/);
    assert.doesNotMatch(report, /private|localized prose/);
    assert.equal(getter, 0);
});

test("a Settings layout scope can reach an existing event target outside the popup tree", () => {
    const outside = new Panel("ConsoleText");
    Object.defineProperty(outside, "text", { get() { throw Error("history"); } });
    const c = client({
        api: {FindChildInContext: id => id === "#ConsoleText" && outside},
        available: ["ConsoleText.PostConsoleText"],
        output: batch(observed, "ConsoleText.PostConsoleText")
    });
    c.hover(); c.tick(1);
    assert.equal(c.check(), "i|l");
    assert.match(c.messages.join("\n"), /J17 targets=context.ConsoleText/);
    noHints(c);
});

test("J29 can discover a console target during the queue callback and requires two fresh replies", () => {
    for (const route of ["context","late","disagreement","missing","closed","expired"]) {
        const outer = new Panel("ConsoleWindow");
        const consoleText = new Panel("ConsoleText", outer);
        const context = new Panel("Child", outer);
        let settings, reading = false, accesses = 0, contexts = 0;
        Object.defineProperty(consoleText, "text", { get() { accesses++; throw Error("private"); } });
        const c = client({api: {
            GetContextPanel() {
                if (!reading) return settings;
                contexts++;
                return route === "late" ? settings : context;
            },
            FindChildInContext(id) {
                if (reading && route === "late" && id === "#ConsoleText") return consoleText;
            }
        }, setup(root) { settings = root.FindChildTraverse("PopupSettings"); },
        output(args) {
            if (args.requests === 1) {
                reading = true;
                notifications(args);
                reading = false;
                if (route === "expired") consoleText.closed = true;
            } else if (!(route === "missing" && args.requests === 3)) {
                const changed = route === "disagreement" && args.requests === 3;
                batch(changed ? [response("q")] : observed, "ConsoleText.PostConsoleText")(args);
            }
        }});
        visibility(c, true);
        c.tick(0.95);
        assert.equal(c.root.GetAttributeString("amk_jump_keys", ""), "");
        if (route === "closed") visibility(c, false);
        c.tick(0.6);
        assert.equal(c.check(), ["context","late"].includes(route) ? "i|l" : "", c.messages.join("\n"));
        assert.equal(c.sent.length, route === "expired" ? 3 : 9);
        assert.equal(contexts, 1);
        assert.equal(accesses, 0);
        assert.equal(c.modeQueries.length, 1);
        assert.match(c.messages.join("\n"), /J29 queueContext=(settings|other) newTargets=1/);
        assert.doesNotMatch(c.messages.join("\n"), /private/);
        noHints(c);
    }
});

test("J29 no new registered target means no repeat after four blank Windows callbacks", () => {
    for (const mode of ["missing", "unchanged", "throws", "cannot-register"]) {
        const target = new Panel("ConsoleText");
        let visible = false, settings;
        const c = client({
            setup(root) { settings = root.FindChildTraverse("PopupSettings"); },
            available: mode === "cannot-register" ? [queued, "PopupSettings.CitadelSettingsVisibilityChanged"] : undefined,
            api: {
                GetContextPanel() {
                    if (mode === "throws" && visible) throw Error("context unavailable");
                    return settings;
                },
                FindChildInContext(id) {
                    return id === "#ConsoleText" && (mode === "unchanged" ||
                        (mode === "cannot-register" && visible)) && target;
                }
            },
            output(args) { visible = true; notifications(args); visible = false; }
        });
        visibility(c, true);
        c.tick(2);
        assert.equal(c.check(), "");
        assert.equal(c.sent.length, 3);
        assert.match(c.messages.join("\n"), /J29 open=1 discovery=no-reply/);
        noHints(c);
    }
});

test("independent double reads seed both editors even if all console notifications are empty", () => {
    for (const options of [
        {result: () => observed.join("\r\n")},
        {api: hints(text => text === "[%+in_mantle%]" ? ["I", "L"] : undefined)},
        {api: hints(text => text === "[%+in_mantle%]" ? "[L, I]" : undefined)},
        {api: hints(text => text === "$" + "{+in_mantle}" ? "L OR I" : undefined)},
        {api: hints(text => text === "{g:citadel_binding:'+in_mantle'}" ? ["L", "I"] : undefined)},
        {api: hints(text => text === "#citadel_hint_mantle" ? ["SPACE","J","L","I"] : undefined)},
        {api: {LoadKeyValuesFile: path => path === "cfg/user_keys.vcfg" && {
            config: {bindings: {scancode15: "+in_mantle", i: "+in_mantle", k: "private"}}
        }}}
    ]) {
        const c = client({output: notifications, ...options});
        c.hover();
        c.tick(0.41);
        assert.equal(c.root.GetAttributeString("amk_jump_keys"), "");
        c.tick(0.5);
        assert.equal(c.check(), "i|l", c.messages.join("\n"));
        assert.equal(c.sent.length, 6);
        assert.equal(c.modeQueries.length, 1);
        assert.match(c.messages.join("\n"), /J17 done=found-2 passes=2/);
        assert.doesNotMatch(c.messages.join("\n"), /private/);
        noHints(c);
        c.row.FindChildTraverse("AMKKey4").handlers.onactivate();
        assert.deepEqual([c.rowEditor.face(3), c.rowEditor.face(4)], ["I","L"]);
        c.rowEditor.click("AMKCancel");
        const d = c.primary.handlers.onactivate();
        assert.deepEqual([d.face(3), d.face(4)], ["I","L"]);
        d.click("CancelBinding");
    }
});

test("no listener is required for the saved Jump map and a second read can reject stale data", () => {
    for (const changed of [true, false]) {
        let count = 0;
        const c = client({available: [], api: {LoadKeyValuesFile(path) {
            if (path !== "cfg/user_keys.vcfg") return undefined;
            return {bindings: {[++count === 2 && changed ? "x" : "7"]: "+in_mantle"}};
        }}});
        c.hover(); c.tick(1);
        assert.equal(c.check(), changed ? "" : "7|");
        assert.equal(count, 2);
        assert.deepEqual(c.sent, []);
        assert.deepEqual(c.modeQueries, []);
        noHints(c);
    }
});

// Keep the two native prompts fixed and disconnect every console listener.
// Only the positive controls give Settings a synthetic file API. No player
// profile, console event or key press supplies a hint in the negative case.
function checkProfileVisit(c, expected) {
    visibility(c, true, false);
    c.body.handlers.onfocus();
    c.tick(1.2);
    const labels = () => [3,4].map(i => {
        const slot = c.row.FindChildTraverse("AMKSlot" + i);
        return slot.BHasClass("AMKBound") ? slot.FindChildTraverse("KeyboardLetter").text : undefined;
    });
    assert.deepEqual(labels(), expected, "first display before hover");
    c.hover();
    c.tick(1);
    assert.deepEqual(labels(), expected);
    const popup = c.primary.handlers.onactivate();
    assert.deepEqual([popup.face(3), popup.face(4)], expected);
    popup.click("CancelBinding");
    if (expected[0]) {
        c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
        assert.deepEqual([c.rowEditor.face(3), c.rowEditor.face(4)], expected);
        c.rowEditor.click("AMKCancel");
    }
    assert.deepEqual(labels(), expected, "Cancel must preserve the row");
    visibility(c, false, false);
    c.tick(0.5);
    c.check();
    noHints(c);
    assert.deepEqual(c.sent, []);
    assert.deepEqual(c.configRequests, []);
    assert.deepEqual(c.modeQueries, []);
    assert.deepEqual(c.nativeSaves, []);
}

test("profile research: first display distinguishes only assignments supplied to Settings", () => {
    const jump = "+in_mantle";
    const blank = [undefined, undefined];
    checkProfileVisit(client({available: []}), blank);
    for (const [bindings, expected] of [
        [{i:jump, l:jump}, ["I","L"]],
        [{scancode15:jump, scancode12:jump}, ["I","L"]],
        [{b:jump, v:jump}, ["B","V"]],
        [{i:"", l:""}, blank],
        [{i:jump, l:jump + ";other"}, blank]
    ]) {
        const c = client({available: [], api: {LoadKeyValuesFile(path) {
            if (path === "cfg/user_keys.vcfg") return {config:{bindings}};
        }}});
        checkProfileVisit(c, expected);
    }
});

test("profile research: reopening refreshes imported labels but a missing read cannot erase them", () => {
    let bindings = {i:"+in_mantle", l:"+in_mantle"};
    const c = client({available: [], api: {LoadKeyValuesFile(path) {
        if (path === "cfg/user_keys.vcfg" && bindings) return {config:{bindings}};
    }}});
    checkProfileVisit(c, ["I","L"]);
    bindings = undefined;
    checkProfileVisit(c, ["I","L"]);
    bindings = {b:"+in_mantle", v:"+in_mantle"};
    checkProfileVisit(c, ["B","V"]);
});

test("controls, ambiguous commands, partial hints, mixed sources, hidden keys and overflow fail closed", () => {
    for (const options of [
        {api: hints(text => text.startsWith("[%") ? "Y, Z" : undefined)},
        {api: hints(text => text === "[%+in_mantle%]" ? "Y" : undefined)},
        {api: hints(text => text === "[%+in_mantle%]" ? "SPACE / Y" : undefined)},
        {api: hints(text => text === "#Sandbox_Tutorial_Zipline_desc" ? ["SPACE", "J", "R"] : undefined)},
        {api: hints(text => text === "[%+in_mantle%]" ? ["Y", "unrecognized"] : undefined)},
        {api: hints(text => text === "[%+in_mantle%]" ? ["Y", "Z", "R"] : undefined)},
        {api: hints(text => text === "#citadel_hint_mantle" ? ["SPACE","K","R"] : undefined)},
        {api: hints((text, pass) => text === "[%+in_mantle%]" && pass === 2 ? "I,L" : undefined),
            result: pass => pass === 1 ? observed.join("\n") : undefined},
        {api: {LoadKeyValuesFile: () => ({bindings: {k: "+in_mantle", p: "+in_mantle;other"}})}},
        {api: {LoadKeyValuesFile: () => ({bindings: {k: "+in_mantle", f11: "+in_mantle"}})}},
        {api: {LoadKeyValuesFile: () => ({bindings: {k: "+in_mantle"}})}, output: batch()},
        {result: () => [response("p"),'bad data'].join("\n")},
        {result: () => response("k").replace("Player 0","Player 1")}
    ]) {
        const c = client(options);
        c.hover(); c.tick(1);
        assert.equal(c.check(), "", c.messages.join("\n"));
        noHints(c);
    }
});

test("a saved or rendered key cannot authorize an unbind on its own", () => {
    const c = client({api: hints(text => text === "[%+in_mantle%]" ? "7 / P" : undefined)});
    c.hover(); c.tick(1);
    assert.equal(c.check(), "7|p");
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.rowEditor.click("AMKClear3");
    c.rowEditor.click("AMKConfirm");
    c.tick(1);
    assert.equal(c.check(), "7|p");
    assert.match(c.messages.join("\n"), /J17 done=no-live-confirmation/);
    noHints(c);
    c.rowEditor.click("AMKCancel");
});

test("temporary labels are cleaned on cancellation and renderer errors never disable other reads", () => {
    for (const cancelled of [true, false]) {
        const c = client({output: batch(), api: hints(() => { throw Error("private renderer error"); })});
        c.hover(); c.tick(0.1);
        if (cancelled) c.open();
        c.tick(1);
        assert.equal(c.check(), cancelled ? "" : "i|l");
        assert.doesNotMatch(c.messages.join("\n"), /private/);
        noHints(c);
    }
});

test("a queue receiver must supply its own complete frame and never invokes a getter", () => {
    let getters = 0;
    for (const deliver of [true, false]) {
        const c = client({output({start, end}) {
            const handle = [...c.listeners].find(s => s.name === queued);
            for (const message of [start, ...observed, end]) {
                handle.cb.call(deliver ? {message} : {get message() { getters++; return message; }});
            }
        }});
        c.hover(); c.tick(1);
        assert.equal(c.check(), deliver ? "i|l" : "");
        assert.match(lookupReport(c), /queueArgs=none .*queueThis=object/);
    }
    assert.equal(getters, 0);
});

test("a shared saved map cannot join two different live readers to approve removal", () => {
    const c = client({
        api: {LoadKeyValuesFile: () => ({bindings: {i: "+in_mantle", l: "+in_mantle"}})},
        output(args) { batch(observed, args.requests === 4 ? queued : "JSConsoleOutput")(args); }
    });
    c.hover(); c.tick(1);
    assert.equal(c.check(), "i|l");
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.rowEditor.click("AMKClear3");
    c.rowEditor.click("AMKConfirm");
    c.tick(1);
    assert.equal(c.check(), "i|l");
    assert.match(c.messages.join("\n"), /J17 done=changed passes=2/);
    noHints(c);
    c.rowEditor.click("AMKCancel");
});

test("correcting a conflict in the experiment leaves the detected pair intact on Cancel", () => {
    const c = client({output: notifications, result: () => observed.join("\n")});
    c.hover(); c.tick(1);
    assert.equal(c.check(), "i|l");
    c.row.FindChildTraverse("AMKKey4").handlers.onactivate();
    c.tick();
    const d = c.rowEditor;
    d.type("I");
    assert.equal(d.face(4), "I");
    assert.ok(d.find("AMKField4").BHasClass("ShowCursor"));
    d.type("Backspace");
    assert.deepEqual([d.face(3), d.face(4)], ["I", "BACKSPACE"]);
    assert.ok(!d.find("AMKDisplay3").BHasClass("AMKConflictKey"));
    assert.equal(d.confirm.enabled, true);
    d.click("AMKCancel");
    c.tick(1);
    assert.equal(c.check(), "i|l");
    assert.equal(c.sent.length, 6);
});

test("experimental lookup accepts named Backspace or scan 42 independently of Delete", () => {
    for (const key of ["BACKSPACE", "scancode42", "scancode76"]) {
        const c = client({output: batch([response(key)])});
        c.hover(); c.tick(1);
        assert.equal(c.check(), key === "scancode76" ? "" : "backspace|");
    }
});

test("the experimental Jump script also routes J → 3 → 1 → 4 → 2 and discards the draft", () => {
    const u = ui("", "J", {}, experiment);
    const d = u.secondary.handlers.onactivate();
    for (const id of ["AMKField3", "PrimaryBinding", "AMKField4", "SecondaryBinding"]) {
        d.click(id);
        u.tick(0.15);
    }
    assert.ok(d.find("SecondaryBindingContainer").BHasClass("AMKSelected"));
    d.type("Backspace");
    assert.equal(d.find("AMKSecondary").FindChildTraverse("KeyboardLetter").text, "BACKSPACE");
    assert.equal(d.face(3), undefined);
    assert.equal(d.face(4), undefined);
    d.click("CancelBinding");
    u.tick(1);
    assert.deepEqual(u.nativeSaves, []);
    assert.deepEqual(u.commands.filter(command => /^(?:un)?bind\s/.test(command)), []);
});

// Simulate the stock Value text entry or Slider after a client command.
// The Lua tests exercise the actual sender separately with both file shapes.
const pairIL = 9 * 44 + 12;
function statusPanel(parent, value = 1731) {
    const status = new Panel("AMKJumpStatus", parent);
    const [text, slider] = Array.isArray(value) ? value : ["", value];
    new Panel("Value", status).text = text;
    new Panel("Slider", status).value = slider;
    return status;
}

function configClient(sample, options = {}) {
    const probes = [], tags = [], states = [];
    let result;
    const api = {
        CreatePanel(type, parent, id) {
            const p = new Panel(id || type, parent);
            p.BLoadLayoutSnippet = function (name) {
                if (name === "AMKClientState") {
                    const state = typeof options.state === "function" ? options.state(states.length + 1) : options.state;
                    states.push(statusPanel(this, state));
                    return;
                }
                if (name !== "AMKConfigReply") return;
                probes.push(this);
                new Panel("AMKReplyMarker", this);
                if (result === undefined) return;
                const control = new Panel("AMKJumpReply", this);
                if (Array.isArray(result)) {
                    new Panel("Value", control).text = result[0];
                    new Panel("Slider", control).value = result[1];
                } else if (typeof result === "number") new Panel("Slider", control).value = result;
                else new Panel("Value", control).text = result;
            };
            return p;
        },
        ...options.api
    };
    const c = client({output: notifications, ...options, api, replay: true, onConfig(tag, a, b) {
        tags.push([tag, a, b]);
        result = sample(tag, tags.length);
    }});
    return Object.assign(c, {probes, tags, states});
}

test("J32 never issues a status command or requests a file without an exact client signal", () => {
    for (const state of [0, null, NaN, -1731, 1731.5, 1732, 1733, 1734, 1735, 1736, "1731",
            ["1730",1731], ["1731",0], ["01731",1731], ["private",1731], ["1731.0",null]]) {
        const c = configClient(tag => tag * 2048 + pairIL, {state, available: []});
        visibility(c, true, false); c.body.handlers.onfocus(); c.tick(1);
        assert.equal(c.check(), "");
        assert.deepEqual(c.sent, []);
        assert.deepEqual(c.configRequests, []);
        assert.equal(c.probes.length, 0);
        assert.equal(c.states.length, 1);
        assert.match(c.messages.join("\n"), /J32 pass=1 .*bridge=no-client gate=/);
        assert.doesNotMatch(c.messages.join("\n"), /private/);
        noHints(c);
    }
    const lost = configClient(tag => tag * 2048 + pairIL, {state: n => n === 1 ? 1731 : 0});
    visibility(lost, true); lost.tick(1);
    assert.equal(lost.check(), "");
    assert.equal(lost.configRequests.length, 1);
    assert.equal(lost.states.length, 2);
    noHints(lost);
});

test("J32 ignores missing or late readiness and rejects a status change during a read", () => {
    const missing = client({replay: true, available: []});
    visibility(missing, true, false); missing.body.handlers.onfocus(); missing.tick(1);
    assert.equal(missing.check(), "");
    assert.deepEqual(missing.sent, []);
    assert.deepEqual(missing.configRequests, []);
    assert.match(missing.messages.join("\n"), /bridge=no-client gate=no-snippet/);
    for (const ready of [false, true]) {
        const c = configClient(tag => tag * 2048 + pairIL, {state: ready ? 1731 : 0});
        visibility(c, true); c.tick(0.18);
        c.states[0].FindChild("Slider").value = ready ? 0 : 1731;
        c.tick(1);
        assert.equal(c.check(), "");
        assert.equal(c.configRequests.length, Number(ready));
        assert.match(c.messages.join("\n"), ready ? /gate=changed/ : /gate=idle/);
        noHints(c);
    }
});

test("J32 opens Settings with the #29 empty notifications and fills both editors from fresh VCFG replies", () => {
    const c = configClient(tag => String(tag * 2048 + pairIL));
    c.tick(10);
    assert.equal(c.tags.length, 0);
    visibility(c, true);
    c.tick(0.55);
    assert.equal(c.root.GetAttributeString("amk_jump_keys"), "");
    c.tick(0.55);
    assert.equal(c.check(), "i|l", c.messages.join("\n"));
    assert.deepEqual(c.tags.map(t => t.slice(1)), [[37,10],[37,10]]);
    assert.notEqual(c.tags[0][0], c.tags[1][0]);
    assert.equal(c.states.length, 2);
    for (const state of c.states) {
        assert.equal(state.parent.hittestchildren, false);
        assert.equal(state.parent.parent.style.opacity, "0");
        assert.equal(state.acceptsFocus, false);
        assert.equal(state.FindChild("Value").acceptsFocus, false);
        assert.equal(state.FindChild("Slider").acceptsFocus, false);
    }
    assert.equal(c.probes.length, 2);
    for (const probe of c.probes) {
        assert.equal(probe.parent.style.opacity, "0");
        assert.equal(probe.hittestchildren, false);
        assert.equal(probe.FindChildTraverse("Value").acceptsFocus, false);
    }
    noHints(c);
    assert.equal(c.root.GetAttributeString("amk_jump_detected"), "i|l");
    assert.match(c.messages.join("\n"), /J32 pass=2 jsReaders=0 bridge=matched-2/);
    c.row.FindChildTraverse("AMKKey4").handlers.onactivate();
    assert.deepEqual([c.rowEditor.face(3), c.rowEditor.face(4)], ["I","L"]);
    c.rowEditor.click("AMKCancel");
    const d = c.primary.handlers.onactivate();
    assert.deepEqual([d.face(3), d.face(4)], ["I","L"]);
    d.click("CancelBinding");
    c.hover(); c.tick(1);
    assert.equal(c.configRequests.length, 2);
    assert.equal(c.check(), "i|l");
});

test("J31 numeric readback supports the whole key ID table and an empty native alternate", () => {
    const keys = [..."abcdefghijklmnopqrstuvwxyz1234567890", "space","backspace","mouse3","mouse4",
        "mouse5","mwheelup","mwheeldown"];
    for (const [pos, key] of keys.entries()) {
        const c = configClient(tag => tag * 2048 + (pos + 1) * 44, {available: [], second:""});
        visibility(c, true, false);
        c.body.handlers.onfocus();
        c.tick(1);
        assert.equal(c.check(), key === "space" ? "" : key + "|", key);
        assert.equal(c.tags[0][2], 0);
        noHints(c);
    }
});

test("J31 rejects partial, unsupported, repeated, native, delayed and conflicting replies", () => {
    for (const sample of [
        () => undefined, () => "", () => "private", () => 0, () => NaN,
        t => (t + 1) * 2048 + pairIL, t => t * 2048 + pairIL + 0.5,
        t => String(t * 2048 + pairIL) + ".0", t => "0" + (t * 2048 + pairIL),
        ...[0,1,2,3,4,5,43,44 * 44,9 * 44 + 9,9 * 44 + 8,10 * 44,9 * 44 + 37].map(n => t => t * 2048 + n),
        (t,n) => t * 2048 + (n === 1 ? pairIL : 2 * 44),
        (t,n) => n === 1 ? t * 2048 + pairIL : undefined
    ]) {
        const c = configClient(sample);
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), "");
        assert.doesNotMatch(c.messages.join("\n"), /private/);
        noHints(c);
    }
    let old;
    const late = configClient(t => old ??= t * 2048 + pairIL);
    visibility(late, true); late.tick(1);
    assert.equal(late.check(), "");
    assert.match(late.messages.join("\n"), /bridge=stale/);
    for (const code of [3, 4, 16 * 44]) {
        const mixed = configClient(t => t * 2048 + code, {output: batch()});
        visibility(mixed, true); mixed.tick(1);
        assert.equal(mixed.check(), "");
    }
});

test("J31 changes only previously imported file labels on reopen and never unbinds from file data", () => {
    let code = pairIL;
    const c = configClient(t => t * 2048 + code);
    for (const [value, expected] of [[pairIL, "i|l"], [12 * 44 + 16, "l|p"], [1, "l|p"], [3, "l|p"]]) {
        code = value;
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), expected);
        visibility(c, false); c.tick(1);
    }
    code = 12 * 44 + 16;
    visibility(c, true); c.tick(1);
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.rowEditor.click("AMKClear3");
    c.rowEditor.click("AMKConfirm");
    c.tick(1);
    assert.equal(c.check(), "l|p");
    c.rowEditor.click("AMKCancel");
    for (const cached of ["|", "7|p"]) {
        const manual = configClient(t => t * 2048 + pairIL, {cached});
        visibility(manual, true); manual.tick(1);
        assert.equal(manual.check(), cached);
    }
});

test("J32 invalidates pending samples on close or edit and excludes another binding's keys", () => {
    // Close before the gate, between dispatch and reply construction, or
    // after construction while still waiting for the 0.4s sample.
    for (const [elapsed, requests, probes] of [[0.12,0,0], [0.18,1,0], [0.35,1,1]]) {
        for (const edit of [true, false]) {
            const c = configClient(t => t * 2048 + pairIL);
            visibility(c, true); c.tick(elapsed);
            if (edit) c.primary.handlers.onactivate().click("CancelBinding");
            else visibility(c, false);
            c.tick(1);
            assert.equal(c.check(), "");
            assert.equal(c.configRequests.length, requests);
            assert.equal(c.probes.length, probes);
            noHints(c);
        }
    }
    const conflict = configClient(t => t * 2048 + pairIL, {setup(root) {
        const other = new Panel("Other", root.FindChildTraverse("SettingsBody"));
        other.AddClass("BindingRow");
        other.AddClass("hasPrimaryBinding");
        glyph(other, "keyboardMainGlyph", "L");
    }});
    visibility(conflict, true); conflict.tick(1);
    assert.equal(conflict.check(), "");
    assert.match(conflict.messages.join("\n"), /native-conflict/);
});

test("J31 fixed Panorama paths support wrapped and flat maps and reject conflicting or accessor data", () => {
    for (const [scope, name] of [["api","LoadKeyValues"],["extra","LoadKeyValuesFile"],["extra","LoadKeyValues"]]) {
        const paths = [];
        const c = client({[scope]:{[name](path) {
            paths.push(path);
            return path === "cfg/user_keys.vcfg" ?
                {config:{bindings:{p:"+in_mantle",scancode36:" +IN_MANTLE ",q:"private"}}} :
                {bindings:{P:"+in_mantle",7:"+in_mantle"}};
        }}});
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), "7|p");
        assert.deepEqual(paths, ["cfg/user_keys.vcfg","cfg/user_keys_0_slot0.vcfg",
            "cfg/user_keys.vcfg","cfg/user_keys_0_slot0.vcfg"]);
        assert.doesNotMatch(c.messages.join("\n"), /private/);
    }
    let calls = 0;
    for (const second of [{i:"+in_mantle"}, {get l() { calls++; return "+in_mantle"; }}]) {
        const c = client({api:{LoadKeyValues(path) {
            return {bindings: path === "cfg/user_keys.vcfg" ? {i:"+in_mantle",l:"+in_mantle"} : second};
        }}});
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), "");
    }
    assert.equal(calls, 0);
});

test("J31 checks both parts of the stock slider and rejects contradictory fresh values", () => {
    for (const [render, expected] of [
        [x => ["0", x], "i|l"], [x => ["formatted", x], "i|l"], [x => [String(x), 0], "i|l"],
        [x => [String(x), x], "i|l"], [x => [String(x), x + 1], ""]
    ]) {
        const c = configClient(t => render(t * 2048 + pairIL));
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), expected);
        assert.match(c.messages.join("\n"), /J32 pass=1 .* text=\w+ slider=\w+/);
    }
});

test("J31 never upgrades a live result to replaceable file labels due to intermittent console replies", () => {
    for (const pass of [1,2]) {
        let code = pairIL;
        const c = configClient(t => t * 2048 + code, {
            output(args) { if (args.requests === pass) batch()(args); }
        });
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), "i|l");
        visibility(c, false); c.tick(1);
        code = 16 * 44;
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), "i|l");
    }
});

test("J31 rejects duplicate physical keys and malformed alternate maps", () => {
    for (const second of [{bindings:[]}, {config:{bindings:"bad"}}, {bindings:{i:"+in_mantle",I:"+in_use"}},
        {bindings:{scancode12:"+in_use", i:"+in_mantle"}}, {bindings:{scancode012:"+in_mantle"}}]) {
        const c = client({extra:{LoadKeyValues(path) {
            return path === "cfg/user_keys.vcfg" ? {bindings:{i:"+in_mantle"}} : second;
        }}});
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), "");
    }
});

test("J31 file readers also protect existing owners during editing and again on Confirm", () => {
    for (const [scope, name] of [["api","LoadKeyValues"],["extra","LoadKeyValuesFile"],["extra","LoadKeyValues"]]) {
        const bindings = {i:"+in_mantle", p:"+in_use"};
        const c = client({[scope]:{[name]() { return {config:{bindings}}; }}});
        visibility(c, true); c.tick(1);
        assert.equal(c.check(), "i|");
        const d = c.clickPlus();
        d.type("P");
        assert.equal(d.confirm.enabled, false);
        d.select(4); d.type("N");
        assert.equal(d.confirm.enabled, true);
        bindings.n = "echo private";
        d.click("AMKConfirm"); c.tick(1);
        assert.equal(d.confirm.enabled, false);
        assert.equal(c.check(), "i|");
        assert.doesNotMatch(c.messages.join("\n"), /private/);
        d.click("AMKCancel");
    }
});

function indexedApi(positions, bogus = "") {
    let pass = 0;
    const api = hints(value => value.startsWith("glyph:") ? value.slice(6).split(",") : undefined);
    const create = api.CreatePanel;
    api.CreatePanel = (...args) => {
        if (args[2]?.endsWith("_Hints")) pass++;
        return create(...args);
    };
    api.Localize = token => {
        const m = /^\{g:citadel_binding:(1st|2nd|3rd|4th|5th):'([^']+)'\}$/.exec(token);
        if (!m) return token;
        if (["AMKUnassigned", "+amk_unassigned_control"].includes(m[2])) return bogus;
        const value = positions(pass, m[2])?.[Number(m[1][0]) - 1];
        if (value === "literal") return token;
        if (value === "text") return "I";
        return value ? "glyph:" + value : "";
    };
    return api;
}

test("J31 resolves native positions before translating Mantle and never needs example keys", () => {
    for (const source of ["Mantle", "+in_mantle", "split"]) {
        const order = [];
        const api = indexedApi((pass, name) => {
            order.push([pass, name]);
            if (source === "split" && name === "+in_mantle") return ["P","7"];
            return name === source ? ["SPACE","J","P","7"] : ["SPACE","J"];
        });
        const c = client({api, available: []});
        visibility(c, true, false); c.body.handlers.onfocus(); c.tick(0.55);
        assert.equal(c.root.GetAttributeString("amk_jump_keys"), "");
        c.tick(0.6);
        assert.equal(c.check(), "7|p", c.messages.join("\n"));
        assert.deepEqual(order.slice(0,6).map(x => x[1]), [...Array(5).fill("Mantle"), "+in_mantle"]);
        assert.deepEqual(c.sent, []);
        assert.deepEqual(c.configRequests, []);
        assert.match(c.messages.join("\n"), /J31 ordinal=candidate/);
        noHints(c);
    }
});

test("J31 rejects repeated, missing, fake, mixed, conflicting or overflowing position results", () => {
    const full = ["SPACE","J","I","L"];
    for (const [positions, bogus] of [
        [() => ["SPACE","SPACE","SPACE","SPACE"]],
        [() => ["J","SPACE","I","L"]],
        [() => ["SPACE","J","I","I"]],
        [() => ["SPACE","J","I","J"]],
        [() => ["SPACE","J","I","L","P"]],
        [() => ["SPACE","J","I","literal"]],
        [() => ["SPACE","J","I","text"]],
        [() => ["SPACE","J","I","L,P"]],
        [() => ["SPACE","J","I","F11"]],
        [() => full, "glyph:Z"],
        [(n, name) => name === "Mantle" ? ["SPACE","J","I"] : ["SPACE","J","","L"]],
        [(n, name) => name === "Mantle" ? full : ["SPACE","J","R","7"]],
        [(n, name) => name === "Mantle" ? ["SPACE","J"] : ["I","L","F"]],
        [(n, name) => name === "Mantle" ? ["SPACE","J"] : n === 1 ? ["I","L"] : full],
        [(n, name) => (n === 1) === (name === "Mantle") ? full : ["SPACE","J"]],
        [n => n === 1 ? full : ["SPACE","J","R","7"]]
    ]) {
        const c = client({api: indexedApi(positions, bogus), output: notifications});
        visibility(c, true); c.tick(1.2);
        assert.equal(c.check(), "", c.messages.join("\n"));
        noHints(c);
    }
});

test("J31 keeps +jump, +in_jump and raw UI names separate from the verified console action", () => {
    const calls = [];
    const proto = {LoadKeyValuesFile(path) {
        calls.push(path);
        return {bindings:{a:"+jump",b:"+in_jump",c:"Mantle",d:"in_mantle",p:"+in_mantle",7:" +IN_MANTLE "}};
    }};
    const c = client({extra:{panorama:Object.create(proto)}});
    visibility(c, true); c.tick(1.2);
    assert.equal(c.check(), "7|p");
    assert.equal(calls.length, 4);
    assert.match(c.messages.join("\n"), /jsReaders=1/);
    let invoked = 0;
    const guarded = Object.create(Object.defineProperty({}, "LoadKeyValues", {get() { invoked++; }}));
    const denied = client({extra:{panorama:guarded}});
    visibility(denied, true); denied.tick(1.2);
    assert.equal(denied.check(), "");
    assert.equal(invoked, 0);
});

test("J31 reports #30's empty result with separate snippet, stock control and fallback signals", () => {
    for (const state of ["rejected", "error", "loaded"]) {
        const api = {CreatePanel(type, parent, id) {
            const p = new Panel(id || type, parent);
            p.BLoadLayoutSnippet = name => {
                if (name === "AMKClientState") return statusPanel(p);
                if (name !== "AMKConfigReply") return;
                if (state === "error") throw Error("private snippet failure");
                if (state === "loaded") new Panel("AMKReplyMarker", p);
                return state !== "rejected";
            };
            return p;
        }};
        let reads = 0;
        const c = client({replay: true, api, output:notifications, setup(root) {
            const fps = new Panel("FpsMaxSlider",root.FindChildTraverse("PopupSettings"));
            Object.defineProperty(new Panel("Value",fps), "text", {get() { reads++; }});
            Object.defineProperty(new Panel("Slider",fps), "value", {get() { reads++; }});
        }});
        visibility(c, true); c.tick(1.2);
        const log = c.messages.join("\n");
        assert.equal(c.check(), "");
        assert.equal(reads, 0);
        assert.ok(log.includes("bridge=no-control snippet=" + state + " marker=" +
            Number(state === "loaded") + " xml=missing factory=absent stock=VS"), log);
        assert.match(log, /J32 result=no-reply passes=1/);
        assert.doesNotMatch(log, /private snippet/);
        assert.equal(c.configRequests.length, 1);
        visibility(c, false); c.tick(0.3); visibility(c, true); c.tick(1);
        assert.equal(c.configRequests.length, 2);
        noHints(c);
    }
});

test("J31 reads a temporary fallback control and rejects disagreement with late XML", () => {
    for (const conflict of [false, true]) {
        let reply, lateEntry;
        const panels = [];
        const c = client({replay: true, available: [], onConfig(t) { reply = t * 2048 + pairIL; }, api:{
            CreatePanel(type, parent, id) {
                const p = new Panel(id || type, parent);
                p.BLoadLayoutSnippet = name => {
                    if (name === "AMKClientState") return statusPanel(p, ["1731", null]);
                };
                return p;
            },
            CreatePanelWithProperties(type, parent, id, attrs) {
                const control = new Panel(id, parent);
                panels.push({control, type, attrs});
                new Panel("Value", control).text = String(reply);
                if (conflict) {
                    const late = new Panel("AMKJumpReply", parent.FindChildTraverse("AMKReplyProbe"));
                    lateEntry = new Panel("Value", late);
                    lateEntry.text = String(reply + 1);
                    new Panel("Slider", late).value = reply + 1;
                }
                return control;
            }
        }});
        visibility(c, true, false); c.body.handlers.onfocus(); c.tick(1.2);
        assert.equal(c.check(), conflict ? "" : "i|l", c.messages.join("\n"));
        assert.equal(panels.length, conflict ? 1 : 2);
        if (conflict) assert.equal(lateEntry.acceptsFocus, false);
        for (const {type, control, attrs} of panels) {
            assert.equal(type, "CitadelSettingsSlider");
            assert.equal(attrs.convar, "amk_jump_reply_v32");
            assert.equal(attrs.hittestchildren, "false");
            assert.equal(attrs.acceptsfocus, "false");
            assert.equal(control.FindChild("Value").acceptsFocus, false);
        }
        noHints(c);
    }
});

test("J31 competing file, engine and indexed sources never override each other", () => {
    for (const output of [notifications, batch()]) {
        const api = indexedApi(() => ["SPACE","J","P","7"]);
        if (output === notifications) api.LoadKeyValues = () => ({bindings:{i:"+in_mantle", l:"+in_mantle"}});
        const c = client({api, output});
        visibility(c, true); c.tick(1.2);
        assert.equal(c.check(), "");
        assert.match(c.messages.join("\n"), /J32 result=disagreement/);
        noHints(c);
    }
});

test("J31 never uses a position-only answer to remove an existing binding", () => {
    const c = client({api:indexedApi(() => ["SPACE","J","I","L"]), output:notifications});
    visibility(c, true); c.tick(1.2);
    assert.equal(c.check(), "i|l");
    const before = c.configRequests.length;
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.rowEditor.click("AMKClear3");
    c.rowEditor.click("AMKConfirm");
    c.tick(1.2);
    assert.equal(c.configRequests.length, before);
    assert.equal(c.check(), "i|l");
    c.rowEditor.click("AMKCancel");
    noHints(c);
});
