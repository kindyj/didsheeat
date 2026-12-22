import { useServices } from '@/services';
import { Heading, LoadProblem, TextLink, useLoaded } from '@/ui';

/** Every baby in the household, each leading to its form, and the way to add another. */
export function BabyList() {
  const { api } = useServices();
  const { loaded: babies, problem, reload } = useLoaded(api.getBabies);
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
