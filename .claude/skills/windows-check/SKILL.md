---
name: windows-check
description: Draft the download link, hash and "Windows check" steps for a PR that changes the root test VPK of this Deadlock mod, and list the repo updates a new test build needs. Use when a PR adds or rebuilds add-more-keybinds-jump-*.vpk, or when asked for test instructions for the maintainer.
---

# Windows check for a new test VPK

Every PR that changes the root VPK carries a short, exact test plan for the maintainer's Windows run. Earlier PR bodies (#43–#46) are the reference. Only the maintainer can run the game, so the plan must be precise enough to follow without questions.

## 1. Gather facts

Never invent these values. Read each one.

1. **VPK.** Exactly one `add-more-keybinds-jump-*.vpk` exists at the repository root, and it is `DEST` in `tools/build.py`. If the build was not run with Modlock v0.1.150, stop. Say the VPK is unbuilt and draft no download section.
2. **Commit.** The VPK must be committed and pushed. Get the commit with `git log -1 --format=%H -- <vpk>`.
3. **Size and hash.** Get the size with `stat -c %s <vpk>` (`stat -f %z` on macOS). Get the hash with `sha256sum <vpk>` (`shasum -a 256` on macOS). Write the size with thousands separators.
4. **Repository.** Take `owner/repo` from `git remote get-url origin`.
5. **Experiment tag.** Check the assembled editor, Hideout script and map observer for the current `[Jump] J50` prefix.
   ```sh
   python3 -B -c "from tools import build; import sys; sys.stdout.buffer.write(build.script_source(live=True) + build.discovery_hud(live=True) + (build.SOURCE / 'live_map.js').read_bytes())" | grep -o '\[Jump\] J[0-9]*' | sort -u
   ```
   Use the variant built by `DEST`. J50 uses `live=True`. The [build tests](../../../tests/test_build.py) compare all three scripts with the packaged bytes.
6. **Steps.** Skip completed checks. Only ask for a new observation that can settle a specific uncertainty. Use the [current Windows check](../../../docs/binding-research.md#one-windows-check). For J50, keep the [map experiment](../../../docs/keybind-map.md#live-experiment) separate from the completed J48 and J49 checks.

## 2. Draft the PR section

Put this near the top of the PR body. Keep the wording plain, with bold UI names and exact waits.

```markdown
[Review <vpk> at this commit](https://github.com/<owner>/<repo>/raw/<commit>/<vpk>) · <size> bytes · SHA-256 `<hash>`

## Windows check

1. After merging, download <vpk> from the root of main. With Deadlock closed, save your previous Jump file outside the game folders and install the new one under the same Jump slot in addons. Keep only one Jump VPK enabled.
2. <Where to go and how long to wait.>
3. <What to observe and which actions to avoid.>
4. Send <what to observe> with the `[Jump] Jxx` lines and any Panorama errors from F7. <"No commands, typing or saving needed." when true.>

If launch or the HUD fails, close the game and restore the last working copy.
```

Then add **What this checks**: two to four bullets on the question this build answers and what a positive or negative result would or would not establish. Finish with **Verification**: the test commands with pass counts, whether the build ran, and the latest known Windows result. Keep untested behavior explicit.

## 3. Repository updates that go with a new test VPK

Check each item in the same PR:

- [ ] The superseded root VPK has moved to `archive/` (`git mv`), with a row in `archive/README.md`: name, last-test PR link and rebuild flag.
- [ ] `tools/build.py`: `DEST` and a new flag in `suffixes`, so the previous build still rebuilds into `archive/`.
- [ ] `docs/download.md` and `docs/build.md` name the new VPK and link to the Windows check in `docs/binding-research.md`.
- [ ] `docs/history.md` has a "Windows test after PR #NN" section for the previous build's result, if the maintainer reported one.
- [ ] Report the [local Python, Node and Lua checks](../../../docs/build.md#test-a-checkout). This repo uses no CI/CD.

## Rules

- Never commit raw F7 logs, player files, Steam IDs or share codes. Quote only the needed `[Jump] Jxx` fields.
- Never ask the maintainer to run console commands unless the experiment requires it and the PR explains why. Since #33, tests have needed none.
- A PR that leaves the root VPK unchanged says "No Windows check needed" instead.
