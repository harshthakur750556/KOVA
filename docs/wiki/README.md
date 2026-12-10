# Documentation

These pages are the source of the KOVA wiki. They live in the repository so they are reviewed with the
code and cannot drift silently.

## Read them here

GitHub renders this folder as ordinary Markdown — start at [Home.md](Home.md). Relative links between
pages (`Architecture.md`, `Code-Map.md`, …) work in the repository view, which is why every page links
with an explicit `.md` suffix.

## Publish them to the GitHub wiki

A wiki is a second git repository (`<owner>/<repo>.wiki.git`) whose pages are the file names themselves.
It must be initialised once from the web UI (**Wiki → Create the first page**); after that, publishing is
a push:

```bash
./scripts/publish-wiki.sh            # dry run: show what would change
./scripts/publish-wiki.sh --push     # commit and push to the wiki
```

The script copies every page to the wiki root and rewrites `Page.md` links to `Page`, which is the form
the wiki router expects. Nothing else is modified, so a page can be edited on GitHub and copied back
without conflict.

## Structure

| File | Role |
|---|---|
| `Home.md` | Landing page — the five-minute orientation |
| `Architecture.md` | Layers, boundaries, boot sequence, trade-offs |
| `Code-Map.md` | File-by-file inventory |
| `Audio-Pipeline.md` | Resolution, fallbacks, DSP |
| `State-and-Storage.md` | State ownership and every storage key |
| `Data-Model.md` | Types and normalisation rules |
| `Theming-and-Skins.md` | Tokens, moods, seasons, skins |
| `Performance.md` | Tiers, governor, measured budgets |
| `API-Reference.md` | Every route handler |
| `Development.md` | Conventions, tests, recipes |
| `Troubleshooting.md` | Symptom → cause → fix |
| `_Sidebar.md` | Wiki navigation |
| `_Footer.md` | Wiki footer |

## Keeping them honest

Documentation that describes code which does not exist is worse than no documentation. When a change
touches a documented surface:

- new or changed route handler → update `API-Reference.md` and the table in `Code-Map.md`;
- new file in `lib/` → add it to `Code-Map.md` with its exports;
- new storage key → add it to `State-and-Storage.md`;
- new skin or flag → update `Theming-and-Skins.md` / `Performance.md`;
- changed default or measured number → update the README table as well.
