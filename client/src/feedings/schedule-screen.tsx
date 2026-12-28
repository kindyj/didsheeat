import type { Baby } from '@didsheeat/shared';
import { useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BabyGate } from '@/babies';
import { useServices } from '@/services';
import { BarPage, LoadProblem, PageTop, Paragraph, useLoaded } from '@/ui';
import { ScheduleForm } from './schedule-form';

export function FeedingScheduleScreen() {
  return (
    <BabyGate has_low_switcher>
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
  const goHome = useCallback(() => router.dismissTo('/'), [router]);
  const top = (
    <View style={styles.top}>
      {/* The names below say whose it is, where there are several. */}
      <PageTop
        title={switcher ? 'Feeding schedule' : `Feeding schedule for ${baby.name}`}
        has_home_link
      />
      {switcher}
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
    </View>
  );
  if (loaded) {
    return <ScheduleForm baby={baby} schedule={loaded.schedule} top={top} onSaved={goHome} />;
  }
  return (
    <BarPage>
      {top}
      {!problem && <Paragraph>Loading…</Paragraph>}
    </BarPage>
  );
}

const styles = StyleSheet.create({ top: { gap: 8, paddingBottom: 6 } });
