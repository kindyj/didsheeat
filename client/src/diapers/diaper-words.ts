import type { Diaper } from '@didsheeat/shared';

type Contents = Pick<Diaper, 'is_wet' | 'is_dirty'>;

export function describeDiaper({ is_wet, is_dirty }: Contents): string {
  if (is_wet && is_dirty) return 'Wet and dirty';
  return is_wet ? 'Wet' : 'Dirty';
}

/** Such as `5 diapers, 4 wet and 2 dirty`. One that is both counts as each. */
export function dayDiapersText(diapers: Contents[]): string {
  if (diapers.length === 0) return 'No diapers';
  const wet_count = diapers.filter(({ is_wet }) => is_wet).length;
  const dirty_count = diapers.filter(({ is_dirty }) => is_dirty).length;
  const count = `${diapers.length} ${diapers.length === 1 ? 'diaper' : 'diapers'}`;
  return `${count}, ${wet_count} wet and ${dirty_count} dirty`;
}
