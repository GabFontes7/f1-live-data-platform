# 0007 — The season portal is a folder with scripts

## Status

Accepted. Applies to `f1platform.site` only. 0004 still rules the session
reports that `f1-report` writes.

## Context

0004 allows one inline script in a self-contained file and asks for a new
record before a second one. That fits a report on one session, read from top
to bottom.

The portal asks for something else: 23 rounds, 25 drivers and 11 teams that
link to each other, a lap-by-lap replay on the circuit outline, charts that
isolate a car or change metric. As single files, every page would repeat the
fonts, photos and shared code, and the replay cannot exist without a script
that computes positions between two timing lines.

## Decision

`f1-site` writes a folder: one `index.html` with hash routes, a few
hand-written classic scripts, and the data as `data/*.js` files that assign to
`F1.data`. The page of a round loads its file only when opened, through a
`<script>` element, because browsers block `fetch` and ES modules on `file://`.

There is no library, framework, bundler or package manager. The drawing code
is ours, and so are its bugs.

## What is still guaranteed

- It opens with a double click, offline, and can be zipped or served as is.
- Nothing is requested from another host: fonts, photos and outlines are in
  the folder. A test reads the assets for network calls and external addresses.
- Facts are computed in Python and SQL, from the warehouse. Scripts format
  them, compare them and interpolate the replay between measured times; they
  add no source of their own.
- The build is repeatable: the same warehouse gives the same bytes.
- No model or AI service runs in the build or in the page. The forecast is
  ordinary statistics with a fixed seed.

## Consequences

- The promise "every number is in the HTML with scripts disabled" is gone for
  the portal. Without JavaScript it shows a notice; the reports still work.
- Some sentences and titles are now written by scripts, so they need checking
  against the warehouse in a browser, not only in pytest.
- One file can no longer be emailed on its own. The folder can.
- Round headlines and season chapters are written by hand in `editorial.json`,
  for 2026 only. Another season is built without them.
