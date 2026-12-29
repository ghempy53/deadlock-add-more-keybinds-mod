// Check which field owns the cursor and conflict color. Compiled styles
// cover the fade. Only Panorama renders the final transition.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {ui, Panel, glyph} = require("./panorama");

const current = execFileSync("python3", ["-B", "-c",
    "import build,sys;sys.stdout.buffer.write(build.script_source(live=True))"
], {cwd: __dirname + "/../tools", encoding: "utf8"});

function launch(keys) {
    const u = ui(keys, "J", {}, current);
    u.settings.AddClass("SettingsPopupVisible");
    u.tick(3);
    return u;
}

for (const slot of [3, 4]) {
    test("slot " + slot + " keeps mouse and red keyboard feedback distinct from a waiting letter", () => {
        const u = launch("mouse3|mwheelup");
        u.row.FindChildTraverse("AMKKey" + slot).handlers.onactivate();
        u.tick(0.2);
        const d = u.rowEditor;
        const cap = d.find("AMKDisplay" + slot);
        const field = d.find("AMKField" + slot);
        assert.ok(field.BHasClass("ShowCursor"));
        assert.ok(cap.BHasClass("AMKMouseKey") && !cap.BHasClass("AMKConflictKey"));
        assert.ok(cap.FindChild("AMKMouse").visible);

        d.type("J");
        assert.equal(d.face(slot), "J");
        assert.ok(field.BHasClass("ShowCursor"));
        assert.ok(!cap.BHasClass("AMKMouseKey") && cap.BHasClass("AMKConflictKey"));
        assert.ok(!cap.FindChild("AMKMouse").visible && !d.confirm.enabled);

        d.type("Y");
        assert.equal(d.face(slot), "Y");
        assert.ok(!field.BHasClass("ShowCursor") && d.confirm.enabled);
        d.select(slot);
        assert.ok(field.BHasClass("ShowCursor"));
        assert.ok(!cap.BHasClass("AMKMouseKey") && !cap.BHasClass("AMKConflictKey"));
        d.click("AMKCancel");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    });

    test("slot " + slot + " clears both feedback states after a conflicting mouse capture", () => {
        const u = launch("y|h");
        const [name, key] = slot === 3 ? ["Dash", "MouseButton4"] : ["Camera Out", "MouseWheelDown"];
        const row = new Panel("OtherBinder", u.body);
        row.AddClass("BindingRow");
        row.AddClass("hasPrimaryBinding");
        new Panel("title", row).text = name;
        glyph(row, "keyboardMainGlyph", key);

        const d = u.primary.handlers.onactivate();
        d.select(slot);
        u.tick(0.2);
        d.type(key);
        u.tick(0.2);
        const cap = d.find("AMKDisplay" + slot);
        assert.ok(cap.FindChildTraverse("MouseButtonImage").BHasClass(key));
        assert.ok(cap.BHasClass("AMKMouseKey") && cap.BHasClass("AMKConflictKey"));
        assert.ok(d.find("AMKField" + slot).BHasClass("ShowCursor") && !d.confirm.enabled);
        d.click("AMKClear" + slot);
        assert.ok(!cap.BHasClass("AMKMouseKey") && !cap.BHasClass("AMKConflictKey"));
        assert.ok(!cap.FindChild("AMKMouse").visible && d.confirm.enabled);
        d.click("CancelBinding");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    });
}

for (const via of ["primary", "secondary", "row"]) {
    test(via + " moves the highlight and cursor together between filled and empty extras", () => {
        const u = launch("h|");
        const d = via === "row" ? u.clickPlus() : u[via].handlers.onactivate();
        for (const selected of [3, 4, 3]) {
            d.select(selected);
            u.tick(0.2);
            for (const slot of [3, 4]) {
                assert.equal(d.find("AMKField" + slot).BHasClass("ShowCursor"), selected === slot);
                assert.equal(d.find("AMKBinding" + slot).BHasClass("Active"), selected === slot);
            }
            assert.equal(d.face(3), "H");
            assert.equal(d.face(4), undefined);
        }
        d.click(via === "row" ? "AMKCancel" : "CancelBinding");
        assert.deepEqual([...u.nativeSaves, ...u.commands], []);
    });
}
