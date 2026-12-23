import { Alert } from '@/ui/Alert';
import { AuthLayout } from './components/AuthLayout';

export function NotConfiguredPage() {
  return (
    <AuthLayout title="Chưa thể đăng nhập" description="Bản cài này thiếu cấu hình Google OAuth client.">
      <Alert tone="info" title="Nếu bạn là người dùng">Hãy tải bản phát hành chính thức hoặc liên hệ người phát hành.</Alert>
      <Alert tone="info" title="Nếu bạn là người phát triển">
        Tạo OAuth client loại Desktop trong Google Cloud, để file client_secret_*.json vào thư mục drive-manager rồi build lại. README có hướng dẫn chi tiết.
      </Alert>
    </AuthLayout>
  );
}
