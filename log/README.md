# Log

What was done that Git cannot show: deploys, releases, checks by hand, changes outside this repo.

- One new file per piece of work: `log/YYYY-MM/YYYY-MM-DD-HHMM-short-name.md`, local time. Never edit another session's file.
- Say the result first, then what changed, what was checked and how, and what was not checked.
- Ordinary code changes need no entry: the commit message covers them.
- Something still true next month goes in `docs/`. Something still to do goes in `TODO.md`.
- Before 2026-12-24 this was `PROGRESS.md`, kept as history. Search it: `grep -n "words" PROGRESS.md`.
