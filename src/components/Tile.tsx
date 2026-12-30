import type { KeyboardEvent, ReactNode } from 'react';
import type { ColorToken } from '../widgets/tileContract';

const TOKENS: Partial<Record<ColorToken, string>> = {
  warm: '--warm', accent: '--accent', primary: '--accent', cool: '--cool', warn: '--warn', up: '--up', green: '--up', down: '--down',
  violet: '--violet', cyan: '--cyan', pink: '--pink', teal: '--teal', slate: '--slate',
};

/** The CSS colour behind a saved colour name. */
export const tokenVar = (token: ColorToken | undefined): string | undefined =>
  token && TOKENS[token] ? `var(${TOKENS[token]})` : undefined;

/** A card with something on it that is not a line: weather, a dial, a camera. */
export function Tile({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  const onKeyDown = onClick && ((e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onClick();
  });
  return (
    <div
      className={`simui-tile${onClick ? ' is-clickable' : ''} ${className}`}
      onClick={onClick}
      onKeyDown={onKeyDown}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {children}
    </div>
  );
}
