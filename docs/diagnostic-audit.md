# Jump binding diagnostics

**No tested VPK recovered I and L before editing.** Space and J came from Settings. I and L also triggered Jump and the engine reported `+in_mantle` for each. After a manual Confirm, the mod displayed all four. In [both J49 runs](history.md#windows-test-after-pr-52), the live map showed no command on I or L.

For startup warnings and 95-byte key file saves, compare the [vanilla Hideout capture](vanilla-hideout.md) before attributing them to Jump.

## Evidence and scope

This audit compares the surviving F7 excerpts for #7, #14, #40, #45 and #52 with the scripts at their respective merges. Other Windows findings come from the [playtest history](history.md), player reports and saved summaries. These cover one setup, including client 6913, build 10973, revision 11337474. Some excerpts lack version lines.

The [original gameplay checks](history.md#eight-observations) establish two important limits.

- All four keys worked after a client restart. The console reported no binding for Space or J even while those Settings keys worked.
- Assigning L to Toggle Crouch silently took precedence over Jump. The console still listed Jump and clearing the Settings assignment restored it. A saved command alone cannot establish which action will win.

## Windows results by experiment

| Family | Observed result | Limit on interpretation |
| --- | --- | --- |
| Capture and launch, [#3–9](history.md#windows-test-after-pr-3) | Field 3 had an outline in #3. It first displayed L in #6. In #7 eight row requests failed to open the dialog. #8 crashed on launch. #9 launched and opened the editor through **+**. | #5 (`a490b23`) logged capture after assigning the draft, before drawing or saving it. #9 removed several changes together, leaving the specific crash trigger unresolved. |
| Prompts and conflicts, [#10–13](history.md#windows-test-after-pr-10), [#17–23](history.md#windows-test-after-pr-17) | The Keybind Map missed I and L. Both Mantle prompts reported only Space and J. The player verified corrected capture, navigation and conflict colors. | Prompt counts measure glyphs. Capture logs describe edits. Neither enumerates the engine table. #18 changed Backspace handling but lacks a separate Windows result. |
| Display after Confirm, [#23–27](history.md#windows-test-after-pr-23) | I and L worked before the save. The engine reported scancodes 12 and 15. All four labels appeared in the same session. On first open in #27 both views again showed Space and J. | The session cache explains the extra labels. Hover and click checks verify presentation. Persistence of a newly assigned key across a PC restart remains untested. |
| Console delivery, [#7](history.md#windows-test-after-pr-7), [#14–17](history.md#windows-test-after-pr-14), [#24–25](history.md#windows-test-after-pr-24), [#28–29](history.md#windows-test-after-pr-28) | Six marked #7 query blocks listed I and L. #15 recorded 11 queue callbacks across three queries, all without arguments. #29 ran before hover on two Settings visits. Both printed the keys in F7 and neither returned usable text to Settings. | Reopening Settings worked. Counting callbacks or changing the parser cannot recover absent text. The origin of #24's script callbacks remains uncertain. |
| Lua and file access, [#30–32](history.md#windows-test-after-pr-30) | F7 did not recognize the tested private names. #31 loaded the reply controls but obtained no usable reply. #32 saw an idle status and skipped its read request. | All three used the same game initialization path. An idle slider cannot establish client registration, Lua execution or file contents. |
| Native warnings and exports, [#33–34](history.md#windows-test-after-pr-33) | Move right identified J as Jump and gave no warning for I or L. Piped queries returned usage. The corrected report says neither I nor J suggested `+in_mantle`. The [personal list and Base export](binding-research.md#where-the-assignments-are-stored) lacked I and L. | The supplied `user_keys.vcfg` contained both in `config.bindings`, with no slot order. Later 95-byte save reports establish neither identical contents nor script access. |
| File visibility, [#35](history.md#windows-test-after-pr-35) | The delayed dashboard sample and visible Settings recognized two image references but missed a packaged script and VCFG marker. No tested reader surfaced. | The image check failed on known non-image files. Its negative answers cannot establish that a player file is absent. The initial dashboard sample was missing from the excerpt. |
| Native controls, [#36–39](history.md#windows-test-after-pr-36) | #36 stopped before comparison. #37 missed its expected dashboard parent. #38 reached the HUD owner. #39 found empty main glyphs in hidden command fields for both `+in_mantle` and `+jump`. The Mantle reference showed Space and J. | #38 used the same dash for hidden, empty and unbound values. #39 separated these states. Rendering 43 literal key names confirmed glyph support. No tested owner field identified either assignment. |
| Detached output, [#40](history.md#windows-test-after-pr-40) | Two distinct readiness markers reached F7 despite a false dispatch return. Neither was readable on the detached output control. | The [script](../src/engine_check.js) stopped at calibration both times. It never issued the binding query. |
| HUD activation and formatting, [#41–42](history.md#windows-test-after-pr-41) | The player confirmed four jumps. The last #41 report showed one activation per prompt with no physical key identifier. #42 passed the variable and literal controls. All 120 command results per pass were empty, including the arrow controls. | Sampled prompt transitions cannot be assigned to a particular keystroke. A working formatter can still lack command translation. |
| Engine and profile methods, [#43–44](history.md#windows-test-after-pr-43) | #43 sampled 81 HUD types at the 512-panel limit and found no usable lookup. #44 found no tested reader, store or cache. Three generic helpers filled all 20 hint positions. | #43 counted available method signatures. #44 checked the parser on a local string. Neither read the player's table. The hint list and named reader checks ran independently. |

## Reading old reports correctly

- In #7 (`c3638a7`) the listener count measured registrations. In #14 (`f7597d4`) `1/4` meant one queue registration and four callbacks. Its apparent readers were layout search names. #15 added argument reporting. Neither #16 nor #34 changed the VPK.
- In #24 (`8d537cf`) `shown` came from keys passed to the reporter. Widths came from a later layout sample. In #29 (`6511cdb`) the visit counter belonged to a script instance, so both visits could report `open=1`. Its `cached` count measured populated extras. #33's separate `cached` flag tested whether the cache attribute was nonempty.
- A prefix identifies the reporting code. The Lua-free #33 build (`4052e1e`) retained earlier prefixes, including a `J32 result` line in [lookup_sources.js](../src/lookup_sources.js). Mixed prefixes alone cannot identify the installed packages. In #37–39 each `stable` line compares two samples of one measurement.

## Where #45 stopped

The Hideout and Settings each ran their own [reader](../src/discovery_reader.js). Only `$` and the global object surfaced among tested services. Both found zero named engine methods, file readers, stores or caches. No binding table was read. The [scan](../src/discovery_scan.js) reached its 8,192-panel cap, recorded 153 types and 75 skips, filtered 311 generic occurrences and reported zero hints or errors.

The [editor](../src/discovery_editor.js) read back empty extra keycaps with preview off in the row, the native dialog and the **+** editor. This matches the player's checks through Space, J and **+**. The script distinguishes the two editor paths but does not identify each native entry click.

Settings also lacked a matching [HUD reply](../src/discovery_hud.js) at its single check about 1.1 seconds after requesting one. The log cannot identify the cause. **Offline simulation** with the [two-context harness](../tests/discovery.test.js) reproduced the same outcome with separate roots, an inactive HUD, delayed scheduling or an expired watcher. A working connection returned `no-reader` and still left the fields blank.

## Live popup comparison

The [#39 script](../src/control_check.js) checked owner fields on all 43 literals but checked methods on just the B glyph, a sample action, its keyboard component and two named services. #45 skipped Settings subtrees, sampled one representative per other HUD type and added explicit method names only for services. J46 added [live Settings and popup controls](binding-research.md#what-j46-measures). J48 carried those checks forward and added save safeguards.

In [J48 on Windows](history.md#windows-test-after-pr-48) the self-tests and delivery checks passed. No sampled control yielded a reader. A longer wait or another broad scan would revisit the same question. A future experiment needs a different source whose value tracks **actual engine assignments** with the Settings pair held constant.

The [map replay and counter checks](keybind-map.md#reading-j48-correctly) narrow the negative result. The Settings search never reads individual map keys. The file counters also exclude a separate check for input service configuration.

A method name is only a lead. Check a known assignment and an invented input before trusting a result. Repeat the read and distinguish engine-only keys from the native pair. The result should follow a different pair and a cleared mapping on separate profiles. Keep missing, stale and conflicting evidence distinct from a verified empty assignment. Never use an uncertain result to clear a key.

## J49 coverage boundary

[J49](../src/j49/live_map.js) reached the generated keys and the separate tooltip tree on [both Windows runs](history.md#windows-test-after-pr-52). Its baseline checked every key for a valid, visible path to the keyboard. The count, naming and stability thresholds passed. At least one path therefore failed, blocking calibration before the first hover. The log cannot identify the panel.

A Mac replay with one hidden auxiliary key reproduced the failure. Making that key visible restored the baseline. Crossing another key between hovers could still trigger a stale-tooltip warning. A hidden empty caption or a change in timing classification could change the repeat result while the visible command stayed the same. These are possible explanations for the log. The player's exact pointer path is unknown.

## J50 comparison

[Windows result](history.md#windows-test-after-pr-53) — the host checks reported no reader at baseline and on all six hovers, with unchanged results on release. Only J passed tooltip timing. The numeric and static attribute controls did not establish a usable source. Keep those findings distinct from an engine lookup returning an empty value.

J48 never reached the populated map. J49 tried named lookups on generated keys and tooltip descendants only. A synthetic reader on the live view received zero calls in the J49 replay. The [J50 observer](../src/live_map.js) checks the popup, view and keyboard directly. It assesses each sampled key's visibility, separates hidden captions from visible rows and checks tooltip freshness.

Keep the controls independent. Known `bind` and `action` attributes test access to static fields. The two Jump keys and Move right test the visible map. Default arrow commands and an invented key test each optional command reader. Remapped arrows can prevent calibration. A matching legend alone cannot prove physical position. An empty tooltip cannot authorize an edit. Follow the [outcome guide](keybind-map.md#decisions-after-the-session) before ruling out a source.
