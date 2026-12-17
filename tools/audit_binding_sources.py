"""Inspect the pinned GameTracking files offline. Never reads a Steam profile."""

import argparse
import hashlib
import html
import re
from pathlib import Path

# Digest of sorted relative paths and file hashes, verified against the stock Git
# blobs. A sparse, mixed or line-ending-converted snapshot must not give a false
# negative. This audit describes one specific game revision.
REVISION = "f01138fa6ce761352d3e3cc76661d6b9731602ad"
DIGEST = "646ace7c63c3c355a26ad5be08ba4de94d68ebb5239c1b0e725b48e1f5239dd8"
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


def read_snapshot(root):
    groups = {name: sorted(p for pattern in patterns for p in root.glob(pattern))
              for name, patterns in GROUPS.items()}
    digest = hashlib.sha256()
    texts = {}
    for path in sorted((p for paths in groups.values() for p in paths), key=Path.as_posix):
        data = path.read_bytes()
        digest.update(path.relative_to(root).as_posix().encode() + b"\0" + hashlib.sha256(data).digest())
        texts[path] = data.decode("latin-1" if path.name == "moddefaults.txt" else "utf-8-sig")
    if digest.hexdigest() != DIGEST:
        raise SystemExit(f"Expected 625 unmodified files from {REVISION} with original line endings. "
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, help=f"GameTracking-Deadlock source tree at {REVISION}")
    files = read_snapshot(parser.parse_args().snapshot)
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
