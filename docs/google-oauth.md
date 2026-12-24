# Tạo Google OAuth client

[← Về README](../README.md)

App cần một OAuth client của Google để người dùng đăng nhập. Chủ bản build tạo **một lần**; người dùng app không phải làm bước này.

1. Mở [Google Cloud Console](https://console.cloud.google.com/), tạo project mới.
2. Vào **APIs & Services → Library**, tìm **Google Drive API**, bấm **Enable**.
3. Vào **Google Auth Platform**, điền tên app và email. Phần **Audience** chọn **External**.
4. Trong **Data Access**, thêm quyền `https://www.googleapis.com/auth/drive`.
5. Trong **Audience → Test users**, thêm email Google sẽ dùng để thử.
6. Trong **Clients**, tạo client loại **Desktop app**, bấm tải file JSON về.

Khi app ở trạng thái **Testing**, chỉ các test user đăng nhập được và phải đăng nhập lại sau 7 ngày. Muốn phát hành rộng, bạn cần gửi app cho Google xét duyệt vì quyền `drive` thuộc nhóm hạn chế.

## Đưa client vào bản build

Chọn một trong hai cách:

- Để file JSON vừa tải, giữ nguyên tên `client_secret_*.json`, vào thư mục gốc của dự án.
- Đặt biến môi trường `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`. Cách này được ưu tiên nếu có cả hai.

`.gitignore` đã chặn file JSON. Đừng commit hay gửi nó cho người khác.

## Build trên GitHub Actions

Thêm `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` vào **Settings → Secrets and variables → Actions → Repository secrets** của repo.
