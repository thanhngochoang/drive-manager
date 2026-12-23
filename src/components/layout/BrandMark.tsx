import { HardDrivesIcon } from '@phosphor-icons/react';

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-control bg-primary text-on-primary">
      <HardDrivesIcon size={size * 0.6} weight="fill" />
    </span>
  );
}
