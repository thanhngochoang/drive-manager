import { TRUST_CLAIMS } from './claims';

export function TrustBadges() {
  return (
    <ul aria-label="Cam kết bảo mật" className="grid grid-cols-3 gap-4">
      {TRUST_CLAIMS.map(({ icon: Glyph, title, detail }) => (
        <li key={title} className="flex flex-col items-center gap-1 text-center">
          <Glyph size={22} className="text-success" aria-hidden="true" />
          <span className="font-medium">{title}</span>
          <span className="text-xs text-muted-foreground">{detail}</span>
        </li>
      ))}
    </ul>
  );
}
