# Backups are written and read photo by photo

Status: Accepted. Date: 2026-12-22.

## Context

A backup is one ZIP with the recipes and all photos. Until now the whole file was built in memory, and read
back the same way. With several hundred photos a phone runs out of memory, and it does so in the moment the
backup is needed most.

## Decision

- The ZIP is written straight into the file, one photo after the other, and read back the same way. Only the
  table of contents and the photo at hand are in memory.
- `src/lib/zip.ts` does this in a small module of our own, on top of `pako`. The library used before
  (JSZip) needs the whole file in memory. The files stay ordinary ZIPs: tests read ours with JSZip and
  JSZip's with ours.
- Old backups stay readable. The content of the file did not change.
- Damage anywhere, also in a single photo, stops a restore. The photos already copied are removed again and
  the app stays as it was.
- The automatic backup is written to a file inside the app first, then copied into the chosen document, and
  its size and end are compared.

## Consequences

- We look after about 200 lines that a library did before. A backup of more than 4 GB fails with a message
  instead of writing a broken file.
- While a backup runs, the screen can say which photo it is at.
- Files of other recipe apps are still read with JSZip, because they are small and come in more varieties.
