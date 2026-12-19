const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, glyph, read} = require("./panorama.js");
const inspect = vm.runInNewContext('"use strict";\n' + read("binding_context.js") + "\njumpContext");
const surfaces = vm.runInNewContext('"use strict";\n' + read("native_surfaces.js") + "\njumpSurfaces");

function probe(panel, root, row) {
    const log = [];
    const found = inspect(panel, root, row, line => log.push(line));
    assert.ok(found.length <= 10);
    assert.equal(new Set(found.map(t => t.obj)).size, found.length);
    assert.ok(found.every(t => t.obj.IsValid()));
    assert.ok(log.every(line => line.length < 160 && !line.includes("private")));
    return {panels: Object.fromEntries(found.map(t => [t.id, t.obj])), text: log.join("\n"),
        hints: Array.from(surfaces([], found).hints)};
}

function shortcut(host, id, action) {
    const button = new Panel(id, host);
    button.SetAttributeString("action", action);
    const binding = id === "BackBinding" ? button : new Panel("Binding", button);
    const keys = new Panel("KeyboardBindingComponent", binding);
    glyph(keys, "MainBind", "private label");
    glyph(keys, "SecondaryBind", "");
    return keys;
}

test("Hideout and Settings resolve the same MenuBack action through their different stock layouts", () => {
    const root = new Panel("private root");
    root.AddClass("WindowRoot");
    root.SetAttributeString("amk46_live", "1");
    const hud = new Panel("Hud", root);
    hud.AddClass("WindowRoot");
    const hideout = new Panel("CitadelHudHideout", new Panel("private core", hud));
    const menu = new Panel("EscapeMenu", hud);
    const back = shortcut(menu, "EscapeButton", "MenuBack");
    const camera = shortcut(hideout, "ResetCameraBinding", "ADS");
    camera.Input = {GetBindingForKey() { throw Error("method is only a hint"); }};
    const manager = new Panel("PopupManager", hud);
    const settings = new Panel("PopupSettings", manager);
    const footer = shortcut(settings, "BackBinding", "MenuBack");
    const body = new Panel("SettingsBody", settings);
    const hotkeys = new Panel("citadel_settings_hotkeys", body);
    const movement = new Panel("citadel_settings_movementkeybinds", hotkeys);
    const row = new Panel("MantleBinder", movement);
    row.SetAttributeString("bind", "Mantle");
    const ping = new Panel("ChatWheelOption1", hotkeys);
    const button = new Panel("HeroSpecificHighlightButton", settings);
    glyph(button, "private tab", "TAB");
    const tab = button.children[0];
    tab.AddClass("KeyboardGlyph");
    tab.SetAttributeString("buttoncode", "TAB");
    const a = probe(hideout, root, null), b = probe(settings, root, row);
    for (const result of [a, b]) {
        assert.match(result.text, /context=hud depth=4 windows=2 .*top=reached live=match/);
        assert.match(result.text, /prompt=back action=match keyboard=present main=label secondary=empty/);
        assert.equal(result.panels.manager, manager);
        assert.match(result.text, /invalid=0 errors=0/);
    }
    assert.match(a.text, /manager=sibling/);
    assert.match(a.text, /prompt=ads action=match/);
    assert.ok(a.hints.includes("adsKeys.Input.GetBindingForKey"));
    assert.equal(a.panels.backKeys, back);
    assert.match(b.text, /manager=ancestor/);
    assert.match(b.text, /static bind=match tab=match glyph=label/);
    assert.equal(b.panels.backKeys, footer);
    assert.equal(b.panels.movement, movement);
    assert.equal(b.panels.ping, ping);
});

test("only the current dashboard manager supplies a map, never the import preview or a sibling window", () => {
    const root = new Panel("root");
    const hud = new Panel("Hud", root);
    new Panel("KeybindMapView", new Panel("PopupManager", hud));
    const dashboard = new Panel("Dashboard", root);
    const manager = new Panel("PopupManager", dashboard);
    new Panel("PreviewKeybindMap", manager);
    const settings = new Panel("PopupSettings", manager);
    const row = new Panel("MantleBinder", settings);
    const a = probe(settings, root, row);
    assert.match(a.text, /context=dashboard .*live=absent/);
    assert.equal(a.panels.dashboard, dashboard);
    assert.equal(a.panels.map, undefined);
    const view = new Panel("KeybindMapView", manager);
    const keyboard = new Panel("KeybindMapKeyboard", view);
    const b = probe(settings, root, row);
    assert.equal(b.panels.map, view);
    assert.equal(b.panels.mapKeys, keyboard);
});

test("invalid and opaque controls are visible in the diagnostic without leaking data or requesting input", () => {
    const root = new Panel("private root"), panel = new Panel("private context", root);
    const row = new Panel("MantleBinder", panel);
    row.SetAttributeString("bind", "private action");
    new Panel("SettingsBody", panel).closed = true;
    const back = shortcut(panel, "BackBinding", "private action");
    let calls = 0;
    const trap = () => { calls++; throw Error("private"); };
    for (const p of root.all()) {
        Object.defineProperty(p, "text", {get: trap});
        p.SetAttributeString = p.SetFocus = p.SetPanelEvent = p.Children = trap;
    }
    root.GetAttributeString = () => { throw Error("private"); };
    back.FindChildTraverse("SecondaryBind").FindChildTraverse = () => { throw Error("private"); };
    const {text, panels} = probe(panel, root, row);
    assert.equal(calls, 0);
    assert.equal(panels.body, undefined);
    assert.match(text, /live=error/);
    assert.match(text, /static bind=other tab=no-panel/);
    assert.match(text, /prompt=back action=other keyboard=present main=label secondary=unreadable/);
    assert.match(text, /contextMissing=manager,map,mapKeys,body,hotkeys,movement,ping/);
    assert.match(text, /invalid=1 errors=2/);
});

test("cycles, disconnected trees and missing controls yield bounded, distinct results", () => {
    const root = new Panel("root"), hud = new Panel("Hud");
    const a = probe(hud, root, null);
    assert.match(a.text, /top=detached/);
    assert.match(a.text, /action=no-panel keyboard=no-binding main=no-glyph/);
    hud.parent = hud;
    assert.match(probe(hud, root, null).text, /depth=1 .*top=limit/);
    let n = root;
    for (let i = 0; i < 18; i++) n = new Panel("private", n);
    assert.match(probe(n, root, null).text, /depth=16 .*top=limit/);
});
