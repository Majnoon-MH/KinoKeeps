# Frame Archive Markdown v1

Frame's `.md` import format is a plain-text, human-editable archive. It can be exported from Frame or generated from a spreadsheet.

## Required header

```markdown
# Frame Archive
<!-- frame-archive-v1 -->
```

## Supported sections

| Section | Media type | Status |
|---|---|---|
| `movies-to-watch` | movie | `watchlist` |
| `series-to-watch` | tv | `watchlist` |
| `currently-watching` | tv | `watching` |
| `watched-movies` | movie | `watched` |
| `paused-series` | tv | `paused` |
| `ended-series` | tv | `ended` |

Each title is a Markdown list item. A trailing HTML comment carries stable identity and optional fields without cluttering the visible title:

```markdown
## currently-watching
- One Piece <!-- frame:id=now-001;s=23;e=1181 -->

## watched-movies
- Interstellar <!-- frame:id=movie-001;y=2014;r=10;tmdb=157336 -->
```

Metadata keys: `id` (stable item ID), `s` (season), `e` (episode), `y` (release year), `r` (personal rating), `tmdb` (TMDB ID), `imdb` (IMDb ID), and `anime=1` (anime flag).

Frame preserves repeated titles when they have distinct IDs. Re-importing the same file can update existing entries by ID instead of duplicating them. The app uses a compressed baseline plus one short NDJSON patch per change in native builds, and compacts the change log into a fresh baseline after 100 events. When the file has no ID metadata, Frame creates predictable IDs by section and row order.

## Privacy

An archive Markdown file contains personal viewing history. Do not commit it to a public GitHub repository. The project `.gitignore` excludes common exported archive names.
