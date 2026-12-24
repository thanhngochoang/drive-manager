<div align="center">

<img src="src-tauri/icons/128x128.png" width="96" alt="Drive Manager icon">

# Drive Manager

**Find what is filling up your Google Drive, and clean it up from your desktop.**

[![Latest release](https://img.shields.io/github/v/release/thanhngochoang/drive-manager?label=download)](https://github.com/thanhngochoang/drive-manager/releases/latest)
![Platforms](https://img.shields.io/badge/macOS%20%7C%20Windows-3b63e3)
[![CI](https://github.com/thanhngochoang/drive-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/thanhngochoang/drive-manager/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-2e7d32)](LICENSE)

[Install](#install) · [Sign in](#sign-in) · [Clean up](#clean-up-your-drive) · [Privacy](#privacy) · [Troubleshooting](#troubleshooting) · [User guide](docs/usage.md)

</div>

![Overview page: storage used and what can be cleaned up](docs/images/overview.jpg)

## What it does

- **Shows what takes up space:** large files, large folders and a diagram of your folders.
- **Finds duplicates:** files with identical content, even when their names differ.
- **Merges folders with the same name:** the ones you pick, or all of them at once.
- **Previews before you decide:** images, PSD, PDF, text and video.
- **Handles everyday work:** search, rename, move, download, and upload whole folders.
- **Deletes safely:** everything goes to the Google Drive trash first.

The app's interface is in Vietnamese. This page gives the Vietnamese labels next to their meaning.

## Install

Download the file for your computer from the [latest release](https://github.com/thanhngochoang/drive-manager/releases/latest):

| Computer | File ending in |
|---|---|
| Mac with an Apple chip (M1 or later) | `macos-apple-silicon.dmg` |
| Mac with an Intel processor | `macos-intel.dmg` |
| Windows 10 or 11, 64-bit | `windows-x64-setup.exe` |

Not sure which Mac you have? Open the Apple menu → **About This Mac** and look for **Chip** or **Processor**.

### macOS

1. Open the `.dmg` file and drag **Drive Manager** into **Applications**.
2. Open Drive Manager from Applications.
3. The app is not signed by Apple yet, so macOS may block it the first time. If so, open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.
4. If macOS asks to use your Keychain, allow it. The app keeps its encryption key there.

### Windows

1. Run the `setup.exe` file.
2. The app is not signed yet, so SmartScreen may show a warning. Click **More info → Run anyway**.
3. Follow the installer, then open Drive Manager from the Start menu.

## Sign in

1. Click **Đăng nhập với Google** (Sign in with Google). Your browser opens.
2. Choose your Google account.
3. If Google says it hasn't verified the app, click **Advanced**, then the link to continue to Drive Manager.
4. Allow access to Google Drive, then return to the app.

The app then reads your file list. This can take a few minutes for a large Drive, and it changes nothing. Later starts are much faster.

## Clean up your Drive

| Page | Meaning | What you can do |
|---|---|---|
| **Tổng quan** | Overview | See how your storage is used |
| **File nặng** | Large files | Select files and move them to the trash |
| **Folder** | Folders | Browse as a list, grid or diagram |
| **Folder nặng** | Large folders | Find the folders that use the most space |
| **File trùng** | Duplicates | Remove extra copies, merge same-name folders |
| **Thùng rác** | Trash | Restore items, or empty the trash |

> [!IMPORTANT]
> Items in the trash **still use storage**. Space is freed when you empty the trash, or when Google deletes the items after 30 days. Emptying the trash cannot be undone.

| Duplicate files | Folders with the same name |
|:---:|:---:|
| ![Groups of files with identical content](docs/images/duplicates.jpg) | ![Choosing same-name folders to merge](docs/images/same-name-folders.jpg) |
| **Folder diagram, dark theme** | **Overview, Dracula theme** |
| ![Folder tree with sizes](docs/images/folder-diagram-dark.jpg) | ![Overview page in Dracula colors](docs/images/overview-dracula.jpg) |

The screenshots use sample data. The [user guide](docs/usage.md) covers every feature.

## Privacy

- You sign in on Google's own page. The app never sees your password.
- The app talks to Google directly. It has no server of its own.
- Your sign-in and the saved file list are encrypted (AES-256-GCM) on your computer. The key is kept in the macOS Keychain or Windows Credential Manager.
- Signing out deletes the saved file list.

## Troubleshooting

**Google says "Access blocked".** The app's Google project may still be in testing, where only invited accounts can sign in. [Open an issue](https://github.com/thanhngochoang/drive-manager/issues) to ask about access. Don't post your email address there.

**I have to sign in again every week.** Google does this while the project is in testing.

**I deleted files but my storage didn't change.** Empty the trash on the **Thùng rác** page.

**Some items could not be moved or deleted.** Click your account at the bottom left, then **Nhật ký lỗi…** (Error log) to see why. Often the item belongs to someone else.

**A video won't play.** Your system may not support the format, which is common with MKV and AVI. Download the file and open it in another player.

Something else? [Open an issue](https://github.com/thanhngochoang/drive-manager/issues). Leave out private file names and account details.

## Uninstall

Sign out first: click your account at the bottom left, then **Đăng xuất**.

- **macOS:** move Drive Manager from Applications to the Trash. To remove its settings too, delete `~/Library/Application Support/com.drivemanager.desktop`.
- **Windows:** open **Settings → Apps → Installed apps** and uninstall Drive Manager.

Your files in Google Drive are not affected. You can also remove the app's access from your [Google Account](https://myaccount.google.com/connections).

## Contributing

To build the app yourself or send a change, see the [development guide](docs/development.md).

## License

[MIT](LICENSE)
