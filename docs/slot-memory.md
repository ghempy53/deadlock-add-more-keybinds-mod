# J52 · Does Settings remember two numbers after a restart?

The [last Windows run](history.md#j51-on-windows) confirmed that two extra Jump keys still worked. The row had lost their labels. All four console assignments had the same command, with no slot information. This test isolates the missing part, keeping two values in order across game launches.

**Leave every binding alone.** The numbers represent slots 3 and 4. They are unrelated to any keys. J52 does not bring the labels back yet.

**Archived and complete.** See the [Windows result](history.md#j52-on-windows) and [current local check](confirmed-slots.md#first-windows-check). No repeat needed.

## One Windows check

1. Install [archived J52](../archive/add-more-keybinds-jump-slot-memory.vpk?raw=true). From the Hideout promptly open **Settings → Keybinds → Movement**, leave Settings open for 20 seconds, then open **F7**. Copy only the lines starting with `[Jump] J52 storage`.
2. Look for **NEW** followed by two numbers. If there is no NEW line, **stop** and send the lines you have. If there are none, report that. No console commands or key edits are needed.
3. Exit Deadlock completely, relaunch it once and repeat step 1. Send both sets of lines. **Pass** means the same source reports **FOUND** with both numbers in the same positions. Stop there even if the result differs.

Example of a passing comparison using the HTTPS fallback

```text
[Jump] J52 storage https=NEW 3=93214,4=23456
[Jump] J52 storage https=FOUND 3=93214,4=23456
```

The first launch checks an immediate read after writing. Reopening Settings or reloading a panel cannot prove a restart. A first-run FOUND may be an earlier test. A second NEW means we have no evidence of recovery for that source.

## What runs

The [probe](../src/slot_probe.js) starts on the first visible Settings panel after the Jump row attaches. It tries these paths in order and stops at the first valid result.

| F7 source | Test |
| --- | --- |
| `native` | Try the Settings context's own `$.persistentStorage` methods. |
| `bundled` | Open the [page inside the VPK](../src/amk-j52.html) in a noninteractive browser panel and wait up to four seconds. |
| `https` | If neither local path works, load the [same static test page](https://ghempy53.github.io/deadlock-add-more-keybinds-mod/amk-j52.html) from GitHub Pages and wait up to twelve seconds. |

The HTTPS fallback requires a network connection and makes a normal page request to GitHub. The test exchanges generated numbers through a URL fragment and the page title. It never reads keys, commands or Steam IDs. The page uses no analytics, further network calls or background worker. Browser data belongs to the site's origin and may be shared across accounts. This is a test of durability only.

Each path reads only `amk.j52.probe.v1`. A missing entry gets two random, deliberately descending numbers. An existing entry is never replaced. Removing the mod stops the check but can leave the small test record behind. The test never writes to the Jump editor's session cache.

| Other results | Meaning |
| --- | --- |
| HIDDEN | Settings never became visible within a minute of the editor attaching. No storage test ran. |
| UNAVAILABLE, DENIED, INVALID, MISMATCH | API unavailable, storage access failed, record rejected, or the immediate read differed. |
| BLANK, PAGE_ONLY, TIMEOUT | A blank navigation, a page title without readiness, or no usable reply before the deadline. None proves an empty store. |
| NO_REPLY, RELOADED, BAD_REPLY | The request went out, but the expected response never arrived, the document reloaded, or the response was malformed. |
| PANEL_FAILED, SEND_FAILED, LOST, CLOSED | The browser panel could not start or send, was destroyed, or Settings closed. |

## Why these paths

The pinned [news popup](https://github.com/SteamTracking/GameTracking-Deadlock/blob/f01138fa6ce761352d3e3cc76661d6b9731602ad/game/citadel/pak01_dir/panorama/layout/popups/popup_news_post.xml#L9) uses a browser panel. [Wide FOV Slider v2.3](https://gamebanana.com/mods/724244) demonstrated a hosted page with local browser storage. J52 uses an independently written, single-purpose page. [HP Colors](https://github.com/Hantu-Raya/Deadlock-mods-collection/blob/37754dee28d941ace51008c214e3cd10aa25ed30/hp_colors_rewrite_v3/ENGINE.md#L153) and [QOLLOCK](https://github.com/civo7/QOLLOCK/blob/6f986ab97f7b06da59655a58c9893a9f9d96193e/docs/core/storage_bridge.md#L19) report HTTPS restrictions on other clients. The in-game test distinguishes those reports from behavior on this client.

Before using real labels, establish account isolation and how to handle edits made outside Settings. Both editors converge in [guarded save](../src/guarded_save.js). Only a completed, still-valid Confirm can publish a changed ordered pair, including an explicit clear. Cancel, pending native confirmation, partial changes and late replies must leave the last complete record alone. Remembered labels cannot establish live ownership or authorize unbinding. Keep them separate from the current-session cache even if they match the original keys.
