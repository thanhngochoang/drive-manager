# Hướng dẫn sử dụng

[← Về README](../README.md)

## Xoá hoạt động thế nào

- Mọi thao tác xoá đều đưa vào thùng rác; Google tự xoá sau 30 ngày. File trong thùng rác **vẫn chiếm dung lượng**.
- Chỉ **Dọn sạch thùng rác** là xoá vĩnh viễn, và nó xoá toàn bộ thùng rác My Drive.
- Trang **File trùng** nhóm được theo **Từng file** hoặc **Cặp folder**. Với cặp folder, bấm **Giữ folder này** để chọn hết bản trùng ở folder kia.
- App mặc định giữ bản có **tên ngắn nhất**, vì bản sao thường có thêm đuôi như `-001` hoặc `(1)`. Tên dài bằng nhau thì giữ bản sửa gần nhất. Bạn đổi được bằng **Giữ bản này**.
- File trùng là file giống hệt nội dung (MD5 và kích thước), kể cả khác tên. App hỏi lại Drive ngay trước khi xoá để chắc rằng bản giữ lại vẫn còn và chưa bị sửa.

## Quét, xem trước, chuyển và tải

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
