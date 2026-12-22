import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StepText } from '@/features/recipes/components/StepText';
import { prepareMentions } from '@/features/recipes/mentions';
import { lightTheme } from '@/theme';

const onion = { id: 'onion', category: 'vegetable', names: ['Onion'] };
const show = (mentions: Parameters<typeof StepText>[0]['mentions']) =>
  render(
    <PaperProvider theme={lightTheme}>
      <StepText mentions={mentions} testID="step">
        Fry the onions, then rest.
      </StepText>
    </PaperProvider>,
  );

describe('step text', () => {
  it('claims no kind of food: a paprika may be the vegetable or the spice', async () => {
    await show(prepareMentions([onion]));
    // The word alone, nothing beside it.
    expect(screen.getByTestId('mention-onion').children).toHaveLength(1);
  });

  it('marks a mentioned ingredient and is read out as one sentence', async () => {
    await show(prepareMentions([onion]));
    expect(screen.getByTestId('mention-onion')).toHaveTextContent('onions');
    expect(screen.getByLabelText('Fry the onions, then rest.')).toBeTruthy();
  });

  it('is plain text when the marks are switched off or nothing is mentioned', async () => {
    await show(null);
    expect(screen.queryByTestId('mention-onion')).toBeNull();
    expect(screen.getByText('Fry the onions, then rest.')).toBeTruthy();
  });
});
