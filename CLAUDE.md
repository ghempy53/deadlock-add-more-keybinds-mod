# CLAUDE.md

Add More Keybinds is a Deadlock (Valve, Source 2) Panorama UI mod that ships as one VPK. It gives **Jump / mantle** four key slots in **Settings → Keybinds**. Slots 1–2 are Deadlock's native bindings. Slots 3–4 are console binds written as `bind "<key>" "+in_mantle"`. The open problem since PR #6: after a restart, Panorama cannot see existing console binds, so slots 3–4 look empty. PRs #7–#46 are Windows-tested diagnostics, numbered J7–J46, looking for a read-only source. For state and plan, read [docs/review.md](docs/review.md). For evidence, read [docs/diagnostic-audit.md](docs/diagnostic-audit.md).

## Layout

- `src/extra_jump.js`, `src/extra_jump.css`: the editor (the row, the **+** editor and the Bind Hotkey extension). One script runs in both the Settings and Bind Hotkey layouts.
- `src/jump-row.xml`, `row-editor.xml`, `editor.xml`: templates that `tools/build.py` splices into Valve's stock layouts.
- `src/native_*.js`, `src/binding_context.js`: the current J46 diagnostic, which is the default build.
- `src/discovery_*.js`, `*_check.js`, `*_sources.js`, `jump_tables.js`, `indexed_jump.js`, `windows_check.js`, `vcfg_reader.js`: earlier experiments, kept so archived VPKs rebuild. **Not all dead:** the default build slices sections out of `profile_check.js`, `lookup_check.js`, `discovery_reader.js` and `discovery_editor.js`.
- `src/*.lua`: the J30–J32 Lua handshake. Only `tests/vcfg_reader.lua` uses it; no build includes it.
- `tools/build.py`: the only build entry point. `tools/audit_binding_sources.py` audits an unpacked GameTracking snapshot offline.
- `tests/`: `node:test` suites over a fake Panorama runtime (`tests/panorama.js`).
- `add-more-keybinds-jump-native.vpk`: the current test build, the only VPK at the root. `archive/` holds earlier VPKs and their rebuild flags.
- `docs/`: player docs (`download.md`, `usage.md`) and the research record (`binding-research.md`, `history.md`, `diagnostic-audit.md`, `build.md`).

## Commands

Run from the repository root.

```sh
node --test tests/*.test.js        # ~400 tests, ~5 s; first run fetches a pinned layout into build/reference/
lua5.1 tests/vcfg_reader.lua       # archived Lua replay
python3 tools/build.py             # current test VPK at the root; needs Modlock v0.1.150
python3 tools/build.py --standard  # or another flag from archive/README.md; writes to archive/
```

Prerequisites: Python ≥3.11, Node ≥20 and Modlock v0.1.150, found via `PATH`, `$MODLOCK` or `.tools/modlock`. `build.py` refuses any other Modlock version. Run a focused suite with `node --test tests/native*.test.js tests/binding_context.test.js`.

Without Modlock you can still run the tests and inspect what ships:

```sh
cd tools && python3 -B -c "import build,sys; sys.stdout.buffer.write(build.script_source(native=True))"
```

`build.discovery_hud(native=True)` gives the Hideout script.

## How the build works

- `build.py` is not a bundler. It fetches Valve's layouts at the pinned GameTracking `REV`, checks their SHA-256 (`LAYOUTS`, `pinned_resource`), and inserts templates at exact string markers. `insert_after` and `replace_once` raise unless a marker occurs exactly once. It then compiles with Modlock, decompiles, and checks the package against an independent path allow-list (`verify`).
- The shipped scripts are assembled. `script_source(native=True)` is `extra_jump.js` plus spliced reader and editor modules. Tests import these functions, so they test the assembled script. **Review the assembled output, not only the `src/` diff.**
- Editing a comment or marker line in an archived `*_check.js` or `discovery_*.js` file can break the default build or change it silently. Run the full suite after touching any file in `src/` or `tools/`.

## Invariants

Do not break these without calling it out in the PR.

- In the current build, only `save()` in `extra_jump.js` sends console commands: `bind "<key>" "+in_mantle"` and `unbind "<key>"`, for keys that pass `allowed()`. New diagnostics send no commands. J7–J40 sent `echo` and `key_findbinding` queries; don't revive that.
- Diagnostics never print raw command strings, file or profile contents, and never run getters. They call only fixed-name readers, after a self-check.
- Never let an uncertain, missing or stale read clear or overwrite a key. Confirm stays disabled for extra-slot edits while a detected preview is shown.
- Slots 1–2 belong to Deadlock. Save them only through the game's `CitadelConfirmKeyBind`.
- `REV`, every pinned digest and the cached `build/reference/` files change together, after reviewing the new client. Never relax a hash or marker check to make a build pass.
- Never load scripts from the engine console or startup layouts. PR #8 crashed on launch.
- Keep exactly one VPK at the root. A new test build means:
  - move the old VPK into `archive/` with a row and rebuild flag in `archive/README.md`
  - update `DEST`, `docs/download.md`, `docs/build.md` and the Windows check in `docs/binding-research.md`
- Each new experiment takes the next J-number in log prefixes (`[Jump] J47 …`) and private names (`amk47_…`). Never reuse an older prefix.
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

- Use a non-draft PR into `main`. The title says what the build checks or changes.
- If the root VPK changed, the body opens with:
  - the download link pinned to the commit (`/raw/<sha>/<vpk>`), the size and the SHA-256
  - **Windows check** steps
  - a **Verification** section

  The `windows-check` skill drafts this.
- Docs-only or tooling-only PRs state "No Windows check needed".

## Limits

Claude cannot verify anything in game. The Node tests simulate Panorama. Only the maintainer's Windows run establishes behavior, so write "unverified in game" rather than implying something works. If Modlock is unavailable, say the build was not run and leave the VPKs untouched.
