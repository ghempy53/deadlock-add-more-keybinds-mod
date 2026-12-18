const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const vm = require("node:vm");
const { ui, Panel, glyph, read } = require("./panorama.js");

const script = read("control_check.js");
const controls = JSON.parse(execFileSync("python3", ["-B", "-c", [
    "import build, json, xml.etree.ElementTree as ET",
    "box = ET.fromstring(build.control_panel())",
    "assert box.tag == 'Panel' and box.get('id') == 'AMK37Box'",
    "assert 'opacity: 0;' in box.get('style') and 'ignore-parent-flow: true;' in box.get('style')",
    "assert box.get('hittest') == box.get('hittestchildren') == 'false'",
    "print(json.dumps([[p.tag, p.attrib] for p in box]))"
].join("\n")], { cwd: path.join(__dirname, "../tools"), encoding: "utf8" }));

function cap(parent, id, value) {
    const set = glyph(parent, id, value);
    const node = parent.FindChild(id);
    node.setGlyph = set;
    node.AddClass("KeyboardGlyph");
    return node;
}

// The builder's Settings panel defines our test inputs. All glyphs, property
// values and timing below are supplied by the harness, never by a live game.
function trial({ populate, customize, localize, globals, layout = "panel", cache, invalid, binders, window = "dashboard", failSchedule } = {}) {
    const u = ui(cache);
    if (binders) {
        u.root.AddClass("WindowRoot");
        let owner;
        if (window === "dashboard") {
            owner = new Panel("Dashboard", u.root);
        } else {
            owner = window === "hud-base" ? new Panel("Hud", u.root) : u.root;
            if (window === "hud") owner.id = "Hud";
            owner.AddClass("WindowRoot");
            new Panel("hud_sandbox_tutorial", owner);
            new Panel("hintsPanel", owner);
        }
        u.settings.SetParent(new Panel("PopupManager", owner));
    }
    const jobs = [], messages = [], calls = [];
    const stock = new Panel("AMKMantleMulti", u.settings);
    cap(stock, "Main", "SPACE");
    cap(stock, "Secondary", "J");
    if (layout !== "missing") {
        const box = layout === "flat" ? u.settings : new Panel("AMK37Box", u.settings);
        for (const [tag, a] of controls) {
            if (tag === "CitadelKeyboardGlyph") {
                const code = a.buttoncode;
                const button = code.replace(/^mouse/, "MouseButton").replace("mwheelup", "MouseWheelUp")
                    .replace("mwheeldown", "MouseWheelDown");
                const g = cap(box, a.id, button);
                g.attributes.buttoncode = code;
                populate?.(code, g);
            } else {
                const node = new Panel(a.id, box);
                if (/^AMK37_(Scope|Inline)Native$/.test(a.id)) {
                    cap(node, "MainBind", "SPACE");
                    cap(node, "SecondaryBind", "J");
                }
                if (a.id.startsWith("AMK37_KeyLetter")) cap(node, "Key", a.id.at(-1));
            }
        }
        customize?.(box, u);
    }
    function create(type, parent, id, props) {
        calls.push([type, id]);
        const host = new Panel(id, parent);
        if (id === "AMK38Isolated") return host;
        if (type === "CitadelSettingsKeyBinder") {
            const values = binders(props, parent);
            cap(host, "keyboardMainGlyph", values[0] || "");
            cap(host, "keyboardSecondaryGlyph", values[1] || "");
            return host;
        }
        throw Error("unexpected dynamic control");
    }
    const $ = {
        GetContextPanel: () => u.settings,
        Msg(message) { messages.push(message); },
        Schedule(delay, fn) {
            if (delay === failSchedule) throw Error("scheduler unavailable");
            jobs.push({ delay, fn });
        },
        CreatePanel: create,
        Localize: localize ?? ((token) => token)
    };
    if (!invalid) u.settings.AddClass("SettingsPopupVisible");
    vm.runInNewContext(script, { $, ...globals }, { timeout: 500 });
    function tick() {
        const job = jobs.shift();
        job.fn();
        return job.delay;
    }
    function finish() {
        for (let n = 0; jobs.length && n <= 305; n++) tick();
        assert.equal(jobs.length, 0);
        assert.equal(u.settings.FindChild("AMK37Box"), undefined);
        assert.equal(u.settings.FindChild("AMKMantleMulti"), stock);
        assert.equal(u.root.FindChildTraverse("AMK38Isolated"), undefined);
        assert.deepEqual(u.commands, []);
        assert.deepEqual(u.dialogs, []);
        return messages.join("\n");
    }
    return { u, jobs, messages, calls, finish, tick };
}

test("J37 compiled Settings panel uses only passive displays and covers 43 different literal inputs", () => {
    assert.equal(new Set(controls.map(([, a]) => a.id)).size, 60);
    const physical = controls.filter(([type]) => type === "CitadelKeyboardGlyph").map(([, a]) => a.buttoncode);
    assert.equal(physical.length, 43);
    assert.equal(new Set(physical).size, 43);
    assert.ok(physical.includes("i") && physical.includes("l"));
    for (const [type, a] of controls) {
        assert.ok(["Label", "CitadelBinding", "CitadelKeyboardGlyph"].includes(type));
        assert.ok(!Object.keys(a).some(k => k.startsWith("on")));
        if (type === "CitadelBinding") assert.equal(a.actionset, "Default");
    }
    assert.doesNotMatch(script, /BLoadLayoutSnippet|DispatchEvent|Register|SetPanelEvent|SetAttribute|SetFocus|LoadKeyValues|CitadelConCommand/);
});

test("J37 retains the native pair and distinguishes a literal echo from a command lookup", () => {
    const t = trial({localize(token) {
        const match = token.match(/^\{g:citadel_key:'(.+)'\}$/);
        return match ? '<panel paneltype="CitadelKeyboardGlyph" class="InlineKeyGlyph" buttoncode="' +
            match[1] + '" modifierbuttoncode="" vertical-align="center" />' : token;
    }});
    assert.equal(t.tick(), 0.25);
    assert.equal(t.tick(), 0.15);
    assert.equal(t.tick(), 0.15);
    assert.deepEqual(t.messages, []);
    assert.equal(t.tick(), 0.5);
    const out = t.finish();
    assert.match(out, /stable row=space,j scoped=space,j\/-\/-\/-\/- inline=space,j/);
    assert.match(out, /letters=b,v .*raw=echo\/echo\/echo\/echo\/echo\/echo\/echo/);
    assert.match(out, /physical=43\/43 .*exact=- action=-/);
    assert.equal(t.messages.length, 5);
    assert.match(out, /stable layout=panel stock=space,j/);
    assert.deepEqual(t.calls, []);
    assert.equal(t.u.root.GetAttributeString("amk_jump_keys"), "");
});

test("J37 separates exact command metadata from action labels and never changes manual keys", () => {
    for (const users of [["i", "l"], ["b", "v"], [], ["mouse5", "mwheelup"]]) {
        const t = trial({cache:"z|m",populate(code, g) {
            if (users.includes(code)) g.attributes.command = "  +IN_MANTLE ";
            if (code === "space") g.attributes.action = "Mantle";
            if (code === "j") g.attributes.command = "+in_mantle; echo private";
            g.GetDialogVariable = name => name === "bind_name" && code === "j" ? "Mantle" : "";
        }});
        const out = t.finish();
        assert.ok(out.includes("exact=" + (users.length ? "attr.command=" + users.join(",") : "-") + " action="));
        assert.match(out, /attr.action=space/);
        assert.match(out, /var.bind_name=j/);
        assert.doesNotMatch(out, /private|\+in_mantle/i);
        assert.equal(t.u.root.GetAttributeString("amk_jump_keys"), "z|m");
    }
});

test("J37 exposes negative-control responses and distinguishes later native changes", () => {
    const t = trial({customize(box) {
        for (const suffix of ["Command", "Invalid"]) cap(box.FindChild("AMK37_Scope" + suffix), "Main", "L");
    }});
    t.tick(); t.tick(); t.tick();
    cap(t.u.settings.FindChildTraverse("AMK37_InlineCommand"), "Main", "B");
    const out = t.finish();
    assert.match(out, /early row=space,j scoped=space,j\/l\/-\/l\/- inline=space,j\/-/);
    assert.match(out, /late row=space,j .* inline=space,j\/b/);
    assert.doesNotMatch(out, /stable row=/);
});

test("J37 checks existing owners only, ignores the HUD info icon and rejects fallback text", () => {
    const t = trial({
        customize(box, u) {
            const hints = new Panel("hintsPanel", u.root);
            new Panel("Info", hints).text = "i";
            new Panel("hintText", hints).text = "personal text";
            const jump = new Panel("basics_page_jump", u.root);
            const desc = new Panel("Description", jump);
            desc.AddClass("section_description_subLine");
            cap(desc, "Main", "SPACE");
            new Panel("SpaceTask", u.root); // outside the expected tutorial
        },
        localize(token, owner) {
            if (owner.id === "hintsPanel") return "private sentence";
            if (owner.id === "hintText") return "i";
            if (token === "{s:in_mantle}" && owner.id === "Description") return "B OR V";
            return token;
        }
    });
    const out = t.finish();
    assert.match(out, /guide=literal\/b,v\/space tutorial=missing hints=ambiguous\/ambiguous/);
    assert.doesNotMatch(out, /private|personal|hints=i/);
});

test("J37 ignores mismatched, hidden and modified glyphs and never calls SDK lookalikes", () => {
    let calls = 0;
    const t = trial({
        globals: {
            GameUIFuncs: { GetBindingForButtonCode() { calls++; } },
            InputSystem: { get StringToButtonCode() { calls++; } }
        },
        populate(code, node) {
            node.attributes.command = ["i", "j", "l"].includes(code) ? "+in_mantle" : "";
            if (code === "i") node.visible = false;
            if (code === "j") node.AddClass("HasModifierKey");
            if (code === "l") node.FindChildTraverse("KeyboardLetter").text = "B";
        }
    });
    const out = t.finish();
    assert.match(out, /physical=40\/43 .*exact=-/);
    assert.match(out, /methods=GameUIFuncs.GetBindingForButtonCode/);
    assert.equal(calls, 0);
});

test("J37 waits for Settings and cleans up on closure or timeout", () => {
    const idle = trial({invalid:true});
    assert.equal(idle.finish(), "");
    assert.deepEqual(idle.calls, []);
    const t = trial({invalid:true});
    t.tick();
    assert.deepEqual(t.calls, []);
    t.u.settings.AddClass("SettingsPopupVisible");
    t.tick(); t.tick();
    t.u.settings.AddClass("Hidden");
    assert.match(t.finish(), /J38 closed$/);
});

test("J37 standalone binders stay disabled outside Settings and require the known pair first", () => {
    const calls = [];
    const t = trial({ binders(properties, parent) {
        calls.push({properties, parent});
        if (properties.bind === "Mantle") return ["SPACE", "J"];
        if (properties.bind === "+in_mantle") return ["B", "V"];
        return [];
    } });
    t.tick();
    assert.deepEqual(calls.map(c => c.properties.bind), ["Mantle"]);
    t.tick();
    assert.deepEqual(calls.map(c => c.properties.bind), ["Mantle", "+in_mantle", "+jump"]);
    for (const {properties, parent} of calls) {
        assert.equal(parent.GetParent(), t.u.root);
        assert.equal(parent.enabled || parent.hittest || parent.hittestchildren, false);
        assert.equal(parent.style.opacity, "0");
        assert.equal(parent.style.ignoreParentFlow, "true");
        for (const attr of ["enabled", "hittest", "hittestchildren", "acceptsfocus"]) {
            assert.equal(properties[attr], "false");
        }
        assert.ok(parent.Children().every(p => !p.enabled && !p.hittest && !p.hittestchildren));
    }
    assert.equal(t.u.settings.FindChildTraverse("AMK38Reference"), undefined);
    assert.match(t.finish(), /binder=checked\/space,j\/b,v\/-,- window=dashboard roots=1 slots=2,2,2/);
    assert.equal(t.u.root.GetAttributeString("amk_jump_keys"), "");
});

test("J37 skips command binders when the reference fails, closes, or the native pair changes", () => {
    for (const condition of ["unavailable", "wrong pair", "closed", "changed row"]) {
        const checked = [];
        const t = trial({ binders({bind}) {
            checked.push(bind);
            if (condition === "unavailable") throw Error("factory rejected");
            return ["SPACE", condition === "wrong pair" ? "L" : "J"];
        } });
        t.tick();
        if (condition === "closed") t.u.settings.AddClass("Hidden");
        if (condition === "changed row") t.u.secondary.FindChildTraverse("KeyboardLetter").text = "M";
        assert.match(t.finish(), /closed|binder=reference-error|binder=uncalibrated/);
        assert.deepEqual(checked, ["Mantle"]);
    }
});

test("J37 discards inactive labels and field errors without losing other samples", () => {
    const t = trial({ populate(code, node) {
        if ("ijkl".includes(code)) node.attributes.command = "+in_mantle";
        if (code === "i") node.FindChildTraverse("MainGlyph").visible = false;
        if (code === "j") node.FindChildTraverse("KeyboardLetter").AddClass("Hide");
        if (code === "k") node.BHasClass = () => { throw Error("destroyed"); };
    }, localize() { return "+in_mantle"; } });
    const out = t.finish();
    assert.match(out, /physical=40\/43 vars=0 .*exact=attr.command=l action=-/);
    assert.doesNotMatch(out, /subtitle=|sample-error/);
});

test("J37 preserves one sample and releases both hosts on interruption", () => {
    const t = trial({ binders: () => ["SPACE", "J"], failSchedule: 0.5 });
    assert.match(t.finish(), /sample-error/);
    const closed = trial();
    closed.tick(); closed.tick(); closed.tick();
    closed.u.settings.AddClass("Hidden");
    assert.match(closed.finish(), /J38 closed$/);
    for (const run of [t, closed]) {
        assert.equal(run.messages.filter(line => line.includes("J38 early ")).length, 5);
        assert.doesNotMatch(run.messages.join("\n"), /stable/);
    }
});

test("J37 keeps independent readings when a native panel cannot enumerate children", () => {
    const t = trial({ customize(box) {
        box.Children = () => { throw Error("unavailable"); };
    } });
    const out = t.finish();
    assert.match(out, /stable row=space,j scoped=space,j/);
    assert.match(out, /stable physical=43\/43 .*found=43 checked-i,l=1,1/);
    assert.match(out, /stable guide=missing/);
    assert.doesNotMatch(out, /sample-error/);
});

test("J37 tolerates late native and reference keys without querying commands before calibration", () => {
    const checked = [];
    const t = trial({ binders({bind}) {
        checked.push(bind);
        return ["SPACE", ""];
    } });
    const secondary = t.u.secondary.FindChildTraverse("KeyboardLetter");
    secondary.text = "";
    t.tick();
    t.tick();
    assert.deepEqual(checked, []);
    secondary.text = "J";
    assert.equal(t.tick(), 0.35);
    assert.deepEqual(checked, ["Mantle"]);
    const row = t.u.root.FindChildTraverse("AMK38Reference");
    row.FindChild("keyboardSecondaryGlyph").setGlyph("J");
    assert.equal(t.tick(), 0.35);
    assert.deepEqual(checked, ["Mantle", "+in_mantle", "+jump"]);
    assert.match(t.finish(), /binder=checked\/space,j/);
});

test("J38 rejects a dashboard inside Settings if no verified window owns the popup", () => {
    const t = trial({ binders() { throw Error("unexpected binder"); } });
    t.u.root.FindChild("Dashboard").id = "Other";
    new Panel("Dashboard", t.u.settings);
    assert.match(t.finish(), /binder=no-owner/);
    assert.deepEqual(t.calls, []);
});

test("J37 reads named controls when a wrapper lookup fails as in J36", () => {
    const t = trial({ layout: "flat", populate(code, node) {
        if (code === "i" || code === "l") node.attributes.command = "+in_mantle";
    } });
    const out = t.finish();
    assert.match(out, /layout=missing stock=space,j/);
    assert.match(out, /row=space,j scoped=space,j/);
    assert.match(out, /physical=43\/43 .*found=43 checked-i,l=1,1 exact=attr.command=i,l/);
    assert.equal(t.messages.length, 5);
});

test("J37 can read the Settings layout if only the panel's child lookup fails", () => {
    const t = trial({ customize(box) {
        box.FindChildTraverse = () => { throw Error("lookup failed"); };
    } });
    const out = t.finish();
    assert.match(out, /layout=panel stock=space,j/);
    assert.match(out, /row=space,j scoped=space,j/);
    assert.match(out, /physical=43\/43 .*found=43/);
});

test("J37 reports independent binder and formatter results even with no test panel or glyphs", () => {
    const t = trial({ layout: "missing", binders({bind}) {
        if (bind === "Mantle") return ["SPACE", "J"];
        return bind === "+in_mantle" ? ["I", "L"] : [];
    } });
    const out = t.finish();
    assert.match(out, /layout=missing stock=space,j binder=checked\/space,j\/i,l\/-,-/);
    assert.match(out, /row=space,j scoped=missing/);
    assert.match(out, /letters=missing,missing .* raw=literal/);
    assert.match(out, /physical=0\/43 .* found=0 checked-i,l=0,0 exact=-/);
    assert.match(out, /guide=missing/);
    assert.doesNotMatch(out, /no-controls|sample-error/);
});

test("J37 distinguishes the physical key found from whether its label could be read", () => {
    const t = trial({ customize(box) {
        box.FindChild("AMK37_Physical_i").DeleteAsync(0);
        box.FindChild("AMK37_Physical_l").visible = false;
    } });
    assert.match(t.finish(), /physical=41\/43 .*found=42 checked-i,l=0,0 exact=-/);
});

test("J38 calibrates outside the popup in both the nested and standalone Hideout HUD", () => {
    for (const window of ["hud-base", "hud", "hud-markers"]) {
        const checked = [];
        const t = trial({window, binders({bind}, host) {
            checked.push([bind, host]);
            if (bind === "Mantle") return ["SPACE", "J"];
            if (bind === "+in_mantle") return ["I", "L"];
            return [];
        }});
        const popup = t.u.settings.GetParent();
        t.tick();
        assert.deepEqual(checked.map(c => c[0]), ["Mantle"]);
        t.tick();
        assert.deepEqual(checked.map(c => c[0]), ["Mantle", "+in_mantle", "+jump"]);
        for (const [, host] of checked) {
            assert.equal(host.GetParent(), t.u.root);
            assert.equal(host.enabled || host.hittest || host.hittestchildren, false);
            assert.equal(host.style.opacity, "0");
            assert.equal(host.style.ignoreParentFlow, "true");
            assert.equal(popup.FindChildTraverse(host.id), undefined);
        }
        const out = t.finish();
        assert.ok(out.includes("binder=checked/space,j/i,l/-,- window=" + window +
            " roots=" + (window === "hud-base" ? 2 : 1) + " slots=2,2,2"));
        assert.match(out, /J38 stable row=space,j/);
        assert.match(out, /J38 stable physical=43\/43 .*exact=- action=-/);
        assert.equal(t.u.root.GetAttributeString("amk_jump_keys"), "");
    }
});

test("J38 ignores unrelated windows and HUD markers under a popup", () => {
    for (const condition of ["popup", "nested", "unrelated", "missing"]) {
        const t = trial({window:"hud-markers", binders() { throw Error("unexpected binder"); }});
        const {root, settings} = t.u;
        root.FindChild("hintsPanel").SetParent(settings);
        if (condition === "popup") {
            root.FindChild("hud_sandbox_tutorial").SetParent(settings);
        } else if (condition === "nested") {
            const nested = new Panel("Fake", settings.GetParent());
            nested.AddClass("WindowRoot");
            settings.SetParent(new Panel("Hud", nested));
        } else if (condition === "unrelated") {
            new Panel("Dashboard", root);
            new Panel("Hud", root);
        } else root.RemoveClass("WindowRoot");
        const out = t.finish();
        assert.match(out, /binder=no-(owner|window) window=unknown/);
        assert.deepEqual(t.calls, []);
    }
});

test("J38 abandons a stale owner when Settings changes windows during calibration", () => {
    const checked = [];
    const t = trial({window:"hud-base", binders({bind}) {
        checked.push(bind);
        return ["SPACE", "J"];
    }});
    t.tick();
    t.u.settings.SetParent(t.u.root);
    assert.match(t.finish(), /binder=moved/);
    assert.deepEqual(checked, ["Mantle"]);
});

test("J38 keeps the other command result if one native constructor rejects its name", () => {
    for (const failed of ["+in_mantle", "+jump"]) {
        const t = trial({window:"hud-base", binders({bind}) {
            if (bind === "Mantle") return ["SPACE", "J"];
            if (bind === failed) throw Error("unavailable");
            return ["B", "V"];
        }});
        const out = t.finish();
        const expected = failed === "+jump" ? "b,v/missing" : "missing/b,v";
        assert.ok(out.includes("binder=partial/space,j/" + expected));
        assert.equal(t.calls.filter(([type]) => type === "CitadelSettingsKeyBinder").length, 3);
    }
});

test("J38 reports an empty reference layout separately from two empty fields", () => {
    const t = trial({window:"hud-base", binders() { return []; }});
    t.tick();
    const reference = t.u.root.FindChildTraverse("AMK38Reference");
    reference.children = [];
    const out = t.finish();
    assert.match(out, /binder=uncalibrated.*window=hud-base roots=2 slots=0,-,-/);
    assert.equal(t.calls.filter(([type]) => type === "CitadelSettingsKeyBinder").length, 1);
});
