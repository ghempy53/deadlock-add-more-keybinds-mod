const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui} = require("./panorama.js");

const script = execFileSync("python3", ["-B", "-c",
    "import build,sys;sys.stdout.buffer.write(build.script_source(protected=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});

function start(globals = {}, keys = "i|l") {
    const u = ui(keys, "J", globals, script);
    // In Valve's layout PopupSettings is a panel type with no fixed id.
    u.settings.paneltype = u.settings.id;
    u.settings.id = "";
    u.settings.AddClass("SettingsPopupVisible");
    return u;
}
const cache = u => u.root.GetAttributeString("amk_jump_keys", "");
const log = u => u.messages.join("\n");
function mixed(u, replacement = "B") {
    const d = u.open();
    d.setSecondary(replacement);
    d.click("AMKClear4");
    assert.ok(d.confirm.enabled);
    return d;
}
function updateRow(u, value = "B") {
    u.row.FindChildTraverse("keyboardSecondaryGlyph").FindChildTraverse("KeyboardLetter").text = value;
}

test("mixed save waits for the actual pair, even after Bind Hotkey disappears", () => {
    const u = start();
    const d = mixed(u);
    d.click("AMKConfirm");
    assert.deepEqual(u.nativeSaves, ["Jump / mantle"]);
    assert.ok(d.dialog.closed);
    u.tick(0.15);
    assert.deepEqual(u.commands, []);
    assert.equal(cache(u), "i|l");
    updateRow(u);
    u.tick(2);
    assert.deepEqual(u.commands, ['unbind "l"']);
    assert.equal(cache(u), "i|");
});

test("a native clear needs the unbound state, not a transient empty label", () => {
    const u = start();
    mixed(u, "").click("AMKConfirm");
    updateRow(u, "");
    u.tick(0.1);
    assert.deepEqual(u.commands, []);
    u.row.RemoveClass("hasSecondaryBinding");
    u.tick(1);
    assert.deepEqual(u.commands, ['unbind "l"']);
});

test("refused, thrown, and timed-out native requests never remove extras", () => {
    for (const mode of ["refused", "threw", "timed-out"]) {
        const u = start();
        const d = mixed(u);
        if (mode === "refused") d.dialog.confirmBinding = () => false;
        if (mode === "threw") d.dialog.confirmBinding = () => { throw Error("private command"); };
        d.click("AMKConfirm");
        u.tick(2);
        updateRow(u);
        u.tick(1);
        assert.deepEqual(u.commands, []);
        assert.equal(cache(u), "i|l");
        assert.doesNotMatch(log(u), /private command/);
    }
});

test("a different editor, view, native change, or session invalidates pending work", () => {
    for (const change of [
        u => u.open(),
        u => u.settings.AddClass("lookingAtUnitSpecificBinds"),
        u => u.settings.RemoveClass("SettingsPopupVisible"),
        u => u.settings.AddClass("Hidden"),
        u => u.row.DeleteAsync(),
        u => updateRow(u, "C"),
        u => u.root.SetAttributeString("amk_jump_keys", "x|y")
    ]) {
        const u = start();
        mixed(u).click("AMKConfirm");
        change(u);
        const before = cache(u);
        u.tick(0.1);
        updateRow(u);
        u.tick(2);
        assert.deepEqual(u.commands, [], String(change));
        assert.equal(cache(u), before);
    }
});

test("stale popup cannot confirm after the user starts another edit", () => {
    const u = start();
    const old = mixed(u);
    u.open();
    old.click("AMKConfirm");
    assert.deepEqual(u.nativeSaves, []);
    assert.deepEqual(u.commands, []);
    assert.equal(cache(u), "i|l");
});

test("an owner acquired during native confirmation is never unbound", () => {
    const bindings = {};
    const u = start({$: {LoadKeyValuesFile: () => ({bindings})}});
    const d = mixed(u);
    const close = d.dialog.confirmBinding;
    d.dialog.confirmBinding = () => {
        close();
        bindings.l = "echo private command";
        updateRow(u);
    };
    d.click("AMKConfirm");
    u.tick(2);
    assert.deepEqual(u.commands, []);
    assert.equal(cache(u), "i|");
    assert.doesNotMatch(log(u), /private command/);
});

test("a key moved to a native slot cannot be unbound by clearing its extra", () => {
    const u = start();
    mixed(u, "L").click("AMKConfirm");
    updateRow(u, "L");
    u.tick(2);
    assert.deepEqual(u.commands, []);
    assert.equal(cache(u), "i|");
});

test("a thrown second request keeps the remaining slot and never echoes the exception", () => {
    const calls = [];
    const u = start({$: {DispatchEvent(event, data) {
        if (event !== "CitadelConCommand") return;
        calls.push(data);
        if (calls.length === 2) throw Error("private command " + data);
    }}});
    const d = u.open();
    d.click("AMKClear3");
    d.click("AMKClear4");
    d.click("AMKConfirm");
    u.tick(1);
    assert.deepEqual(calls, ['unbind "i"', 'unbind "l"']);
    assert.equal(cache(u), "l|");
    assert.doesNotMatch(log(u), /private command|unbind/);
});

test("a partial two-key replacement keeps unremoved keys first in the two-slot cache", () => {
    for (const [failure, retained] of [[2, "i|l"], [3, "i|l"], [4, "l|x"]]) {
        const calls = [];
        const u = start({$: {DispatchEvent(event, data) {
            if (event !== "CitadelConCommand") return;
            calls.push(data);
            if (calls.length === failure) throw Error("private command " + data);
        }}});
        u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
        u.tick();
        const d = u.rowEditor;
        d.type("x");
        d.select(4);
        d.type("y");
        d.click("AMKConfirm");
        assert.deepEqual(calls, [
            'bind "x" "+in_mantle"', 'bind "y" "+in_mantle"', 'unbind "i"', 'unbind "l"'
        ].slice(0, failure));
        assert.equal(cache(u), retained);
        assert.doesNotMatch(log(u), /private command|unbind/);
    }
});

test("with no reader, false and true return values both preserve manual session editing", () => {
    for (const response of [false, true]) {
        const calls = [];
        const u = start({$: {DispatchEvent(event, data) {
            if (event === "CitadelConCommand") calls.push(data);
            return response;
        }}}, "");
        const d = u.clickPlus();
        d.type("i");
        d.click("AMKConfirm");
        assert.deepEqual(calls, ['bind "i" "+in_mantle"']);
        assert.equal(cache(u), "i|");
    }
});

test("only a verified replacement can remove the old key when a live reader is available", () => {
    for (const [applied, empty] of [[false, ""], [false, undefined], [true, ""]]) {
        const calls = [];
        const mapping = {uparrow: "+turnup", leftarrow: "+turnleft", i: "+in_mantle"};
        const u = start({
            Input: {GetCommandForKey: k => mapping[k.toLowerCase()] || empty},
            $: {DispatchEvent(event, data) {
                if (event !== "CitadelConCommand") return;
                calls.push(data);
                if (applied && data.startsWith("bind ")) mapping.l = "+in_mantle";
                if (applied && data.startsWith("unbind ")) delete mapping.i;
                return !applied;
            }}
        }, "i|");
        u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
        u.tick();
        u.rowEditor.type("l");
        u.rowEditor.click("AMKConfirm");
        const requested = ['bind "l" "+in_mantle"'];
        if (applied) requested.push('unbind "i"');
        assert.deepEqual(calls, requested);
        assert.equal(cache(u), applied ? "l|" : "i|");
    }
});

test("blank, ambiguous, or unchanged live reads cannot confirm a removal", () => {
    for (const previous of ["", undefined, "+in_mantle"]) {
        const mapping = {uparrow: "+turnup", leftarrow: "+turnleft", i: previous};
        const u = start({Input: {GetCommandForKey: k => mapping[k.toLowerCase()]}}, "i|");
        const d = u.open();
        d.click("AMKClear3");
        d.click("AMKConfirm");
        assert.deepEqual(u.commands, previous ? ['unbind "i"'] : []);
        assert.equal(cache(u), "i|");
    }
});

test("an indexed reader listing only the original Jump cannot verify its replacement", () => {
    const table = {"+turnup": ["UPARROW"], "+turnleft": ["LEFTARROW"], "+in_mantle": ["I"]};
    const u = start({Engine: {
        Key_LookupBindingEx(action, user, index) { return table[action]?.[index] ?? null; }
    }}, "i|");
    u.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    u.tick();
    u.rowEditor.type("l");
    u.rowEditor.click("AMKConfirm");
    assert.deepEqual(u.commands, ['bind "l" "+in_mantle"']);
    assert.equal(cache(u), "i|");
});
