<div align="center">

<img src="src-tauri/icons/128x128.png" width="96" alt="Biểu tượng Drive Manager">

# Drive Manager

**Tìm thứ đang chiếm chỗ trong Google Drive và dọn nó, ngay trên máy tính.**

[![Build](https://github.com/thanhngochoang/drive-manager/actions/workflows/release.yml/badge.svg)](https://github.com/thanhngochoang/drive-manager/actions/workflows/release.yml)
![Nền tảng](https://img.shields.io/badge/macOS%20%7C%20Windows-3b63e3)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24c8db?logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-b7410e?logo=rust&logoColor=white)
[![Giấy phép MIT](https://img.shields.io/badge/license-MIT-2e7d32)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-20232a?logo=react)

[Tính năng](#tính-năng) · [Bắt đầu](#bắt-đầu) · [Hướng dẫn sử dụng](docs/usage.md) · [Bảo mật](#bảo-mật) · [Đóng góp](#đóng-góp)

</div>

![Trang tổng quan: dung lượng đã dùng và những phần có thể dọn](docs/images/overview.jpg)

> *A desktop app (Tauri, Rust, React) that finds large files, duplicates and same-name folders in Google Drive and cleans them up. The interface is in Vietnamese.*

## Tính năng

- **Phân tích dung lượng:** file nặng, folder nặng, sơ đồ cây thư mục.
- **File trùng:** so theo nội dung (MD5), chọn bản giữ lại theo từng file hoặc theo cặp folder.
- **Gộp folder trùng tên:** tự chọn hoặc gộp tất cả, kể cả các folder bên trong.
- **Xem trước:** ảnh (phóng to được), PSD, PDF, văn bản và video.
- **Quản lý:** tìm theo tên, đổi tên, di chuyển, tải xuống, tải lên cả folder.
- **Xoá hàng loạt:** chạy nền, có tiến độ. Mọi thứ vào thùng rác trước.
- **Quét nhanh:** lần sau mở app chỉ hỏi Google phần đã thay đổi.
- **Ba theme:** Sáng, Tối, Dracula.

## Ảnh minh hoạ

Ảnh chụp với dữ liệu mẫu.

| File trùng | Folder trùng tên |
|:---:|:---:|
| ![Các nhóm file giống hệt nội dung](docs/images/duplicates.jpg) | ![Chọn folder cùng tên để gộp](docs/images/same-name-folders.jpg) |
| **Sơ đồ folder, theme Tối** | **Tổng quan, theme Dracula** |
| ![Sơ đồ cây thư mục kèm dung lượng](docs/images/folder-diagram-dark.jpg) | ![Trang tổng quan màu Dracula](docs/images/overview-dracula.jpg) |

<details>
<summary>Xem folder dạng lưới</summary>

![Folder dạng lưới](docs/images/folder-grid.jpg)

</details>

## Bắt đầu

### Cần có

- [Rust](https://rustup.rs/) bản stable
- [Node.js](https://nodejs.org/) 24
- [Công cụ hệ điều hành mà Tauri yêu cầu](https://v2.tauri.app/start/prerequisites/)

### Xem thử giao diện

Dùng dữ liệu mẫu, không cần tài khoản Google:

```bash
git clone https://github.com/thanhngochoang/drive-manager.git
cd drive-manager
npm install
npm run dev
```

Mở <http://localhost:1420> trong trình duyệt.

### Chạy với Google Drive

1. [Tạo Google OAuth client](docs/google-oauth.md) và để file `client_secret_*.json` vào thư mục gốc.
2. Chạy app:

```bash
npm run tauri dev
```

Nên thử với một tài khoản Google phụ trước.

## Đóng gói

```bash
npm run tauri build
```

Bộ cài nằm trong `src-tauri/target/release/bundle/`: `.dmg` trên macOS, `.exe` trên Windows. Mỗi hệ điều hành phải build trên chính nó, hoặc dùng [workflow có sẵn](.github/workflows/release.yml) để GitHub build cả hai.

Bản build chưa được ký số, nên lần đầu mở có thể bị chặn:

- **macOS:** vào **System Settings → Privacy & Security**, bấm **Open Anyway**.
- **Windows:** ở cảnh báo SmartScreen, bấm **More info → Run anyway**.

## Bảo mật

- Đăng nhập OAuth 2.0 trên trang của Google, có PKCE. App không bao giờ nhận mật khẩu.
- Refresh token được mã hoá AES-256-GCM; khoá nằm trong Keychain hoặc Credential Manager.
- Kết nối tới Google chỉ dùng HTTPS với bộ mã 256-bit.
- Bản debug (`npm run tauri dev`) lưu nhật ký lỗi và kết quả quét **không mã hoá** (`log.json`, `scan.json`) để dễ kiểm tra. Bản release luôn mã hoá và tự xoá các file này. Token đăng nhập được mã hoá ở cả hai bản.
- Không có server riêng. Kết quả quét được lưu trên máy, mã hoá AES-256-GCM, và bị xoá khi đăng xuất.
- Giao diện không bao giờ nhận token và không tự chỉ định được đường dẫn trên máy; bạn chọn file bằng hộp thoại của hệ điều hành.

## Cấu trúc source

| Nơi | Vai trò |
|---|---|
| `src/ui` | Control cơ bản, không biết gì về Drive |
| `src/components` | Ghép từ control, dùng chung nhiều màn hình |
| `src/features` | Mỗi màn hình một thư mục; không import lẫn nhau |
| `src/services` | Nơi duy nhất gọi Rust; có bản dữ liệu giả |
| `src/styles/tokens.css` | Màu của các theme Sáng, Tối, Dracula |
| `src-tauri/src/analysis` | Phân tích thuần, không gọi mạng |
| `src-tauri/src/auth`, `drive` | Đăng nhập, mã hoá, Drive API |
| `src-tauri/src/workspace` | Quét, lưu kết quả, xoá, chuyển, hàng đợi tải, phiên đăng nhập |
| `src-tauri/src/media` | Trả từng đoạn video cho trình phát |
| `src-tauri/src/preview` | Đọc PSD, ảnh và văn bản để xem trước |
| `src-tauri/src/transfer` | Tên file an toàn, đọc thư mục trên máy |
| `src-tauri/src/commands.rs`, `transfer_commands.rs` | Lớp mỏng nối giao diện với Rust |

`src/types/drive.ts` và `src-tauri/src/dto.rs` mô tả cùng một kiểu dữ liệu; sửa một bên thì sửa cả bên kia.

## Đóng góp

Báo lỗi và góp ý tại [Issues](https://github.com/thanhngochoang/drive-manager/issues). Khi báo lỗi, đừng đính kèm token, file `client_secret` hay tên file riêng tư.

Muốn sửa code: fork repo, tạo nhánh, rồi mở pull request. Trước khi gửi, chạy:

```bash
npm run lint && npm test
```

```bash
cd src-tauri && cargo test --lib
```

## Giấy phép

[MIT](LICENSE)
