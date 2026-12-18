const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const vm = require("node:vm");
const { ui, Panel, glyph, read } = require("./panorama.js");

const script = read("control_check.js");
const controls = JSON.parse(execFileSync("python3", ["-B", "-c", [
    "import build, json, xml.etree.ElementTree as ET",
    "box = ET.fromstring(build.control_snippet())[0]",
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

// Only the compiled snippet defines our test inputs. All glyphs, property
// values and timing below are supplied by the harness, never by a live game.
function trial({ populate, customize, localize, globals, refuse, cache, invalid, binders, failSchedule } = {}) {
    const u = ui(cache);
    if (binders) {
        u.root.AddClass("WindowRoot");
        new Panel("Dashboard", u.root);
    }
    const jobs = [], messages = [], calls = [];
    let attached = 0;
    function create(type, parent, id, props) {
        calls.push([type, id]);
        const host = new Panel(id, parent);
        if (id === "AMK36Isolated") return host;
        if (type === "CitadelSettingsKeyBinder") {
            const values = binders(props, parent);
            cap(host, "keyboardMainGlyph", values[0] || "");
            cap(host, "keyboardSecondaryGlyph", values[1] || "");
            return host;
        }
        host.BLoadLayoutSnippet = name => {
            attached++;
            if (refuse) return false;
            const box = new Panel("AMK36Box", host);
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
                    if (/^(Scope|Inline)Native$/.test(a.id)) {
                        cap(node, "MainBind", "SPACE");
                        cap(node, "SecondaryBind", "J");
                    }
                    if (a.id.startsWith("KeyLetter")) cap(node, "Key", a.id.at(-1));
                }
            }
            customize?.(box, u);
            return true;
        };
        return host;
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
        assert.equal(u.settings.FindChild("AMK36Host"), undefined);
        assert.equal(u.root.FindChildTraverse("AMK36Isolated"), undefined);
        assert.deepEqual(u.commands, []);
        assert.deepEqual(u.dialogs, []);
        return messages.join("\n");
    }
    return { u, jobs, messages, calls, finish, tick, attached: () => attached };
}

test("J36 Settings snippet uses only passive displays and covers 43 different literal inputs", () => {
    const physical = controls.filter(([type]) => type === "CitadelKeyboardGlyph").map(([, a]) => a.buttoncode);
    assert.equal(physical.length, 43);
    assert.equal(new Set(physical).size, 43);
    assert.ok(physical.includes("i") && physical.includes("l"));
    for (const [type, a] of controls) {
        assert.ok(["Label", "CitadelBinding", "CitadelKeyboardGlyph"].includes(type));
        assert.ok(!Object.keys(a).some(k => k.startsWith("on")));
        if (type === "CitadelBinding") assert.equal(a.actionset, "Default");
    }
    assert.doesNotMatch(script, /DispatchEvent|Register|SetPanelEvent|SetAttribute|SetFocus|LoadKeyValues|CitadelConCommand/);
});

test("J36 retains the native pair and distinguishes a literal echo from a command lookup", () => {
    const t = trial({localize(token) {
        const match = token.match(/^\{g:citadel_key:'(.+)'\}$/);
        return match ? '<panel paneltype="CitadelKeyboardGlyph" class="InlineKeyGlyph" buttoncode="' +
            match[1] + '" modifierbuttoncode="" vertical-align="center" />' : token;
    }});
    assert.equal(t.tick(), 0.25);
    const host = t.u.settings.FindChild("AMK36Host");
    assert.equal(host.style.opacity, "0");
    assert.equal(host.style.ignoreParentFlow, "true");
    assert.equal(host.hittest || host.hittestchildren, false);
    assert.equal(t.tick(), 0.15);
    assert.equal(t.tick(), 0.15);
    assert.deepEqual(t.messages, []);
    assert.equal(t.tick(), 0.5);
    const out = t.finish();
    assert.match(out, /stable row=space,j scoped=space,j\/-\/-\/-\/- inline=space,j/);
    assert.match(out, /letters=b,v .*raw=echo\/echo\/echo\/echo\/echo\/echo\/echo/);
    assert.match(out, /physical=43\/43 .*exact=- action=-/);
    assert.equal(t.messages.length, 4);
    assert.deepEqual(t.calls, [["Panel", "AMK36Host"]]);
    assert.equal(t.attached(), 1);
    assert.equal(t.u.root.GetAttributeString("amk_jump_keys"), "");
});

test("J36 separates exact command metadata from action labels and never changes manual keys", () => {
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

test("J36 exposes negative-control responses and distinguishes later native changes", () => {
    const t = trial({customize(box) {
        for (const suffix of ["Command", "Invalid"]) cap(box.FindChild("Scope" + suffix), "Main", "L");
    }});
    t.tick(); t.tick(); t.tick();
    cap(t.u.settings.FindChildTraverse("InlineCommand"), "Main", "B");
    const out = t.finish();
    assert.match(out, /early row=space,j scoped=space,j\/l\/-\/l\/- inline=space,j\/-/);
    assert.match(out, /late row=space,j .* inline=space,j\/b/);
    assert.doesNotMatch(out, /stable row=/);
});

test("J36 checks existing owners only, ignores the HUD info icon and rejects fallback text", () => {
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

test("J36 ignores mismatched, hidden and modified glyphs and never calls SDK lookalikes", () => {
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

test("J36 waits for Settings, cleans up on closure and stops on unavailable controls", () => {
    const idle = trial({invalid:true});
    assert.equal(idle.finish(), "");
    assert.equal(idle.attached(), 0);
    const t = trial({invalid:true});
    t.tick();
    assert.equal(t.attached(), 0);
    t.u.settings.AddClass("SettingsPopupVisible");
    t.tick(); t.tick();
    t.u.settings.AddClass("Hidden");
    assert.match(t.finish(), /J36 closed$/);
    const failed = trial({refuse:true});
    assert.match(failed.finish(), /snippet-unavailable/);
});

test("J36 standalone binders stay disabled outside Settings and require the known pair first", () => {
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
        assert.equal(parent.visible || parent.enabled || parent.hittest || parent.hittestchildren, false);
        for (const attr of ["enabled", "hittest", "hittestchildren", "acceptsfocus"]) {
            assert.equal(properties[attr], "false");
        }
        assert.ok(parent.Children().every(p => !p.enabled && !p.hittest && !p.hittestchildren));
    }
    assert.equal(t.u.settings.FindChildTraverse("AMK36Reference"), undefined);
    assert.match(t.finish(), /binder=checked\/space,j\/b,v\/-,-/);
    assert.equal(t.u.root.GetAttributeString("amk_jump_keys"), "");
});

test("J36 skips command binders when the reference fails, closes, or the native pair changes", () => {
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
        assert.match(t.finish(), /closed|binder=unavailable|binder=uncalibrated/);
        assert.deepEqual(checked, ["Mantle"]);
    }
});

test("J36 discards inactive labels and field errors without losing other samples", () => {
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

test("J36 releases both hosts when the scheduler fails after the first observation", () => {
    const t = trial({ binders: () => ["SPACE", "J"], failSchedule: 0.5 });
    assert.match(t.finish(), /sample-error/);
});

test("J36 keeps independent readings when a native panel cannot enumerate children", () => {
    const t = trial({ customize(box) {
        box.Children = () => { throw Error("unavailable"); };
    } });
    const out = t.finish();
    assert.match(out, /stable row=space,j scoped=space,j/);
    assert.match(out, /stable physical=unavailable/);
    assert.match(out, /stable guide=missing/);
    assert.doesNotMatch(out, /sample-error/);
});

test("J36 tolerates late native and reference keys without querying commands before calibration", () => {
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
    const row = t.u.root.FindChildTraverse("AMK36Reference");
    row.FindChild("keyboardSecondaryGlyph").setGlyph("J");
    assert.equal(t.tick(), 0.35);
    assert.deepEqual(checked, ["Mantle", "+in_mantle", "+jump"]);
    assert.match(t.finish(), /binder=checked\/space,j/);
});

test("J36 skips standalone binders in windows without a direct dashboard child", () => {
    const t = trial({ binders() { throw Error("unexpected binder"); } });
    t.u.root.FindChild("Dashboard").id = "Other";
    new Panel("Dashboard", t.u.settings);
    assert.match(t.finish(), /binder=no-dashboard/);
    assert.deepEqual(t.calls, [["Panel", "AMK36Host"]]);
});
