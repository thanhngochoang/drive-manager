import { GoogleLogoIcon } from '@phosphor-icons/react';
import { TrustBadges } from '@/components/trust-badges';
import { errorText } from '@/lib/errors';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { AuthLayout } from './components/AuthLayout';
import { PermissionList } from './components/PermissionList';
import { useSignIn } from './hooks/useSignIn';

export function SignInPage() {
  const { expired, waiting, error, signIn, cancel } = useSignIn();
  const expiredText = errorText({ code: 'AuthExpired' });
  return (
    <AuthLayout
      title="Giải phóng Google Drive"
      description="Xem thứ gì đang chiếm chỗ, tìm file trùng và dọn dẹp an toàn."
    >
      {expired && error === null && <Alert tone="warning" title={expiredText.title}>{expiredText.help}</Alert>}
      {error !== null && <Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert>}
      <PermissionList />
      <div className="flex flex-col gap-2">
        <Button
          variant="primary" className="h-11" onClick={signIn} loading={waiting}
          icon={<GoogleLogoIcon size={18} weight="bold" aria-hidden="true" />}
        >
          {waiting ? 'Đang chờ bạn đăng nhập trong trình duyệt…' : 'Đăng nhập với Google'}
        </Button>
        {waiting && <Button variant="ghost" onClick={cancel}>Huỷ</Button>}
      </div>
      <TrustBadges />
    </AuthLayout>
  );
}
