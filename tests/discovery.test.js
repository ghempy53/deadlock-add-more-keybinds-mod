const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {execFileSync} = require("node:child_process");
const {ui, Panel, glyph} = require("./panorama.js");
const [editor, hudScript] = JSON.parse(execFileSync("python3", ["-B", "-c",
    "import build,json;print(json.dumps([build.script_source(discovery=True).decode(),build.discovery_hud().decode()]))"
], {cwd: __dirname + "/../tools", encoding: "utf8"}));
const jump = "+in_mantle", pair = {i: jump, l: jump};
const profile = (bindings = pair) => ({ProfileStorage: {config: {bindings}}});
const log = u => u.messages.join("\n");
const key = (u, slot) => u.row.FindChildTraverse("AMKKey" + slot);
function outer(u) {
    return [3, 4].map(slot => {
        const cap = key(u, slot);
        return cap.GetParent().BHasClass("AMKBound") ?
            cap.FindChild("AMKText").FindChild("KeyboardLetter").text : "";
    });
}
function unchanged(u) {
    assert.deepEqual(u.commands, []);
    assert.deepEqual(u.nativeSaves, []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys", ""), "");
    assert.doesNotMatch(log(u), /in_mantle|secret/);
}
function show(u, enabled = true) {
    u.settings.SetHasClass("SettingsPopupVisible", enabled);
    u.settings.SetHasClass("Hidden", !enabled);
    u.tick(enabled ? 1.6 : 0.35);
}
// Run the two layouts in different VMs and connect only through a panel.
// Advance the HUD independently so the handshake cannot use a shared JS global.
function hideout(root, globals, messages) {
    const hud = new Panel("Hud", root), context = new Panel("Hideout", hud);
    hud.AddClass("InHideout");
    const queue = [];
    let clock = 0;
    vm.runInNewContext(hudScript, {...globals, $: {
        GetContextPanel: () => context, Msg: line => messages.push(line),
        Schedule: (s, fn) => queue.push({at: s + clock, fn})
    }});
    return {hud, tick(seconds) {
        const end = clock + seconds;
        for (let n = 0; queue.length; n++) {
            assert.ok(n < 5000, "bounded scheduling");
            queue.sort((a,b) => a.at - b.at);
            if (queue[0].at > end) break;
            const next = queue.shift();
            clock = next.at;
            next.fn();
        }
        clock = end;
    }};
}
function both(u, h) {
    u.settings.AddClass("SettingsPopupVisible");
    for (let i = 0; i < 35; ++i) { u.tick(0.05); h.tick(0.05); }
}

test("only the fresh Hideout reply supplies the pair to an otherwise empty Settings VM", () => {
    const u = ui("", "J", {}, editor);
    const h = hideout(u.root, profile(), u.messages);
    h.tick(4);
    assert.match(log(u), /hud result=saved-keys-i,l/);
    assert.deepEqual(outer(u), ["", ""]);
    both(u, h);
    assert.match(log(u), /ui local=no-reader hud=replied result=preview/);
    assert.match(log(u), /row preview=true shown=i,l/);
    assert.deepEqual(outer(u), ["I", "L"]);
    assert.equal(u.extra.BHasClass("AMKAvailable"), false);
    assert.equal(u.wrapper.BHasClass("AMKJumpPartial"), false);
    assert.equal(u.root.GetAttributeString("amk45_reply", "?"), "");
    unchanged(u);
});

test("all four entry points load both keys and Cancel is side effect free", () => {
    const u = ui("", "J", profile(), editor);
    show(u);
    for (let slot = 1; slot <= 4; slot++) {
        const button = [u.primary, u.secondary, key(u,3), key(u,4)][slot - 1];
        const dialog = button.handlers.onactivate() || u.rowEditor;
        u.tick();
        assert.deepEqual([dialog.face(3), dialog.face(4)], ["I", "L"]);
        if (slot > 2) assert.ok(dialog.find("AMKField" + slot).BHasClass("ShowCursor"));
        dialog.click(slot > 2 ? "AMKCancel" : "CancelBinding");
        assert.deepEqual(outer(u), ["I", "L"]);
    }
    assert.match(log(u), /native preview=true shown=i,l/);
    assert.match(log(u), /extra preview=true shown=i,l/);
    unchanged(u);
});

test("saved preview can never authorize bind or unbind through either editor", () => {
    for (const direct of [false, true]) {
        const u = ui("", "J", profile(), editor);
        show(u);
        if (direct) key(u, 3).handlers.onactivate();
        const d = direct ? u.rowEditor : u.open();
        d.click("AMKClear3");
        d.select(3);
        d.type("v");
        assert.equal(d.confirm.enabled, false);
        d.confirm.handlers.onactivate();
        d.click(direct ? "AMKCancel" : "CancelBinding");
        unchanged(u);
    }
});

test("J44 no reader leaves slots free and manual confirmation still works", () => {
    const u = ui("", "J", {}, editor);
    const h = hideout(u.root, {}, u.messages);
    h.tick(4);
    both(u, h);
    assert.match(log(u), /hud scan=done/);
    assert.match(log(u), /ui local=no-reader hud=replied result=unavailable/);
    assert.deepEqual(outer(u), ["", ""]);
    const d = u.clickPlus();
    d.type("b");
    d.click("AMKConfirm");
    assert.deepEqual(outer(u), ["B", ""]);
    assert.deepEqual(u.commands, ['bind "b" "+in_mantle"']);
});

test("a different profile or cleared table replaces the preview on a later visit", () => {
    const source = profile();
    const u = ui("", "J", source, editor);
    for (const [data, expected] of [[pair, ["I", "L"]], [{SCANCODE5: jump, v: jump}, ["B", "V"]],
        [{l: jump}, ["L", ""]], [{}, ["", ""]], [undefined, ["", ""]]]) {
        source.ProfileStorage.config.bindings = data;
        show(u);
        assert.deepEqual(outer(u), expected);
        assert.equal(u.extra.BHasClass("AMKAvailable"), !expected[1]);
        show(u, false);
        assert.deepEqual(outer(u), ["", ""]);
    }
    unchanged(u);
});

test("exact command lookup needs two control keys and a missing key", () => {
    for (const good of [true, false]) {
        const commands = {UPARROW: "+turnup", LEFTARROW: good ? "+turnleft" : "", b: jump, v: jump};
        const u = ui("", "J", {Engine: {InputSystem: {GetBindingForKey: k => commands[k] || ""}}}, editor);
        show(u);
        assert.deepEqual(outer(u), good ? ["B", "V"] : ["", ""]);
        unchanged(u);
    }
});

test("file-only KV1 preview is calibrated before either saved path and refreshed once per visit", () => {
    const calls = [];
    const u = ui("", "J", {FileSystem: {FileToString(path) {
        calls.push(path);
        if (path === "cfg/amk_j44_control.vcfg") return '"config" { "amk_control" "j44" "bindings" { "b" "+amk44_marker" } }';
        if (path === "cfg/user_keys_0_slot0.vcfg")
            return '"config" { "bindings" { "scancode12" "+in_mantle" "l" "+in_mantle" "k" "say secret" } }';
        return null;
    }}}, editor);
    assert.equal(calls.length, 0);
    show(u);
    assert.deepEqual(outer(u), ["I", "L"]);
    u.tick(5);
    u.row.handlers.onmouseover();
    assert.equal(calls.length, 10);
    assert.deepEqual(calls.slice(0, 2), ["cfg/amk_j44_control.vcfg", "cfg/amk_j44_absent.vcfg"]);
    unchanged(u);
});

test("disagreement between scopes, a missing ticket and stale replies cannot create mixed pairs", () => {
    const u = ui("", "J", profile(), editor);
    const h = hideout(u.root, profile({b: jump, v: jump}), u.messages);
    h.tick(4);
    both(u, h);
    assert.deepEqual(outer(u), ["", ""]);
    assert.match(log(u), /result=disagreement/);
    const other = ui("", "J", {}, editor);
    other.settings.AddClass("SettingsPopupVisible");
    other.tick(0.4);
    other.root.SetAttributeString("amk45_reply", "999:saved-keys-i,l");
    other.tick(2);
    assert.deepEqual(outer(other), ["", ""]);
    unchanged(other);
    unchanged(u);
});

test("missing source on revisit retires the HUD preview even after a successful prior load", () => {
    const u = ui("", "J", {}, editor);
    const h = hideout(u.root, profile(), u.messages);
    h.tick(4);
    both(u, h);
    assert.deepEqual(outer(u), ["I", "L"]);
    show(u, false);
    h.hud.RemoveClass("InHideout");
    h.tick(1);
    show(u);
    assert.deepEqual(outer(u), ["", ""]);
    unchanged(u);
});

test("unstable, conflicting or malformed data and blocked getters fail closed", () => {
    for (const data of [{j: jump, i: jump}, {l: jump, i: jump, b: jump}, {b: jump, i: jump + "; say secret"},
        {i: jump, scancode12: jump}, {ctrl: jump}, {i: jump, l: jump}]) {
        const source = profile(data);
        const u = ui("", "J", source, editor);
        u.settings.AddClass("SettingsPopupVisible");
        u.tick(0.4);
        source.ProfileStorage.config.bindings = pair;
        u.tick(2);
        assert.deepEqual(outer(u), data.l && data.i && !data.b ? ["I", "L"] : ["", ""]);
        unchanged(u);
    }
    let reads = 0;
    const source = {};
    Object.defineProperty(source, "user_keys", {get(){ reads++; }});
    const u = ui("", "J", {KeyValueCache: source}, editor);
    show(u);
    assert.equal(reads, 0);
    assert.deepEqual(outer(u), ["", ""]);
});

test("hero view, existing native action and manual session values take precedence", () => {
    for (const stored of ["b|v", "|"]) {
        const u = ui(stored, "J", profile(), editor);
        show(u);
        assert.deepEqual(outer(u), stored === "|" ? ["",""] : ["B","V"]);
    }
    const u = ui("", "J", profile(), editor);
    u.settings.AddClass("lookingAtUnitSpecificBinds");
    show(u);
    assert.deepEqual(outer(u), ["", ""]);
    u.settings.RemoveClass("lookingAtUnitSpecificBinds");
    const other = new Panel("Other", u.body);
    other.AddClass("BindingRow");
    other.AddClass("hasPrimaryBinding");
    glyph(other, "keyboardMainGlyph", "I");
    u.tick(2);
    assert.deepEqual(outer(u), ["", ""]);
    assert.match(log(u), /result=rejected/);
    unchanged(u);
});

test("a late lookup cannot enter a draft or overwrite a manual save", () => {
    const u = ui("", "J", profile(), editor);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(0.35);
    const d = u.clickPlus();
    d.type("b");
    u.tick(2);
    assert.equal(d.face(3), "B");
    assert.equal(d.face(4), undefined);
    d.click("AMKConfirm");
    show(u, false);
    show(u);
    assert.deepEqual(outer(u), ["B", ""]);
    assert.deepEqual(u.commands, ['bind "b" "+in_mantle"']);
});

test("a hidden old popup cannot block a read and a later conflicting row vetoes it", () => {
    const u = ui("", "J", profile(), editor);
    const old = new Panel("PopupKeybind", u.root);
    old.AddClass("Hidden");
    new Panel("BindingCommandName", old);
    show(u);
    assert.deepEqual(outer(u), ["I", "L"]);
    const newlyLoaded = new Panel("Crouch", u.body);
    newlyLoaded.AddClass("BindingRow");
    newlyLoaded.AddClass("hasPrimaryBinding");
    glyph(newlyLoaded, "keyboardMainGlyph", "L");
    u.row.handlers.onmouseover();
    assert.deepEqual(outer(u), ["", ""]);
    unchanged(u);
});

test("close, ticket replacement, and switching to a hero invalidate a pending read", () => {
    for (const change of [
        u => u.settings.AddClass("lookingAtUnitSpecificBinds"),
        u => u.settings.visible = false,
        u => u.settings.AddClass("Hidden"),
        u => u.root.SetAttributeString("amk45_request", "888")
    ]) {
        const u = ui("", "J", profile(), editor);
        u.settings.AddClass("SettingsPopupVisible");
        u.tick(0.9);
        change(u);
        u.tick(0.55);
        assert.deepEqual(outer(u), ["", ""]);
        unchanged(u);
    }
});

test("a root Settings panel and supported mouse input show a correctly shaped preview", () => {
    const u = ui("", "J", {...profile({mouse4: jump, scancode12: jump}), setup(root) {
        const popup = root.FindChildTraverse("PopupSettings");
        popup.parent = null;
    }}, editor);
    show(u);
    assert.match(log(u), /row preview=true shown=i,mouse4/);
    assert.equal(key(u,4).FindChild("AMKMouse").visible, true);
    assert.equal(key(u,4).FindChild("AMKText").visible, false);
    unchanged(u);
});

test("case-sensitive command interfaces must yield consistent owners", () => {
    for (const value of [undefined, "+other"]) {
        const owner = {UPARROW: "+turnup", LEFTARROW: "+turnleft", I: jump, L: jump, i: value};
        const u = ui("", "J", {InputService: {GetCommandForKey: k => owner[k]}}, editor);
        show(u);
        assert.deepEqual(outer(u), value ? ["",""] : ["I","L"]);
        unchanged(u);
    }
});

test("a marker miss, Steam metadata alone or an unsupported key cannot fabricate a preview", () => {
    const paths = [];
    for (const source of [
        {SteamRemoteStorage: {FileExists: s => s === "user_keys.vcfg", GetFileSize: s => s === "user_keys.vcfg" ? 95 : 0}},
        {$: {LoadKeyValues3File(path) { paths.push(path); return {config: {bindings: pair}}; }}},
        profile({f12: jump, i: jump}), profile({i: jump, j: jump}), profile({l: jump + "; say secret"})
    ]) {
        const u = ui("", "J", source, editor);
        show(u);
        assert.deepEqual(outer(u), ["",""]);
        unchanged(u);
    }
    assert.deepEqual(paths, ["cfg/amk_j44_control.vcfg", "cfg/amk_j44_control.vcfg"]);
});
