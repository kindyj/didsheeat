import type { Baby, Diaper, Feeding, Pumping } from '@didsheeat/shared';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BabyGate } from '@/babies';
import { dayOf } from '@/days';
import { LastDiaper, LogDiaper } from '@/diapers';
import { BreastTimers, dayTotalsText, LastFeeding } from '@/feedings';
import { EditPumping, LastPumping, PumpingTimers } from '@/pumpings';
import { useChoice, useServices } from '@/services';
import { Button, Column, LoadProblem, Paragraph, TextLink, useLoaded, useNow } from '@/ui';

const DAY_MS = 24 * 60 * 60 * 1000;

export function HomeScreen() {
  return (
    <BabyGate>
      {(baby, switcher) => <Home key={baby.id} baby={baby} switcher={switcher} />}
    </BabyGate>
  );
}

/** What was last at the top, to be read, and what to press at the bottom, under a thumb. */
function Home({ baby, switcher }: { baby: Baby; switcher: ReactNode }) {
  const { api, device } = useServices();
  const router = useRouter();
  // A pumping whose amounts are being asked for.
  const [measuring, setMeasuring] = useState<Pumping>();

  const load = useCallback(async () => {
    const now_ms = device.nowMs();
    // Another device's clock may be ahead, by as much as the server allows.
    const range = { from_ms: now_ms - 7 * DAY_MS, until_ms: now_ms + DAY_MS };
    const baby_range = { baby_id: baby.id, ...range };
    const [feedings, breast_timers, diapers, pumpings, pumping_timers] = await Promise.all([
      api.getFeedings(baby_range),
      api.getBreastTimers(),
      api.getDiapers(baby_range),
      api.getPumpings(range),
      api.getPumpingTimers(),
    ]);
    const babys_timers = breast_timers.filter(({ baby_id }) => baby_id === baby.id);
    return { feedings, breast_timers: babys_timers, diapers, pumpings, pumping_timers };
  }, [api, baby.id, device]);
  const { loaded, problem, reload } = useLoaded(load);

  if (measuring) {
    const goBack = () => {
      setMeasuring(undefined);
      void reload();
    };
    return <EditPumping pumping={measuring} is_measuring onDone={goBack} />;
  }
  return (
    <Column>
      <View style={styles.links}>
        <TextLink href="/day">See the day</TextLink>
        <TextLink href="/settings">Settings</TextLink>
      </View>
      {switcher}
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!loaded && !problem && <Paragraph>Loading…</Paragraph>}
      {loaded && <LastOfEach baby_name={baby.name} {...loaded} onMeasure={setMeasuring} />}
      <View style={styles.actions}>
        {loaded && (
          <BreastTimers baby_id={baby.id} timers={loaded.breast_timers} onChanged={reload} />
        )}
        <Button label="Bottle" tone="plain" is_big onPress={() => router.push('/log-bottle')} />
        <LogDiaper baby_id={baby.id} onChanged={reload} />
        <Button
          label="Log a pumping"
          tone="plain"
          is_big
          onPress={() => router.push('/log-pumping')}
        />
        {loaded && (
          <PumpingTimers
            timers={loaded.pumping_timers}
            onChanged={reload}
            onUnmeasured={setMeasuring}
          />
        )}
        <View>
          <TextLink href="/log-breast-feeding">Enter a finished breast feeding</TextLink>
          <TextLink href="/log-weigh-in">Weigh-ins</TextLink>
        </View>
      </View>
    </Column>
  );
}

interface LastOfEachProps {
  baby_name: string;
  feedings: Feeding[];
  diapers: Diaper[];
  pumpings: Pumping[];
  onMeasure: (pumping: Pumping) => void;
}

/** The last feeding, diaper and pumping, and what today adds up to. */
function LastOfEach({ baby_name, feedings, diapers, pumpings, onMeasure }: LastOfEachProps) {
  const { device, display_units } = useServices();
  const units = useChoice(display_units);
  const now_ms = useNow(10_000);

  const dayOfInstant = (at_ms: number) => dayOf(at_ms, device.utcOffsetMinsAt);
  const isToday = ({ occurred_at_ms }: { occurred_at_ms: number }) =>
    dayOfInstant(occurred_at_ms) === dayOfInstant(now_ms);
  const last_pumping = pumpings.at(-1);

  return (
    <>
      <LastFeeding baby_name={baby_name} feeding={feedings.at(-1)} now_ms={now_ms} />
      <Paragraph>{`${dayTotalsText(feedings.filter(isToday), units)} today`}</Paragraph>
      <LastDiaper diaper={diapers.at(-1)} todays={diapers.filter(isToday)} now_ms={now_ms} />
      {last_pumping && (
        <LastPumping
          pumping={last_pumping}
          todays={pumpings.filter(isToday)}
          now_ms={now_ms}
          onMeasure={onMeasure}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  actions: { flexGrow: 1, justifyContent: 'flex-end', gap: 12 },
});
