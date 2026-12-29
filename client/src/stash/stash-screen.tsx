import { useChoice, useServices } from '@/services';
import { Card, CardRow, Heading, LoadProblem, Page, Paragraph, QuietText, useLoaded } from '@/ui';
import { RecipeForm } from './recipe-form';
import { amountWords, daysLeftWords } from './stash-words';

/** The household's frozen milk, how long it lasts, and the recipe its fortified bottles go by. */
export function StashScreen() {
  const { api, display_units } = useServices();
  const units = useChoice(display_units);
  const stash = useLoaded(api.getStash);
  const recipe = useLoaded(api.getFortifiedRecipe);

  // Usually the same for both, so it is said once.
  const problem = stash.problem ?? recipe.problem;
  const readAgain = () => {
    void stash.reload();
    void recipe.reload();
  };
  const days_left = stash.loaded && daysLeftWords(stash.loaded, units);

  return (
    <Page title="Frozen milk" has_home_link>
      {problem && <LoadProblem words={problem} onRetry={readAgain} />}
      {!stash.loaded && !problem && <Paragraph>Loading…</Paragraph>}
      {stash.loaded && (
        <Card>
          <CardRow {...amountWords(stash.loaded, units)} />
          {days_left && <CardRow {...days_left} />}
        </Card>
      )}
      <QuietText>
        Milk goes in when a pumping says how much was frozen, and comes out when a bottle is marked
        from the freezer.
      </QuietText>
      {recipe.loaded && (
        <>
          <Heading>Fortified breast milk</Heading>
          <QuietText>
            Your household’s recipe, for bottles logged from now on. The formula is not counted as
            volume, so a bottle from the freezer takes its whole amount from the frozen milk.
          </QuietText>
          <RecipeForm recipe={recipe.loaded} />
        </>
      )}
    </Page>
  );
}
