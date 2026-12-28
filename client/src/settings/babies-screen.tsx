import type { Baby, FeedingSchedule } from '@didsheeat/shared';
import { useRouter } from 'expo-router';

import { useBabies } from '@/babies';
import { dayOf } from '@/days';
import { feedingAmountText } from '@/feedings';
import { useHousehold } from '@/households';
import { useChoice, useServices } from '@/services';
import {
  Button,
  Card,
  CardLink,
  CardPress,
  Heading,
  LoadProblem,
  Page,
  Paragraph,
  QuietText,
  useLoaded,
} from '@/ui';

/** Every baby in the household, each leading to its details and its feeding schedule. */
export function BabiesScreen() {
  const { api } = useServices();
  const router = useRouter();
  const babies = useBabies();
  const schedules = useLoaded(api.getFeedingSchedules);
  const { is_owner } = useHousehold();

  // Usually the same for both, so it is said once.
  const problem = babies.problem ?? schedules.problem;
  const readAgain = () => {
    void babies.reload();
    void schedules.reload();
  };

  return (
    <Page title="Babies" back_link={{ href: '/settings', label: 'Settings' }}>
      <QuietText>Everybody in the household sees a change.</QuietText>
      {problem && <LoadProblem words={problem} onRetry={readAgain} />}
      {!babies.loaded && !babies.problem && <Paragraph>Loading…</Paragraph>}
      {babies.loaded?.length === 0 && <Paragraph>No baby yet.</Paragraph>}
      {babies.loaded?.map((baby) => (
        <BabyLinks key={baby.id} baby={baby} schedules={schedules.loaded} />
      ))}
      <Button label="Add a baby" tone="plain" onPress={() => router.push('/baby')} />
      {is_owner && babies.loaded && babies.loaded.length > 0 && (
        <QuietText>To delete a baby, open its name, dates and sex.</QuietText>
      )}
    </Page>
  );
}

interface BabyLinksProps {
  baby: Baby;
  /** Those of every baby, once they have been read. */
  schedules: FeedingSchedule[] | undefined;
}

function BabyLinks({ baby, schedules }: BabyLinksProps) {
  const { chosen_baby_id, device, display_units } = useServices();
  const router = useRouter();
  const units = useChoice(display_units);
  const today = dayOf(device.nowMs(), device.utcOffsetMinsAt);
  const schedule = schedules?.find(({ baby_id }) => baby_id === baby.id);

  // The schedule's screen is about the baby last switched to.
  function openSchedule() {
    void chosen_baby_id.choose(baby.id);
    router.push('/feeding-schedule');
  }

  return (
    <>
      <Heading>{baby.name}</Heading>
      <Card>
        <CardLink
          href={`/baby?id=${baby.id}`}
          label="Name, dates and sex"
          about={baby.name}
          detail={detailsWords(baby)}
        />
        <CardPress
          label="Feeding schedule"
          about={baby.name}
          detail={schedule ? feedingAmountText(schedule, today, units) : schedules && 'None yet'}
          onPress={openSchedule}
        />
      </Card>
    </>
  );
}

/** Such as `Born 2026-11-14, female`, with nothing about what is not known. */
function detailsWords({ date_of_birth, due_date, sex }: Baby): string {
  const known = [date_of_birth && `born ${date_of_birth}`, due_date && `due ${due_date}`, sex];
  const words = known.filter(Boolean).join(', ') || 'no dates or sex yet';
  return words.charAt(0).toUpperCase() + words.slice(1);
}
