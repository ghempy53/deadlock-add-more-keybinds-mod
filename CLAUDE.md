# CLAUDE.md

Add More Keybinds is a Deadlock (Valve, Source 2) Panorama UI mod that ships as one VPK. It gives **Jump / mantle** four key slots in **Settings → Keybinds**. Slots 1–2 are Deadlock's native bindings. Slots 3–4 are console binds written as `bind "<key>" "+in_mantle"`. After a restart, previous Windows tests showed blank extra fields even when the console binds worked. The [J48 Windows test](docs/history.md#windows-test-after-pr-48) completed the J46 diagnostic without finding a reader. The [J49 Windows runs](docs/history.md#windows-test-after-pr-52) reached the map but failed calibration. The [J51 Windows run](docs/history.md#j51-on-windows) confirmed that both extra keys assigned in J50 survived a restart. The Settings row omitted their labels. [J52 passed](docs/history.md#j52-on-windows) with sample data on HTTPS. [J53 on Windows](docs/history.md#j53-on-windows) resolved the account but got no usable local page response. [J54 tests HTTPS](docs/confirmed-slots.md) for confirmed assignments. Start with [the current scope](docs/README.md), [the review follow-up](docs/review.md#follow-up-after-the-review) and [the evidence](docs/diagnostic-audit.md).

## Layout

- `src/extra_jump.js`, `src/extra_jump.css`: the editor (the row, the **+** editor and the Bind Hotkey extension). One script runs in both the Settings and Bind Hotkey layouts.
- `src/jump-row.xml`, `row-editor.xml`, `editor.xml`: templates that `tools/build.py` splices into Valve's stock layouts.
- `src/native_*.js`, `src/binding_context.js`: the native diagnostic used in J46 and J48.
- Archived J50 loads `src/live_map.js` only in the native Keybind Map popup. Keep this read-only observer isolated from the editor, Settings Share and all binding writes.
- J54 and archived J48–J53 use `src/shared/`, `src/binding_owners.js`, `src/owner_guard.js` and `src/guarded_save.js` for the common readers and save checks.
- J54 uses only the [reviewed static page](docs/confirmed-slots.md#storage-and-privacy) over HTTPS. J53 retains its packaged copy. Keep remembered labels separate from session requests. A missing account disables storage. Preserve the original J52 page.
- Archived J52 runs `src/slot_probe.js` when Settings becomes visible. It tests native storage, bundled `src/amk-j52.html` and, only if needed, the same page at the single approved GitHub Pages address. Only synthetic numbers belong in this test. Keep it separate from the session cache and all gameplay commands.
- `src/discovery_*.js`, `*_check.js`, `*_sources.js`, `jump_tables.js`, `indexed_jump.js`, `windows_check.js`, `vcfg_reader.js`: earlier experiments, kept so archived VPKs rebuild. Both archived and current builds include named modules from `src/shared/`.
- `src/*.lua`: the J30–J32 Lua handshake. Only `tests/vcfg_reader.lua` uses it; no build includes it.
- `tools/build.py`: the only build entry point. `tools/audit_binding_sources.py` audits an unpacked GameTracking snapshot offline.
- `tests/`: `node:test` suites over a fake Panorama runtime (`tests/panorama.js`).
  - `tests/test_build.py` checks layout patches, the assembled scripts and the VPK contents without Modlock.
  - `tests/build-digests.json` pins the reviewed SHA-256 of every assembled input and every VPK.
- **No CI/CD.** The maintainer decided this repository will never use it. Don't add or propose workflows, GitHub Actions or release automation. Run the test commands below locally instead.
- `add-more-keybinds-jump-https.vpk` is the only VPK at the root. [Earlier packages and flags](archive/README.md) include J53 (`--local-labels`), J52 (`--slot-probe`), J51 (`--persistence-check`), J50 (`--map-controls`), J49 (`--map-check`) and J48 (`--guarded-check`).
- `docs/`:
  - player docs: `download.md`, `usage.md`
  - development guide: `README.md`, the place to resume
  - research record: `keybind-map.md`, `binding-research.md`, `history.md`, `diagnostic-audit.md`, `archived-builds.md`
  - `build.md`
  - the review with per-finding status: `review.md`

## Commands

Run from the repository root.

```sh
python3 -B tests/test_build.py     # verify pinned layouts, assembled sources and VPK digests
node --test tests/*.test.js        # Panorama simulations
lua5.1 tests/vcfg_reader.lua       # archived Lua replay
python3 tools/build.py             # current test VPK at the root; needs Modlock v0.1.150
python3 tools/build.py --persistence-check  # archived J51 in archive/
python3 tools/build.py --map-controls   # archived J50 in archive/
python3 tools/build.py --map-check      # archived J49 in archive/
python3 tools/build.py --guarded-check  # archived J48 in archive/
```

Prerequisites: Python ≥3.11, Node ≥20 and Modlock v0.1.150, found via `PATH`, `$MODLOCK` or `.tools/modlock`. `build.py` refuses any other Modlock version. Run a focused suite with `node --test tests/slot*.test.js tests/persistence.test.js tests/live*.test.js tests/binding_owners.test.js tests/guarded_save.test.js`.

Without Modlock you can still run the tests and inspect what ships:

```sh
cd tools && python3 -B -c "import build,sys; sys.stdout.buffer.write(build.script_source(protected=True, live=True))"
```

Use `build.discovery_hud(protected=True, live=True)` for the Hideout script. Use `live=51` for the previous editor and HUD. Omitting `live=True` from the Python calls gives the archived J48 scripts.

## How the build works

- `build.py` is not a bundler. It fetches Valve's layouts at the pinned GameTracking `REV`, checks their SHA-256 (`LAYOUTS`, `pinned_resource`), and inserts templates at exact string markers. `insert_after` and `replace_once` raise unless a marker occurs exactly once. It then compiles with Modlock, decompiles, and checks the package against an independent path allow-list (`verify`).
- J54 has seven resources. [Build checks](docs/build.md#rebuild-and-review-a-change) verify three layouts, two compiled scripts, the stylesheet and the calibration file. Verify the deployed HTML separately.
- One source file can hold two variants:
  - `// @guarded` … `// @original` … `// @endguarded` blocks are selected by `protected=True`.
  - Only `live=51` includes the `// @persistence` … `// @endpersistence` sections.
  - `// @shared <name>` includes `src/shared/<name>.js`.
  - Malformed or unclosed markers raise.
- For the editor and Hideout, `current_version()` first produces J48. With `live=True`, `tools/live_version.py` applies J54 prefixes and uses `src/live_targets.js` for fixed ownership checks. Map controls are excluded from these readers. **Review the assembled output** and the packaged scripts.
- Any change to shipped output changes `tests/build-digests.json`, and `tests/test_build.py` fails until the snapshot is updated. Follow [the snapshot steps](docs/build.md#rebuild-and-review-a-change):
  - write a candidate to `build/` with `--snapshot`
  - `diff` it against the checked-in file
  - replace the file only if the diff matches the intended change

  Commit source, VPK and snapshot together. Archived packages must not change. Run the full suite after touching any file in `src/` or `tools/`.

## Invariants

Do not break these without calling it out in the PR.

- Only `save()` in `guarded_save.js` may issue extra-key commands, for keys that pass `allowed()`. Preserve the ownership checks before every command. A stored label cannot prove ownership. Never replay bindings on load or force configuration writes.
- Only archived J51 includes `src/persistence.js`. Its fixed F7 queries inspect Jump after extra commands, after Settings closes following such a change, and on Hideout entry. Never import the response.
- Binding diagnostics never print raw command strings, file or profile contents, and never run getters. They call only fixed-name readers after a self-check. The separate J52 probe confines browser storage access to the test page and reports only fixed statuses and synthetic values.
- Never let an uncertain, missing or stale read clear or overwrite a key. Confirm stays disabled for extra-slot edits while a detected preview is shown.
- Slots 1–2 belong to Deadlock. Save them only through the game's `CitadelConfirmKeyBind`.
- `REV`, every pinned digest and the cached `build/reference/` files change together, after reviewing the new client. Never relax a hash or marker check to make a build pass.
- Keep scripts out of the engine console and startup layouts. [PR #8](docs/history.md#windows-test-after-pr-8) crashed on launch. The hotfix removed several changes together, so the cause remains unisolated.
- Keep exactly one VPK at the root. A new test build means:
  - move the old VPK into `archive/` with a row and rebuild flag in `archive/README.md`
  - update `DEST`, `docs/download.md`, `docs/build.md` and the relevant Windows check for the new hypothesis
- Use the next J-number for each experiment. The current build uses `[Jump] J54` and `amk54_`. GitHub assigns PR numbers separately.
- No player files, raw F7 logs or player identifiers in commits.

## Code style

- JavaScript follows the existing ES5 style: `var`, function expressions, one IIFE per script, 4-space indent, double quotes. Built-ins such as `Map` and `Array.prototype.find` are already in use.
- Panorama is not a browser. There is no DOM, `window` or `setTimeout`. Use `$.Schedule`, `$.Msg`, `$.CreatePanel`, `FindChildTraverse`, `SetPanelEvent`, `BHasClass`/`SetHasClass`, and `Get`/`SetAttributeString` for state shared between layouts.
- Comments explain why, often citing a Windows result. Keep that habit.
- Python uses only the standard library.

## Docs style

- Short declarative sentences. Bold UI names: **Settings → Keybinds → Movement**.
- Link Valve files at the pinned GameTracking revision, with line anchors.
- Link evidence to `docs/history.md#windows-test-after-pr-NN`.
- Say what a result does *not* establish.
- Record every Windows result in `docs/history.md`.

## Pull requests

- Use a non-draft PR into `main`. The title says what the build checks or changes. Before opening the PR, run the three test commands locally and report the results in its **Verification** section.
- If the root VPK changed, the body opens with:
  - the download link pinned to the commit (`/raw/<sha>/<vpk>`), the size and the SHA-256
  - **Windows check** steps
  - a **Verification** section

  The `windows-check` skill drafts this.
- Docs-only or tooling-only PRs state "No Windows check needed".

## Limits

Claude cannot verify anything in game. The Node tests simulate Panorama. Only the maintainer's Windows run establishes behavior, so write "unverified in game" rather than implying something works. If Modlock is unavailable, say the build was not run and leave the VPKs untouched.
