import type { Baby, WeighIn } from '@didsheeat/shared';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { BabyGate } from '@/babies';
import { dayName, dayOf } from '@/days';
import { EntryRow } from '@/entries';
import { useServices } from '@/services';
import { Heading, LoadProblem, Page, Paragraph, useLoaded } from '@/ui';
import { EditWeighIn } from './edit-weigh-in';
import { WeighInForm } from './weigh-in-form';
import { useWeighInUnits } from './weigh-in-units';
import { describeWeighIn } from './weigh-in-words';

const DAY_MS = 24 * 60 * 60 * 1000;

export function LogWeighInScreen() {
  return (
    <BabyGate>
      {(baby, switcher) => <WeighIns key={baby.id} baby={baby} switcher={switcher} />}
    </BabyGate>
  );
}

/** A new weigh-in, above those it is compared with. */
function WeighIns({ baby, switcher }: { baby: Baby; switcher: ReactNode }) {
  const { api, device } = useServices();
  const units = useWeighInUnits();
  const router = useRouter();
  const [editing, setEditing] = useState<WeighIn>();

  const load = useCallback(() => {
    const now_ms = device.nowMs();
    // Another device's clock may be ahead, by as much as the server allows.
    const range = { from_ms: now_ms - 365 * DAY_MS, until_ms: now_ms + DAY_MS };
    return api.getWeighIns({ baby_id: baby.id, ...range });
  }, [api, baby.id, device]);
  const { loaded: weigh_ins, problem, reload } = useLoaded(load);

  if (editing) {
    const goBack = () => {
      setEditing(undefined);
      void reload();
    };
    return <EditWeighIn weigh_in={editing} back_label="Back to the weigh-ins" onDone={goBack} />;
  }

  const dayOfInstant = (at_ms: number) => dayOf(at_ms, device.utcOffsetMinsAt);
  const today = dayOfInstant(device.nowMs());
  return (
    <Page title={`A weigh-in for ${baby.name}`} has_home_link>
      {switcher}
      <WeighInForm baby_id={baby.id} onSaved={() => router.dismissTo('/')} />
      <Heading>Weigh-ins in the last year</Heading>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!weigh_ins && !problem && <Paragraph>Loading…</Paragraph>}
      {weigh_ins?.length === 0 && <Paragraph>No weigh-ins yet.</Paragraph>}
      <View>
        {weigh_ins &&
          [...weigh_ins]
            .reverse()
            .map((weigh_in) => (
              <EntryRow
                key={weigh_in.id}
                when={dayName(dayOfInstant(weigh_in.occurred_at_ms), today)}
                words={describeWeighIn(weigh_in, units)}
                note={weigh_in.note}
                onPress={() => setEditing(weigh_in)}
              />
            ))}
      </View>
    </Page>
  );
}
