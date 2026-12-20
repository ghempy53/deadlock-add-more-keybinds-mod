"""Inspect the pinned GameTracking files offline. Never reads a Steam profile."""

import argparse
import hashlib
import html
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

# Digest of sorted relative paths and file hashes, verified against the stock Git
# blobs. A sparse, mixed or line-ending-converted snapshot must not give a false
# negative. This audit describes one specific game revision.
REVISION = "f01138fa6ce761352d3e3cc76661d6b9731602ad"
DIGEST = "646ace7c63c3c355a26ad5be08ba4de94d68ebb5239c1b0e725b48e1f5239dd8"
STARTUP_DIGEST = "f058aaf40720bf1ad10dff44f979ad21de1b5920cf8976651c08dc0d944981d5"
STARTUP_PATH_DIGEST = "a72c9ad0e4b428c16d5dc54eaff5a66e8db783ea3690b38f96dcf8b6ed4f066b"
MAP_DIGEST = "8a5de6ad2c06ae0a2bec50e7d242e2d94c02ab0ea7d0cc4014a91a43d86c41b0"
MAP_GROUPS = {
    "UI": [f"game/*/pak01_dir/panorama/**/*.{suffix}" for suffix in ("xml", "js", "css")],
    "Support": [
        "game/citadel/bin/win64/client_strings.txt",
        "game/citadel/resource/localization/citadel_main/citadel_main_english.txt",
        "DumpSource2/convars.txt",
    ],
}
GROUPS = {
    "Client events": ["DumpSource2/schemas/client/Event*.h"],
    "Protocols": ["Protobufs/**/*.proto"],
    "Panorama scripts": ["game/*/pak01_dir/panorama/scripts/**/*.js"],
    "Layouts": ["game/*/pak01_dir/panorama/layout/**/*.xml"],
    "English": [
        "game/citadel/resource/localization/**/*_english.txt",
        "game/citadel/pak01_dir/resource/localization/**/*_english.txt",
        "game/core/panorama/localization/**/*_english.txt",
    ],
    "Defaults": ["game/*/cfg/*.vcfg", "game/citadel/pak01_dir/cfg/moddefaults.txt"],
    "Other": [
        "DumpSource2/schemas/client/InputBitMask_t.h",
        "game/bin/win64/engine2_strings.txt",
        "game/bin/win64/panorama_strings.txt",
        "game/citadel/bin/win64/client_strings.txt",
        "game/citadel/gameinfo.gi",
        "game/citadel/pak01_dir/resource/game.gameevents",
        "game/core/pak01_dir/resource/core.gameevents",
        "game/core/pak01_dir/panorama/panorama_config.txt",
        "game/core/resource/keybindings_english.txt",
    ],
}


def startup_paths(root):
    # Check the names before opening any files. A live installation can include
    # personal cfg files that do not belong to the public snapshot.
    paths = sorted((p for p in (root / "game").rglob("*")
                    if (p.suffix in {".lua", ".cfg", ".vcfg", ".vpulse", ".js"}
                        or "cfg" in p.relative_to(root).parts[:-1])
                    and p.is_file() and not p.is_symlink()), key=Path.as_posix)
    names = b"\0".join(p.relative_to(root).as_posix().encode() for p in paths)
    if hashlib.sha256(names).hexdigest() != STARTUP_PATH_DIGEST:
        raise SystemExit(f"Expected the 63 public startup file paths from {REVISION}. "
                         f"Found {len(paths)} files. Use a clean GameTracking source tree.")
    return paths


def read_snapshot(root, startup=False, *, keymap=False):
    if startup:
        groups = {"Startup": startup_paths(root)}
        expected, count = STARTUP_DIGEST, 63
    else:
        inventory = MAP_GROUPS if keymap else GROUPS
        groups = {name: sorted(p for pattern in patterns for p in root.glob(pattern))
                  for name, patterns in inventory.items()}
        expected, count = (MAP_DIGEST, 966) if keymap else (DIGEST, 625)
    digest = hashlib.sha256()
    texts = {}
    for path in sorted((p for paths in groups.values() for p in paths), key=Path.as_posix):
        data = path.read_bytes()
        digest.update(path.relative_to(root).as_posix().encode() + b"\0" + hashlib.sha256(data).digest())
        texts[path] = data.decode("latin-1" if path.name == "moddefaults.txt" else "utf-8-sig")
    if digest.hexdigest() != expected:
        raise SystemExit(f"Expected {count} unmodified files from {REVISION} with original line endings. "
                         f"Found {len(texts)} files, digest {digest.hexdigest()}.")
    print(f"Verified {len(texts)} files at {REVISION}")
    return {name: {p.relative_to(root): texts[p] for p in paths} for name, paths in groups.items()}


def matches(files, pattern):
    regex = re.compile(pattern, re.I)
    hits = [(path, n, line.strip()) for path, text in files.items()
            for n, line in enumerate(text.splitlines(), 1) if regex.search(line)]
    print(f"  {len(hits)} matches for {pattern}")
    for path, n, line in hits:
        print(f"  {path}:{n}  {line[:160]}")


def audit_startup(files):
    counts = Counter(p.suffix for p in files)
    print("Configuration and scripts", ", ".join(f"{n} {ext}" for ext, n in sorted(counts.items())))
    print("Profile and binding reads")
    matches(files, r"user_keys|USRLOCAL|user_convars|_slot\d+|citadelkeys|key_?bind|key_?listboundkeys|"
            r"key_findbinding|[.+]in_mantle|ProfileStorageAvailable|\.vcfg\b|GetBindingForButtonCode|"
            r"GetButtonCodeForBind|Key_BindingForKey|Key_LookupBinding|GetCommandForKey|GetBindingForKey|"
            r"GetKeyForBinding|LoadKeyValues|FileToString|io\.open|\bautoexec\b|"
            r"(?:^|;)\s*(?:exec|execifexists|bind|#base|#include)\b")
    print("Stock examples only. These cannot establish a player's active bindings.")
    defaults = {p: text for p, text in files.items() if p.name == "user_keys_default.vcfg"}
    matches(defaults, r'^\s*"(?:i|k|l|space|A_BUTTON)"\s+')


def audit_map(files):
    ui, support = files["UI"], files["Support"]
    print("Panorama", dict(sorted(Counter(p.suffix for p in ui).items())))
    base = Path("game/citadel/pak01_dir/panorama/layout")
    settings = ET.fromstring(ui[base / "popups/popup_settings.xml"])
    hotkeys = settings.find(".//*[@id='citadel_settings_hotkeys']")
    for tag in ("PopupSettingsSettingsSubsection", "CitadelSettingsKeyBinder", "CitadelSettingsPingKeyBinder"):
        print("  Settings hotkeys", tag, len(list(hotkeys.iter(tag))))
    # The XML declares hosts. Native code may attach children or data later.
    for layout, tag in (("citadel_keybind_map_view", "KeybindMapKeyboard"),
                        ("tooltips/citadel_tooltip_keybind_map", "KeybindMapTooltipGroups")):
        host = ET.fromstring(ui[base / (layout + ".xml")]).find(f".//*[@id='{tag}']")
        print("  Static children of", tag, len(host))
    print("Owners, views and selected-command fields")
    layouts = {p: text for p, text in ui.items() if p.suffix == ".xml"}
    matches(layouts, r'CitadelShowKeybindMapPopup|<CitadelKeybindMapView|id="(?:ReplaceRadios|SelectedCommand(?:Scope|Name|Bind[0-9]+))"|'
                     r'id="(?:PopupManager|TooltipManager)"')
    print("Native event and traversal names (not callable signatures)")
    matches(support, r"^CitadelKeybindMap(?:ShowKeyTooltip|HideKeyTooltip|KeyActivated)$|"
                     r"SettingsMenu_ForEachKeybindMapKeyBinder.*EventShow(?:KeybindMap|SettingsShare)Popup")
    print("Key state, tooltip styling and scope")
    styles = {p: text for p, text in ui.items() if p.suffix == ".css"}
    matches(styles, r"\.NoBinds\b|\.HasCaption #KeybindMapTooltipCaption|\.KeybindMapKey\.Bound$|"
                    r"#ChordModifiers\.Shown|\.ChordModifier\.Used|\.KeybindMapTooltipCommand$|\.KeybindMapTooltipScopes$")
    matches(support, r'^citadel_keybind_map_keyboard_layout |^input_button_code_is_scan_code_scd |'
                     r'^citadel_settings_hide_keybind_delete_confirm |"citadel_keybind_map_(?:hint|no_command_bound)"')
    print("Map event or tooltip command references in layouts and scripts")
    matches({p: text for p, text in ui.items() if p.suffix != ".css"},
            r"CitadelKeybindMap(?:ShowKeyTooltip|HideKeyTooltip|KeyActivated)|KeybindMapTooltipCommand")
    print("Engine markers in UI text (static coverage only)")
    matches(ui, r"in_mantle|scancode[0-9]+|user_keys(?:_0_slot0)?\.vcfg")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, help=f"GameTracking-Deadlock source tree at {REVISION}")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--startup", action="store_true", help="inspect only the 63 stock configuration and script files")
    mode.add_argument("--map", action="store_true", help="trace the Keybind Map in 966 pinned UI and support files")
    args = parser.parse_args()
    files = read_snapshot(args.snapshot, args.startup, keymap=args.map)
    if args.map:
        audit_map(files)
        return
    if args.startup:
        audit_startup(files["Startup"])
        return
    for group in ("Client events", "Protocols", "Panorama scripts"):
        print(group, len(files[group]))
        matches(files[group], r"user_keys|key_?bind|\bbindings?\b|key_?code|scan_?code|button_?code")
    print("Profile and input event declarations")
    for path, text in files["Client events"].items():
        if path.stem.startswith(("EventProfile", "EventClientPollInput", "EventClientProcessInput",
                                 "EventClientProcessGameInput")):
            print(path.name, " ".join(text.split("{", 1)[1].split("}", 1)[0].split()))
    print("Engine and UI references")
    matches(files["Other"], r"::OnProfileStorageAvailable|^\s*IN_(JUMP|MANTLE) =|hint_binding|"
            r"UserSettingsPathID|panorama/config|USRLOCAL path using Steam|^user_keys$|"
            r"^cfg/citadel_?keys.*lst$|^file://.*keybinds\.cfg|^\s*\"iv_forward\"")
    events = files["Other"][Path("game/citadel/pak01_dir/resource/game.gameevents")]
    print(re.search(r'"keybind_changed"\s*\{[^}]*\}', events).group())
    print("Defaults", len(files["Defaults"]))
    matches(files["Defaults"], r"#base|#include|USRLOCAL|user_keys|\+in_mantle")
    print("Layouts", len(files["Layouts"]))
    matches(files["Layouts"], r"user_keys|USRLOCAL|\.vcfg|LoadKeyValues|GetBindingForKey|GetKeyForBinding")
    print("English resources", len(files["English"]))
    labels = [html.unescape(text) for group in ("Layouts", "English") for text in files[group].values()]
    for token in ("citadel_key", "citadel_binding"):
        args = [arg for text in labels for arg in re.findall(r"{g:" + token + r":([^}]+)}", text)]
        print(token, len(args), "references,", sum("+" in arg for arg in args), "with +")
        if token == "citadel_key":
            print("Literal arguments", sorted(set(args)))


if __name__ == "__main__":
    main()
