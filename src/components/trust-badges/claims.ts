import { KeyIcon, LockKeyIcon, ShieldCheckIcon, type Icon } from '@phosphor-icons/react';

interface TrustClaim {
  icon: Icon;
  title: string;
  detail: string;
}

/** Chỉ thêm cam kết hoặc chứng nhận khi đã có thật và kiểm chứng được. */
export const TRUST_CLAIMS: TrustClaim[] = [
  { icon: ShieldCheckIcon, title: 'OAuth 2.0', detail: 'Đăng nhập trên trang của Google' },
  { icon: KeyIcon, title: 'Không lưu mật khẩu', detail: 'App không bao giờ nhận mật khẩu' },
  { icon: LockKeyIcon, title: 'Mã hoá 256-bit', detail: 'Phiên đăng nhập và kết nối được mã hoá' },
];
