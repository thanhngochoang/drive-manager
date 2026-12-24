# Development guide

[← README](../README.md)

## Requirements

- [Rust](https://rustup.rs/), stable
- [Node.js](https://nodejs.org/) 24
- [Tauri's system dependencies](https://v2.tauri.app/start/prerequisites/)

## Run

With sample data in a browser, no Google account needed. Open <http://localhost:1420> afterwards:

```bash
npm install
npm run dev
```

With Google Drive: [create a Google OAuth client](google-oauth.md), then run:

```bash
npm run tauri dev
```

Try it with a spare Google account first.

The development build stores the error log and scan result **unencrypted** (`log.json`, `scan.json`) so you can read them. Release builds always encrypt them and delete these files. The sign-in token is encrypted in both.

## Test

```bash
npm run lint && npm test
```

```bash
cd src-tauri && cargo test --lib
```

## Build an installer

```bash
npm run tauri build
```

The result is in `src-tauri/target/release/bundle/`: a `.dmg` on macOS, an `.exe` on Windows. Each system builds its own installer.

## Release a version

Nothing is released automatically. A maintainer does these steps:

1. Write the release notes under **Unreleased** in [CHANGELOG.md](../CHANGELOG.md), in English, and merge them into `main`.
2. In GitHub, open **Actions → Prepare release → Run workflow** and enter a version such as `1.2.3`. This pushes a `release/v1.2.3` branch with the new version number.
3. Open the pull request from the link in the workflow's summary. Check it and merge it.
4. Merging starts **Draft release**. It builds the installers for macOS and Windows and puts them in a draft on the **Releases** page.
5. Install and try the files from the draft, then click **Publish release**. Until then, only maintainers can see it.

The build needs the two secrets described in [Create a Google OAuth client](google-oauth.md#use-the-client-in-github-actions).

## Source layout

| Path | Purpose |
|---|---|
| `src/ui` | Basic controls that know nothing about Drive |
| `src/components` | Built from the controls and shared by several pages |
| `src/features` | One folder per page; features don't import each other |
| `src/services` | The only place that calls Rust; includes the sample data |
| `src/styles/tokens.css` | Colors of the Light, Dark and Dracula themes |
| `src-tauri/src/analysis` | Pure analysis, no network |
| `src-tauri/src/auth`, `drive` | Sign-in, encryption, Drive API |
| `src-tauri/src/workspace` | Scan, saved results, delete, move, merge, transfers, session |
| `src-tauri/src/media` | Serves video in ranges to the player |
| `src-tauri/src/preview` | Reads PSD, images and text for previews |
| `src-tauri/src/transfer` | Safe file names, reading local folders |
| `src-tauri/src/commands.rs`, `transfer_commands.rs` | Thin layer between the UI and Rust |

`src/types/drive.ts` and `src-tauri/src/dto.rs` describe the same data. Change them together.

## Send a change

Fork the repository, create a branch and open a pull request. CI runs the lint and tests above. Never include tokens, `client_secret` files or private file names.
