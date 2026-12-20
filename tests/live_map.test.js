// Synthetic panel instances, methods and schedules. Nothing here establishes
// what the Windows client exposes to Panorama.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, glyph, read} = require("./panorama.js");
const script = read("live_map.js");
const jump = "+in_mantle";
const titles = {
    "#citadel_keybind_mantle": "Jump / mantle",
    "#citadel_keybind_right": "Move right (strafe)",
    "#citadel_keybind_map_no_command_bound": "No command bound",
    "#UI_Spacebar": "SPACE"
};

function fixture(options = {}) {
    const window = new Panel("Dashboard");
    const manager = new Panel("PopupManager", window);
    const tips = new Panel("TooltipManager", window);
    const settings = new Panel("", manager);
    settings.paneltype = "PopupSettings";
    settings.AddClass("SettingsPopupVisible");
    const pair = options.pair || ["SPACE", "J", "D"];
    const row = new Panel("MantleBinder", settings);
    row.AddClass("hasPrimaryBinding");
    row.AddClass("hasSecondaryBinding");
    glyph(row, "keyboardMainGlyph", pair[0]);
    glyph(row, "keyboardSecondaryGlyph", pair[1]);
    const other = new Panel("MoveRightBinder", settings);
    other.AddClass("hasPrimaryBinding");
    glyph(other, "keyboardMainGlyph", pair[2]);
    const popup = new Panel("", manager);
    popup.paneltype = "PopupKeybindMap";
    new Panel("KeybindMapFooter", popup);
    const view = new Panel("KeybindMapView", popup);
    view.paneltype = "CitadelKeybindMapView";
    const keyboard = new Panel("KeybindMapKeyboard", view);
    let writes = 0, time = 0;
    const keys = {}, queue = [], out = [];
    function key(label, parent = keyboard) {
        const p = new Panel("", parent);
        p.paneltype = "Button";
        p.AddClass("KeybindMapKey");
        p.AddClass("KeybindMapTextKey");
        if (options.hover !== false) p.BHasHoverStyle = () => !!p.over;
        const face = new Panel("KeyLabel", p);
        face.paneltype = "Label";
        face.text = label.toUpperCase();
        if (["space","j","d","i","l","b","v"].includes(label)) p.AddClass("Bound");
        keys[label] = p;
        return p;
    }
    if (!options.uninitialized) [..."abcdefghijklmnopqrstuvwxyz", "space"].forEach(k => key(k));
    function tip(k, text, config = {}) {
        const box = new Panel("", config.parent || tips);
        box.AddClass("TooltipContainer");
        box.AddClass("KeybindMapTooltip");
        box.AddClass("TooltipVisible");
        const contents = new Panel("Contents", new Panel("", box));
        const body = new Panel("KeybindMapTooltipBody", contents);
        const cap = new Panel("KeyGlyph", body);
        const change = glyph(cap, "Key", k.toUpperCase());
        const caption = new Panel("KeybindMapTooltipCaption", body);
        caption.paneltype = "Label";
        const groups = new Panel("KeybindMapTooltipGroups", body);
        const result = {box, contents, cap, caption, groups, change};
        if (text) {
            const group = new Panel("", groups);
            group.AddClass("KeybindMapTooltipGroup");
            const row = new Panel("", group);
            row.AddClass("KeybindMapTooltipRow");
            const cmd = new Panel("", row);
            cmd.paneltype = "Label";
            cmd.AddClass("KeybindMapTooltipCommand");
            cmd.text = text;
            Object.assign(result, {group, row, cmd});
        } else {
            contents.AddClass("NoBinds");
            contents.AddClass("HasCaption");
            caption.text = titles["#citadel_keybind_map_no_command_bound"];
        }
        return result;
    }
    function log() { return out.join("\n"); }
    function tick(n = 1) {
        for (let i = 0; i < n && queue.length; i++) {
            const next = queue.shift();
            time += next.delay;
            next.fn();
            assert.ok(queue.length <= 1);
        }
        return log();
    }
    function start(n = 5, source = script) {
        const forbidden = () => { writes++; throw Error("forbidden"); };
        const $ = {
            Msg: line => out.push(line),
            GetContextPanel: () => popup,
            Localize: (name,p) => options.localize?.(name,p) ?? titles[name] ?? name,
            Schedule: (delay,fn) => queue.push({delay,fn}),
            DispatchEvent: forbidden, CreatePanel: forbidden, RegisterEventHandler: forbidden
        };
        vm.runInNewContext(source, {$});
        return tick(n);
    }
    function hover(k, text, configure = () => {}) {
        const p = keys[k];
        p.over = true;
        const t = tip(k, text);
        configure(t);
        tick(6);
        p.over = false;
        t.box.RemoveClass("TooltipVisible");
        tick(2);
        return t;
    }
    function done() {
        tick(500);
        assert.equal(queue.length, 0);
        assert.equal(writes, 0);
        assert.ok(out.length <= 37 && time <= 90);
        assert.match(out.at(-1), /cleanup=stopped/);
        assert.doesNotMatch(log(), /private|secret|in_mantle|Steam|player|[+]other_secret|exception/);
        return log();
    }
    return {window, manager, tips, popup, view, keyboard, keys, key, settings, row, tip,
        log, tick, start, hover, done, out, queue};
}

test("populated keyboard calibrates native pair and independent Move right without an engine-empty claim", () => {
    const f = fixture();
    f.keys.i.RemoveClass("Bound");
    f.keys.l.RemoveClass("Bound");
    assert.match(f.start(), /keyboard=populated unique=27\/27 stable=27 .*pre=quiet .*controls=located/);
    f.hover("space", "Jump / mantle");
    f.hover("d", "Move right (strafe)");
    f.hover("j", "#citadel_keybind_mantle");
    f.hover("i");
    f.hover("l");
    const log = f.done();
    assert.match(log, /controls=ok\/ok\/ok/);
    assert.match(log, /key=i id=legend role=test hover=hover state=no-flag/);
    assert.match(log, /sample=5 tip=matched .*ui=empty-caption\+flag .*owner=unknown/);
    assert.match(log, /emptyControl=unavailable/);
    assert.equal(log.match(/post=\d/g).length, 5);
    assert.doesNotMatch(log, /owner=(?:free|empty|confirmed)/);
});

test("read-only across actual map phases, same occupied keys with different engine commands", () => {
    for (const extra of [["i","l"], ["b","v"], []]) {
        const f = fixture({pair: ["A","C","B"]});
        for (const k of ["i","l","b","v"]) {
            const p = f.keys[k];
            p.attributes.command = extra.includes(k) ? jump : "+other_secret";
            p.attributes.scancode = String(k.charCodeAt(0) - 93);
            p.SetPanelEvent("onmouseover", () => assert.fail("synthetic hover"));
        }
        const snapshot = () => JSON.stringify([f.window,...f.window.all()].map(p =>
            [p.attributes,p.text,[...p.classes],p.visible,p.enabled,Object.keys(p.handlers)]));
        const before = snapshot();
        f.start();
        assert.match(f.log(), /bound=7 reserved=0/);
        for (const [i,k] of ["i","l","b","v"].entries()) {
            f.keys[k].over = true;
            f.tick(9);
            f.keys[k].over = false;
            f.tick(2);
            const group = f.out.filter(line => line.includes("sample=" + (i+1) + " ")).join("\n");
            assert.match(group, /id=scan/);
            assert.match(group, extra.includes(k) ? /owner=exact-candidate/ : /owner=other-candidate/);
        }
        assert.equal(snapshot(), before);
        f.done();
    }
});

test("pre, hover and released samples are independent; missing or changing results are not imported", () => {
    const f = fixture();
    f.start();
    f.keys.i.over = true;
    f.keys.i.command = jump;
    f.tick(9);
    f.keys.i.over = false;
    delete f.keys.i.command;
    f.tick(3);
    f.keys.i.over = true;
    f.tick(9);
    const log = f.done();
    assert.match(log, /pre=bound.no-reader during=exact@Key.prop.command/);
    assert.match(log, /post=1 bound.no-reader/);
    assert.match(log, /repeat=changed/);
});

test("inspect a hidden tooltip command, captions, nested setting fields and dialogs", () => {
    const f = fixture();
    f.start();
    f.hover("i", "private text", t => {
        t.contents.AddClass("NoBinds");
        t.group.visible = false;
        t.cmd.attributes.bind_key_command = jump;
        const setting = new Panel("", t.row);
        setting.AddClass("KeybindMapTooltipSetting");
        setting.GetDialogVariable = name => name === "action" ? "Mantle" : undefined;
    });
    assert.match(f.done(), /tip=matched .*rows=1 commands=1 hiddenNodes=4 .*exact@hidden.Command.attr.bind_key_command.*jump@hidden.Setting.var.action.*owner=inconsistent/);
});

test("Settings Share cannot qualify by type, duplicated host ids or a nearby tooltip", () => {
    for (const kind of ["share","other","nested","preview","not-clickable"]) {
        const f = fixture();
        if (kind === "share") f.popup.paneltype = "PopupSettingsSharePreview";
        if (kind === "other") f.popup.paneltype = "PopupKeybind";
        if (kind === "preview") new Panel("PreviewKeybindMap", f.popup);
        if (kind === "nested") f.manager.paneltype = "PopupSettingsSharePreview";
        if (kind === "not-clickable") f.view.AddClass("NotClickable");
        f.start();
        assert.doesNotMatch(f.done(), /keyboard=populated|sample=/);
    }
});

test("delayed, empty, inaccessible and unsupported keyboards are distinct", () => {
    for (const state of ["uninitialized", "missing-keyboard", "unsupported-keyboard", "inaccessible-keyboard"]) {
        const f = fixture({uninitialized:true});
        if (state === "missing-keyboard") f.keyboard.id = "";
        if (state === "unsupported-keyboard") f.keyboard.FindChildrenWithClassTraverse = undefined;
        if (state === "inaccessible-keyboard") f.keyboard.FindChildrenWithClassTraverse = () => null;
        f.start();
        assert.match(f.log(), new RegExp("waiting=" + state));
        f.keyboard.id = "KeybindMapKeyboard";
        delete f.keyboard.FindChildrenWithClassTraverse;
        f.key("q");
        assert.match(f.tick(5), /keyboard=partial unique=1\/1/);
        f.key("b");
        assert.match(f.tick(5), /reset=replaced-or-scope[\s\S]*keyboard=partial unique=2\/2/);
        f.done();
    }
});
test("closed, detached and reused maps invalidate active samples, including visible Hidden panels", () => {
    const f = fixture();
    f.popup.AddClass("Hidden");
    assert.match(f.start(), /waiting=hidden/);
    f.popup.RemoveClass("Hidden");
    f.tick(9);
    f.keys.i.over = true;
    f.tick(3);
    f.popup.AddClass("Hidden");
    f.tick(3);
    f.keys.i.over = false;
    f.popup.RemoveClass("Hidden");
    f.tick(5);
    assert.match(f.log(), /reset=hidden[\s\S]*epoch=2/);
    assert.doesNotMatch(f.log(), /sample=/);
    f.popup.closed = true;
    assert.match(f.done(), /end=destroyed/);
});
test("replacement of keyboard or generated keys, even of equal count, never joins samples", () => {
    for (const host of [false,true]) {
        const f = fixture();
        f.start();
        f.keys.i.over = true;
        f.tick(3);
        if (host) {
            f.keyboard.id = "old";
            f.key("i", new Panel("KeybindMapKeyboard", f.view));
        } else {
            f.keys.i.DeleteAsync();
            f.key("i");
        }
        assert.match(f.tick(5), /reset=replaced-or-scope[\s\S]*epoch=2/);
        assert.doesNotMatch(f.done(), /sample=/);
    }
});

test("identity rejects mismatches, ambiguous legends and modifiers; numeric button codes stay opaque", () => {
    for (const [kind, expected] of [["scancode","conflict"],["unknown","unsupported-scan"],["duplicate","ambiguous"],
        ["nonLatin","unknown"],["numeric","legend"],["secondary","legend"],["chord","legend"],["hero","legend"]]) {
        const f = fixture(), p = f.keys.i;
        p.command = jump;
        if (kind === "scancode") p.attributes.scancode = "15";
        if (kind === "unknown") p.attributes.scancode = "x";
        if (kind === "duplicate") f.key("i");
        if (kind === "nonLatin") p.FindChild("KeyLabel").text = "Ж";
        if (kind === "numeric") p.GetAttributeInt = (name,v) => name === "buttoncode" ? 7 : v;
        if (kind === "secondary") new Panel("SecondaryLabel", p).text = "Q";
        if (kind === "chord") new Panel("ChordModifiers", p).AddClass("Shown");
        if (kind === "hero") f.popup.AddClass("HeroSettingsEnabled");
        f.start();
        f.hover("i","Jump / mantle");
        const log = f.done();
        assert.match(log, new RegExp("id=" + expected));
        if (kind === "numeric" || kind === "secondary") assert.match(log, /owner=exact-candidate/);
        else assert.doesNotMatch(log, /owner=exact-candidate/);
    }
});

test("visible tooltip calibration never uses a hidden caption, inherited field or unrelated command", () => {
    for (const changed of ["caption","hidden","field","unscoped","ordinary"]) {
        const f = fixture();
        f.start();
        f.hover("j", changed === "hidden" || changed === "unscoped" ? "Jump / mantle" : "Secret", t => {
            if (changed === "caption") { t.caption.visible = false; t.caption.text = "Mantle"; }
            if (changed === "hidden") t.group.visible = false;
            if (changed === "field") t.box.attributes.command = "Mantle";
            if (changed === "unscoped") t.cmd.SetParent(t.groups);
        });
        assert.match(f.done(), /controls=pending\/fail\/pending/);
    }
});

test("active tooltip association rejects invisible, stale, cross-window and unrelated controls", () => {
    for (const [kind, expected] of Object.entries({
        duplicate:"multiple", legend:"unrelated", otherKeys:"unrelated", missing:"partial", cached:"cached",
        other:"missing", glyph:"mismatch", target:"mismatch", chord:"scope-or-chord", scope:"scope-or-chord"
    })) {
        const f = fixture();
        f.start();
        f.keys.i.over = true;
        const t = f.tip(kind === "glyph" ? "j" : "i", jump);
        if (kind === "duplicate") f.tip("i", jump);
        if (kind === "legend") t.contents.AddClass("Legend");
        if (kind === "otherKeys") t.box.AddClass("OtherKeys");
        if (kind === "missing") t.groups.id = "";
        if (kind === "cached") t.box.RemoveClass("TooltipVisible");
        if (kind === "other") t.box.SetParent(new Panel("TooltipManager", new Panel("Overlay")));
        if (kind === "target") t.box.GetTooltipTarget = () => f.keys.j;
        if (kind === "chord") new Panel("", t.row).AddClass("KeybindMapTooltipChord");
        if (kind === "scope") new Panel("", t.row).AddClass("KeybindMapTooltipScopeIcon");
        f.tick(10);
        const log = f.done();
        assert.match(log, new RegExp("tip=" + expected));
        assert.doesNotMatch(log, /owner=exact-candidate/);
    }
});

test("reused command nodes stay suspect across a glyph-only change; regenerated commands can match", () => {
    for (const replace of [true,false]) {
        const f = fixture();
        f.start();
        const t = f.hover("space","Jump / mantle");
        t.change("J");
        if (replace) {
            t.cmd.DeleteAsync();
            const next = new Panel("", t.row);
            next.AddClass("KeybindMapTooltipCommand");
            next.text = "Jump / mantle";
            t.row.RemoveClass("KeybindMapTooltipRow");
            const replacement = new Panel("", t.group);
            replacement.AddClass("KeybindMapTooltipRow");
            next.SetParent(replacement);
        }
        t.box.AddClass("TooltipVisible");
        f.keys.j.over = true;
        f.tick(8);
        assert.match(f.done(), replace ? /sample=2 tip=matched/ : /sample=2 tip=stale-risk/);
    }
});

test("no neutral interval, unsupported hover or contradictory hover cannot establish a fresh association", () => {
    for (const kind of ["unsupported","false","contradiction","no-gap","target"]) {
        const f = fixture({hover:kind !== "unsupported" && kind !== "target"});
        if (kind === "contradiction") delete f.keys.a.BHasHoverStyle;
        f.start();
        if (kind === "no-gap") {
            f.keys.a.over = true;
            f.tick(2);
            f.keys.a.over = false;
            f.keys.i.over = true;
        }
        const t = f.tip("i",jump);
        if (kind === "target" || kind === "contradiction") t.box.GetTooltipTarget = () => f.keys.i;
        f.tick(10);
        const log = f.done();
        assert.match(log, /sample=1 /);
        if (kind === "target") assert.match(log, /tip=matched target=match/);
        else assert.doesNotMatch(log, /tip=matched|owner=exact-candidate/);
    }
});

test("repeated stable evidence can use regenerated wrappers; delayed tooltip has time to populate", () => {
    const f = fixture();
    f.start();
    f.hover("j","Jump / mantle");
    f.keys.j.over = true;
    f.tick(6);
    f.tip("j","Jump / mantle");
    f.tick(4);
    assert.match(f.done(), /sample=2 tip=matched .*repeat=same/);
});

test("an explicit blank, undefined, accessor, exception or false positive never means unassigned", () => {
    for (const mode of ["blank","unanswered","accessor","inaccessible","rejected","valid"]) {
        const f = fixture(), p = f.keys.i;
        let getters = 0;
        if (mode === "accessor") Object.defineProperty(p, "command", {get() { getters++; return jump; }});
        else p.GetBindingForKey = name => {
            if (mode === "inaccessible") throw Error("private exception");
            if (mode === "rejected") return jump;
            if (name === "i") return mode === "blank" ? "" : mode === "valid" ? jump : undefined;
        };
        f.start();
        f.hover("i");
        const log = f.done();
        assert.equal(getters, 0);
        assert.match(log, new RegExp("during=" + (mode === "valid" ? "exact@Key.GetBindingForKey" : mode)));
        assert.doesNotMatch(log, /owner=empty|owner=free/);
        if (mode !== "valid") assert.doesNotMatch(log, /owner=exact-candidate/);
    }
});
test("dialog subtitle requires a changed value, and inspecting hidden tooltip state does not alter the key", () => {
    const f = fixture({localize: (name,p) => name.endsWith("_subtitle") && p === f.keys.i ? jump : undefined});
    f.start();
    f.hover("i", "Unrelated", t => {
        t.cmd.attributes.command = "+other_secret";
        t.group.visible = false;
    });
    const log = f.done();
    assert.match(log, /exact@Key.subtitle/);
    assert.match(log, /other-cmd@hidden.Command.attr.command.*owner=inconsistent/);
});

test("a failure to initialize or access the keyboard cannot masquerade as no-reader", () => {
    for (const mode of ["context","inaccessible","self"]) {
        const f = fixture();
        if (mode === "context") f.popup.IsValid = () => { throw Error("private"); };
        if (mode === "inaccessible") f.keyboard.FindChildrenWithClassTraverse = () => { throw Error("private"); };
        f.start(0, mode === "self" ? script.replace('command: "+in_mantle"', 'command: "broken"') : script);
        assert.match(f.done(), mode === "self" ? /end=self-failed/ : /end=inaccessible/);
        assert.doesNotMatch(f.log(), /no-reader|owner=/);
    }
});
test("manager, controls, size, keyboard and descendant limits keep partial observations inconclusive", () => {
    for (const kind of ["manager","settings","size","child","limit"]) {
        const f = fixture({uninitialized:kind === "size"});
        if (kind === "size") f.key("i");
        if (kind === "manager") f.popup.SetParent(new Panel("detached"));
        if (kind === "settings") f.settings.AddClass("lookingAtUnitSpecificBinds");
        if (kind === "child") for (let n=0;n<32;n++) new Panel("",f.keys.i);
        if (kind === "limit") for (let n=0;n<160;n++) f.key("x");
        f.keys.i.command = jump;
        f.start();
        f.hover("i");
        const log = f.done();
        assert.doesNotMatch(log, /owner=exact-candidate/);
        assert.match(log, kind === "limit" ? /end=key-limit/ : kind === "child" ? /cut=1/ : /controls=failed/);
    }
});

test("budget expires with one or zero pending callbacks and stable keyboards are not repeatedly probed", () => {
    const f = fixture();
    let reads = 0;
    f.keys.a.GetBindingForKey = () => { reads++; };
    f.start();
    const log = f.done();
    assert.equal(reads, 4);
    assert.match(log, /end=budget-sampling ticks=450/);
});

test("late population in place and a delayed native control can each recover before the first dwell", () => {
    for (const mode of ["labels","settings","both"]) {
        const f = fixture();
        if (mode !== "settings") Object.values(f.keys).forEach(p => p.FindChild("KeyLabel").text = "");
        if (mode !== "labels") f.row.RemoveClass("hasSecondaryBinding");
        assert.match(f.start(), /controls=failed/);
        for (const [k,p] of Object.entries(f.keys)) p.FindChild("KeyLabel").text = k.toUpperCase();
        f.row.AddClass("hasSecondaryBinding");
        assert.match(f.tick(12), /retry=1[\s\S]*controls=located/);
        f.hover("j","Jump / mantle");
        assert.match(f.done(), /controls=pending\/ok\/pending/);
    }
});

test("conflicting linked visible action and exact console clue are both retained", () => {
    const f = fixture();
    f.keys.i.command = jump;
    f.start();
    f.hover("i","Move right (strafe)");
    const log = f.done();
    assert.match(log, /during=exact@Key.prop.command/);
    assert.match(log, /shown=right .*owner=inconsistent/);
});

test("an already visible tooltip hidden among multiple wrappers never proves a fresh hover", () => {
    const f = fixture();
    f.tip("j","Jump / mantle");
    const u = f.tip("a","other");
    assert.match(f.start(), /pre=timing-unknown/);
    u.box.RemoveClass("TooltipVisible");
    f.keys.j.over = true;
    assert.doesNotMatch(f.done(), /tip=matched/);
});

test("pooled tooltip remembers its own earlier rows across intervening wrappers", () => {
    const f = fixture();
    f.start();
    const t = f.hover("j","Jump / mantle");
    f.hover("d","Move right (strafe)");
    t.change("I");
    t.box.AddClass("TooltipVisible");
    f.keys.i.over = true;
    assert.match(f.tick(9), /sample=3 tip=stale-risk/);
    f.popup.AddClass("Hidden");
    assert.match(f.done(), /end=timeout-hidden .*reports=3/);
});

test("nonselective hover method preserves an unattributed observation and cannot pass calibration", () => {
    const f = fixture();
    Object.values(f.keys).forEach(p => p.over = true);
    f.start();
    f.tip("j","Jump / mantle");
    assert.match(f.done(), /hover=glyph-only[\s\S]*shown=jump .*owner=ambiguous/);
});

test("visibility of the tooltip manager alone cannot replace the keyboard epoch", () => {
    const f = fixture();
    f.tips.visible = false;
    f.start();
    f.tips.visible = true;
    f.hover("space","Jump / mantle");
    f.tips.visible = false;
    f.tick(5);
    assert.doesNotMatch(f.done(), /epoch=2/);
    assert.match(f.log(), /controls=ok\/pending\/pending/);
});

test("a full Windows-sized simulated session fits the budget and reports each phase", () => {
    const f = fixture();
    for (let i=0; i<84; i++) f.key("unrecognized" + i);
    f.start(20);
    for (const [k,text] of [["space","Jump / mantle"],["d","Move right (strafe)"],["j","Jump / mantle"],
                            ["i",""],["l",""],["d","Move right (strafe)"]]) {
        f.keys[k].over = true;
        const t = f.tip(k,text);
        f.tick(15);
        t.box.RemoveClass("TooltipVisible");
        f.keys[k].over = false;
        f.tick(5);
    }
    f.popup.AddClass("Hidden");
    const log = f.done();
    assert.match(log, /unique=27\/111/);
    assert.match(log, /repeat=same controls=ok\/ok\/ok/);
    assert.match(log, /reports=6 errors=0/);
    assert.equal(log.match(/post=\d/g).length,6);
});
