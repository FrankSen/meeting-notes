# AGENTS.md — Contributor & AI Agent Mandatory Rules

Before making any change, packaging, committing, or releasing in this repository, read [CONSTITUTION.md](./CONSTITUTION.md) in full.

## Non-Negotiable Rules
1. **NEVER `git commit`, `git push`, `git tag`, `gh release`, or deploy `gh-pages` without explicit user confirmation first.**
2. **NEVER commit secrets, API keys, internal hostnames, company emails, or local absolute paths.** Always run `npm run audit:privacy` before proposing a commit.
3. **NEVER add telemetry, analytics, stealth/content-protection, or keyboard hooks.**
4. **ALWAYS use `npm run version:bump -- <patch|minor|major|X.Y.Z>`** to update versions uniformly across desktop app, lockfiles, and `website/` — never edit version numbers ad-hoc in only one file.
5. **ALWAYS preserve custom macOS (`.icns`) and Windows (`.ico`, `signExecutable: false`) app icons** and verify no `default Electron icon is used` warning appears during packaging.
6. **Keep bilingual & website release sync**: `README.md` (English) <-> `README.zh-CN.md` (Chinese), GitHub Release notes default to English with collapsible Chinese section, and **every release MUST update the official website** (`website/src/data/releases.ts` bilingual `highlightsEn`/`highlightsZh`, `website/src/App.tsx` feature highlights when adding major capabilities, synced asset sizes, and `npm run website:deploy`).
7. **Use SSH for Git pushes & `npm run website:deploy` for GitHub Pages**: Prefer `git@github.com:FrankSen/meeting-notes.git` over HTTPS 443 to avoid upload timeouts; use `gh release create/upload` for binary release assets.
8. **Follow Lightweight GitHub Flow**: Never develop large/experimental changes directly on `main`. Branch from `main` using `feat/*`, `fix/*`, `docs/*`, `chore/*`, or `hotfix/*`, use Conventional Commits (`feat:` / `fix:` / `docs:` / `chore:`), and delete merged branches after Squash Merge. Never manually edit `gh-pages`.
