import type { DiaperWrite } from '@didsheeat/shared';
import type { ReactNode } from 'react';

import { OnePress } from '@/entries';
import { useServices } from '@/services';
import { Button } from '@/ui';
import { DIAPER_KINDS } from './diaper-kinds';

interface LogDiaperProps {
  baby_id: string;
  /** Reads the household again. */
  onChanged: () => Promise<void>;
  /** The button at the end of the row. */
  beside: ReactNode;
}

/** A button for each kind of diaper, which logs one as of now. The day is where it is corrected. */
export function LogDiaper({ baby_id, onChanged, beside }: LogDiaperProps) {
  const { api, device } = useServices();

  function changedNow(contents: Pick<DiaperWrite, 'is_wet' | 'is_dirty'>): DiaperWrite {
    const now_ms = device.nowMs();
    return {
      ...contents,
      baby_id,
      occurred_at_ms: now_ms,
      utc_offset_mins: device.utcOffsetMinsAt(now_ms),
      note: null,
      updated_at_ms: now_ms,
    };
  }

  return (
    <OnePress<DiaperWrite>
      title="Log a diaper"
      again_label="Send the diaper again"
      beside={beside}
      save={async (id, diaper) => {
        await api.saveDiaper(id, diaper);
        await onChanged();
      }}
    >
      {(press, is_sending) =>
        DIAPER_KINDS.map(({ value, label, contents }) => (
          <Button
            key={value}
            label={label}
            tone="plain"
            size="medium"
            is_disabled={is_sending}
            onPress={() => press(changedNow(contents))}
          />
        ))
      }
    </OnePress>
  );
}
