"""Assemble the guarded editor experiments without changing archived inputs."""
from pathlib import Path
from textwrap import indent

SOURCE = Path(__file__).resolve().parents[1] / "src"


def live_version(script, version):
    # Keep the two guarded ownership samples and save-time rechecks. Retire
    # method inventories, broad diagnostic traces and the HUD startup probe.
    # Map evidence has no route to either the preview or the owner guard.
    def change(before, after):
        nonlocal script
        if script.count(before) != 1:
            raise ValueError(f"J{version} expected one occurrence of {before!r}")
        script = script.replace(before, after)

    old = (SOURCE / "native_surfaces.js").read_text()
    new = (SOURCE / "live_targets.js").read_text()
    change(indent(old, "    "), indent(new, "    "))
    # Map panels stay out of the owner checks. J51 omits the map entirely.
    status = ('if (row) log("mapAtSample=" + (!manager ? "manager-missing" :\n'
              '            child(manager, "KeybindMapView") ? "present" :\n'
              '            child(manager, "PreviewKeybindMap") ? "share-only" : "missing"));')
    change('var map = add("map", child(manager, "KeybindMapView"));\n'
           '        add("mapKeys", child(map, "KeybindMapKeyboard"));',
           status if version in (49, 50) else "")
    if version == 51:
        trace = (SOURCE / "persistence.js").read_text(encoding="utf-8")
        change('    "use strict";', '    "use strict";\n' + indent(trace, "    "))
    if "[Jump] J48 hud " in script:
        change('function log(line) { $.Msg("[Jump] J48 hud " + line); }',
               'function log(line) { if (line === "loaded") $.Msg("[Jump] J49 hud loaded"); }')
        change('        if (!last) start("initial", [], active, function (result) { log("initial=" + result); });\n', '')
    else:
        change('function log(s) { $.Msg("[Jump] J48 popup " + s); }',
               'function log(s) { if (/^failure=/.test(s)) $.Msg("[Jump] J49 popup " + s); }')
        map_log = ('var lastMapStatus;\n'
                   '    function uiLog(line) {\n'
                   '        if (/^mapAtSample=/.test(line) && lastMapStatus !== line) lastMapStatus = line;\n'
                   '        else if')
        log = map_log if version in (49, 50) else 'function uiLog(line) {\n        if'
        change('function uiLog(line) { $.Msg("[Jump] J48 ui " + line); }',
               log + ' (!/^(watch=ready|save=|failure=|owners=partial)/.test(line)) return;\n'
               '        $.Msg("[Jump] J49 ui " + line);\n'
               '    }')
    # Keep panel attributes scoped to the selected experiment.
    return (script.replace("J48 ", f"J{version} ").replace("J49 ", f"J{version} ")
            .replace("amk48_", f"amk{version}_"))
