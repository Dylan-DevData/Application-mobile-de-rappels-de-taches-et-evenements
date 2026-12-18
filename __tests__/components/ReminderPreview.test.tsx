import { fireEvent, render } from '@testing-library/react-native';

import { ReminderPreview, type ReminderDraft } from '@/components/ReminderPreview';

/**
 * Tests de l'aperçu modifiable : affichage, édition du titre, indicateurs,
 * changement de répétition et confirmation.
 */

const NOW = new Date(2024, 0, 15, 10, 0, 0, 0).getTime();

/** Brouillon de fabrication : « appeler le fournisseur » lundi à 8h. */
function makeDraft(overrides: Partial<ReminderDraft> = {}): ReminderDraft {
  return {
    title: 'Appeler le fournisseur',
    dueAt: new Date(2024, 0, 15, 8, 0).getTime(),
    hasTime: true,
    recurrence: 'none',
    weekday: null,
    priority: 'normal',
    categoryId: null,
    ...overrides,
  };
}

const CATEGORIES = [
  { id: 'cat-travail', name: 'Travail', color: '#4F80E1' },
  { id: 'cat-perso', name: 'Perso', color: '#E1913C' },
];

describe('ReminderPreview', () => {
  const onChange = jest.fn();
  const onConfirm = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('affiche le titre, la date et le bouton de confirmation', () => {
    const { getByText, getByDisplayValue } = render(
      <ReminderPreview
        draft={makeDraft()}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );

    expect(getByDisplayValue('Appeler le fournisseur')).toBeTruthy();
    expect(getByText('Aujourd\u2019hui · 08:00')).toBeTruthy();
    expect(getByText('Créer le rappel')).toBeTruthy();
  });

  it('affiche l\u2019indicateur d\u2019heure par défaut quand l\u2019heure vient des options', () => {
    const { getByText, queryByText } = render(
      <ReminderPreview
        draft={makeDraft({ hasTime: false })}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );

    expect(getByText('Heure par défaut (à ajuster)')).toBeTruthy();
    // Indicateur absent quand l'heure est explicite.
    const explicit = render(
      <ReminderPreview
        draft={makeDraft({ hasTime: true })}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );
    expect(explicit.queryByText('Heure par défaut (à ajuster)')).toBeNull();
    expect(queryByText('Aucune catégorie')).toBeNull();
  });

  it('propage l\u2019édition du titre', () => {
    const { getByDisplayValue } = render(
      <ReminderPreview
        draft={makeDraft()}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.changeText(getByDisplayValue('Appeler le fournisseur'), 'Appeler la banque');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ title: 'Appeler la banque' }));
  });

  it('propage le changement de répétition et de priorité', () => {
    const { getByText } = render(
      <ReminderPreview
        draft={makeDraft()}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.press(getByText('Chaque semaine'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ recurrence: 'weekly' }),
    );

    fireEvent.press(getByText('Haute'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ priority: 'high' }));
  });

  it('propage la sélection de catégorie', () => {
    const { getByText } = render(
      <ReminderPreview
        draft={makeDraft()}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.press(getByText('Perso'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: 'cat-perso' }),
    );
  });

  it('confirme la création au toucher', () => {
    const { getByLabelText } = render(
      <ReminderPreview
        draft={makeDraft()}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.press(getByLabelText('Créer le rappel'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('désactive la confirmation quand le titre est vide', () => {
    const { getByLabelText } = render(
      <ReminderPreview
        draft={makeDraft({ title: '  ' })}
        categories={CATEGORIES}
        now={NOW}
        onChange={onChange}
        onConfirm={onConfirm}
        canConfirm={false}
      />,
    );

    fireEvent.press(getByLabelText('Créer le rappel'));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
