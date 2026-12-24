# User guide

[← README](../README.md)

The app's interface is in Vietnamese. Labels are shown in **bold**, with their meaning in brackets.

## Deleting

- Everything you delete goes to the trash. Google deletes it for good after 30 days. Items in the trash **still use storage**.
- Only **Dọn sạch thùng rác** (Empty trash) deletes permanently, and it empties the whole My Drive trash.
- You can restore items on the **Thùng rác** (Trash) page. A deleted folder is restored as a whole.

## Duplicate files

Open **File trùng** (Duplicates). Files count as duplicates when their content is identical, even with different names. Google Docs, Sheets and Slides can't be compared.

- **Từng file** (By file): one group per file. The copy with the **shortest name** is kept by default, because copies often end in `-001` or `(1)`. If names are equally long, the most recently modified one is kept. Click **Giữ bản này** (Keep this copy) to keep another.
- **Cặp folder** (Folder pairs): groups duplicates by the two folders they are in. Click **Giữ folder này** (Keep this folder) to select all the copies in the other one.
- **Folder trùng tên** (Same-name folders): see below.

Right before deleting, the app checks with Google that the copy you keep still exists and hasn't changed.

## Merging folders

- **All same-name folders:** on **File trùng → Folder trùng tên**, tick groups or single folders and click **Gộp** (Merge), or click **Tự gộp tất cả** (Merge all).
- **One folder:** right-click it and choose **Gộp folder trùng tên…** (Merge same-name folders).
- **Folders you choose:** select two or more, with the same name or not, click **Gộp**, and pick the one to keep.

Same-name folders inside the merged folders are merged too. The folder with the most items is kept unless you choose another. Files with the same name and content become one; files with the same name but different content are both kept. An old folder goes to the trash only when Google confirms it is empty. A merge can't be undone in the app.

## Browsing

- **Folder** (Folders) shows your folder structure as **Danh sách** (List), **Lưới** (Grid) or **Sơ đồ** (Diagram). Search includes subfolders and ignores accents.
- **Folder nặng** (Large folders) lists the largest first.
- Sort by size, name or date. Numbers in names are sorted by value, so `photo 2` comes before `photo 10`.
- Go back by swiping with two fingers (macOS), with the mouse's back button, `Alt` + `←`, or `⌘[` on macOS.

## Previewing

- Click a file's name to preview images, PSD/PSB, text, PDF and Google Docs (first page only), and video.
- Zoom images with + and −, a pinch, `Ctrl`/`⌘` + scroll, or a double-click. Drag to move around.
- PSD files saved without "Maximize Compatibility" show only a small image. CMYK colors are approximate.
- Right-click → **Thông tin** (Info) shows the type, size, location, dates and more.

## Moving and renaming

- Right-click → **Di chuyển…** (Move). Click **Folder mới** (New folder) to create a folder there.
- Right-click → **Đổi tên…** (Rename). A name already used in the same folder is refused.
- **Ngoài folder của bạn** (Outside your folders) holds your items that sit in other people's folders, and folders synced from a computer. You can move them into your own folders, but they then leave the other person's folder. Turn off syncing on that computer first.
- If Google won't let a folder leave, the app moves your items inside it to a folder of the same name at the destination.

## Downloading and uploading

- Downloads go to your Downloads folder. Change it in the account menu → **Cài đặt…** (Settings). Existing files are never overwritten, and interrupted downloads continue.
- Docs, Sheets and Slides are converted to Word, Excel and PowerPoint.
- Upload with **Tải lên** (Upload) or by dragging files into the window. Folders with the same name are merged and identical files are skipped.
- For a file with the same name but different content, choose **Giữ bản mới hơn** (Keep the newer one) or **Giữ cả hai** (Keep both).

## Background work

- Moving, deleting, restoring and merging run one after another. The bar at the bottom shows progress and what is waiting.
- The app won't close until this work is finished.
- **Nhật ký lỗi…** (Error log) in the account menu lists items that failed, with the reason.
- After the first scan, the app asks Google only for changes. To start over, choose **Quét lại toàn bộ** (Scan everything again) in the account menu.
