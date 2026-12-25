import { Heading, LoadProblem, TextLink } from '@/ui';
import { useBabies } from './use-babies';

/** Every baby in the household, each leading to its form, and the way to add another. */
export function BabyList() {
  const { loaded: babies, problem, reload } = useBabies();
  return (
    <>
      <Heading>Babies</Heading>
      {problem && <LoadProblem words={problem} onRetry={() => void reload()} />}
      {babies?.map(({ id, name }) => (
        <TextLink key={id} href={`/baby?id=${id}`}>
          {name}
        </TextLink>
      ))}
      <TextLink href="/baby">Add a baby</TextLink>
    </>
  );
}
