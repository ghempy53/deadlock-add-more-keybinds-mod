const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ui } = require("./panorama.js");

test("loading Settings, hovering and opening Jump require no console or input hooks", () => {
    const calls = [];
    const hooks = {};
    for (const method of ["DispatchEvent", "RegisterForUnhandledEvent", "RegisterEventHandler", "RegisterKeyBind"]) {
        hooks[method] = (...args) => calls.push([method, args[0]]);
    }
    let now = 0;
    const u = ui("", "J", { $: hooks, Date: { now: () => now } });
    for (let i = 0; i < 3; ++i) {
        now += 6000;
        u.tick(6);
        u.row.handlers.onmouseover();
    }
    const draft = u.clickPlus();
    draft.type("L");
    draft.click("AMKCancel");
    u.tick(1);
    assert.deepEqual(calls, []);
    assert.equal(u.root.GetAttributeString("amk_jump_keys"), "");
});

test("a confirmed extra key survives reopening both editors in the session", () => {
    const u = ui();
    const draft = u.clickPlus();
    draft.type("I");
    draft.click("AMKConfirm");
    u.tick(10);
    u.row.handlers.onmouseover();
    const next = u.clickPlus();
    assert.equal(next.face(3), "I");
    assert.ok(next.find("AMKBinding4").BHasClass("Active"));
    next.click("AMKCancel");
    const native = u.primary.handlers.onactivate();
    assert.equal(native.face(3), "I");
    native.click("CancelBinding");
    assert.deepEqual(u.commands, ['bind "i" "+in_mantle"']);
});
