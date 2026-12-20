    var control = "cfg/amk_j44_control.vcfg", absent = "cfg/amk_j44_absent.vcfg";
    var paths = {slot: "cfg/user_keys_0_slot0.vcfg", bare: "user_keys.vcfg", legacy: "cfg/user_keys.vcfg"};
    var letters = "abcdefghijklmnopqrstuvwxyz1234567890";
    var keys = letters.split("").concat(["space", "backspace", "mouse3", "mouse4", "mouse5", "mwheelup", "mwheeldown"]);
    var aliases = Object.create(null);
    letters.split("").forEach(function (key, i) { aliases["scancode" + (4 + i)] = key; });
    aliases.scancode42 = "backspace";
    aliases.spacebar = aliases.scancode44 = "space";
