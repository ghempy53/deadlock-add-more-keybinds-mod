const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, hideout, Panel, glyph} = require("./panorama.js");
const [editor, hudScript] = JSON.parse(execFileSync("python3", ["-B", "-c",
    "import build,json;print(json.dumps([build.script_source(protected=True).decode(),build.discovery_hud(protected=True).decode()]))"
], {cwd: __dirname + "/../tools", encoding: "utf8"}));

const jump = "+in_mantle";
const engine = (keys = {scancode12: jump, scancode15: jump}) => ({
    GetCommandForKey: k => ({UPARROW: "+turnup", LEFTARROW: "+turnleft", ...keys})[k]
});
const log = u => u.messages.join("\n");
function outer(u) {
    return [3,4].map(i => {
        const key = u.row.FindChildTraverse("AMKKey" + i);
        return key.GetParent().BHasClass("AMKBound") ? key.FindChildTraverse("KeyboardLetter").text : "";
    });
}
function noWrites(u) {
    assert.deepEqual(u.commands, []);
    assert.deepEqual(u.nativeSaves, []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "");
    assert.doesNotMatch(log(u), /in_mantle|secret|J4[0-7] /);
}
function start(globals = {}, hud, mode = "shared") {
    const u = ui("", "J", globals, editor);
    const top = mode === "separate" ? new Panel("HudWindow") : u.root;
    const h = hud && hideout(hudScript, top, hud, u.messages);
    h?.tick(10);
    u.settings.AddClass("SettingsPopupVisible");
    for (let n=0; n<70; ++n) {
        u.tick(0.05);
        if (mode !== "paused" && (mode !== "ack" || n < 12)) h?.tick(0.05);
    }
    return {u,h};
}

test("the #45 trace splits into separate, delayed, acknowledged and answered requests", () => {
    for (const [mode, result] of [["shared","replied"], ["separate","no-ack"], ["paused","no-ack"], ["ack","ack-only"]]) {
        const {u,h} = start({}, {}, mode);
        assert.match(log(u), new RegExp("local=no-reader hud=" + result));
        assert.match(log(u), /hud initial=no-reader/);
        assert.match(log(u), /ui row preview=false shown=-,-/);
        h.tick(3);
        u.tick(1);
        for (const gate of [u.primary, u.secondary]) {
            const d = gate.handlers.onactivate();
            u.tick(1);
            assert.deepEqual([d.face(3),d.face(4)], [undefined,undefined]);
            d.click("CancelBinding");
            u.tick(0.3);
        }
        const extra = u.clickPlus();
        u.tick(1);
        extra.click("AMKCancel");
        assert.equal(log(u).match(/popup open kind=/g)?.length, 2);
        assert.match(log(u), /cursor=1 linked=true/);
        assert.match(log(u), /cursor=2 linked=true/);
        assert.match(log(u), /popup result=no-reader/);
        assert.match(log(u), /ui extra preview=false shown=-,-/);
        assert.deepEqual(outer(u), ["",""]);
        noWrites(u);
    }
});

test("a real-control-shaped service on the second field is found from either entry and only appears after Cancel", () => {
    for (const gate of ["primary","secondary"]) {
        const {u} = start({setupDialog(d) {
            d.paneltype = "PopupKeybind";
            d.FindChildTraverse("SecondaryBinding").Input = {InputAPI: engine()};
        }});
        const dialog = u[gate].handlers.onactivate();
        u.tick(1);
        assert.match(log(u), /popup open kind=native/);
        assert.match(log(u), /SecondaryBinding.Input.InputAPI.GetCommandForKey/);
        assert.match(log(u), /popup result=saved-keys-i,l queued=true/);
        assert.deepEqual([dialog.face(3), dialog.face(4)], [undefined,undefined]);
        assert.deepEqual(outer(u), ["",""]);
        dialog.click("CancelBinding");
        u.tick(0.35);
        assert.deepEqual(outer(u), ["I","L"]);
        const later = u.open();
        assert.deepEqual([later.face(3), later.face(4)], ["I","L"]);
        later.click("AMKClear3");
        assert.equal(later.confirm.enabled, false);
        later.click("CancelBinding");
        u.tick(0.3);
        assert.deepEqual(outer(u), ["I","L"]);
        u.settings.RemoveClass("SettingsPopupVisible");
        u.tick(0.35);
        assert.deepEqual(outer(u), ["",""]);
        noWrites(u);
    }
});

test("an independently calibrated HUD reader can supply the pair on the first Settings visit", () => {
    const {u} = start({}, {GameUI: {Input: engine()}});
    assert.match(log(u), /hud request=1 ack=sent/);
    assert.match(log(u), /hud request=1 reply=saved-keys-i,l/);
    assert.deepEqual(outer(u), ["I","L"]);
    assert.match(log(u), /ui row preview=true shown=i,l/);
    noWrites(u);
});

test("a Settings nested service works without a HUD and follows another profile on reopen", () => {
    const source = {Input: engine()};
    const {u} = start({$:source});
    assert.deepEqual(outer(u), ["I","L"]);
    const d = u.open();
    assert.equal(d.face(4), "L");
    d.click("CancelBinding");
    u.settings.AddClass("Hidden");
    u.tick(0.4);
    source.Input.GetCommandForKey = engine({B:jump,V:jump}).GetCommandForKey;
    u.settings.RemoveClass("Hidden");
    u.tick(3);
    assert.deepEqual(outer(u), ["B","V"]);
    noWrites(u);
});

test("a matching HUD ticket cannot revive a late reply or override a conflicting local assignment", () => {
    const {u,h} = start({}, {Input:engine()}, "ack");
    h.tick(2);
    u.tick(1);
    assert.deepEqual(outer(u), ["",""]);
    assert.match(log(u), /stop=inactive-before-repeat/);
    const other = start({$: {Input: engine({b:jump})}}, {Input: engine()}).u;
    assert.match(log(other), /ui visit=1 result=disagreement/);
    assert.deepEqual(outer(other), ["",""]);
    noWrites(u);
    noWrites(other);
});

test("a closed or edited native dialog, a detached row and a hero-specific view cannot import keys", () => {
    for (const change of ["cancel","draft","detach","hero","close","conflict"]) {
        const {u} = start({setupDialog(d) { d.Input = engine(); }});
        const d = u.open();
        if (change === "cancel") d.click("CancelBinding");
        if (change === "draft") d.setPrimary("B");
        if (change === "detach") u.row.DeleteAsync();
        if (change === "hero") u.settings.AddClass("lookingAtUnitSpecificBinds");
        if (change === "close") u.settings.AddClass("Hidden");
        if (change === "conflict") {
            const binder = new Panel("Other",u.body);
            binder.AddClass("BindingRow");
            binder.AddClass("hasPrimaryBinding");
            glyph(binder,"keyboardMainGlyph","I");
        }
        u.tick(1);
        if (change !== "cancel") d.click("CancelBinding");
        u.tick(0.4);
        assert.deepEqual(outer(u), ["",""], change);
        noWrites(u);
    }
});

test("the plus editor never impersonates the native dialog or imports into a user's draft", () => {
    const keys = {scancode12: jump, scancode15: jump};
    const u = ui("", "J", {Input:engine(keys), $: {
        DispatchEvent(event, command) {
            assert.equal(event, "CitadelConCommand");
            u.commands.push(command);
            if (command === 'bind "b" "+in_mantle"') keys.b = jump;
        }
    }}, editor);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(0.3);
    const d = u.clickPlus();
    d.type("b");
    u.tick(3);
    assert.equal(d.face(3), "B");
    assert.equal(d.face(4), undefined);
    assert.doesNotMatch(log(u), /J48 popup/);
    d.click("AMKConfirm");
    u.tick(0.5);
    assert.deepEqual(outer(u), ["B",""]);
    assert.deepEqual(u.commands, ['bind "b" "+in_mantle"']);
});

test("non-Jump editors and repeated idle ticks cannot start extra reads", () => {
    const {u} = start();
    const initial = u.messages.length;
    u.open("Dash");
    u.tick(12);
    assert.equal(u.messages.length, initial);
    assert.doesNotMatch(log(u), /J48 popup/);
    noWrites(u);
});

test("opening Space before the first visibility tick links the result to this visit", () => {
    const u = ui("", "J", {setupDialog(d) { d.Input = engine(); }}, editor);
    u.settings.AddClass("SettingsPopupVisible");
    const d = u.primary.handlers.onactivate();
    u.tick(1);
    d.click("CancelBinding");
    u.tick(2);
    assert.deepEqual(outer(u), ["I","L"]);
    noWrites(u);
});

test("an unavailable first popup cannot veto a verified second popup", () => {
    let count = 0;
    const {u} = start({setupDialog(d) { if (++count === 2) d.Input = engine(); }});
    for (const gate of [u.primary,u.secondary]) {
        const d = gate.handlers.onactivate();
        u.tick(1);
        d.click("CancelBinding");
        u.tick(0.35);
    }
    assert.match(log(u), /popup result=no-reader queued=true/);
    assert.deepEqual(outer(u), ["I","L"]);
    noWrites(u);
});

test("blocked and lost attributes cannot spin the reader or claim delivery", () => {
    for (const attr of ["amk48_visit", "amk48_popup", "lost"]) {
        const u = ui("", "J", {setupDialog(d) { d.Input = engine(); }}, editor);
        const write = u.row.SetAttributeString.bind(u.row);
        u.row.SetAttributeString = (k,v) => { if (k !== attr) write(k,v); };
        u.settings.AddClass("SettingsPopupVisible");
        u.tick(3);
        const d = u.primary.handlers.onactivate();
        u.tick(1);
        if (attr === "lost") write("amk48_visit", "");
        d.click("CancelBinding");
        u.tick(7);
        const failure = {amk48_visit: "visit-storage", amk48_popup: "popup-storage", lost: "visit-lost"}[attr];
        assert.equal(log(u).split("failure=" + failure).length, 2);
        if (attr === "amk48_popup") assert.match(log(u), /queued=false failure=popup-storage/);
        assert.deepEqual(outer(u), ["",""]);
        noWrites(u);
    }
});

test("simultaneous startup still gives the HUD time to acknowledge and repeat", () => {
    const u = ui("", "J", {}, editor);
    const h = hideout(hudScript,u.root,{Input:engine()},u.messages);
    u.settings.AddClass("SettingsPopupVisible");
    for (let n=0; n<70; ++n) { u.tick(0.05); h.tick(0.05); }
    assert.match(log(u), /hud=replied/);
    assert.match(log(u), /reply=saved-keys-i,l stored=true/);
    assert.deepEqual(outer(u), ["I","L"]);
    noWrites(u);
});

test("leaving the Hideout before delivery retracts a reply and its acknowledgement", () => {
    const u = ui("", "J", {}, editor);
    const h = hideout(hudScript,u.root,{Input:engine()},u.messages);
    h.tick(10);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(0.4);
    h.tick(1);
    assert.match(log(u), /reply=saved-keys-i,l stored=true/);
    h.hud.RemoveClass("InHideout");
    h.tick(0.3);
    u.tick(3);
    assert.match(log(u), /stop=inactive/);
    assert.deepEqual(outer(u), ["",""]);
    noWrites(u);
});

test("already visible Settings waits past the HUD's two-second startup boundary", () => {
    const u = ui("", "J", {setup: root => root.FindChildTraverse("PopupSettings").AddClass("SettingsPopupVisible")}, editor);
    const h = hideout(hudScript, u.root, {Input:engine()}, u.messages);
    for (let n=0; n<70; ++n) { u.tick(0.05); h.tick(0.05); }
    assert.deepEqual(outer(u), ["I","L"]);
    assert.match(log(u), /hud=replied/);
    noWrites(u);
});

function refuseI(u, d) {
    d.type("i");
    assert.equal(d.face(3), "I");
    assert.equal(d.confirm.enabled, false);
    assert.match(d.find("AMKBinding3").FindChildrenWithClassTraverse("AMKConflict")[0].text, /Console binding/);
    noWrites(u);
}

test("a calibrated non-Jump result vetoes both editor paths even with no file reader", () => {
    for (const native of [false, true]) {
        const {u} = start({$: {Input: engine({i: "secret_action arg"})}});
        assert.match(log(u), /local=saved-none/);
        const d = native ? u.open() : u.clickPlus();
        if (native) d.select(3);
        refuseI(u, d);
    }
});

test("nested popup evidence stays private and reaches the plus editor after Cancel", () => {
    const {u} = start({setupDialog(dialog) {
        dialog.FindChildTraverse("SecondaryBinding").Input = {InputAPI: engine({scancode12: "secret_action"})};
    }});
    const d = u.open();
    u.tick(1);
    d.click("CancelBinding");
    u.tick(0.5);
    assert.equal(u.row.GetAttributeString("amk48_occupied", ""), "1:i");
    refuseI(u, u.clickPlus());
});

test("only a matching live HUD reply vetoes a key, and only for its Settings visit", () => {
    const {u,h} = start({}, {Input: engine({I: "secret_action"})});
    assert.match(log(u), /hud=replied/);
    const d = u.clickPlus();
    refuseI(u, d);
    d.click("AMKCancel");
    u.settings.RemoveClass("SettingsPopupVisible");
    u.tick(0.5);
    h.hud.RemoveClass("InHideout");
    h.tick(0.5);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    u.root.SetAttributeString("amk48_occupied", "1:i");
    const next = u.clickPlus();
    next.type("i");
    assert.equal(next.confirm.enabled, true);
    noWrites(u);
});

test("Confirm refreshes ownership even when the draft has not changed", () => {
    const keys = {};
    const {u} = start({Input: engine(keys)});
    const d = u.clickPlus();
    d.type("i");
    assert.equal(d.confirm.enabled, true);
    keys.scancode12 = "secret_action";
    d.click("AMKConfirm");
    assert.equal(d.confirm.enabled, false);
    noWrites(u);
});

test("a visit veto also prevents a conflicting preview from being displayed", () => {
    const u = ui("", "J", {Input: engine()}, editor);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(0.35);
    const id = u.row.GetAttributeString("amk48_visit", "");
    assert.ok(id);
    u.row.SetAttributeString("amk48_occupied", id + ":i");
    u.tick(3);
    assert.match(log(u), /local=saved-keys-i,l/);
    assert.deepEqual(outer(u), ["",""]);
    noWrites(u);
});

// J48 coverage replay. The layouts name the containers. The children, classes,
// timing and every command reader below are test inputs, not Valve APIs.
function mapWindow(u) {
    const dashboard = new Panel("Dashboard", u.root);
    const manager = new Panel("PopupManager", dashboard);
    u.settings.SetParent(manager);
    const tooltips = new Panel("TooltipManager", dashboard);
    return function mount() {
        const popup = new Panel("PopupKeybindMap", manager);
        const view = new Panel("KeybindMapView", popup);
        const keyboard = new Panel("KeybindMapKeyboard", view);
        const key = new Panel("", keyboard);
        key.AddClass("KeybindMapKey");
        const groups = new Panel("KeybindMapTooltipGroups", tooltips);
        const command = new Panel("", groups);
        command.AddClass("KeybindMapTooltipCommand");
        return {popup, view, keyboard, key, command};
    };
}

function visit(u) {
    const first = u.messages.length;
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(4);
    return u.messages.slice(first).join("\n");
}

function leave(u) {
    u.settings.RemoveClass("SettingsPopupVisible");
    u.tick(0.5);
}

test("J48 samples the map view and keyboard and skips child keys and tooltips", () => {
    for (const target of ["view", "keyboard", "key", "command"]) {
        const u = ui("", "J", {}, editor);
        const map = mapWindow(u)();
        const read = engine({b:jump, v:jump}).GetCommandForKey;
        const calls = [];
        map[target].GetCommandForKey = name => { calls.push(name); return read(name); };
        visit(u);
        assert.match(log(u), /targets=.*\bmapKeys\b/);
        assert.doesNotMatch(log(u), /contextMissing=.*\bmap\b/);
        if (target === "view" || target === "keyboard") {
            assert.equal(calls.filter(k => k === "amk48_missing").length, 2);
            assert.match(log(u), /local=saved-keys-b,v/);
            assert.deepEqual(outer(u), ["B","V"]);
        } else {
            assert.deepEqual(calls, []);
            assert.match(log(u), /local=no-reader/);
            assert.deepEqual(outer(u), ["",""]);
        }
        noWrites(u);
    }
});

test("J48 samples the map again and rejects a reader present for only one pass", () => {
    for (const presentFirst of [false, true]) {
        const u = ui("", "J", {}, editor);
        const mount = mapWindow(u);
        const attach = () => {
            const map = mount();
            map.keyboard.GetCommandForKey = engine({b:jump, v:jump}).GetCommandForKey;
            return map;
        };
        const first = presentFirst && attach();
        u.settings.AddClass("SettingsPopupVisible");
        u.tick(0.35);
        assert.match(log(u), /pass=1 byKey=/);
        assert.doesNotMatch(log(u), /pass=2 byKey=/);
        if (first) first.popup.SetParent(new Panel("Detached"));
        else attach();
        u.tick(4);
        assert.equal(log(u).match(/contextMissing=.*map,mapKeys/g)?.length, 1);
        assert.equal(log(u).match(/byKey=1 jobs=1/g)?.length, 1);
        assert.match(log(u), /local=changed/);
        assert.deepEqual(outer(u), ["",""]);
        noWrites(u);
    }
});

test("J48 does not revisit a later map on either native entry, and presence does not prove visibility", () => {
    const u = ui("", "J", {}, editor);
    const mount = mapWindow(u);
    visit(u);
    assert.match(log(u), /contextMissing=.*map,mapKeys/);
    const map = mount();
    map.keyboard.GetCommandForKey = engine({b:jump, v:jump}).GetCommandForKey;
    u.tick(4);
    for (const gate of [u.primary, u.secondary]) {
        const d = gate.handlers.onactivate();
        u.tick(1);
        assert.deepEqual([d.face(3), d.face(4)], [undefined,undefined]);
        d.click("CancelBinding");
        u.tick(0.5);
    }
    assert.equal(log(u).match(/popup result=no-reader queued=true/g)?.length, 2);
    assert.doesNotMatch(log(u), /mapKeys.GetCommandForKey/);
    assert.deepEqual(outer(u), ["",""]);
    leave(u);
    map.popup.AddClass("Hidden");
    map.popup.visible = false;
    visit(u);
    // A historical false positive for readiness. A future reader must check
    // its owner and freshness before trusting any populated controls.
    assert.match(log(u), /mapKeys.GetCommandForKey/);
    assert.deepEqual(outer(u), ["B","V"]);
    noWrites(u);
});

test("even perfect occupancy stays identical when engine commands swap or all Jump extras disappear", () => {
    const u = ui("", "J", {}, editor);
    const {keyboard, key} = mapWindow(u)();
    const inputs = ["b", "v", "i", "l"];
    const keys = inputs.map((name, i) => {
        const cap = i ? new Panel("", keyboard) : key;
        cap.AddClass("KeybindMapKey");
        new Panel("KeyLabel", cap).text = name.toUpperCase();
        return cap;
    });
    const assignments = {};
    let previous;
    for (const extras of [["i","l"], ["b","v"], [], ["i","l"]]) {
        inputs.forEach((name, i) => {
            assignments[name] = extras.includes(name) ? jump : "secret_action";
            keys[i].SetHasClass("Bound", !!assignments[name]);
        });
        const state = keys.map(cap => [cap.FindChild("KeyLabel").text, cap.BHasClass("Bound")]);
        if (previous) assert.deepEqual(state, previous);
        previous = state;
        assert.match(visit(u), /local=no-reader/);
        assert.deepEqual(outer(u), ["",""]);
        noWrites(u);
        leave(u);

        // Same occupancy, now supply actual command identity in the mock.
        keyboard.GetCommandForKey = engine(assignments).GetCommandForKey;
        const result = visit(u);
        assert.match(result, extras.length ? /local=saved-keys-/ : /local=saved-none/);
        const expected = extras.length ? extras.map(k => k.toUpperCase()) : ["",""];
        assert.deepEqual(outer(u), expected);
        const d = u.open();
        assert.deepEqual([d.face(3) || "", d.face(4) || ""], expected);
        d.click("CancelBinding");
        u.tick(0.5);
        assert.deepEqual(outer(u), expected);
        noWrites(u);
        leave(u);
        delete keyboard.GetCommandForKey;
    }
});

test("J48 file counters exclude the separate input config check", () => {
    const {u} = start({Input: {config: {bindings: {b: jump}}}});
    assert.match(log(u), /files pass=2 readers=0 stores=0 caches=0 blocked=0/);
    assert.match(log(u), /Input.config=keys-b/);
    assert.deepEqual(outer(u), ["B",""]);
    noWrites(u);

    let reads = 0;
    const blocked = start({Input: {get config() { reads++; return {bindings: {b: jump}}; }}}).u;
    assert.equal(reads, 0);
    assert.match(log(blocked), /files pass=2 readers=0 stores=0 caches=0 blocked=0/);
    assert.match(log(blocked), /config-blocked=Input/);
    assert.match(log(blocked), /local=no-reader/);
    assert.deepEqual(outer(blocked), ["",""]);
    noWrites(blocked);
});

test("J48 saved-none cannot distinguish undefined answers from explicit empty strings after calibration", () => {
    for (const missing of [undefined, ""]) {
        const read = engine({}).GetCommandForKey;
        const {u} = start({Input: {GetCommandForKey: k => read(k) ?? missing}});
        assert.match(log(u), /byKey=1 jobs=1/);
        assert.match(log(u), /arrows=2\/0 .*mapped=2 .*outcome=none/);
        assert.match(log(u), /local=saved-none/);
        assert.deepEqual(outer(u), ["",""]);
        noWrites(u);
    }
});
