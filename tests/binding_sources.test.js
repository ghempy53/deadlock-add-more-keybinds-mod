const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel} = require("./panorama.js");

const script = execFileSync("python3", ["-B", "-c",
    "import build, sys; sys.stdout.buffer.write(build.script_source(True))"
], {cwd: require("node:path").join(__dirname, "../tools"), encoding:"utf8"});

// No console output, file access, native extra glyphs or Lua registration.
// These are simulated APIs, not evidence they exist in the Windows client.
function settings({text, legacy, direct, attribute, calibrate = true, extra, cached, second = "J"} = {}) {
    const c = ui(cached, second, {...extra,
        setup(root) {
            const row = root.FindChildTraverse("MantleBinder");
            if (attribute) {
                row.SetAttributeString("bind", "Mantle");
                row.SetAttributeString("bind_in_mantle", attribute);
            }
            if (direct) row.GetDialogVariable = key => key === "bind_in_mantle" ? direct : "";
        },
        $: {
            Localize(input, owner) {
                if (input === "#citadel_keybind_popup_subtitle") return owner.marker;
                if (input === "{s:command}" && calibrate) return owner.marker;
                if (text && input.startsWith("{s:bind_")) return text(input.slice(8,-1), owner.id) ?? input;
                return legacy?.(input) ?? input;
            },
            CreatePanel(type, parent, id) {
                const p = new Panel(id || type, parent);
                if (p.id.endsWith("_Hints")) {
                    p.SetDialogVariable = (k, v) => { if (k === "command") p.marker = v; };
                    if (direct) p.GetDialogVariable = () => p.marker;
                }
                return p;
            }
        }
    }, script);
    c.visit = () => {
        c.settings.SetHasClass("SettingsPopupVisible", true);
        c.settings.SetHasClass("Hidden", false);
        c.body.handlers.onfocus();
    };
    c.read = () => c.root.GetAttributeString("amk_jump_keys", "");
    c.finish = () => {
        c.tick(1.2);
        assert.equal(c.root.all().filter(p => p.id.endsWith("_Hints")).length, 0);
        assert.deepEqual(c.commands, []);
        return c.read();
    };
    return c;
}
const label = value => (key, id) => id === "MantleBinder" && key === "in_mantle" ? value : undefined;
const consoleKeys = (keys, other = "") => key => keys.includes(key) ? " +IN_MANTLE " : other;

test("J32 seeds the existing row and both editors before the first hover using two scoped reads", () => {
    for (const options of [{text: label("I OR L")}, {text: label("SPACE / J / scancode12 / scancode15")},
        {direct: "L,I"}, {attribute: "I|L"},
        {legacy: input => input === "%in_mantle%" ? "L,I" : input},
        {legacy: input => input === "$" + "{+in_mantle}" ? "I|L" : input},
        {extra:{panorama:{GetCommandForKey: consoleKeys(["l","i"])}}}]) {
        const c = settings(options);
        c.tick(20);
        assert.equal(c.read(), "");
        c.visit();
        c.tick(0.55);
        assert.equal(c.read(), "");
        assert.equal(c.finish(), "i|l", c.messages.join("\n"));
        assert.equal(c.root.GetAttributeString("amk_jump_detected"), "i|l");
        c.row.FindChildTraverse("AMKKey4").handlers.onactivate();
        assert.deepEqual([c.rowEditor.face(3), c.rowEditor.face(4)], ["I","L"]);
        c.rowEditor.click("AMKCancel");
        const d = c.primary.handlers.onactivate();
        assert.deepEqual([d.face(3),d.face(4)], ["I","L"]);
        d.click("CancelBinding");
        assert.deepEqual(c.commands, []);
    }
});

test("J32 rejects sentences, partial pairs, duplicate scancodes and fallback expansions", () => {
    const options = ["", "I", "I J", "I,L,J", "I,SCANCODE12", "I,scancode015", "J,L",
        "SPACE,J,I", "I,F5", "press I or L", "I,L; private", "<b>I,L</b>", "I,?,L"].map(value => ({text: label(value)}));
    options.push({text: label("I,L"), calibrate:false});
    for (const other of ["jump","mantle","in_mantle_amk_unassigned_control"]) {
        options.push({text: key => key === other || key === "in_mantle" ? "I,L" : ""});
    }
    for (const input of options) {
        const c = settings(input);
        c.visit();
        assert.equal(c.finish(), "", c.messages.join("\n"));
        assert.doesNotMatch(c.messages.join("\n"), /private/);
    }
});

test("J32 never stitches sources together, changes manual keys or guesses after an edit", () => {
    let pass = 0;
    for (const options of [
        {text: (key,id) => key === "in_mantle" && id === "MantleBinder" ? (++pass === 1 ? "I,L" : "I,P") : ""},
        {text: label("I,L"), attribute:"K,L"},
        {text: label("I,L"), extra:{InputAPI:{GetBindingForKey: consoleKeys(["p","7"])}}},
        {text: label("I,L"), cached:"m|n"}
    ]) {
        const c = settings(options);
        c.visit();
        assert.equal(c.finish(), options.cached || "");
    }
    const c = settings({text:label("I,L")});
    c.visit();
    c.tick(0.55);
    c.primary.handlers.onactivate().click("CancelBinding");
    assert.equal(c.finish(), "");
});

test("J32 reads supported keys once per pass, skips getters and preserves one-key discovery", () => {
    const calls = [];
    let accesses = 0;
    const input = Object.create({GetBindingForKey(key) {
        calls.push(key);
        return key === "mouse5" ? "+in_mantle" : key === "r" ? "private command" : "+jump";
    }});
    Object.defineProperty(input, "GetCommandForKey", {get() { accesses++; }});
    const c = settings({extra:{Input:input, Game:{GetBindingForKey:input.GetBindingForKey}}});
    c.tick(2);
    assert.equal(calls.length, 0);
    c.visit();
    assert.equal(c.finish(), "mouse5|");
    assert.equal(accesses, 0);
    assert.equal(calls.length, 86);
    assert.equal(new Set(calls).size, 43);
    assert.doesNotMatch(c.messages.join("\n"), /private command/);
});

test("J32 rejects incomplete, compound, overflowing and failed reverse scans without logging values", () => {
    for (const bad of [undefined, 123, {}, "private;+in_mantle", "+in_mantle", () => { throw Error("private"); }]) {
        const c = settings({extra:{panorama:{GetCommandForKey(key) {
            if (key === "z") return typeof bad === "function" ? bad() : bad;
            return consoleKeys(["i","l"])(key);
        }}}});
        c.visit();
        assert.equal(c.finish(), "");
        assert.doesNotMatch(c.messages.join("\n"), /private/);
    }
});

test("J32 tries again on a new Settings visit when a source becomes available", () => {
    let available = false;
    const c = settings({text:(key,id) => available && id === "keyboardSecondaryGlyph" && key === "in_mantle" ? "7/P" : ""});
    c.visit();
    assert.equal(c.finish(), "");
    c.settings.SetHasClass("Hidden", true);
    c.tick(0.25);
    available = true;
    c.visit();
    assert.equal(c.finish(), "7|p");
    assert.match(c.messages.join("\n"), /J32 result=found-2 passes=2/);
});

test("J32 a complete negative scan or partial reader vetoes plausible labels", () => {
    for (const other of ["", null, undefined, "+in_use", "+in_use; +in_mantle"]) {
        const c = settings({text:label("I,L"), extra:{InputAPI:{GetBindingForKey(key) {
            return key === "i" || key === "l" ? other : "";
        }}}});
        c.visit();
        assert.equal(c.finish(), "");
    }
});

test("J32 a known console owner blocks replacement in the draft and again on Confirm", () => {
    const map = {i:"+in_mantle",p:"+in_use"};
    const c = settings({extra:{InputAPI:{GetBindingForKey:key => map[key] || ""}}});
    c.visit();
    assert.equal(c.finish(), "i|");
    const d = c.clickPlus();
    d.type("P");
    assert.equal(d.confirm.enabled, false);
    d.select(4);
    d.type("N");
    assert.equal(d.confirm.enabled, true);
    map.n = "echo private";
    d.click("AMKConfirm");
    assert.equal(d.confirm.enabled, false);
    assert.equal(c.read(), "i|");
    assert.deepEqual(c.commands, []);
    assert.doesNotMatch(c.messages.join("\n"), /private/);
    d.click("AMKCancel");
});

test("J32 clearing a cached extra leaves a reassigned console key alone", () => {
    const map = {i:"+in_mantle"};
    const c = settings({cached:"i|",extra:{InputAPI:{GetBindingForKey:key => map[key] || ""}}});
    c.visit();
    assert.equal(c.finish(), "i|");
    c.row.FindChildTraverse("AMKKey3").handlers.onactivate();
    c.rowEditor.click("AMKClear3");
    map.i = "+in_use";
    c.rowEditor.click("AMKConfirm");
    assert.equal(c.finish(), "|");
    assert.deepEqual(c.commands, []);
});
