import { useState } from 'react';

import { useServices } from '@/services';
import { useSend } from '@/ui';

export type OnePressState<Write> = ReturnType<typeof useOnePress<Write>>;

/** What a press saves at once, kept as it was pressed, id and all, until the server has it. */
export function useOnePress<Write>(save: (id: string, write: Write) => Promise<void>) {
  const { device } = useServices();
  const { is_sending, problem, send } = useSend();
  const [unsent, setUnsent] = useState<{ id: string; write: Write }>();

  const sendPressed = (pressed: { id: string; write: Write }) =>
    void send(async () => {
      await save(pressed.id, pressed.write);
      setUnsent(undefined);
    });

  return {
    is_sending,
    problem,
    has_unsent: unsent !== undefined && !is_sending,
    press(write: Write) {
      const pressed = { id: device.makeId(), write };
      setUnsent(pressed);
      sendPressed(pressed);
    },
    sendAgain() {
      if (unsent) sendPressed(unsent);
    },
    cancel: () => setUnsent(undefined),
  };
}
