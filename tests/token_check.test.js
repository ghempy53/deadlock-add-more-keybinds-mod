const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {Panel, glyph, read} = require("./panorama.js");

const script = read("token_check.js");
const entries = read("token_check.txt").trim().split("\n").map(line => {
    const [, id, template] = /^"(AMK42_\w+)"\s+"([^"]+)"$/.exec(line);
    return ["#" + id, template];
});
const file = new Map(entries);
const action = name => '<panel paneltype="CitadelBinding" action="' + name +
    '" actionset="Default" inlinebindflags="0" vertical-align="center" />';
const cap = name => '<panel paneltype="CitadelKeyboardGlyph" class="InlineKeyGlyph" buttoncode="' +
    name + '" modifierbuttoncode="" vertical-align="center" />';
const lookup = (arg, extra) => ({
    "+turnup": "UPARROW", "+turnleft": cap("LEFTARROW"), "+in_mantle": extra, "+jump": "A_BUTTON",
    "Mantle": action("Mantle")
})[arg] || "";

// Model the language file and two possible formatter APIs independently.
// The injected resolve function is a hypothesis about Deadlock, not a player profile.
function run({mounted = true, inside = true, reference = ["Space", "J"], raw = false, object = false,
    setVars = true, fields = {}, resolve = () => "", factoryFails = false, beforeSecond} = {}) {
    const hud = new Panel("Hud");
    const root = new Panel("CitadelHudHideout", hud);
    hud.SetHasClass("InHideout", inside);
    if (reference) {
        const prompt = new Panel("SpaceTask", new Panel("hud_sandbox_tutorial", hud));
        const keyboard = new Panel("KeyboardBindingComponent", prompt);
        glyph(keyboard, "MainBind", reference[0]);
        glyph(keyboard, "SecondaryBind", reference[1]);
    }
    const logs = [], hosts = [], calls = [], jobs = [];
    function localize(token, value, api, owner) {
        if (token === "#iv_forward") return "stock";
        if (token === "#Sandbox_Tutorial_Controls_Jump") return action("Mantle");
        const named = token.startsWith("#");
        if (named && !mounted || !named && !raw) return token;
        const text = named ? file.get(token) : token;
        if (text === undefined) throw Error("missing test entry");
        if (text === "amk42-ready") return text;
        if (text === "{s:amk42_arg}") return value;
        if (text === "{g:citadel_binding:'Mantle'}") return action("Mantle");
        if (text === "{g:citadel_key:'B'}") return cap("B");
        if (text.startsWith("{s:bind_")) return owner === root ? fields[text.slice(3, -1)] || "" : "";
        const type = /^\{g:(citadel_\w+):amk42_arg\}$/.exec(text)?.[1];
        const args = {type, arg: value, api, named, pass: hosts.length};
        calls.push(args);
        return resolve(args);
    }
    const $ = {
        GetContextPanel: () => root,
        Msg: s => logs.push(s),
        Schedule: (delay, job) => jobs.push(job),
        CreatePanel(type, parent, id) {
            if (factoryFails) throw Error("private error");
            const host = new Panel(id, parent);
            host.paneltype = type;
            if (setVars) host.SetDialogVariable = (name, value) => { host[name] = value; };
            hosts.push(host);
            return host;
        },
        Localize: (token, panel) => localize(token, panel.amk42_arg, "panel", panel)
    };
    if (object) $.ConstructString = (token, values) => localize(token, values.amk42_arg, "object");
    vm.runInNewContext(script, {$});
    let remaining = 605;
    while (jobs.length && remaining--) {
        if (hosts.length === 1) beforeSecond?.(hud, root);
        jobs.shift()();
    }
    assert.ok(remaining >= 0);
    assert.deepEqual(root.children, []);
    assert.equal(root.amk42_arg, undefined);
    return {text: logs.join("\n"), hosts, calls};
}

test("all private entries have unique names and the probe never renders, captures or sends anything", () => {
    assert.equal(new Set(entries.map(([id]) => id.toLowerCase())).size, entries.length);
    assert.doesNotMatch(script, /\.text\s*=|DispatchEvent|Register\w+|Console|PopupSettings|SetFocus|SetAttribute|SetPanelEvent|LoadLayout|IsPressed|AMK41/);
    const {text, hosts} = run();
    assert.equal(hosts.length, 2);
    for (const h of hosts) {
        assert.equal(h.paneltype, "Panel");
        assert.equal(h.visible || h.hittest || h.hittestchildren, false);
    }
    assert.match(text, /file=true core=true setter=true construct=false vars=panel-raw-miss,panel-file-ok/);
    assert.match(text, /reference=keys-space,j stock=native-action native=native-action letter=keys-b/);
    assert.match(text, /result=no-evidence/);
});

test("a mounted variable lookup recognizes both keys on two fresh hosts in opposite orders", () => {
    const {calls, text} = run({resolve: ({type, arg}) =>
        type === "citadel_key" ? lookup(arg, cap("SCANCODE12") + " / " + cap("L")) : ""});
    const order = n => calls.filter(c => c.pass === n && c.type === "citadel_key" && c.arg.startsWith("+")).map(c => c.arg);
    assert.deepEqual(order(1), ["+turnup", "+turnleft", "+in_mantle", "+jump", "+in_mantle_amk42_absent"]);
    assert.deepEqual(order(2), order(1).reverse());
    assert.match(text, /panel-file.key .*\+=keys-uparrow\/keys-leftarrow\/keys-i,l/);
    assert.match(text, /result=candidate-i,l/);
});

test("an object lookup with different keys works when no English override or setter is available", () => {
    const {text} = run({mounted: false, object: true, raw: true, setVars: false,
        resolve: ({type, arg, api}) => api === "object" && type === "citadel_keybind" ?
            lookup("+" + arg, "V OR B") : ""});
    assert.match(text, /file=false core=true setter=false construct=true vars=object-raw-ok/);
    assert.match(text, /result=candidate-b,v/);
});

test("a missing file with literal raw fallback is diagnosed, never read as an empty profile", () => {
    const {text, calls} = run({mounted: false});
    assert.equal(calls.length, 0);
    assert.match(text, /file=false core=true .*vars=panel-raw-miss/);
    assert.match(text, /result=no-evidence/);
});

test("literal button names, action markup and rewritten Mantle aliases are distinct from physical answers", () => {
    const {text} = run({resolve: ({arg, type}) =>
        type === "citadel_key" ? cap(arg) : type === "citadel_binding" ? action(arg) : action("Mantle")});
    assert.match(text, /panel-file.key BV=keys-b\/keys-v .*\+=echo\/echo\/echo/);
    assert.match(text, /panel-file.action .*\+=action-echo/);
    assert.match(text, /panel-file.legacy .*\+=native-action/);
    assert.match(text, /result=no-evidence/);
});

test("Space and J cannot qualify through action markup hiding the native pair", () => {
    for (const value of ["Space OR J", "J", "SCANCODE44", "J | I"]) {
        assert.match(run({resolve: ({arg}) => lookup(arg, value)}).text, /result=no-evidence/);
    }
    const result = run({reference: null, resolve: ({arg}) => lookup(arg, "Space OR J")});
    assert.match(result.text, /result=unverified-j,space/);
    assert.doesNotMatch(result.text, /candidate-/);
});

test("existing bind_* fields use the HUD owner, separately from variables on the private hosts", () => {
    const {text} = run({fields: {bind_turnup: "scancode82", bind_turnleft: "scancode80", bind_in_mantle: "Mouse5"}});
    assert.match(text, /fields bare=keys-uparrow\/keys-leftarrow\/keys-mouse5/);
    assert.match(text, /result=candidate-mouse5/);
});

test("an invented name, wrong arrow or shared Jump control prevents a candidate", () => {
    for (const failure of ["+turnup", "+turnleft", "+jump", "+in_mantle_amk42_absent"]) {
        const {text} = run({resolve: ({arg}) => arg === failure ? "I" : lookup(arg, "I | L")});
        assert.match(text, /result=no-evidence/);
    }
});

test("compound, malformed, unsupported and mixed glyph values are never printed or promoted", () => {
    for (const value of ["I ; private", "I I", "I OR I", "I/L/K", "I/", "scancode012", "A_BUTTON",
        cap("I").replace('modifierbuttoncode=""', 'modifierbuttoncode="SHIFT"'), cap("I") + " private",
        "private".repeat(200), null]) {
        const {text} = run({resolve: ({arg}) => lookup(arg, value)});
        assert.match(text, /result=no-evidence/);
        assert.doesNotMatch(text, /private|SHIFT|<panel/);
    }
});

test("unstable and conflicting readers cannot combine partial answers", () => {
    const unstable = run({resolve: ({pass, arg}) => lookup(arg, pass === 1 ? "I" : "L")});
    assert.match(unstable.text, /result=changed/);
    const disagreement = run({resolve: ({type, arg}) => lookup(arg, type === "citadel_key" ? "I" : "L")});
    assert.match(disagreement.text, /result=disagreement/);
});

test("a native reference changing during the experiment invalidates otherwise stable keys", () => {
    const result = run({resolve: ({arg}) => lookup(arg, "B / V"),
        beforeSecond: hud => { hud.FindChildTraverse("SecondaryBind").FindChildTraverse("KeyboardLetter").text = "B"; }});
    assert.match(result.text, /reference=changed/);
    assert.match(result.text, /result=changed/);
});

test("out-of-context, interrupted and unsupported setups stop without leaving any panel", () => {
    const outside = run({inside: false});
    assert.equal(outside.hosts.length, 0);
    assert.match(outside.text, /stop=outside/);
    assert.match(run({beforeSecond: hud => hud.RemoveClass("InHideout")}).text, /stop=left/);
    assert.match(run({factoryFails: true}).text, /stop=setup-error/);
    const {text} = run({resolve: () => { throw Error("private"); }});
    assert.match(text, /result=no-evidence/);
    assert.doesNotMatch(text, /private/);
});
