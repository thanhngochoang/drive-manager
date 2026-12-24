# Drive Manager: bản thiết kế

Ngày: 2026-12-23. Trạng thái: đã duyệt.

Ký hiệu: **[Bạn chọn]** là điều người yêu cầu đã quyết định. **[Đề xuất]** là lựa chọn của người thiết kế, có thể sửa.

## 1. Mục đích

Ứng dụng desktop giúp phân tích và dọn Google Drive để không bị đầy bộ nhớ. **[Bạn chọn]** Ai cũng chạy được, kể cả người không rành kỹ thuật, trên macOS và Windows.

Thành công nghĩa là: người dùng mở app, bấm "Đăng nhập với Google", thấy ngay thứ gì chiếm chỗ, và giải phóng được dung lượng mà không lo xoá nhầm.

### Phạm vi

- Đăng nhập Google và xin quyền cần thiết.
- Quét dữ liệu file; xem tổng quan dung lượng.
- Danh sách file nặng và folder nặng.
- Breadcrumb cho biết vị trí file; sơ đồ cây thư mục của Drive.
- Tìm file trùng, giữ bản có tên ngắn nhất (bằng nhau thì bản mới nhất), xoá các bản thừa.
- Xoá hàng loạt (vào thùng rác), hoàn tác, dọn sạch thùng rác.
- Xem trước, di chuyển, tải xuống, tải lên.

### Không làm trong bản đầu

- Shared Drive, đồng bộ, chia sẻ.
- So trùng Google Docs/Sheets/Slides (Google không cung cấp mã kiểm tra nội dung).
- Tự động xoá các file **cùng tên nhưng khác nội dung**.
- Dọn Gmail hoặc Google Photos (chỉ hiển thị phần dung lượng chúng dùng).
- Xoá phiên bản cũ của từng file.
- Nhiều tài khoản cùng lúc, tự cập nhật app, giao diện tiếng Anh.

### Điều không được phép xảy ra

- Xoá vĩnh viễn mà người dùng không biết.
- Xoá hết mọi bản của một nhóm file trùng thông qua màn hình File trùng.
- Token đăng nhập hoặc danh sách file rời khỏi máy đến nơi nào khác ngoài Google.

## 2. Các cách đã cân nhắc

| Cách | Đánh đổi |
|---|---|
| **Tauri [Bạn chọn]** | Dễ dùng, giao diện đẹp, có bộ cài; phần hiển thị viết bằng TypeScript |
| egui | Gần như 100% Rust, một file chạy; khó đạt giao diện SaaS |
| Dòng lệnh | Nhanh nhất để làm; không hợp người dùng phổ thông |

## 3. Công nghệ

- **[Bạn chọn]** Rust + Tauri v2; UI tách component/control rõ ràng, dễ bảo trì; giao diện chuẩn SaaS.
- **[Đề xuất]** React + TypeScript (strict) + Vite + Tailwind CSS. Control phức tạp (dialog, checkbox, tooltip) dựng trên Radix UI để có sẵn hỗ trợ bàn phím.
- **[Đề xuất]** `DataTable` tự viết + TanStack Virtual cho bảng lớn (Rust đã lọc và sắp xếp nên không cần TanStack Table); Phosphor cho icon.
- **[Đề xuất]** Rust: `reqwest` (rustls) và `aes-gcm`; gọi thẳng Drive REST API v3, `tokio`, `serde`, `thiserror`, `keyring`. Không dùng SDK vì tài liệu Google đã đọc không nêu thư viện Rust.

## 4. Cấu trúc source

Rust giữ toàn bộ nghiệp vụ. React chỉ hiển thị và nhận thao tác.

```
drive-manager/
  src/                          # Giao diện
    app/                        # App, định tuyến màn hình, providers
    ui/                         # CONTROL cơ bản, không biết gì về Drive
      Button/  Checkbox/  Dialog/  Badge/  Card/  Input/
      Select/  ProgressBar/  Skeleton/  Toast/  Tooltip/
    components/                 # Ghép từ control, dùng chung nhiều màn hình
      trust-badges/             # TrustBadges
      path-breadcrumb/          # PathBreadcrumb, dùng ở mọi màn hình có file
      layout/                   # AppShell, Sidebar, PageHeader
      data-table/               # DataTable, SortableHeader, SelectionCell
      feedback/                 # EmptyState, ErrorState
      files/                    # FileIcon, FileSize, FileDate
      bulk-actions/             # BulkActionBar, ConfirmTrashDialog
    features/                   # Mỗi màn hình một thư mục
      auth/  overview/  large-files/  folders/
      duplicates/  trash/  scan/
                                # folders/: Folder và Folder nặng, gồm cả sơ đồ (TreeCanvas…)
        # mỗi feature: XxxPage.tsx, components/, hooks/, index.ts
    services/                   # NƠI DUY NHẤT gọi Rust
      driveService.ts           # interface
      tauriDriveService.ts      # bản thật
      mockDriveService.ts       # dữ liệu giả để phát triển và test UI
    types/  lib/  styles/tokens.css
  src-tauri/src/                # Nghiệp vụ
    commands.rs                 # Hàm Tauri mỏng
    workspace/                  # Quét, xoá, khôi phục, phiên đăng nhập
    auth/                       # oauth (PKCE), loopback, token_store, crypto
    drive/                      # client, models, retry
    analysis/                   # large_files, folder_sizes, duplicates + tree, paths (hàm thuần)
    dto.rs  error.rs  lib.rs
```

Quy tắc bảo trì:

1. Phụ thuộc đi một chiều: `features` → `components` → `ui`. Feature không import feature khác.
2. `ui/` không chứa nghiệp vụ và không gọi service.
3. Page chỉ ghép component; logic nằm trong hook. File `.tsx` nên dưới khoảng 200 dòng.
4. Màu, khoảng cách, bo góc lấy từ token; không viết mã màu trong component.
5. `analysis/` không gọi mạng nên test được độc lập.
6. ESLint kiểm tra quy tắc 1, 2 bằng giới hạn import.

## 5. Giao diện

Phong cách tối giản: nền sáng, thẻ trắng, viền mảnh, ít đổ bóng, mỗi màn hình một nút chính.

**[Bạn chọn]** Có thêm theme tối Dracula. Người dùng chọn ở menu tài khoản cuối sidebar: Theo hệ thống (mặc định, dùng Sáng hoặc Tối), Sáng, Tối, Dracula; lựa chọn được nhớ trên máy. Mỗi theme là một khối biến CSS trong `styles/tokens.css`, nên thêm theme không phải sửa component. Màu xám gốc `#6272A4` của Dracula không đủ tương phản cho chữ nên dùng bản sáng hơn.

| Token | Sáng | Tối | Dracula |
|---|---|---|---|
| primary | `#2563EB` | `#60A5FA` | `#BD93F9` |
| on-primary | `#FFFFFF` | `#0F172A` | `#21222C` |
| background | `#F8FAFC` | `#0B1220` | `#282A36` |
| card | `#FFFFFF` | `#131C2E` | `#313442` |
| sidebar | `#FFFFFF` | `#131C2E` | `#21222C` |
| foreground | `#0F172A` | `#F1F5F9` | `#F8F8F2` |
| muted-foreground | `#475569` | `#A3B1C6` | `#B6BBD8` |
| border (trang trí) | `#E2E8F0` | `#26334A` | `#44475A` |
| border-control | `#64748B` | `#7C8CA5` | `#8A93BD` |
| destructive | `#DC2626` | `#F87171` | `#FF5555` |
| destructive-text | `#DC2626` | `#F87171` | `#FF7B7B` |
| on-destructive | `#FFFFFF` | `#0F172A` | `#21222C` |
| warning | `#B45309` | `#FBBF24` | `#FFB86C` |
| success | `#15803D` | `#4ADE80` | `#50FA7B` |

- Font **Be Vietnam Pro**, đóng gói trong app, không tải từ mạng. Cỡ 12/14/16/20/28; bảng dùng 14. Số dùng dạng đều cột.
- Khoảng cách theo bội số 4px. Control cao 36px, hàng bảng 48px (56px khi có breadcrumb), bo góc 8px, thẻ 12px.
- Chuyển động 150-200ms, tắt khi hệ thống bật giảm chuyển động.
- Chữ đạt tương phản 4,5:1, có viền focus, dùng được hoàn toàn bằng bàn phím, không dùng màu làm tín hiệu duy nhất.
- Cửa sổ mặc định 1200×800, tối thiểu 900×600.

```
┌───────────────┬──────────────────────────────────────────────┐
│ Drive Manager │ File nặng                       [Quét lại]   │
│               │ 1.284 file, tổng 11,6 GB                     │
│ Tổng quan     │ [Tìm theo tên…]  [Loại ▾]  [Từ 100 MB ▾]     │
│ File nặng  ●  │ ┌──────────────────────────────────────────┐ │
│ Folder        │ │☐ Tên              Dung lượng ↓  Sửa lúc   │ │
│ Folder nặng   │ │☑ video-cuoi.mp4       2,1 GB  12/03/2023 │ │
│ File trùng    │ │  Drive của tôi › Video › Đám cưới        │ │
│ Thùng rác     │ │☐ backup-2022.zip      1,4 GB  05/11/2022 │ │
│               │ │  Drive của tôi › Sao lưu                 │ │
│               │ └──────────────────────────────────────────┘ │
│ 13,2 / 15 GB  │ ┌──────────────────────────────────────────┐ │
│ ███████████░  │ │ Đã chọn 1, 2,1 GB [Bỏ chọn] [Vào thùng rác]│ │
│ ten@gmail.com │ └──────────────────────────────────────────┘ │
└───────────────┴──────────────────────────────────────────────┘
```

| Màn hình | Nội dung |
|---|---|
| Đăng nhập | Giải thích quyền cần xin và lý do, một nút đăng nhập |
| Tổng quan | Thanh dung lượng chia: file Drive, thùng rác, Gmail và Photos, còn trống. Thẻ "Có thể dọn": file trùng, thùng rác, file nặng; bấm để đến màn hình tương ứng |
| File nặng | Tìm, lọc loại và ngưỡng (mặc định tất cả), sắp xếp, chọn nhiều, mở trên Drive |
| Folder nặng | Tổng dung lượng gồm folder con, số file, đường dẫn; bấm để đi vào trong, có breadcrumb |
| Folder | Đi qua cấu trúc thư mục, xếp theo tên; xem dạng danh sách, lưới hoặc sơ đồ; tìm theo tên ở mọi cấp bên trong folder đang mở |
| File trùng | Từng nhóm, nhãn "Giữ lại" ở một bản; nút "Chọn tất cả bản thừa" |
| Thùng rác | Danh sách, khôi phục, "Dọn sạch thùng rác" |

### Breadcrumb vị trí file

**[Bạn chọn]** Người dùng luôn biết file nằm ở đâu.

- Trong danh sách (file nặng, file trùng, thùng rác): dòng nhỏ dưới tên file, ví dụ `Drive của tôi › Video › Đám cưới`. Bấm một đoạn để mở folder đó trong màn hình Folder nặng.
- Trên đầu màn hình Folder và Folder nặng: vị trí đang xem.
- Đường dẫn dài thì gộp đoạn giữa thành `…`, bấm để mở danh sách các đoạn bị ẩn. Luôn giữ đoạn đầu và folder chứa file; di chuột hoặc focus để xem đầy đủ.
- Với file trùng, breadcrumb giúp phân biệt các bản giống tên; hộp xác nhận xoá cũng hiện vị trí.
- Mục có folder cha không đọc được thì bắt đầu bằng `Ngoài folder của bạn`.
- Rust dựng sẵn danh sách đoạn (`id`, `name`); giao diện không tự ghép đường dẫn.

### Sơ đồ thư mục

**[Bạn chọn]** Một kiểu xem của màn hình Folder, vẽ cây bắt đầu từ folder đang mở, từ trái sang phải.

- Mỗi ô ghi tên, tổng dung lượng và thanh tỉ lệ so với folder cha; thứ tự theo ô Sắp xếp.
- Ban đầu mở folder đang xem và các folder cấp 1. Bấm ô để mở hoặc thu nhánh; dữ liệu con lấy từ Rust khi cần.
- Mỗi folder hiện 8 mục đầu (folder và file); phần còn lại gộp thành ô `Còn N mục, X GB`, bấm để hiện thêm 20. Nhờ vậy Drive lớn vẫn mượt.
- Thanh công cụ: phóng to, thu nhỏ, vừa màn hình, thu gọn tất cả. Kéo để di chuyển, hoặc dùng thanh cuộn.
- Chọn một ô thì breadcrumb cập nhật và hiện nút `Mở folder`, `Mở trên Drive`, `Vào thùng rác` (vẫn qua hộp xác nhận chung).
- Bàn phím theo mẫu cây chuẩn (`role="tree"`): mũi tên để di chuyển, mở và thu; Enter để chọn.
- Bố cục tính bằng `d3-hierarchy`; ô và đường nối là component React riêng, màu lấy từ token. Nội dung sơ đồ cũng xem được dạng danh sách.

Mọi màn hình dữ liệu có đủ trạng thái: đang tải, trống, lỗi kèm nút thử lại. Dung lượng hiển thị theo 1 GB = 1024³ byte.

## 6. Hoạt động

### Đăng nhập

- OAuth 2.0 cho app desktop: mở trình duyệt hệ thống, PKCE S256, kiểm tra `state`, nhận kết quả tại `http://127.0.0.1:<cổng ngẫu nhiên>`, hết hạn chờ sau 5 phút, huỷ được.
- Quyền duy nhất: `https://www.googleapis.com/auth/drive`, vì cần xoá file do app khác tạo.
- Refresh token được mã hoá và lưu trên máy (xem mục Bảo mật). Access token chỉ ở bộ nhớ Rust; giao diện không bao giờ nhận token.
- Đăng xuất: thu hồi token với Google và xoá khỏi máy. Mất mạng thì vẫn xoá trên máy và báo rõ chưa thu hồi được.
- Refresh token hết hạn: về màn hình đăng nhập kèm lời giải thích.

### Bảo mật

**[Bạn chọn]** OAuth 2.0, không lưu mật khẩu, mã hoá 256-bit, chứng nhận ESOF.

| Cam kết | Cách thực hiện để cam kết là đúng |
|---|---|
| OAuth 2.0 | Đăng nhập trên trang của Google bằng trình duyệt hệ thống, có PKCE |
| Không lưu mật khẩu | App không có ô nhập mật khẩu và không bao giờ nhận mật khẩu Google |
| Mã hoá 256-bit | Refresh token mã hoá AES-256-GCM, nonce ngẫu nhiên mỗi lần ghi; khoá 256-bit ngẫu nhiên nằm trong Keychain hoặc Credential Manager, tách khỏi file đã mã hoá. Kết nối với Google chỉ cho phép bộ mã TLS có khoá 256-bit |

- Component `TrustBadges` hiển thị ba cam kết trên ở màn hình đăng nhập và phần Giới thiệu, đọc từ một danh sách cấu hình.
- **ESOF Shield Certified:** chưa hiển thị. Đây là chứng nhận bên ngoài cấp sau khi đánh giá; hiển thị khi chưa có là thông tin sai với người dùng. Khi chủ dự án có chứng nhận, thêm một mục vào danh sách kèm liên kết xác minh.
- Giao diện chạy với CSP chặt, không tải nội dung từ xa, chỉ mở các quyền Tauri cần dùng.

### Client OAuth

Chủ dự án tạo client loại Desktop một lần. Client ID/secret lấy lúc build từ biến môi trường hoặc file `client_secret_*.json` (đã bị chặn khỏi git), không ghi vào source. Google xác định app desktop không giữ được bí mật, nên an toàn dựa vào PKCE, không dựa vào secret này. Thiếu cấu hình thì app hiện hướng dẫn thay vì lỗi khó hiểu.

Chế độ "Testing" làm phiên đăng nhập hết hạn sau 7 ngày. Phát hành rộng cần chủ dự án gửi Google xét duyệt vì quyền `drive` thuộc nhóm hạn chế; kết quả không chắc chắn. Google yêu cầu đánh giá bảo mật với app truy cập dữ liệu hạn chế qua server; app này không có server, nhưng việc có được miễn hay không cần Google xác nhận.

Bản phát hành dùng chung một client của chủ dự án; người dùng không phải tự tạo client.

### Quét

- Gọi `about.get` lấy tài khoản, dung lượng; tài khoản không giới hạn thì không hiện phần còn trống.
- Gọi `files.list` cho mọi mục người dùng **sở hữu**, gồm cả mục trong thùng rác, theo trang tối đa 1000. Chỉ lấy trường cần dùng.
- Báo tiến độ qua Tauri `Channel`; huỷ được. Quét lỗi hoặc bị huỷ thì giữ kết quả hoàn chỉnh trước đó, không hiển thị kết quả dở dang.
- Mục tiêu: dùng mượt với 100.000 file. Khi quét, hiện số file đã đọc và dung lượng tạm tính.
- Lần quét đầu chia theo thời gian tạo và đọc tối đa 8 luồng song song.
- Kết quả lưu ra đĩa, mã hoá AES-256-GCM bằng khoá trong Keychain hoặc Credential Manager; xoá khi đăng xuất hoặc đăng nhập lại. Mở app thì hiện ngay kết quả này, rồi dùng `changes.list` lấy phần thay đổi. Không dùng được thì tự quét lại toàn bộ.
- Rust lọc, sắp xếp và trả dữ liệu theo trang, để giao diện không phải nhận toàn bộ danh sách.

### Phân tích

- **Dung lượng:** dùng `quotaBytesUsed`, là phần thực sự tính vào hạn mức. Số này có thể lớn hơn kích thước file vì gồm cả phiên bản cũ được giữ lại; giao diện có tooltip giải thích. Thanh tổng quan và số thùng rác dùng số liệu của `about.get`; danh sách dùng số quét được. Gmail và Photos chỉ hiện gộp, vì Google không tách riêng.
- **Folder:** cộng đệ quy file chưa nằm trong thùng rác; có chống vòng lặp; không đi theo shortcut. File có folder cha không thuộc người dùng nằm trong nhóm "Ngoài folder của bạn".
- **File trùng:** cùng `md5Checksum` và cùng `size`, lớn hơn 0 byte, chưa ở thùng rác; tên khác nhau vẫn tính là trùng. Giữ bản có tên ngắn nhất, vì bản sao thường có thêm đuôi như "-001"; nếu bằng nhau thì xét `modifiedTime` mới nhất, `createdTime`, rồi `id`. Người dùng đổi được bản giữ lại. Luôn phải giữ ít nhất một bản, và Rust kiểm tra lại điều này.

### Xoá

1. Người dùng chọn; hộp xác nhận nêu số mục, dung lượng, và cảnh báo nếu có file đang chia sẻ hoặc có folder (mọi thứ của bạn bên trong cũng vào thùng rác).
2. Nếu chọn cả folder và mục bên trong, chỉ xử lý folder và không cộng dung lượng hai lần.
3. Với file trùng: ngay trước khi xoá, gọi Drive kiểm tra bản giữ lại vẫn tồn tại, chưa ở thùng rác, và MD5 không đổi. Không đạt thì bỏ qua cả nhóm và báo lý do.
4. Chuyển vào thùng rác bằng `files.update` với `trashed=true`, tối đa 4 yêu cầu song song. Mục có `canTrash=false` không chọn được.
5. Báo số thành công, số lỗi, lý do từng mục lỗi, và nút **Hoàn tác** cho các mục vừa xoá. Hoàn tác áp dụng cho đúng các mục đã chọn trong lần xoá gần nhất, trong phiên đang mở; mục đã nằm trong thùng rác từ trước không bị khôi phục riêng. Mục không khôi phục được thì báo lý do.
6. Cập nhật kết quả đang giữ và dung lượng; nhắc rằng thùng rác vẫn chiếm chỗ.

**Dọn sạch thùng rác** dùng `files.emptyTrash`, xoá toàn bộ thùng rác My Drive, không chỉ mục vừa xoá qua app. Hộp xác nhận màu đỏ yêu cầu tích "Tôi hiểu không thể khôi phục". Đây là thao tác xoá vĩnh viễn duy nhất của app. Không có xoá vĩnh viễn từng file. Google có thể cần thời gian để cập nhật dung lượng sau đó.

### Xem trước

Thứ tự: văn bản, ảnh thu nhỏ lớn của Google, ảnh gốc, ảnh ghép sẵn của PSD/PSB, rồi mới báo không xem được. PSD chỉ tải phần ảnh ghép, không tải các layer. Ảnh chuyển sang giao diện dưới dạng data URL, nên CSP không phải nới.

### Phát video

Thẻ `<video>` hỏi từng đoạn qua giao thức riêng `media`; Rust giữ một kết nối `Range` mở và đọc liên tục về phía trước (tối đa 32 MB), dữ liệu về tới đâu đưa cho trình phát tới đó; tua ra ngoài phần đã tải mới mở kết nối khác (tối đa 3). Giữ tối đa 96 MB gần nhất trong RAM, đóng hộp xem trước thì trả lại hết. Khung hình bìa tải song song, không chặn trình phát. Không dùng ffmpeg, không chuyển mã, không ghi video xuống đĩa, token không ra khỏi Rust. Chỉ phục vụ video có trong kết quả quét. Định dạng không hỗ trợ thì mời tải về.

### Hàng đợi

Di chuyển, xoá và khôi phục chạy nền, lần lượt theo thứ tự bấm. Hộp thoại đóng ngay khi xác nhận; thanh dưới cùng hiện số mục đã xong trên tổng số và các việc đang chờ, bỏ được việc chưa chạy. Mục đang nằm trong hàng đợi không chọn lại được. Còn việc trong hàng đợi thì chưa cho dọn sạch thùng rác.

### Dạng lưới

Folder và Folder nặng đều có kiểu xem **Danh sách** và **Lưới**. Lưới dùng ảnh thu nhỏ của Google, chỉ tải cho các ô đang thấy; không có ảnh thì hiện biểu tượng. App nhớ kiểu xem đã chọn.

### Thứ tự trong folder

Theo dung lượng, tên hoặc ngày sửa. Folder mặc định theo tên, Folder nặng mặc định nặng nhất trước; mỗi trang nhớ riêng. Tên so số theo giá trị và không phân biệt dấu, chữ hoa. Theo tên hoặc ngày thì folder đứng trước file.

### Di chuyển

Chuột phải hoặc nút **Di chuyển** mở hộp chọn folder. Rust kiểm tra quyền, chặn chuyển folder vào chính nó. Mục đang ở folder của người khác có cảnh báo và không có hoàn tác.

### Gộp folder trùng tên

- Phạm vi: folder được bấm, các folder cùng tên trong cùng folder cha, và mọi tầng bên trong. Tên so theo chuẩn Unicode NFC, phân biệt hoa thường.
- Giữ folder có nhiều mục nhất, bằng nhau thì giữ cái tạo trước. `analysis/merging.rs` chỉ tính kế hoạch; `workspace/combine.rs` thực hiện: chuyển mục, xử lý file giống hệt, rồi dọn folder trống từ trong ra ngoài.
- Trước khi chuyển, hỏi lại Drive rằng folder được giữ chưa bị xoá. File trùng tên chỉ vào thùng rác khi MD5 và dung lượng hiện tại vẫn khớp; đã khác thì chuyển sang và giữ cả hai.
- Folder cũ chỉ vào thùng rác khi Drive trả về không còn mục nào, kể cả file của người khác. Còn mục thì giữ folder và báo lỗi.
- Không gộp folder đồng bộ từ máy tính, vì file trên máy đó có thể bị xoá theo.

- Gộp tự chọn: tick từ hai folder trở lên, khác tên hay khác chỗ đều được, rồi chọn folder giữ lại. Từ chối nếu một folder nằm trong folder khác cũng được chọn.
- Tab **Folder trùng tên** ở trang File trùng: liệt kê mọi nhóm folder cùng tên trong cùng một folder. Gộp các folder được tick, hoặc tự gộp tất cả; folder giữ lại đổi được. Nhiều nhóm gộp trong một lệnh; nhóm nằm trong nhóm khác được gộp cùng nhóm ngoài. Luôn có hộp thoại xác nhận.

### Đổi tên

- Từ chối tên đã có trong cùng folder (so file với file, folder với folder) theo kết quả quét. Nhắc khi tên mới mất phần đuôi.

### Phóng to ảnh

- Mức 100% là vừa khung, tối đa 800%. Khi phóng to thì tải thêm ảnh 4096 px từ Google một lần; không có thì dùng tiếp ảnh 1600 px.

### Tải xuống và tải lên

- Hàng đợi chạy nền, tối đa 6 file cùng lúc, độc lập với quét và xoá. Mỗi mục có tiến độ, huỷ, thử lại; thử lại chỉ chạy các file chưa xong.
- Tải xuống ghi vào file `.part`, tải tiếp bằng `Range` khi mất mạng, không ghi đè. Tên file được làm sạch cho cả hai hệ điều hành.
- Tải lên dùng phiên resumable, mỗi lần 8 MB, và chỉ gửi tới máy chủ Google. Bỏ qua liên kết tượng trưng và file hệ thống.
- Thư mục tải về nằm trong Cài đặt, mặc định là Downloads; app không hỏi lại mỗi lần tải. Yêu cầu tải trùng bị bỏ qua.
- Đường dẫn chọn trong hộp thoại hệ thống hoặc kéo thả. Giao diện chỉ hiện thư mục tải về, không gửi đường dẫn nào cho Rust. Đóng cửa sổ hoặc thoát khi đang tải thì app hỏi lại; khi còn việc di chuyển, xoá hoặc khôi phục thì app từ chối đóng.
- Tải lên gộp vào folder trùng tên của người dùng. File trùng tên và giống MD5 thì bỏ qua; khác nội dung thì giữ bản mới hơn hoặc giữ cả hai, theo lựa chọn của người dùng.

### Quay lại

App nhớ các trang đã mở kèm bộ lọc và vị trí cuộn. WebView của macOS không phân biệt nút lùi với nút giữa, nên Rust nghe hai nút này từ hệ thống.

### Lỗi

- Lỗi tạm thời (429, 5xx, 403 do vượt tốc độ): thử lại tối đa 5 lần, giãn cách tăng dần, tôn trọng `Retry-After`.
- 401: làm mới token một lần rồi thử lại.
- Rust trả lỗi có mã (`AuthExpired`, `Offline`, `RateLimited`, `PermissionDenied`, `NotFound`, `Unknown`); giao diện đổi thành câu tiếng Việt kèm cách xử lý.
- Log không chứa token hoặc tên file.

## 7. Kiểm thử và phát hành

- **Bảo mật:** test mã hoá và giải mã token, dữ liệu bị sửa thì từ chối, file lưu không chứa token dạng đọc được, TLS chỉ có bộ mã 256-bit.
- **Rust:** unit test cho phân tích, đường dẫn, cây thư mục (gồm vòng lặp và folder cha bị thiếu) và quy tắc chọn bản giữ lại; test với server giả cho phân trang, thử lại, làm mới token, xoá lỗi một phần, huỷ quét.
- **Giao diện:** Vitest + Testing Library cho control và luồng chọn, xác nhận, hoàn tác, dùng `mockDriveService`.
- **Thử tay với Drive thật** cần client OAuth và tài khoản của chủ dự án; nên dùng tài khoản thử trước.
- **Đóng gói:** `.dmg` cho macOS, bộ cài NSIS `.exe` cho Windows, build bằng GitHub Actions trên từng hệ điều hành. Phát hành bằng tay: chạy workflow Prepare release, merge PR `release/vX.Y.Z`, GitHub tạo bản nháp, người quản lý thử rồi mới công bố. Bản đầu chỉ có chữ ký ad-hoc, chưa có chứng chỉ, nên macOS có thể chặn mở và Windows sẽ cảnh báo; README hướng dẫn cách mở. Muốn người phổ thông cài dễ dàng thì cần ký số trước khi phát hành rộng.
- Kèm README tiếng Việt: tạo OAuth client từng bước, chạy thử, build.

Hoàn thành khi: test đạt, bản macOS build và mở được, workflow Windows có sẵn. Bản Windows chỉ được coi là đã kiểm chứng khi đã chạy thật trên Windows.

## 8. Để người làm quyết định

Phiên bản thư viện cụ thể, tên hàm và kiểu dữ liệu, cách quản lý trạng thái React, nội dung chữ chi tiết, biểu tượng app.
