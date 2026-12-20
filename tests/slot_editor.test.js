// J52 probes storage separately. The Jump editor must keep using only its
// own current-session cache, even when the probe finds a previous record.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui} = require("./panorama.js");

const editor = execFileSync("python3", ["-B", "-c",
    "import build,sys;sys.stdout.buffer.write(build.script_source(live=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});

function session(getItem, Input) {
    let reads = 0, writes = 0;
    const persistentStorage = getItem && {
        getItem() { reads++; return getItem(); },
        setItem() { writes++; }
    };
    const u = ui("", "J", {$: {persistentStorage}, Input}, editor);
    u.settings.paneltype = u.settings.id;
    u.settings.id = "";
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(4);
    if (getItem) assert.ok(reads > 0, "exercise the storage probe");
    u.writes = () => writes;
    return u;
}
const cache = u => u.root.GetAttributeString("amk_jump_keys", "");
const faces = d => [d.face(3), d.face(4)];
const rowLabels = u => [3, 4].map(slot => {
    const group = u.row.FindChildTraverse("AMKSlot" + slot);
    return group.BHasClass("AMKBound") ? group.FindChildTraverse("KeyboardLetter").text : "";
});

function addPair(u) {
    const add = u.clickPlus();
    add.type("v");
    add.select(4);
    add.type("b");
    assert.deepEqual(u.commands, []);
    add.click("AMKConfirm");
    assert.equal(cache(u), "v|b");
    assert.deepEqual(u.commands, ['bind "v" "+in_mantle"', 'bind "b" "+in_mantle"']);
}

test("J52 storage failure leaves both editors working and preserves slot order across Settings visits", () => {
    const u = session(() => { throw Error("storage unavailable"); });
    addPair(u);
    u.settings.RemoveClass("SettingsPopupVisible");
    u.tick(1);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(4);

    assert.deepEqual(rowLabels(u), ["V", "B"]);
    const cancel = u.primary.handlers.onactivate();
    assert.deepEqual(faces(cancel), ["V", "B"]);
    cancel.press(4, "N");
    cancel.click("CancelBinding");
    const replace = u.secondary.handlers.onactivate();
    assert.deepEqual(faces(replace), ["V", "B"]);
    replace.press(4, "N");
    replace.click("AMKConfirm");
    assert.equal(cache(u), "v|n");
    assert.deepEqual(rowLabels(u), ["V", "N"]);
    assert.equal(u.writes(), 0);
    assert.deepEqual(u.commands.slice(2), ['bind "n" "+in_mantle"', 'unbind "b"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("J52 clear compacts the remaining key and Reset is staged until Confirm", () => {
    const u = session();
    addPair(u);
    const clear = u.primary.handlers.onactivate();
    clear.blur();
    clear.click("AMKClear3");
    clear.click("AMKConfirm");
    assert.equal(cache(u), "b|");
    const reset = u.clickPlus();
    reset.click("AMKReset");
    reset.click("AMKCancel");
    assert.equal(cache(u), "b|");
    assert.deepEqual(u.commands.slice(2), ['unbind "v"']);
    const again = u.clickPlus();
    assert.deepEqual(faces(again), ["B", undefined]);
    again.click("AMKReset");
    again.click("AMKConfirm");
    assert.equal(cache(u), "|");
    assert.deepEqual(rowLabels(u), ["", ""]);
    assert.deepEqual(u.commands.slice(2), ['unbind "v"', 'unbind "b"']);
    assert.deepEqual(u.nativeSaves, []);
});

test("J52 a saved probe record cannot fill slots or override a new console owner", () => {
    const owners = {UPARROW: "+turnup", LEFTARROW: "+turnleft"};
    const u = session(() => "3=93214,4=23456", {GetCommandForKey: key => owners[key]});
    assert.deepEqual(rowLabels(u), ["", ""]);
    const original = u.secondary.handlers.onactivate();
    assert.deepEqual(faces(original), [undefined, undefined]);
    original.click("CancelBinding");
    const add = u.clickPlus();
    assert.deepEqual(faces(add), [undefined, undefined]);
    add.type("b");
    assert.ok(add.confirm.enabled);
    owners.b = "private_action";
    add.click("AMKConfirm");
    assert.equal(add.confirm.enabled, false);
    assert.equal(cache(u), "");
    assert.equal(u.writes(), 0);
    assert.deepEqual([...u.commands, ...u.nativeSaves], []);
});
