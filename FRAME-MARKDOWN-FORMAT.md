# KinoKeeps Archive Markdown v1

KinoKeeps imports and exports a plain-text Markdown archive. The current marker is `<!-- kinokeeps-archive-v1 -->`. For backward compatibility it also imports the previous `<!-- frame-archive-v1 -->` marker and `frame:` item metadata.

## Example

```markdown
# KinoKeeps Archive
<!-- kinokeeps-archive-v1 -->

## movies-to-watch
- Interstellar <!-- kinokeeps:id=movie-001;y=2014 -->

## currently-watching
- One Piece <!-- kinokeeps:id=series-001;s=23;e=1181 -->
```

## Sections

| Section | Media type | Watch status |
|---|---|---|
| `movies-to-watch` | movie | watchlist |
| `series-to-watch` | tv | watchlist |
| `currently-watching` | tv | watching |
| `watched-movies` | movie | watched |
| `paused-series` | tv | paused |
| `ended-series` | tv | ended |

## Item metadata

Each title is a Markdown list item. Optional metadata is stored in an HTML comment after the title: `id`, `s` (season), `e` (episode), `y` (year), `r` (personal rating), `tmdb`, `imdb`, and `anime=1`. Keep IDs when editing or reordering titles; stable IDs allow imports to update existing records without creating duplicates.

An exported archive may contain personal viewing history. Never commit your own archive file to a public GitHub repository.
