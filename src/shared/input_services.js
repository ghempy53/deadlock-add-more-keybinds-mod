    lexical.LoadKeyValues3File = function () { return LoadKeyValues3File; };

    function jumpServices() {
        var owners = services();
        var g = typeof globalThis === "undefined" ? null : globalThis;
        var scopes = {
            Input: function () { return Input; },
            InputSystem: function () { return InputSystem; },
            InputAPI: function () { return InputAPI; },
            KeyBindings: function () { return KeyBindings; },
            CitadelKeyBindingManager: function () { return CitadelKeyBindingManager; },
            GameStateAPI: function () { return GameStateAPI; },
            GameUIFuncs: function () { return GameUIFuncs; },
            OptionsMenuAPI: function () { return OptionsMenuAPI; },
            EngineClient: function () { return EngineClient; }
        };
        function add(id, obj) {
            if (!obj || (typeof obj !== "object" && typeof obj !== "function")) return;
            if (!owners.some(function (owner) { return owner.obj === obj; }))
                owners.push({id: id, obj: obj});
        }
        Object.keys(scopes).forEach(function (id) { add(id, lookup(g, id, scopes[id])); });
        owners.slice().forEach(function (o) {
            if (o.steam || o.id === "global") return;
            ["InputService", "KeyBindings", "InputSystem"].forEach(function (id) {
                add(o.id + "." + id, lookup(o.obj, id));
            });
        });
        return owners;
    }
