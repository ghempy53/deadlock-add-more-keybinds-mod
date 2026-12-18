const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, glyph, read} = require("./panorama.js");
const script = read("hud_check.js");

// Synthetic capabilities and display transitions. None imply that Windows
// actually provides a binding map, a particular method or a glyph animation.
function trial({globals = {}, inside = true, tutorial = true, create, prepare} = {}) {
    const window = new Panel("Window"), hud = new Panel("Hud", window);
    const root = new Panel("CitadelHudHideout", new Panel("HudCore", hud));
    const camera = new Panel("ResetCameraBinding", root);
    hud.SetHasClass("InHideout", inside);
    const jobs = [], logs = [], made = [];
    let time = 0;

    function binding(panel, secondary) {
        panel.AddClass("Binding");
        panel.AddClass("HasDownAction");
        const keyboard = new Panel("KeyboardBindingComponent", panel);
        panel.setMain = glyph(keyboard, "MainBind", "SPACE");
        panel.setSecond = glyph(keyboard, "SecondaryBind", secondary);
        return panel;
    }
    function addTutorial() {
        const host = new Panel("hud_sandbox_tutorial", hud);
        return binding(new Panel("Inline", new Panel("SpaceTask", host)), "");
    }
    const first = tutorial && addTutorial();
    prepare?.(root, hud);
    const $ = {
        GetContextPanel: () => root,
        Msg: message => logs.push(message),
        Schedule: (delay, job) => jobs.push({delay, job}),
        CreatePanel(type, parent, id, props) {
            const p = type === "CitadelKeyboardGlyph" ?
                (glyph(parent, id, props.buttoncode.toUpperCase()), parent.FindChild(id)) : new Panel(id, parent);
            if (type === "CitadelBinding") binding(p, "J");
            made.push({type, p, props});
            create?.(p, type);
            return p;
        }
    };
    vm.runInNewContext(script, {$, ...globals, Date: {now: () => time}});
    function tick(n = 1) {
        while (n-- && jobs.length) {
            assert.equal(jobs.length, 1);
            const next = jobs.shift();
            time += next.delay * 1000;
            next.job();
        }
    }
    return {root, window, hud, camera, jobs, logs, made, first, addTutorial, tick,
        full: () => root.FindChildTraverse("AMK41Mantle"),
        literal: name => root.FindChildTraverse("AMK41_" + name),
        text: () => logs.join("\n"), advance: ms => time += ms};
}

test("Hideout starts alone, with invisible display controls and no hooks, commands or Settings", () => {
    assert.doesNotMatch(script, /DispatchEvent|Register\w+|Console|PopupSettings|TextEntry|SetFocus|SetAttribute|CitadelSettings|SetPanelEvent|LoadLayout/);
    const t = trial({inside: false});
    t.tick(3);
    assert.equal(t.made.length, 0);
    t.window.AddClass("connectedToHideout");
    t.root.AddClass("InIntro");
    t.tick();
    assert.equal(t.made.length, 0);
    t.root.RemoveClass("InIntro");
    t.tick(2);
    const [host, owner] = t.made;
    assert.deepEqual(t.made.map(m => m.type), ["Panel", "CitadelBinding", ...Array(4).fill("CitadelKeyboardGlyph")]);
    assert.equal(host.p.parent, t.root);
    assert.equal(host.p.style.opacity, "0");
    assert.equal(host.p.style.ignoreParentFlow, "true");
    assert.equal(host.p.hittest || host.p.hittestchildren, false);
    assert.equal(owner.props.action, "Mantle");
    assert.equal(owner.props.show_single_bind, "false");
    assert.match(t.text(), /cold context=ok scopes=\d+ readers=0/);
    assert.match(t.text(), /ready full=space\/j first=space\/- actions=100\/100 literals=4\/4/);
    t.tick(250);
    assert.match(t.text(), /sampling=250 .*reports=0/);
    assert.doesNotMatch(t.text(), /live |exact-|overlap=/);
    assert.deepEqual(t.root.attributes, {});
});

test("cold lookup reads twice before input, retaining the prototype method's receiver", () => {
    let calls = 0;
    const api = Object.create({GetCommandForKey(name) {
        calls++;
        if (this !== api) throw Error("wrong receiver");
        return {i: " +IN_MANTLE ", scancode12: "+in_mantle", scancode15: "+in_mantle",
            j: "+jump", b: "+in_mantle; private", v: "alias_private"}[name];
    }});
    const t = trial({globals: {Players: api}});
    t.tick();
    const first = calls;
    assert.ok(first >= 43);
    assert.doesNotMatch(t.text(), /exact-/);
    t.tick(200);
    assert.equal(calls, 2 * first);
    assert.match(t.text(), /cold Players.GetCommandForKey=exact-i,l$/m);
    assert.doesNotMatch(t.text(), /private|\+in_mantle|jump;|live /);
});

test("tables work for a different profile and never union multiple readers", () => {
    const globals = {Input: {config: {bindings: {B: "+in_mantle", SCANCODE25: "+in_mantle",
        scancode012: "+in_mantle", shift: "+in_mantle", j: "secret"}}}};
    const t = trial({globals, prepare(root, hud) {
        hud.bindings = {scancode44: "+in_mantle", mouse5: "+in_mantle"};
    }});
    t.tick(2);
    assert.match(t.text(), /Input.config.bindings=exact-b,v$/m);
    assert.match(t.text(), /hud.bindings=exact-space,mouse5$/m);
    assert.doesNotMatch(t.text(), /exact-i,l|secret|exact-b,v,space/);
});

test("HUD file reads require real Citadel defaults and a negative control, then compare both paths twice", () => {
    const paths = [], defaults = {config: {bindings: {p: "pause", UPARROW: "+turnup"}}};
    const file = {config: {bindings: {scancode12: "+in_mantle", L: "+in_mantle", B: "private"}}};
    const t = trial({globals: {FileSystem: {LoadKeyValuesFile(path) {
        paths.push(path);
        if (path === "cfg/user_keys_default.vcfg") return defaults;
        if (path === "cfg/user_keys_0_slot0.vcfg") return file;
    }}}});
    t.tick(2);
    assert.deepEqual(paths, Array(2).fill(["cfg/user_keys_default.vcfg", "cfg/amk_j41_absent.vcfg",
        "cfg/user_keys.vcfg", "cfg/user_keys_0_slot0.vcfg"]).flat());
    assert.match(t.text(), /FileSystem.LoadKeyValuesFile=missing\/exact-i,l/);
    assert.doesNotMatch(t.text(), /private|pause|\+turnup/);
    for (const value of [defaults, file]) {
        const calls = [];
        const failed = trial({globals: {LoadKeyValues(path) { calls.push(path); return value; }}});
        failed.tick(2);
        assert.match(failed.text(), /global.LoadKeyValues=(fallback|wrong-defaults)/);
        assert.ok(!calls.some(s => /user_keys(?:_0_slot0)?\.vcfg$/.test(s)));
    }
});

test("accessors are skipped, unsupported spellings do not terminate a scan, partial results stay partial", () => {
    let touched = 0;
    const bindings = {i: "+in_mantle"};
    Object.defineProperty(bindings, "l", {enumerable: true, get() { touched++; }});
    const t = trial({globals: {Engine: {bindings, get GetBindingForKey() { touched++; },
        GetCommandForKey(name) {
            if (name.startsWith("scancode")) throw Error("PRIVATE");
            return name === "l" ? "+in_mantle" : null;
        }}}});
    t.tick(2);
    assert.equal(touched, 0);
    assert.match(t.text(), /Engine.bindings=partial-1-errors-1/);
    assert.match(t.text(), /Engine.GetCommandForKey=partial-1-errors-38/);
    assert.doesNotMatch(t.text(), /exact-|PRIVATE/);
});

test("disagreement, invalid shapes and a constant fallback never qualify", () => {
    const engine = {bindings: {scancode12: "+in_mantle", I: "+attack"}};
    const input = {bindings: {i: "+in_mantle", l: "+in_mantle"}};
    const t = trial({globals: {Input: input, Engine: engine, Game: {GetBindingForKey() { return "+in_mantle"; }},
        Players: {bindings: {i: true}}, GameUI: {bindings: {b: " +in_mantle; +jump "}}}});
    t.tick();
    input.bindings = {b: "+in_mantle"};
    t.tick();
    assert.match(t.text(), /Engine.bindings=ambiguous/);
    assert.match(t.text(), /Input.bindings=changed/);
    assert.match(t.text(), /Game.GetBindingForKey=too-many/);
    assert.match(t.text(), /Players.bindings=partial-0/);
    assert.match(t.text(), /GameUI.bindings=no-match/);
    assert.doesNotMatch(t.text(), /exact-/);
});

test("four jumps with static labels give four action edges and no physical identity", () => {
    const t = trial();
    t.tick(2);
    for (let i = 0; i < 4; i++) {
        t.full().AddClass("IsPressed");
        t.first.AddClass("DownActivated");
        t.tick(3);
        t.full().AddClass("HoldActivated");
        t.tick(12);
        t.full().RemoveClass("IsPressed");
        t.full().RemoveClass("HoldActivated");
        t.first.RemoveClass("DownActivated");
        t.tick(3);
    }
    assert.match(t.text(), /action=4 first=4 releases=0 caps=0\/0\/0 promptChanges=- literalEdges=0 overlap=- multiple=0/);
    assert.doesNotMatch(t.text(), /exact-|i,l/);
});

test("transient label changes and individual glyph edges can be observed independently", () => {
    const t = trial();
    t.tick(2);
    t.full().setSecond("L");
    t.tick();
    t.full().setSecond("J");
    t.full().FindChildTraverse("SecondaryBind").AddClass("DownActivated");
    t.full().AddClass("UpActivated");
    t.tick(11);
    assert.match(t.text(), /action=0 first=0 releases=1 caps=0\/1\/0 promptChanges=space\/l\|space\/-,space\/j\|space\/-/);
    assert.doesNotMatch(t.text(), /exact-/);
});

test("a single simultaneous literal is a clue only, including for a late tutorial prompt", () => {
    const t = trial({tutorial: false});
    t.tick(2);
    const first = t.addTutorial();
    t.tick(126);
    t.literal("l").AddClass("IsPressed");
    first.AddClass("DownActivated");
    t.tick(12);
    assert.match(t.text(), /action=0 first=1 .*literalEdges=1 overlap=l multiple=0/);
    assert.doesNotMatch(t.text(), /exact-/);
});

test("held, multiple, hidden and modified literals never identify a key", () => {
    const t = trial();
    t.tick();
    t.literal("i").AddClass("IsPressed");
    t.tick();
    t.full().AddClass("IsPressed");
    t.tick(11);
    t.full().RemoveClass("IsPressed");
    t.literal("i").RemoveClass("IsPressed");
    t.tick();
    t.literal("i").AddClass("IsPressed");
    t.literal("l").AddClass("IsPressed");
    t.full().AddClass("IsPressed");
    t.tick(11);
    t.full().RemoveClass("IsPressed");
    t.literal("i").FindChildTraverse("KeyboardLetter").visible = false;
    t.literal("l").AddClass("HasModifierKey");
    t.tick();
    t.full().AddClass("IsPressed");
    t.tick(11);
    assert.match(t.text(), /action=3 .*overlap=- multiple=1/);
    assert.doesNotMatch(t.text(), /overlap=[il]|exact-/);
});

test("a menu interrupts sampling and invalidation cleans up only the test host", () => {
    const t = trial();
    t.tick(2);
    t.hud.AddClass("ShowEscapeMenu");
    t.full().AddClass("IsPressed");
    t.full().setSecond("I");
    t.tick(30);
    t.hud.RemoveClass("ShowEscapeMenu");
    t.tick(30);
    assert.doesNotMatch(t.text(), /live /);
    t.hud.RemoveClass("InHideout");
    t.tick();
    assert.match(t.text(), /stop=left/);
    assert.equal(t.jobs.length, 0);
    assert.deepEqual(t.root.children, [t.camera]);
});

test("waiting, sampling and setup failures are bounded", () => {
    const outside = trial({inside: false});
    outside.tick(12);
    assert.match(outside.text(), /waiting=outside-hideout/);
    assert.equal(outside.logs.length, 2);
    outside.tick(602);
    assert.match(outside.text(), /stop=no-hideout/);
    assert.equal(outside.jobs.length, 0);
    const idle = trial();
    idle.tick(2);
    idle.advance(360001);
    idle.tick();
    assert.match(idle.text(), /stop=limit/);
    assert.deepEqual(idle.root.children, [idle.camera]);
    const broken = trial({globals: {Engine: {bindings: {v: "+in_mantle"}}},
        create(p, type) { if (type === "CitadelBinding") throw Error("private"); }});
    broken.tick(2);
    assert.equal(broken.jobs.length, 0);
    assert.deepEqual(broken.root.children, [broken.camera]);
    assert.match(broken.text(), /Engine.bindings=exact-v/);
    assert.match(broken.text(), /stop=no-prompt/);
    assert.doesNotMatch(broken.text(), /private/);
});

test("wait reasons give way to a single run and ten reports cap the loop", () => {
    const t = trial({prepare(root) { root.AddClass("HideoutViewing"); }});
    t.tick(20);
    assert.match(t.text(), /waiting=HideoutViewing/);
    assert.equal(t.made.length, 0);
    t.root.RemoveClass("HideoutViewing");
    t.tick(2);
    for (let i = 0; i < 10; i++) {
        t.first.AddClass("IsPressed");
        t.tick();
        t.first.RemoveClass("IsPressed");
        t.tick(11);
    }
    assert.equal(t.logs.filter(line => line.includes("live action=")).length, 10);
    assert.match(t.text(), /stop=limit/);
    assert.deepEqual(t.root.children, [t.camera]);
    assert.equal(t.jobs.length, 0);
});
