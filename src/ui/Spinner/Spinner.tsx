import { CircleNotchIcon } from '@phosphor-icons/react';

export function Spinner({ size = 16 }: { size?: number }) {
  return <CircleNotchIcon size={size} className="animate-spin" aria-hidden="true" />;
}
