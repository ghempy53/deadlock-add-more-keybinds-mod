# Building the Jump prototype

The current J48 build writes **`add-more-keybinds-jump-guarded.vpk`** to the repository root. Run the following commands there. The [archived variants](../archive/README.md) have separate rebuild flags and all write to `archive/`. Use `--native-check` for J46 or `--standard` for the earlier editor without Hideout diagnostics.

## Test a checkout

Use Python 3.11 or newer, Node.js 20 or newer and Lua 5.1. These checks need no game installation, player profile or Modlock.

```sh
python3 -B tests/test_build.py
node --test tests/*.test.js
lua5.1 tests/vcfg_reader.lua
```

On the first run the builder downloads the pinned [settings layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L390-L410) and [binding dialog](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml) plus the [Hideout layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud_hideout.xml). Each file in `build/reference/` must match its SHA-256 digest. Once those three files are cached, the checks above work offline.

[GitHub Actions](../.github/workflows/checks.yml) runs the same checks for pull requests and pushes to `main` using Ubuntu 24.04, Python 3, Node 24 and Lua 5.1. It caches only the three layouts. Node simulates Panorama and Lua replays the archived reader. These tests cannot establish whether the Windows client exposes a particular binding.

## Rebuild and review a change

Install [Modlock v0.1.150](https://github.com/paralin/modlock/releases/tag/v0.1.150) on your PATH, set `MODLOCK` to its absolute path or place it at `.tools/modlock`. Run `python3 tools/build.py` to compile J48 and verify the decompiled resources.

[The Python tests](../tests/test_build.py) check the patched popup fields, script includes and Hideout layout, then verify the current VPK's seven resource paths, CRCs, control file and embedded scripts. They also compare both J46 scripts with the archived native package. [The snapshot](../tests/build-digests.json) records SHA-256 digests of the assembled inputs and every current and archived VPK.

After an intentional change, rebuild first. Generate a candidate snapshot and review it before replacing the checked-in one.

```sh
python3 -B tests/test_build.py --snapshot > build/build-digests.json
diff -u tests/build-digests.json build/build-digests.json
```

Investigate unexpected changes, especially to archived packages. When the differences match the intended change, copy the candidate to `tests/build-digests.json` and rerun all three checkout checks. Commit the matching source, VPK and snapshot together. Keep raw logs and player data out of commits.

## Current guarded binding test

[The builder](../tools/build.py) composes the two scripts from named [shared modules](../src/shared/) for profile parsing, input services, engine lookups and previews. `// @shared` includes expand at build time. Sections marked `// @guarded` select current code, with optional `// @original` alternatives for archived builds. Both branches end at `// @endguarded`.

The [reader](../src/native_reader.js) checks selected [native controls](../src/native_surfaces.js) in the [Hideout](../src/native_hud.js), [Settings and Bind Hotkey](../src/native_editor.js). [Context checks](../src/binding_context.js) compare existing prompts and panel ancestry. J48 adds [binding ownership checks](../src/binding_owners.js) and [guards for saving edits](../src/guarded_save.js). Another mod that replaces the same Hideout or popup layouts can prevent these checks from running.

Run `node --test tests/binding_owners.test.js tests/guarded_save.test.js` for the J48 safeguards. Run `node --test tests/native*.test.js tests/binding_context.test.js` to compare with J46. The [diagnostic audit](diagnostic-audit.md) and [binding research](binding-research.md) explain why automatic detection still needs a Windows test.

## How it works

- The [stock row](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/settings_keybinder.xml) hides its add control when both original keys are assigned. The extra plus shares the second key's container, after any assigned extra keys. It appears on hover while an extra slot is free.
- Settings creates the keyboard and mouse panels in `src/jump-row.xml` before moving each group into the Jump binder. Settings imports the glyph stylesheet. The binder has its own style includes.
- At startup the script finds the native keybind rows in Settings, including Quick Ping. Each binder refreshes its own keycaps on entry so replacement glyphs pick up the same styling. Only the pointed key reveals the stock inset and gray lettering or mouse artwork. The OR separators sit outside the click targets. The game retains its `customBinding` markers, tooltips and native click handlers. Jump uses the same hover logic for all four slots.
- Clicking **+** or an assigned extra key opens `src/row-editor.xml` directly inside Settings. The editor sits outside the scrolling settings body so it cannot stretch the row. It uses the same field template as the native dialog. The script checks keyboard focus before showing a cursor and reads letters, digits, Space and Backspace from a text entry. The original dialog handles mouse input.
- `src/editor.xml` adds two fields to Bind Hotkey. The script reuses whichever native field is already listening or requests the [game's capture event](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/citadel_popup_keybind.xml#L20-L76). It watches both native keys for a changed value. A lost cursor alone cannot copy a stale key. The display uses the game's [keycap structure](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_keyboard_glyph.xml) and stylesheet with explicit text or mouse icons.
- A mouse press on an extra field offers focus to the text entry. If the native listener releases before activation, the mod leaves both original drafts in place. Clicking a stock field gives control back to the game. A pending native edit always prevents borrowing the pair.
- Activation without a press, a listener that stays active, or reselecting the active extra field can request the full native recorder. This handles mouse buttons and wheel input. Before clearing either disposable draft the script disables native Confirm, Reset and the original trash buttons. It keeps both original fields clickable. A transparent hit target lets the player switch back while leaving the stock activation handler available for capture retries.
- Both editors check the four displayed values together. The native dialog checks its live pair against slots 3 and 4 on changes and again on Confirm. It uses the existing disabled Confirm button for duplicates and preserves native validation. With a borrowed listener the check uses the four visible drafts and ignores the temporary recorder.
- The [stock binding style](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/styles/popups/citadel_popup_keybind.css) fades a key to 5% opacity behind the centered cursor. Jump uses green for the active key and gray for idle keys in both editors. A conflict changes the key to red and preserves the same fade. The cursor and warning remain independently visible. Unsupported input has its own warning and leaves the previous draft intact.
- Native Backspace stays bindable. In the **+** editor a focused, hidden text entry starts with one placeholder character even for empty slots. Removing the placeholder registers Backspace. The entry reports text changes, so other ways of deleting the placeholder could look identical. The extra-key command uses `backspace`. The experimental reader also recognizes scancode 42.
- Only extra keys use `CitadelConCommand`. A mixed edit requires the untouched native controls, a valid pair and the game's enabled Confirm. J48 requests native confirmation first and waits for the Settings row to show the requested pair before changing extra keys. A dismissed popup alone cannot authorize the extra commands. The script attempts additions before removals and rechecks ownership before each command. When the recorder has been borrowed or the editor was opened through **+**, the first two fields allow previews. Confirm stays disabled if either preview differs from the saved original. Confirming extra keys discards any temporary native recording through Cancel.

## Conflict checks

Both editors compare the four displayed Jump keys with each other and with the loaded Settings rows. They read assigned primary and secondary glyphs, include Quick Ping controls and recognize any other row using the same extra-slot template. The check runs again on Confirm. Stock conflict details stay on the original fields. The extra fields can copy an action name from the matching native duplicate glyph or a Settings row. A delayed warning on the other recorder cannot reject the new key.

The Shop, spectator and replay sections have separate input contexts. A match confined to those sections does not block Jump by itself. A native rejection still takes precedence. This policy uses the game's [Shop](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L3667) and [spectator descriptions](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L4255) and the [Windows Shop check](history.md#windows-test-after-pr-19). Exact sharing rules outside that test still need in-game verification. The original pair keeps existing shared defaults such as Space for Jump and Zipline.

Where Panorama exposes a saved binding table, the editor checks candidate key names and supported scancodes against both known user files. A nonempty command other than a standalone `+in_mantle` blocks replacement. The [owner check](../src/owner_guard.js) keeps known conflicts for the edit and checks for new ones on Confirm. The editor skips removing an extra key that has a different known owner. Command arguments are never copied to a label or log.

A saved file may be stale. An absent reader or missing entry leaves ownership unknown and the normal edit path remains available. J48 checks live binding values after commands when available. Without a live reader the session can track issued requests, but their success and persistence remain unverified.

`tests/conflict_details.test.js` reads the pinned Settings XML and simulates both key positions on each of the 110 other actions against each Jump slot. It also simulates 43 supported extra keys with saved command owners. The tests supply the panel state and file reader. They cannot verify live console ownership, inactive hero settings or the rendering of native glyphs.

## Archived native binding test

Run `python3 tools/build.py --native-check` to rebuild `archive/add-more-keybinds-jump-native.vpk`. The [J46 log guide](binding-research.md#what-j46-measures) describes the targeted native controls that replaced the broad J45 HUD scan.

## Standard package checks

The archived `--standard` build loads its script only in the two settings layouts. Two noninteractive Mantle prompts sit outside the row. One is collapsed. The second requests multiple keys and can lay out at zero opacity. The first eligible hover logs one `[Jump] Keys` line comparing their keyboard labels. A tilde marks hidden labels, a question mark indicates unsupported input and a dash means empty. This check sends no commands and adds no console or input listeners.

Both named glyphs must match the native pair before any extra keys count. Conflicting extra lists are never combined. In the [PR #13 Windows test](history.md#windows-test-after-pr-13), both prompts supplied only the native pair, leaving the editor dependent on keys confirmed in this session. The [Keybind Map](history.md#windows-test-after-pr-12) also missed the console bindings. Tests that supply additional glyphs simulate how the editor would handle them.

Only confirming a changed extra binding sends a bind or unbind command. The script compares the observed keys again before saving and stops if they changed. It cannot check changes that the game never exposes to Settings.

[Modlock](https://paralin.github.io/modlock/reference/cli#game-files) compiles four resources into a single VPK. The build checks an independent list of allowed paths, the script includes, the structure of both decompiled layouts, the JavaScript and the expected CSS selectors. The [launch regression](history.md#windows-test-after-pr-8) shows why package checks also need a Windows launch test.

## Saved key profile check

Run `python3 tools/build.py --profile-check` for **add-more-keybinds-jump-profile.vpk** and `node --test tests/profile_check.test.js` for the [J44 simulations](binding-research.md#what-j44-measures). See the [Windows result](history.md#windows-test-after-pr-44).

The four standard resources stay unchanged. The builder verifies the script at `panorama/scripts/amk_profile.vjs_c`, the single include added to the stock Hideout layout and the exact contents of the private marker at `cfg/amk_j44_control.vcfg`. The package contains no player files. Another mod overriding `panorama/layout/hud_hideout.vxml_c` could prevent the check from running.

## Engine binding lookup check

Run `python3 tools/build.py --lookup-check` for **add-more-keybinds-jump-lookup.vpk** and `node --test tests/lookup_check.test.js` for the [J43 simulations](binding-research.md#what-j43-measures). See the [Windows result](history.md#windows-test-after-pr-43).

The six entries include the four standard resources, `panorama/scripts/amk_lookup.vjs_c` and `panorama/layout/hud_hideout.vxml_c`. The builder compares the compiled script with its source and checks the Hideout against its pinned layout after removing the single script include. A mod that also replaces the Hideout layout can prevent the test from running. J43 needs no language override.

## Localization check

Run `python3 tools/build.py --token-check` to create **add-more-keybinds-jump-tokens.vpk**. Run `node --test tests/token_check.test.js` for the [J42 simulations](binding-research.md#what-j42-measures). See the [Windows result](history.md#windows-test-after-pr-42).

The builder verifies the hashes of the stock Hideout layout and English keybindings resource. It adds one script include and inserts private `AMK42_` translations while preserving every original entry. It checks all seven package paths, reads back the language file and compares the decompiled script and layout with their sources. Other mods replacing `panorama/layout/hud_hideout.vxml_c` or `resource/keybindings_english.txt` can prevent this test from loading. The standard package contains neither override.

## Hideout HUD check

Run `python3 tools/build.py --hud-check` to create **add-more-keybinds-jump-hud.vpk**. Run `node --test tests/hud_check.test.js` for the [J41 simulations](binding-research.md#what-j41-measures). See the [Windows result](history.md#windows-test-after-pr-41).

This variant adds [one script](../src/hud_check.js) and an override of the [stock Hideout layout](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/hud_hideout.xml). The builder verifies six paths, decompiles the script and checks that removing its include restores the pinned layout. Both Settings layouts, the editor script and CSS come from the standard build. A second mod that replaces `panorama/layout/hud_hideout.vxml_c` can prevent this test from loading.

## Engine output check

Run `python3 tools/build.py --engine-check` for **add-more-keybinds-jump-engine.vpk**. Run `node --test tests/engine_check.test.js` for the isolated simulations. The [Windows check](history.md#windows-test-after-pr-40) found no fresh output in the new `ConsoleText` control.

The package adds one [script](../src/engine_check.js) and its include to the standard Settings layout. The builder verifies all five paths and checks that removing the include restores the original layout structure. The script creates the temporary control only after Settings becomes visible. It never loads a console layout, creates an input, reads the player's F7 window or changes bindings.

## Native control check

Run `python3 tools/build.py --control-check` to build **add-more-keybinds-jump-controls.vpk** for the [J39 comparison](binding-research.md#what-j39-measures). This variant adds a [script](../src/control_check.js) and one transparent panel beside the existing Mantle prompts. The panel ignores input and takes up no layout space. It loads directly with Settings so the script can look up each control by ID. It uses the standard Jump behavior, with no dashboard, console or configuration override.

The builder checks all five resource paths, compares the decompiled diagnostic with its source, restricts the sample layout to display controls and verifies the rest of the Settings layout against the standard build. The [simulations](../tests/control_check.test.js) exercise the Hideout and dashboard windows, missing controls, isolation and cleanup. They also distinguish hidden letters, unbound icons, partial lookups, conflicting labels, stale fields and changes between samples. A simulation cannot establish which controls the Windows client populates.

## Dashboard and Settings file check

Run `python3 tools/build.py --file-check` to build **add-more-keybinds-jump-files.vpk** separately. See the [Windows results](history.md#windows-test-after-pr-35) for this variant. The standard Jump script, stylesheet and binding popup are unchanged. This variant omits the older J33 lookup experiment.

The builder verifies the pinned dashboard XML, adds one diagnostic include to the dashboard and one to Settings, and packs a 34-byte control at `cfg/amk_j35_probe.vcfg`. The control contains no bindings. The builder verifies all seven paths, reads the control back, compares the decompiled script with its source and checks the dashboard's original structure. Only the diagnostic script runs on the dashboard. The [simulation](../tests/file_check.test.js) covers timed samples, missing readers, controls, mixed results and log privacy.

## Automatic lookup experiment

`python3 tools/build.py --binding-check` builds **add-more-keybinds-jump-check.vpk** separately. The J33 package includes the same four resource paths as the standard build. Only the JavaScript and one dormant binding-format snippet in Settings differ. No Lua or console layout overrides are included. The script checks Jump each time Settings opens, even if slots 3 and 4 already have labels. Loading the hidden layout at startup sends no query. Hovering Jump is a fallback. One native key is enough to start the lookup. The script leaves an empty native second slot alone.

The check asks for `key_findbinding +in_mantle` between unique echo markers. It tries the Panorama `JSConsoleOutput` event and existing console panels reachable from Settings, in addition to the two unhandled events tried in PR #7. It never loads a script in the console, opens F7 or reads console history.

Each read has a 400 ms response window. Only two matching, complete replies can seed the existing extra fields. Opening an editor mid-query prevents changes to the draft. Removing a discovered binding requires a fresh check on Confirm. The Jump query retains only exact Mantle assignments. The saved table check above runs separately.

The [Windows test after PR #16](history.md#windows-test-after-pr-16) printed two Jump assignments in F7. All four queue notifications arrived without arguments. The experimental build now checks several independent sources during the same short window.

- Look for existing output panels in the current and parent layouts. Check fresh event arguments, the queue callback receiver's own message fields and the return value of the exact query separately. A returned string must contain only complete player 0 Jump assignments. Each event recipient must see a complete frame on one channel.
- Render the game's [Jump tutorial](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L5278) and Mantle hints in temporary invisible labels outside the row. Compare the current action with the first-key and default-action controls. Try three speculative raw-command formats with matching unassigned controls. Single-key text results, hidden or partial glyphs, unresolved tokens and translated sentences cannot fill either slot. The labels are removed after each sample or cancellation.
- If Settings exposes a KeyValues reader, check only the two player key file names and their binding tables. The player-supplied file used `config.bindings`. PR #7 found no such reader on Windows.
- Print the current `citadel_use_ui_keybindings` value to F7 by querying its name once. The experiment never changes this setting.

All complete sources must agree, and the same source must return the same supported keys twice. A native conflict, changed pair or open editor prevents automatic population. File and hint data can be stale. Removing an automatically detected key requires two matching live command replies from a common source on Confirm. Without live verification the edit stays open and no commands change bindings.

### Windows comparison in J33

This comparison is complete. See the [Windows results](history.md#windows-test-after-pr-33) and the [offline investigation of automatic discovery](binding-research.md) before planning another build. The steps below document the original test.

Use the check VPK alone with the existing Space/J pair and the two confirmed console assignments. Keep F7 closed until the end. **Cancel every dialog.** Never press Confirm, Reset or a trash button during this comparison.

1. Open **Settings → Keybinds → Movement**, wait two seconds before editing, and note which keys are visible on Jump / mantle. Click Space, wait one second and Cancel.
2. On **Move right (strafe)** click the **+** beside D. Press J, wait one second and Cancel. Repeat from **+** with I and then L. Skip this step if the row already has a second key. All three attempts use Deadlock’s stock editor.
3. Collect the `[Jump] J33` lines and the nearby `[Player 0]` lines for `+in_mantle` from F7. No commands are required.

The extra measurements only report observations. They never feed the draft, change focus or authorize a write. Settings uses the existing guarded lookup described above. The short J33 trace includes the following fields.

| Log | Interpretation |
| --- | --- |
| `open`, `result`, `pass` | The starting native pair, cache presence, query outcome, queue subscription/callback counts, text count and available readers. Output visible to the player in F7 can be absent from the callbacks. |
| `tree` | Walk the native keyboard descendants of both existing prompts, a native action, the exact command and an invalid control. A star marks a payload outside the usual glyph class, a plus marks a modifier and a tilde marks hidden content within the keyboard component. These include potentially stale values. Missing, unreadable, limited and empty trees are separate results. |
| `hints`, `popup=jump` | Compare the legacy Jump string, nonexistent string, legacy native formatter, exact command formatter and nonexistent command in that order. A slash separates probes. `action` means the result still refers to a renderer. `commandMatch` checks whether the popup's own command name resolved. |
| `popup=right` | Two consecutive samples must agree. Only slot 2 of the localized Move right popup is sampled for up to 30 seconds or ten changes. `labelJump` records a title match even if the duplicate is stale. Trust `owner=jump` only with a matching duplicate key in a visible warning after capture ends. No keyboard events, chat, console history or arbitrary label text are recorded by this observer. |

J is the positive control. If Deadlock identifies Jump for J alone, the native warning cannot establish ownership of I or L. If it also recognizes the console keys, look for a way to query that same native data before a key is pressed. A positive manual capture alone cannot supply a complete key list on startup. A missing J warning makes this comparison inconclusive.

### Checking binding sources in J32

The [Windows result](history.md#windows-test-after-pr-32) is recorded. J33 retains these older lookup diagnostics alongside its own lines.

The experimental build tests two additional sources before hover. Both can populate empty extra fields only after two matching samples. They cannot overwrite manual assignments or authorize an unbind. Whether the Windows client exposes either source remains unverified.

- **Binding text.** [CS2 strings](https://github.com/csfloat/cs-files/blob/279f4ceb193786d2c5c7d5f72566ffd792a4f261/static/csgo_english.txt#L35514-L35537) suggest trying `{s:bind_in_mantle}`. The [Deadlock subtitle](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L4034) supplies a known variable for a round trip on the temporary host. Settings compares the Jump binder, each native glyph, the existing prompt and the Settings panel. It also checks the row's binding attribute and two older text formats, including [Source percent hints](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/client/cdll_util.cpp#L800-L894). A complete pair may follow the current native keys. A lone key, mixed list, shared fallback or partial command match cannot seed the row.
- **Key to command.** When available as ordinary methods, `GetCommandForKey` and `GetBindingForKey` receive the 43 supported key names. A complete scan can identify one or two extras. An empty scan vetoes conflicting labels. Unsupported results, compound Jump commands and overflow fail the scan. The existing conflict checks also ask these readers about the keys in an edit and recheck their owners on Confirm. The experiment never executes returned strings or prints them. The #31 API inventory showed neither method.

The `text` line reports whether a temporary marker came back through raw text, the stock subtitle and a direct variable read. The `bind` flag checks the native attribute. Each following group lists the command, UI action, separate Jump command, invented longer command and outcome in order. The `reverse` line reports available readers and scan outcomes. `candidate` still requires confirmation from the same source. The final `result=found-2` means both extras reached Settings.

### Native positions and saved keys

The [PR #30 run](history.md#windows-test-after-pr-30) showed that F7 knew both keys while Settings received no text. The experiment tries independent sources on each Settings visit. A prebuilt table maps the [native Mantle action](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_settings.xml#L404) to the verified command `+in_mantle`. Only a player's own assignment can supply a key. The table excludes `+jump`, aliases and compound commands. Only Confirm can change a binding.

**Native positions.** The [Jump tutorial](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/resource/localization/citadel_main/citadel_main_english.txt#L5278) uses `1st`. Support for later positions is unknown. Hidden labels ask for positions 1–5 using the action first and then the translated command. The native first two must match the row. A result can be two more keys after that prefix or a separate two-key command list. Each position is checked against a nonexistent action. A fifth key, incomplete list, repeated key, contradictory pair or switch between sources cannot establish a match. Position data cannot authorize removing a key.

**Saved keys.** Panorama checks for `LoadKeyValues` and `LoadKeyValuesFile` on the global object, `$` and `panorama`, including their immediate prototypes. It skips getters and duplicate functions. The same readers check known owners during editing and on Confirm. [GameInfo](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/gameinfo.gi#L73-L78) gives user settings their own search path. Reading a game file alone does not establish access to player data.

#### Archived Lua startup through J32

Only the isolated replay tests include the old handshake now. The following signals describe the previous package. Do not run the old commands in F7.

The [initialization script](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/scripts/vscripts/init.lua#L6-L34) loads [core.coreinit](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/scripts/vscripts/core/coreinit.lua) before [game.gameinit](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/core/pak01_dir/scripts/vscripts/game/gameinit.lua). The builder checks both pinned hashes. The first module contains only comments and the second is empty at this revision. The experimental package replaces both, so another mod supplying either path can interfere. A [reported Deadlock Lua demonstration](https://forums.playdeadlock.com/threads/lua-vscript-modding.6292/) required a server addon. Client execution from a normal VPK remains unverified.

1. The early module only prints a marker. The later module reports entry before any guards. Only a confirmed client can register the temporary capabilities variable, request command and numeric reply. Flags are zero. Startup reads no key files.
2. On each pass, a temporary noninteractive slider checks `amk_jump_status_v32`. Only a ready value of 1731 after 100 ms allows Settings to send a fresh request number and both native key IDs to `amk_jump_read_v32`. The status must still be ready when the sample is collected. Lua checks the shape of `cfg/user_keys_default.vcfg` as a control and discards its contents. Only `cfg/user_keys_0_slot0.vcfg` and `cfg/user_keys.vcfg` can supply assignments.
3. Lua packs the request number and a status or up to two key IDs in `amk_jump_reply_v32`. Settings reads this through a temporary, noninteractive [slider](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/settings_slider.xml) under the invisible lookup host. If the snippet lacks a control, Settings also tries constructing one by type. Fresh numeric and text responses must agree. The stock FPS control is checked for child presence only. The entire temporary host is discarded after each pass.
4. Two matching samples from the same source can populate the row and both editors. A fresh nonempty file result can refresh file-derived labels. An empty or unavailable file cannot erase them. Replacing manual or live keys still requires live confirmation.

The following signals distinguish Lua registration, transport and binding results. The ordinal check retains its `J31` prefix.

| Log evidence | Meaning |
| --- | --- |
| `lua=core-entry` or `game-entry` | One module executed in some script context. Neither alone establishes client execution. |
| `server-skip`, `no-client-api`, `no-client`, `no-convars` | Registration stopped at the named guard. Missing log lines alone are inconclusive. |
| `gate` | Only `ready` allows a read request. `idle`, `missing` or `conflict` mean no reliable registration signal. Lua can also report `no-reader`, `no-command`, `no-integers` or `no-variable`. |
| `lua=ready`, `invalid-request`, `posted` or `write-failed` | Registration returned, the callback rejected its arguments, or Lua read back the reply successfully or unsuccessfully. `slot`, `user` and `default` describe file access separately. |
| `ordinal` | Each position reports its shape. `candidate` still needs a matching second pass. |
| `jsReaders`, `bridge` | Number of JavaScript readers and the current Lua response. A fresh response matches the current request number. |
| `snippet`, `marker`, `xml`, `factory`, `stock` | The snippet result, independent marker and control shapes. V and S indicate Value and Slider children. |
| `result` | Final outcome. `found-2` means both extras reached Settings. `no-reply` leaves the row alone. |

Run `lua5.1 tests/vcfg_reader.lua` at the repository root to simulate both modules. The Node suite simulates Settings. Neither requires a player configuration or a running game.

### Checking a Settings refresh in J29

1. Open **Settings → Keybinds → Movement** with F7 closed. Keep the pointer off Jump, wait two seconds and read the keys.
2. Close Settings completely, wait a second, then reopen it and compare the same row after two seconds. Leave all keys untouched.
3. For diagnostics, open F7 and look for `[Jump] J29`. Each opening should have its own `entry=settings` and `discovery` result. `entry=hover` identifies the fallback. A reused panel increments `open` on each visit.

The [PR #28 test](history.md#windows-test-after-pr-28) showed that F7 can print both assignments while Settings receives no text. On the first queue notification, J29 checks whether the callback can reach a console panel that was unavailable on entry. If `newTargets` is positive and a listener attaches after an unanswered query, it gets up to two fresh attempts. The notification count alone says nothing about which keys are assigned.

`found-2` means both extra keys were verified and displayed. `no-reply` leaves existing keys alone. Replacing manual or live keys requires two matching live responses from the same source. A pair of complete, empty live responses can clear stale labels. Closing Settings or opening the editor invalidates the pending result. None of these checks writes a binding. Automatic detection still needs Windows verification.

### Reading a J17 log

Hover Jump once with F7 closed, wait two seconds and open F7. The game prints the engine assignments between unique `AMK_` markers. No console input or saved change is required. In the [Windows test after PR #17](history.md#windows-test-after-pr-17), the player saw both assignments in F7 and neither reached Settings. Successful reader tests are simulations.

| Log line | Evidence |
| --- | --- |
| `[Jump] J17 start` | Discovery or removal check and original key pair |
| `[Jump] Lookup` | Listener and callback counts, argument and receiver types, text counts and recognized frame boundaries |
| `[Jump] J17 targets` and `api` | Reachable console panel scopes and candidate method names on Settings, the binder, keyboard and game APIs. Discovery never calls unknown methods. |
| `[Jump] J17 pass` | Command return type, localized and rendered hint results, unassigned controls, available binding tables and each complete reply |
| `[Jump] J17 done` | `found-2` means both fields populated. `no-reply` means no reader supplied a complete answer. `disagreement` and `changed` discard uncertain results. |

### Reading the additional J24 lines

On a fresh launch, hover Jump for two seconds before editing. Keep the `[Jump] J24` lines and the engine's Jump assignments between markers. The [PR #24 result](history.md#windows-test-after-pr-24) shows why the sequence matters.

- `hover`, `lookup` and `confirm` distinguish first hover, successful lookup and a player save. Each reports extra prompt keys, the session cache, previous lookup results and displayed extras. A cached label alone cannot prove a current console binding.
- `widthsPx` reports four keycap widths in slot order after layout, the UI scale and whether the mod can find and style each native custom keycap by class. A dash means absent and a question mark means unmeasured.
- `format=direct`, `local` and `xml` compare plain label assignment, localization and a temporary compiled label. Each tries the known Mantle action, the console command and an unassigned control. If even the known action remains literal, that route has not demonstrated binding expansion. The script prints these lines after closing its listeners so it can exclude its own output from the event counts.

### Reading the J28 lines

On a fresh launch open Settings → Keybinds → Movement. Leave the pointer off Jump for two seconds, read the row, then click Space and compare the four fields. Cancel without typing. The [PR #27 check](history.md#windows-test-after-pr-27) showed only Space and J. A manual save can mask a failed lookup.

- `[Jump] J28 entry` identifies whether the check started in Settings or on Jump hover.
- `promptCommand` and `promptBare` request keyboard glyphs directly from temporary [CitadelBinding controls](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/citadel_ui_binding.xml) for `+in_mantle` and `in_mantle`. The `xml` and `local` checks compare the same spellings through compiled and localized labels. `localPercent` and `localBracket` pass percent tokens through localization before rendering.
- Each new route must reproduce the current native Mantle glyphs and leave an invented command empty or literal. `candidate` still needs a second matching read and the normal conflict checks. A prompt alone cannot authorize removing an existing key.
- `[Jump] J28 discovery=found-2` means Settings populated both extra labels. `no-reply` means no reader produced a usable answer. The tests simulate each renderer. Whether Deadlock exposes console assignments through any of them still needs Windows verification.

Only the experimental package runs the lookup. Both builds use the same Bind Hotkey layout and stylesheet. Keep raw logs and player identifiers out of commits.

## After a game update

Compare both popup layouts, the Hideout layout and the Jump action against the new client. Update `REV`, the relevant pinned hashes and the cached files together. Rerun the tests and build, then [verify the editor in game](usage.md#verify-that-the-editor-works). Check the restart and conflict cases in the [test history](history.md).
