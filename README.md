# Drive Manager

Ứng dụng desktop (macOS, Windows) phân tích và dọn dẹp Google Drive: file nặng, folder nặng, sơ đồ thư mục, file trùng, xoá hàng loạt, thùng rác, xem trước (cả PSD), di chuyển, tải xuống và tải lên.

## 1. Tạo Google OAuth client (chủ dự án làm một lần)

1. Mở [Google Cloud Console](https://console.cloud.google.com/), tạo project mới.
2. Vào **APIs & Services → Library**, tìm **Google Drive API**, bấm **Enable**.
3. Vào **Google Auth Platform**, điền tên app và email. Phần **Audience** chọn **External**.
4. Trong **Data Access**, thêm quyền `https://www.googleapis.com/auth/drive`.
5. Trong **Audience → Test users**, thêm email Google sẽ dùng để thử.
6. Trong **Clients**, tạo client loại **Desktop app**, bấm tải file JSON về.

Khi app ở trạng thái **Testing**, chỉ các test user đăng nhập được và phải đăng nhập lại sau 7 ngày. Muốn phát hành rộng, bạn cần gửi app cho Google xét duyệt vì quyền `drive` thuộc nhóm hạn chế.

## 2. Chạy thử

Cần có [Rust](https://rustup.rs/), Node.js 24, cùng [công cụ hệ điều hành mà Tauri yêu cầu](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
```

Chỉ xem giao diện với dữ liệu giả, không cần client:

```bash
npm run dev
```

Chạy app thật: tải file JSON của client ở bước 6, để nguyên tên `client_secret_*.json` trong thư mục `drive-manager`, rồi chạy:

```bash
npm run tauri dev
```

Bản build tự đọc file này. Nếu có đặt biến môi trường `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` thì chúng được ưu tiên. `.gitignore` đã chặn file JSON; đừng gửi nó cho người khác.

Nên thử với một tài khoản Google phụ trước.

## 3. Đóng gói

Với file JSON hoặc biến môi trường như trên, chạy:

```bash
npm run tauri build
```

Bộ cài nằm trong `src-tauri/target/release/bundle/`: `.dmg` trên macOS, `.exe` trên Windows. Mỗi hệ điều hành phải build trên chính nó. `.github/workflows/release.yml` build cả hai; hãy thêm `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` vào **Repository secrets**. Workflow này chạy khi thư mục `drive-manager` là gốc của repository.

Bản build chưa được ký số:

- **macOS:** nếu bị chặn khi mở, vào **System Settings → Privacy & Security** và bấm **Open Anyway**.
- **Windows:** ở cảnh báo SmartScreen, bấm **More info → Run anyway**.

Trước khi phát hành cho nhiều người, nên ký số cả hai bản.

## 4. Bảo mật

- Đăng nhập OAuth 2.0 trên trang của Google, có PKCE. App không bao giờ nhận mật khẩu.
- Refresh token được mã hoá AES-256-GCM; khoá nằm trong Keychain hoặc Credential Manager.
- Kết nối tới Google chỉ dùng HTTPS với bộ mã 256-bit.
- Bản debug (`npm run tauri dev`) lưu nhật ký lỗi và kết quả quét **không mã hoá** (`log.json`, `scan.json`) để dễ kiểm tra. Bản release luôn mã hoá và tự xoá các file này. Token đăng nhập được mã hoá ở cả hai bản.
- Không có server riêng. Kết quả quét được lưu trên máy, mã hoá AES-256-GCM, và bị xoá khi đăng xuất.
- Giao diện không bao giờ nhận token và không tự chỉ định được đường dẫn trên máy; bạn chọn file bằng hộp thoại của hệ điều hành.

## 5. Xoá hoạt động thế nào

- Mọi thao tác xoá đều đưa vào thùng rác; Google tự xoá sau 30 ngày. File trong thùng rác **vẫn chiếm dung lượng**.
- Chỉ **Dọn sạch thùng rác** là xoá vĩnh viễn, và nó xoá toàn bộ thùng rác My Drive.
- Trang **File trùng** nhóm được theo **Từng file** hoặc **Cặp folder**. Với cặp folder, bấm **Giữ folder này** để chọn hết bản trùng ở folder kia.
- App mặc định giữ bản có **tên ngắn nhất**, vì bản sao thường có thêm đuôi như `-001` hoặc `(1)`. Tên dài bằng nhau thì giữ bản sửa gần nhất. Bạn đổi được bằng **Giữ bản này**.
- File trùng là file giống hệt nội dung (MD5 và kích thước), kể cả khác tên. App hỏi lại Drive ngay trước khi xoá để chắc rằng bản giữ lại vẫn còn và chưa bị sửa.

## 6. Quét, xem trước, chuyển và tải

- **Quét:** lần đầu đọc toàn bộ bằng nhiều yêu cầu song song. Các lần sau app mở ngay kết quả đã lưu rồi chỉ hỏi Google phần thay đổi. Cần làm lại từ đầu thì chọn **Quét lại toàn bộ** trong menu tài khoản.
- **Xem trước:** ảnh, PSD/PSB, văn bản; PDF và Google Docs chỉ hiện trang đầu. PSD lưu không có "Maximize Compatibility" chỉ có ảnh thu nhỏ. Màu CMYK là gần đúng.
- **Thùng rác:** bấm tên file để xem trước, bấm folder đã xoá để xem bên trong. Khôi phục theo cả folder.
- **Phóng to ảnh:** trong hộp xem trước, dùng nút + và −, chụm hai ngón, Ctrl/Cmd + cuộn hoặc bấm đúp. Kéo ảnh để xem chỗ khác. Khi phóng to, app tải bản tối đa 4096 px từ Google.
- **Thông tin:** chuột phải → **Thông tin**, hoặc nút trong hộp xem trước: loại, dung lượng, vị trí, ngày tạo/sửa, kích thước ảnh, độ dài và tốc độ bit của video, mã MD5.
- **Video:** phát bằng trình phát HTML5 có sẵn, tải từng đoạn nên tua được ngay. Định dạng nào hệ điều hành không hỗ trợ (thường là MKV, AVI) thì cần tải về.
- **Di chuyển:** chuột phải → **Di chuyển…**. Bấm **Folder mới** trong hộp thoại để tạo folder tại chỗ đang mở. Mục trong "Ngoài folder của bạn" cũng chuyển được, nhưng sẽ rời khỏi folder của người khác. Folder trong mục **Máy tính** của Drive (đồng bộ từ máy tính) cũng nằm ở nhóm này; hãy ngắt đồng bộ trên máy đó trước khi chuyển. Nếu Google không cho rút một folder ra, app chuyển các mục của bạn bên trong sang folder cùng tên ở nơi đến (chưa có thì tạo mới), nên bị ngắt giữa chừng thì chuyển lại là tiếp tục được; folder cũ vẫn ở chỗ cũ. 
- **Gộp folder:** chuột phải vào folder → **Gộp folder trùng tên…**. App gộp folder đó với các folder cùng tên nằm cạnh, và mọi folder cùng tên ở bên trong. Folder có nhiều mục nhất được giữ. File trùng tên và giống hệt nội dung còn một bản, khác nội dung thì giữ cả hai. Folder cũ chỉ vào thùng rác khi Drive xác nhận đã trống.
- **Gộp folder tự chọn:** tick từ hai folder trở lên, cùng tên hay khác tên, rồi bấm **Gộp**. Chọn folder muốn giữ lại; tên và chỗ nằm theo folder đó.
- **Gộp mọi folder trùng tên:** trang **File trùng** → **Folder trùng tên** liệt kê các nhóm folder cùng tên trong cùng một folder. Tick nhóm hoặc từng folder rồi bấm **Gộp**, hoặc bấm **Tự gộp tất cả**.
- **Đổi tên:** chuột phải → **Đổi tên…**. App không cho đặt trùng tên với folder hoặc file khác trong cùng folder.
- **Xem folder dạng lưới:** trong Folder hoặc Folder nặng, chọn **Lưới** để thấy ảnh thu nhỏ do Google tạo cho ảnh, video, PDF…; file Google không có ảnh thì hiện biểu tượng. Chỉ tải ảnh của các ô đang thấy.
- **Folder:** đi qua cấu trúc thư mục, xếp theo tên, xem dạng **Danh sách**, **Lưới** hoặc **Sơ đồ** (cây bắt đầu từ folder đang mở). Ô tìm theo tên tìm cả trong folder con, không cần gõ dấu. **Folder nặng** có Danh sách và Lưới, xếp nặng nhất trước.
- **Sắp xếp trong folder:** theo dung lượng, tên hoặc ngày sửa; mỗi trang nhớ lựa chọn riêng. Xếp theo tên thì so số theo giá trị, nên `ảnh 2` đứng trước `ảnh 10`; folder đứng trước file.
- **Hàng đợi:** di chuyển, xoá và khôi phục chạy nền lần lượt theo thứ tự bấm. Thanh dưới cùng hiện số mục đã xong trên tổng số (folder xử lý nguyên khối tính là một mục) và các việc đang chờ, bỏ được việc chưa chạy. Còn việc trong hàng đợi thì app không cho đóng cửa sổ hay thoát (kể cả `⌘Q`), và chưa cho dọn sạch thùng rác.
- **Nhật ký lỗi:** menu tài khoản → **Nhật ký lỗi…** ghi lại các mục không xoá, khôi phục hoặc chuyển được, kèm lý do. Lưu mã hoá trên máy, giữ 500 dòng gần nhất và bị xoá khi đăng xuất.
- **Tải xuống:** lưu thẳng vào thư mục tải về, mặc định là Downloads. Đổi trong menu tài khoản → **Cài đặt…**. App không ghi đè file có sẵn. Docs, Sheets, Slides được đổi sang Word, Excel, PowerPoint. Mất mạng thì tự tải tiếp. File đang tải, hoặc đã tải vào cùng folder và chưa đổi trên Drive, sẽ không bị tải lần nữa trong lúc app còn mở.
- **Tải lên:** nút **Tải lên** hoặc kéo thả vào cửa sổ. Folder trùng tên được gộp vào nhau, file giống hệt không tải lại. File trùng tên nhưng khác nội dung thì theo lựa chọn trong hộp tải lên: **Giữ bản mới hơn** (thay nội dung file trên Drive, hoặc không tải nếu bản trên máy cũ hơn) hoặc **Giữ cả hai**. App chỉ gộp với mục của bạn, không thay file của người khác. Đóng app thì các file đang tải dở dừng lại.
- **Quay lại:** vuốt ngang hai ngón trên touchpad (macOS; mũi tên kéo ra từ mép cửa sổ, đổi màu là nhả tay sẽ chuyển trang, kéo ngược lại để huỷ), nút lùi/tiến trên chuột, `Alt` + `←`/`→`, hoặc `⌘[` và `⌘]` trên macOS.

## 7. Cấu trúc source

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

## 8. Kiểm tra

```bash
npm run lint && npm test
```

```bash
cd src-tauri && cargo test --lib
```
