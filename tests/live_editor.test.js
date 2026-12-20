// Exercise the two assembled guarded scripts independently from the popup's map observer.
// The panel lifetimes and command readers below are synthetic.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, hideout, Panel, glyph} = require("./panorama.js");
const [editor, hud] = JSON.parse(execFileSync("python3", ["-B", "-c", [
    "import build,json",
    "print(json.dumps([f(protected=True, live=True).decode() for f in (build.script_source, build.discovery_hud)]))"
].join("\n")], {cwd: __dirname + "/../tools", encoding: "utf8"}));

function reader(keys = {}) {
    const calls = [];
    return {calls, GetCommandForKey(name) {
        calls.push(name);
        return ({UPARROW: "+turnup", LEFTARROW: "+turnleft", ...keys})[name];
    }};
}

function session(settings = {}, hideoutGlobals = {}) {
    const u = ui("", "J", settings, editor);
    const h = hideout(hud, u.root, hideoutGlobals, u.messages);
    const manager = new Panel("PopupManager", h.hud);
    u.settings.SetParent(manager);
    function advance(seconds) {
        for (let i = 0; i < Math.round(seconds * 20); ++i) {
            u.tick(0.05);
            h.tick(0.05);
        }
    }
    return {u, h, manager, advance};
}

function unchanged(u) {
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "");
    assert.equal(u.row.GetAttributeString("amk50_preview", ""), "");
    for (const n of [3, 4]) {
        assert.equal(u.row.FindChildTraverse("AMKKey" + n).GetParent().BHasClass("AMKBound"), false);
    }
    assert.doesNotMatch(u.messages.join("\n"), /private_action|in_mantle|\[Jump\] J4[0-9] /);
}

test("J50 keeps map readers out of both Settings and HUD, including before and between passes", () => {
    for (const timing of ["before", "between", "after", "hidden"]) {
        const sensor = reader();
        const {u, h, manager, advance} = session({Input: sensor});
        const fake = reader({b: "+in_mantle", v: "+in_mantle", i: "private_action"});
        function mount() {
            const popup = new Panel("", manager);
            popup.paneltype = "PopupKeybindMap";
            if (timing === "hidden") popup.AddClass("Hidden"); // .visible stays true
            const view = new Panel("KeybindMapView", popup);
            view.paneltype = "CitadelKeybindMapView";
            const keyboard = new Panel("KeybindMapKeyboard", view);
            const key = new Panel("", keyboard);
            key.AddClass("KeybindMapKey");
            key.AddClass("Bound");
            new Panel("KeyLabel", key).text = "B";
            for (const p of [view, keyboard, key]) p.GetCommandForKey = fake.GetCommandForKey;
        }
        if (timing === "before" || timing === "hidden") mount();
        h.tick(3);
        u.settings.AddClass("SettingsPopupVisible");
        advance(0.35);
        const passes = () => sensor.calls.filter(k => k === "amk50_missing").length;
        assert.equal(passes(), 1);
        if (timing === "between") mount();
        advance(3);
        assert.equal(passes(), 2);
        const snapshots = u.messages.filter(m => m.includes("mapAtSample=")).map(m => m.split("=")[1]);
        assert.deepEqual(snapshots, timing === "between" ? ["missing", "present"] :
            timing === "after" ? ["missing"] : ["present"]);
        if (timing === "after") mount();
        advance(1);
        for (const gate of [u.primary, u.secondary]) {
            const d = gate.handlers.onactivate();
            advance(1);
            assert.deepEqual([d.face(3), d.face(4)], [undefined, undefined]);
            d.click("CancelBinding");
            advance(0.5);
        }
        assert.deepEqual(fake.calls, [], timing);
        assert.deepEqual([...u.clearedDrafts, ...u.requests], [], "discovery cannot touch native capture");
        assert.equal(u.row.GetAttributeString("amk50_visit", ""), "1");
        assert.equal(u.row.GetAttributeString("amk50_occupied", ""), "1:");
        assert.match(u.messages.join("\n"), /\[Jump\] J50 ui watch=ready/);
        assert.match(u.messages.join("\n"), /\[Jump\] J50 hud loaded/);
        assert.doesNotMatch(u.messages.join("\n"), /pass=|signatures=|targets=|keyReader=/);
        unchanged(u);
    }
});

test("J50 preserves native capture, duplicate validation, Settings conflicts and Cancel", () => {
    const {u, advance} = session();
    const row = new Panel("MoveRightBinder", u.body);
    row.AddClass("BindingRow");
    row.AddClass("hasPrimaryBinding");
    glyph(row, "keyboardMainGlyph", "D");
    u.settings.AddClass("SettingsPopupVisible");
    advance(3.5);
    for (const [gate, slot] of [[u.primary, "Primary"], [u.secondary, "Secondary"]]) {
        gate.handlers.onmouseover();
        assert.equal(gate.FindChildTraverse("KeyboardLetter").style.color, "#FFEFD766");
        gate.handlers.onmouseout();
        const d = gate.handlers.onactivate();
        assert.ok(d.find(slot + "Binding").BHasClass("ShowCursor"));
        d.press(3, "B");
        assert.equal(d.face(3), "B");
        assert.equal(d.confirm.enabled, true);
        for (const key of ["J", "B", "D"]) {
            d.press(4, key);
            assert.ok(d.find("AMKBinding4").BHasClass("AlreadyBound"));
            assert.equal(d.confirm.enabled, false);
        }
        d.click("CancelBinding");
        advance(0.5);
        unchanged(u);
    }
});

test("J50 keeps Settings, HUD and Bind Hotkey owner vetoes across the three editor paths", () => {
    for (const source of ["settings", "hud", "popup"]) {
        const Input = reader({scancode12: "private_action arg"});
        const {u, advance} = session(source === "settings" ? {Input} : {
            setupDialog(dialog) {
                if (source === "popup") dialog.FindChildTraverse("SecondaryBinding").Input = {InputAPI: Input};
            }
        }, source === "hud" ? {Input} : {});
        u.settings.AddClass("SettingsPopupVisible");
        advance(3.5);
        for (const gate of [u.primary, u.secondary, null]) {
            const d = gate ? gate.handlers.onactivate() : u.clickPlus();
            advance(1);
            assert.equal(u.row.GetAttributeString("amk50_occupied", ""), "1:i", source);
            if (gate) d.select(3);
            d.type("i");
            assert.equal(d.face(3), "I");
            assert.equal(d.confirm.enabled, false);
            assert.match(d.find("AMKBinding3").FindChildrenWithClassTraverse("AMKConflict")[0].text, /Console binding/);
            d.click(gate ? "CancelBinding" : "AMKCancel");
            advance(0.5);
            unchanged(u);
        }
    }
});

test("J50 Confirm rechecks a newly occupied key before any write", () => {
    const keys = {};
    const {u, advance} = session({Input: reader(keys)});
    u.settings.AddClass("SettingsPopupVisible");
    advance(3.5);
    const d = u.clickPlus();
    d.type("b");
    assert.equal(d.confirm.enabled, true);
    keys.b = "private_action";
    d.click("AMKConfirm");
    assert.equal(d.confirm.enabled, false);
    unchanged(u);
});

test("J50 keeps a calibrated non-map preview read-only and confined to its visit", () => {
    const Input = reader({b: "+in_mantle", v: "+in_mantle"});
    const {u, h, advance} = session({}, {GameUI: {Input}});
    h.tick(3);
    assert.deepEqual(Input.calls, [], "no unsolicited HUD probe");
    u.settings.AddClass("SettingsPopupVisible");
    advance(3.5);
    assert.equal(u.row.GetAttributeString("amk50_preview", ""), "space|j|b|v");
    assert.equal(u.root.GetAttributeString("amk50_reply", ""), "");
    const d = u.primary.handlers.onactivate();
    assert.deepEqual([d.face(3), d.face(4)], ["B", "V"]);
    d.click("AMKClear3");
    assert.equal(d.confirm.enabled, false);
    d.click("CancelBinding");
    advance(0.5);
    u.settings.RemoveClass("SettingsPopupVisible");
    advance(0.5);
    unchanged(u);
});
