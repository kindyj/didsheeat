import type { Baby } from '@didsheeat/shared';
import { useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';

import { BabyGate } from '@/babies';
import { useServices } from '@/services';
import { LoadProblem, Page, Paragraph, useLoaded } from '@/ui';
import { ScheduleForm } from './schedule-form';

export function FeedingScheduleScreen() {
  return (
    <BabyGate>
      {(baby, switcher) => <BabysSchedule key={baby.id} baby={baby} switcher={switcher} />}
    </BabyGate>
  );
}

function BabysSchedule({ baby, switcher }: { baby: Baby; switcher: ReactNode }) {
  const { api } = useServices();
  const router = useRouter();
  const load = useCallback(async () => {
    const schedules = await api.getFeedingSchedules();
    return { schedule: schedules.find(({ baby_id }) => baby_id === baby.id) };
  }, [api, baby.id]);
  const { loaded, problem, reload } = useLoaded(load);
  return (
    <Page title={`Feeding schedule for ${baby.name}`} has_home_link>
      {switcher}
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!loaded && !problem && <Paragraph>Loading…</Paragraph>}
      {loaded && (
        <ScheduleForm
          baby_id={baby.id}
          schedule={loaded.schedule}
          onSaved={() => router.dismissTo('/')}
        />
      )}
    </Page>
  );
}
