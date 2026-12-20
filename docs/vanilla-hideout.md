# Vanilla Hideout console baseline

**A successful Hideout launch can include hundreds of warnings and two saves of `user_keys.vcfg` with no mods installed.** When investigating Jump, compare the exact resource or panel and the point in the launch. Keep the original log intact.

The player validated Deadlock in Steam and reported zero mods and no custom `gameinfo`. The 2,120-line Windows capture starts during response loading. A separate 2,044-line capture includes J50 and Auto Spectate v14. Both report version 6913, build 10973, revision 11337474. Later interactions and recording lengths differ.

## What repeated

Both runs reached full sign-on and connected to the game coordinator (GC). The vanilla log shows `dl_hideout` loading at line 1405, full sign-on at 1600 and GC connection at 1713. The corresponding lines in the mixed run are 1411, 1614 and 1732.

| F7 message | Vanilla | Mixed | How to read it |
| --- | ---: | ---: | --- |
| `Multiple definitions for criteria` | 1,184 | 1,188 | Both also logged 66 missing concepts, 17 missing speakers and 106 discarded rules during response loading. |
| `NETWORK_DISCONNECT_LOOPDEACTIVATE` | 6 | 6 | Mentions during the transition. Both runs also logged a Steam networking assertion about `m_hSteamPipe` and continued. |
| `ERROR_FILEOPEN` | 71 | 76 | Both had 23 through GC connection, including `panorama/images/heroes/boho_card_psd.vtex_c`. Equal counts alone cannot identify matching paths. |
| `CLocalize::FindSafe` failures | 16 | 16 | The vanilla misses involved `hero_testhero` and `#`. |
| `citadel_hideout_button` curve parse failures | 18 | 18 | Each capture contained 18 occurrences across three lines. |
| `fill-parent-flow` width warnings | 311 | 155 | Both named the same 22 panels. `BaseDropDownDropDownMenu` alone accounted for 224 and 104 respectively. Both had 15 through GC connection. |

The older `Lookup no-reply` excerpt from the [#14 investigation](history.md#windows-test-after-pr-14) provides an exact comparison. **48 of its 53 resource errors matched complete vanilla lines** and all 53 appeared in the mixed run. The other five model errors and 43 `MaterialSystem` messages from that excerpt were absent from vanilla. Their cause remains open. The excerpt lacks a build identifier.

## What still needs attention

- **Saves.** Vanilla lines 1954–1960 and 2113–2119 show successful 95-byte Steam saves plus writes to `cfg/user_keys_0_slot0.vcfg` and its `_lastclouded` copy, also seen in [#43](history.md#windows-test-after-pr-43). The mixed capture contains no such save. File size cannot establish which keys were saved, whether a mod changed them or whether Panorama could read them. Verify a new assignment separately after restart.
- **Mod diagnostics.** Vanilla had no `[Jump]` or `[PanoramaScript]` lines. Keep tagged results and script errors. An unavailable reader leaves the binding unknown.
- **Regressions.** Investigate a new missing mod resource, a broken control, stalled sign-on or a [fatal launch error](history.md#windows-test-after-pr-8) even if familiar warnings appear nearby.
