import type { Baby } from '@didsheeat/shared';
import { useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BabyGate } from '@/babies';
import { dayOf } from '@/days';
import { BreastTimers, dayTotalsText, LastFeeding } from '@/feedings';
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
  const { api, device, display_units } = useServices();
  const units = useChoice(display_units);
  const router = useRouter();
  const now_ms = useNow(10_000);

  const load = useCallback(async () => {
    const from_ms = device.nowMs() - 7 * DAY_MS;
    // Another device's clock may be ahead, by as much as the server allows.
    const range = { baby_id: baby.id, from_ms, until_ms: device.nowMs() + DAY_MS };
    const [feedings, breast_timers] = await Promise.all([
      api.getFeedings(range),
      api.getBreastTimers(),
    ]);
    return { feedings, timers: breast_timers.filter(({ baby_id }) => baby_id === baby.id) };
  }, [api, baby.id, device]);
  const { loaded, problem, reload } = useLoaded(load);

  const dayOfInstant = (at_ms: number) => dayOf(at_ms, device.utcOffsetMinsAt);
  const todays = loaded?.feedings.filter(
    ({ occurred_at_ms }) => dayOfInstant(occurred_at_ms) === dayOfInstant(now_ms),
  );

  return (
    <Column>
      <View style={styles.links}>
        <TextLink href="/day">See the day</TextLink>
        <TextLink href="/settings">Settings</TextLink>
      </View>
      {switcher}
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {!loaded && !problem && <Paragraph>Loading…</Paragraph>}
      {loaded && todays && (
        <>
          <LastFeeding baby_name={baby.name} feeding={loaded.feedings.at(-1)} now_ms={now_ms} />
          <Paragraph>{`${dayTotalsText(todays, units)} today`}</Paragraph>
        </>
      )}
      <View style={styles.actions}>
        {loaded && <BreastTimers baby_id={baby.id} timers={loaded.timers} onChanged={reload} />}
        <Button label="Bottle" tone="plain" is_big onPress={() => router.push('/log-bottle')} />
        <TextLink href="/log-breast-feeding">Enter a finished breast feeding</TextLink>
      </View>
    </Column>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  actions: { flexGrow: 1, justifyContent: 'flex-end', gap: 12 },
});
