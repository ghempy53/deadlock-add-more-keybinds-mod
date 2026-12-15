const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { ui, Panel, glyph, read } = require("./panorama.js");

function bind(u, id, name, key, secondary = false) {
    const row = new Panel(id, u.body);
    row.AddClass("BindingRow");
    row.AddClass(secondary ? "hasSecondaryBinding" : "hasPrimaryBinding");
    new Panel("title", row).text = name;
    glyph(row, secondary ? "keyboardSecondaryGlyph" : "keyboardMainGlyph", key);
    return row;
}

function warning(d, slot) {
    const group = d.find("AMKBinding" + slot);
    return group.BHasClass("AlreadyBound") ? group.FindChildrenWithClassTraverse("AMKConflict")[0].text : "";
}

test("PR 19 Windows sequence clears both red Js when Backspace belongs to Shop search", () => {
    for (const slot of [3, 4]) {
        const u = ui();
        bind(u, "ShopFocusSearchBinder", "Search items", "BACKSPACE");
        const d = u.secondary.handlers.onactivate();
        d.press(slot, "J");
        const caps = [d.find("AMKSecondary"), d.find("AMKDisplay" + slot)];
        assert.ok(caps.every(cap => cap.BHasClass("AMKConflictKey")));
        assert.ok(!d.confirm.enabled);
        d.type("Backspace");
        assert.equal(d.face(slot), "BACKSPACE");
        assert.equal(warning(d, slot), "");
        assert.ok(caps.every(cap => !cap.BHasClass("AMKConflictKey")));
        assert.ok(d.confirm.enabled);
        d.click("CancelBinding");
        assert.equal(u.secondary.FindChildTraverse("KeyboardLetter").text, "J");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    }
});

test("Shop keys can be shared, but an assigned gameplay key still names the conflicting action", () => {
    for (const secondary of [true, false]) {
        const u = ui();
        bind(u, "ShopBrowseBuildsBinder", "Browse builds", "B", secondary);
        bind(u, "ShopFocusSearchBinder", "Search items", "BACKSPACE", secondary);
        bind(u, "CrouchToggleBinder", "<b>Toggle crouch</b>", "BACKSPACE", secondary);
        const d = u.clickPlus();
        d.type("Backspace");
        assert.equal(warning(d, 3), "Binding conflict:\nToggle crouch");
        assert.ok(!d.confirm.enabled);
        d.confirm.handlers.onactivate();
        d.type("B");
        assert.ok(d.confirm.enabled);
        assert.equal(warning(d, 3), "");
        bind(u, "RollBinder", "Dash", "B");
        d.click("AMKConfirm");
        assert.equal(warning(d, 3), "Binding conflict:\nDash");
        assert.deepEqual(u.commands, []);
    }
});

test("stale glyphs in unassigned fields cannot block a correction", () => {
    const u = ui();
    bind(u, "Empty", "Empty", "BACKSPACE").RemoveClass("hasPrimaryBinding");
    bind(u, "Unset", "Unset", "BACKSPACE", true).RemoveClass("hasSecondaryBinding");
    const d = u.clickPlus();
    d.type("J");
    d.type("Backspace");
    assert.equal(warning(d, 3), "");
    assert.ok(d.confirm.enabled);
});

test("a native rejection wins over Shop sharing and uses the matching recorder's action", () => {
    for (const index of [0, 1]) {
        const u = ui();
        bind(u, "ShopFocusSearchBinder", "Search items", "BACKSPACE");
        const d = u[index ? "secondary" : "primary"].handlers.onactivate();
        d.select(3);
        for (const [i, prefix] of ["Primary", "Secondary"].entries()) {
            const group = d.find(prefix + "BindingContainer");
            const details = new Panel("DupeBindingContainer" + (i + 1), group);
            glyph(details, prefix + "DupeDisplayGlyph", i === index ? "BACKSPACE" : "K");
            new Panel("ExistingBinding", details).text = i === index ? "S'accroupir" : "Wrong owner";
            if (i === index) group.AddClass("AlreadyBound");
        }
        d.type("Backspace");
        assert.equal(warning(d, 3), "Binding conflict:\nS'accroupir");
        assert.ok(!d.confirm.enabled);
        d.type("Backspace");
        assert.equal(warning(d, 3), "Binding conflict:\nS'accroupir");
        d.type("P");
        assert.equal(warning(d, 3), "");
        assert.ok(d.confirm.enabled);
        d.click("CancelBinding");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    }
});

test("a stale native duplicate label cannot be attached to a different key", () => {
    const u = ui();
    const d = u.primary.handlers.onactivate();
    d.select(4);
    const group = d.find("PrimaryBindingContainer");
    const details = new Panel("DupeBindingContainer1", group);
    glyph(details, "PrimaryDupeDisplayGlyph", "K");
    new Panel("ExistingBinding", details).text = "Wrong owner";
    group.AddClass("AlreadyBound");
    d.type("P");
    assert.equal(warning(d, 4), "Binding conflict:");
    assert.ok(!d.confirm.enabled);
});

test("native conflicts can supply only a duplicate glyph, followed by a delayed action name", () => {
    for (const onlyDupe of [false, true]) {
        const u = ui();
        const d = u.primary.handlers.onactivate();
        d.select(3);
        const group = d.find("PrimaryBindingContainer");
        group.AddClass("AlreadyBound");
        const details = new Panel("DupeBindingContainer1", group);
        glyph(details, "PrimaryDupeDisplayGlyph", "K");
        const action = new Panel("ExistingBinding", details);
        action.text = "{s:existing_binding_primary}";
        if (onlyDupe) {
            d.blur();
            u.tick(0.18);
        } else d.type("K");
        assert.equal(warning(d, 3), "Binding conflict:");
        action.text = "Dash";
        u.tick(0.1);
        assert.equal(d.face(3), "K");
        assert.equal(warning(d, 3), "Binding conflict:\nDash");
        assert.ok(!d.confirm.enabled);
        d.type("Q");
        assert.equal(warning(d, 3), "");
        assert.ok(d.confirm.enabled);
    }
});

test("late warnings on the other recorder cannot blacklist a fresh key", () => {
    const u = ui();
    const d = u.secondary.handlers.onactivate();
    d.select(4);
    d.find("PrimaryBindingContainer").AddClass("AlreadyBound");
    d.type("P");
    assert.equal(d.face(4), "P");
    assert.equal(warning(d, 4), "");
    assert.ok(d.confirm.enabled);
});

test("external action names survive simultaneous local duplicates and deduplicate matching titles", () => {
    const u = ui();
    bind(u, "MoveForwardBinder", "Move forward", "W");
    bind(u, "Other", "Move forward", "W", true);
    bind(u, "Third", "Another action", "W");
    const d = u.clickPlus();
    d.type("W");
    d.select(4);
    d.type("W");
    for (const slot of [3, 4]) assert.equal(warning(d, slot), "Binding conflict:\nMove forward\nAnother action");
    d.type("P");
    assert.ok(!d.confirm.enabled);
    d.click("AMKClear3");
    assert.ok(d.confirm.enabled);
});

function assign(u, slot, key) {
    const d = u[slot === 2 ? "secondary" : "primary"].handlers.onactivate();
    if (slot > 2) d.select(slot);
    d.type(key);
    return d;
}

function checkOwner(u, d, slot, name, label) {
    const prefix = slot === 1 ? "Primary" : "Secondary";
    const native = slot <= 2;
    const cap = d.find(native ? prefix + "DisplayGlyph" : "AMKDisplay" + slot);
    assert.equal(cap.BHasClass("AMKConflictKey"), !!name, label);
    const text = native ? d.find(prefix + "BindingContainer").FindChildTraverse("AMKOwner")?.text || "" : warning(d, slot);
    assert.equal(text, name ? "Binding conflict:\n" + name : "", label);
    if (native) assert.equal(d.dialog.BHasClass("AMKDuplicate"), !!name, label);
    else assert.equal(d.confirm.enabled, !name, label);
    if (name) {
        d.confirm.handlers.onactivate();
        d.native.handlers.onactivate();
    }
    d.click("CancelBinding");
    assert.deepEqual([...u.nativeSaves, ...u.commands], [], label);
}

test("each of the other 110 actions, both stock keys, against each Jump slot in the pinned Settings layout", () => {
    // Read the same hash-checked XML as the VPK builder. Only the panel
    // states are simulated. The inventory comes from the shipped layout.
    const rows = JSON.parse(execFileSync("python3", ["-B", "-c", [
        "import build, json, xml.etree.ElementTree as ET",
        "root = ET.fromstring(build.reference('popup_settings'))",
        "print(json.dumps([[section.get('id'), p.tag, p.get('id', ''), p.get('bind')]",
        "    for section in root.iter('PopupSettingsSettingsSubsection')",
        "    for p in section.iter() if p.get('bind')]))"
    ].join("\n")], {cwd: path.join(__dirname, "../tools"), encoding: "utf8"}));
    assert.equal(rows.length, 111);
    assert.equal(new Set(rows.map(r => r[3])).size, 111);
    assert.equal(new Set(rows.map(r => r[0])).size, 12);
    let checked = 0;
    for (const [section, tag, id, action] of rows) {
        if (action === "Mantle") continue;
        const scoped = ["citadel_settings_shopkeybinds", "citadel_settings_spectatorkeybinds",
            "citadel_settings_replaykeybinds"].includes(section);
        for (const secondary of [false, true]) for (const slot of [1, 2, 3, 4]) {
            const u = ui();
            const row = bind(u, id, action, "P", secondary);
            if (tag === "CitadelSettingsPingKeyBinder") row.RemoveClass("BindingRow");
            checkOwner(u, assign(u, slot, "P"), slot, scoped ? "" : action, [section, action, secondary, slot].join(" "));
            checked++;
        }
    }
    assert.equal(checked, 880);
});

test("an assigned extra on another row is included without counting hidden text or an empty slot", () => {
    const u = ui();
    const row = bind(u, "OtherBinder", "Other", "W");
    const group = new Panel("AMKSlot4", row);
    group.AddClass("AMKBound");
    const text = new Panel("AMKText", group);
    new Panel("KeyboardLetter", text).text = "K";
    const icon = new Panel("AMKMouse", group);
    new Panel("MouseButtonImage", icon).AddClass("MouseButton4");
    icon.visible = false;
    checkOwner(u, assign(u, 2, "K"), 2, "Other");
    checkOwner(u, assign(u, 4, "MouseButton4"), 4, "");
    group.RemoveClass("AMKBound");
    checkOwner(u, assign(u, 3, "K"), 3, "");
});

test("the existing Jump and Zipline Space share survives, localized Space still conflicts across Jump", () => {
    const u = ui("", "J", {$: {Localize: token => token === "#UI_Spacebar" ? "ESPACE" : token}});
    u.primary.FindChildTraverse("KeyboardLetter").text = "ESPACE";
    bind(u, "ZiplineBinder", "Zipline", "ESPACE");
    const d = u.clickPlus();
    assert.equal(d.face(1), "ESPACE");
    d.type(" ");
    assert.ok(d.find("AMKDisplay1").BHasClass("AMKConflictKey"));
    assert.ok(d.find("AMKDisplay3").BHasClass("AMKConflictKey"));
    d.type("P");
    assert.ok(d.confirm.enabled);
    d.click("AMKCancel");
});

test("every supported extra key is checked against named console commands and scancodes on all four slots", () => {
    const pairs = [..."abcdefghijklmnopqrstuvwxyz1234567890"].map((key, i) => [key, "scancode" + (i + 4)]);
    pairs.push(["Backspace", "scancode42"], ["SPACE", "scancode44"], ["MouseButton3", "mouse3"],
        ["MouseButton4", "mouse4"], ["MouseButton5", "mouse5"], ["MouseWheelUp", "mwheelup"], ["MouseWheelDown", "mwheeldown"]);
    for (const [key, raw] of pairs) for (const slot of [1, 2, 3, 4]) {
        const map = {[raw.toUpperCase()]: "+in_use"};
        const u = ui("", "SHIFT", {$: {LoadKeyValuesFile: file => file === "cfg/user_keys.vcfg" && {config: {bindings: map}}}});
        u.primary.FindChildTraverse("KeyboardLetter").text = "CTRL";
        // The temporary dialog must start with the same primary as the row.
        const d = u[slot === 2 ? "secondary" : "primary"].handlers.onactivate();
        d.setPrimary("CTRL");
        if (slot > 2) d.select(slot);
        d.type(key);
        checkOwner(u, d, slot, "+in_use", raw + " slot " + slot);
    }
    assert.equal(pairs.length, 43);
});

test("saved aliases, command chains and mixed sources block replacement without copying arguments", () => {
    for (const value of ["+in_mantle; echo private", "say private", "private", "toggle my_private_option"]) {
        const u = ui("", "J", {$: {LoadKeyValuesFile: path => path.includes("slot0")
            ? {bindings: {scancode42: value}} : {config: {bindings: {backspace: "+in_mantle"}}}}});
        const d = u.clickPlus();
        d.type("Backspace");
        assert.equal(warning(d, 3), "Binding conflict:\nConsole binding");
        assert.ok(!d.confirm.enabled);
        d.confirm.handlers.onactivate();
        assert.deepEqual(u.commands, []);
        assert.doesNotMatch(u.messages.join(" "), /private/);
        d.click("AMKCancel");
    }
});

test("Confirm catches a changed console owner and clearing a stale extra cannot unbind the new owner", () => {
    const map = {l: "+in_mantle"};
    const u = ui("l|", "J", {$: {LoadKeyValuesFile: () => ({bindings: map})}});
    const d = u.clickPlus();
    d.type("P");
    assert.ok(d.confirm.enabled);
    map.p = "+in_use";
    d.click("AMKConfirm");
    assert.equal(warning(d, 4), "Binding conflict:\n+in_use");
    assert.deepEqual(u.commands, []);
    d.click("AMKClear4");
    d.click("AMKClear3");
    map.l = "other";
    d.click("AMKConfirm");
    assert.deepEqual(u.commands, []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "|");
});

test("a failed or incomplete reread never forgets a known foreign owner during removal", () => {
    for (const next of [null, {}, {l: "+in_mantle"}]) {
        let bindings = {l: "+in_use"};
        const u = ui("l|", "J", {$: {LoadKeyValuesFile() {
            if (!bindings) throw Error("unavailable");
            return {bindings};
        }}});
        const d = u.clickPlus();
        assert.equal(warning(d, 3), "Binding conflict:\n+in_use");
        bindings = next;
        d.click("AMKClear3");
        d.click("AMKConfirm");
        assert.deepEqual(u.commands, []);
    }
});

test("native keys outside the command allowlist can conflict but still cannot become extra commands", () => {
    for (const [key, raw] of [["F2", "f2"], ["MouseButton1", "mouse1"], ["MouseButton2", "mouse2"]]) {
        const u = ui("", "J", {$: {LoadKeyValuesFile: () => ({bindings: {[raw]: "+in_use"}})}});
        checkOwner(u, assign(u, 2, key), 2, "+in_use", key);
        const d = assign(u, 3, key);
        assert.ok(d.find("AMKBinding3").BHasClass("AMKUnsupported"));
        d.confirm.handlers.onactivate();
        assert.deepEqual(u.commands, []);
    }
});

test("native Bind Anyway cannot authorize overwriting a separate known console owner", () => {
    for (const other of [true, false]) {
        const u = ui("", "J", {$: {LoadKeyValuesFile: () => ({bindings: other ? {p: "+in_use"} : {}})}});
        const d = u.secondary.handlers.onactivate();
        d.find("SecondaryBindingContainer").AddClass("AlreadyBound");
        d.type("P");
        assert.equal(d.dialog.BHasClass("AMKDuplicate"), other);
        d.native.handlers.onactivate();
        assert.deepEqual(u.nativeSaves, other ? [] : ["Jump / mantle"]);
        assert.deepEqual(u.commands, []);
    }
});

test("console tables never invoke accessors, accept inherited values or assume a missing reader supplied data", () => {
    let invoked = 0;
    const bindings = Object.create({p: "+in_use"});
    Object.defineProperty(bindings, "scancode19", {enumerable: true, get() { invoked++; return "+in_use"; }});
    const u = ui("", "J", {$: {LoadKeyValuesFile(file) {
        if (file.includes("slot0")) throw Error("private");
        return {bindings};
    }}});
    const d = u.clickPlus();
    d.type("P");
    assert.equal(invoked, 0);
    assert.equal(warning(d, 3), "");
    d.click("AMKCancel");
    assert.deepEqual(u.commands, []);
    assert.doesNotMatch(u.messages.join(" "), /private/);
});

test("Jump keycaps are gray at rest, green during capture and red on conflict in both editors", () => {
    const css = read("extra_jump.css");
    for (const part of ["KeyboardKeyGlyphContainer", "MouseGlyphBackground"]) {
        const idle = css.indexOf(".AMKJump .InputField ." + part);
        assert.ok(idle !== -1, part);
        const rule = css.slice(idle, css.indexOf("}", idle));
        if (part === "MouseGlyphBackground") {
            assert.match(rule, /background-color: none;/);
            assert.match(rule, /wash-color: keybindHousingBGColor;/);
        } else assert.match(rule, /background-color: keybindHousingBGColor;/);
        for (const selector of [".AMKExtra .ShowCursor .AMKCap", ".ShowCursor CitadelKeyboardGlyph", "CitadelKeyboardGlyph.Hide"]) {
            const start = css.indexOf(".AMKJump " + selector + " ." + part);
            assert.ok(start > idle, selector + " " + part);
            assert.match(css.slice(start, css.indexOf("}", start)), /background-color: brandGreen;/);
            assert.ok(start < css.indexOf(".AMKConflictKey ." + part));
        }
    }
    // A locked copy can share the hidden recorder's ShowCursor ancestor.
    assert.doesNotMatch(css, /\.AMKOriginal[^{}]*\{[^}]*brandGreen|\.AMKJump \.ShowCursor \.AMKCap/);
});
