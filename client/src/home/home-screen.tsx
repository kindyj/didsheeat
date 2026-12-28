import type { Baby, Pumping } from '@didsheeat/shared';
import { useState, type ReactNode } from 'react';

import { BabyGate } from '@/babies';
import { EditPumping, usePumpingStart } from '@/pumpings';
import { BarPage, LoadProblem, Paragraph } from '@/ui';
import { Glance } from './glance';
import { HomeBar } from './home-bar';
import { More } from './more';
import { useHomeEntries } from './use-home-entries';

export function HomeScreen() {
  return (
    <BabyGate has_low_switcher>
      {(baby, switcher) => <Home key={baby.id} baby={baby} switcher={switcher} />}
    </BabyGate>
  );
}

/** What was last, to be read, above the bar of what to press. It all fits one phone screen. */
function Home({ baby, switcher }: { baby: Baby; switcher: ReactNode }) {
  const { loaded, problem, reload } = useHomeEntries(baby.id);
  const pumping_start = usePumpingStart(reload);
  // A pumping whose amounts are being asked for.
  const [measuring, setMeasuring] = useState<Pumping>();
  const [is_more_open, setIsMoreOpen] = useState(false);

  if (measuring) {
    const goBack = () => {
      setMeasuring(undefined);
      void reload();
    };
    return <EditPumping pumping={measuring} is_measuring onDone={goBack} />;
  }
  const bar = (
    <HomeBar
      baby_id={baby.id}
      entries={loaded}
      pumping_start={pumping_start}
      onChanged={reload}
      onMeasure={setMeasuring}
      onMore={() => setIsMoreOpen(true)}
    />
  );
  return (
    <>
      <BarPage bar={bar}>
        {switcher}
        {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
        {!loaded && !problem && <Paragraph>Loading…</Paragraph>}
        {loaded && <Glance baby={baby} {...loaded} onMeasure={setMeasuring} />}
      </BarPage>
      <More
        is_open={is_more_open}
        entries={loaded}
        pumping_start={pumping_start}
        onClose={() => setIsMoreOpen(false)}
      />
    </>
  );
}
