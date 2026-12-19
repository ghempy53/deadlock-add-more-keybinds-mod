    var jump = "+in_mantle";
    var letters = "abcdefghijklmnopqrstuvwxyz1234567890";
    var physical = letters.split("").concat(["space", "backspace", "mouse3", "mouse4", "mouse5",
        "mwheelup", "mwheeldown"]);
    var arrows = ["uparrow", "leftarrow"];
    var aliases = {spacebar: "space", scancode42: "backspace", scancode44: "space",
        scancode80: "leftarrow", scancode82: "uparrow"};
    letters.split("").forEach(function (key, i) { aliases["scancode" + (4 + i)] = key; });
