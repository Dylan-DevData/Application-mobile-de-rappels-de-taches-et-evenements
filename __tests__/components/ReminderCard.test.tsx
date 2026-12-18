import { render, fireEvent } from '@testing-library/react-native';

import { ReminderCard } from '@/components/ReminderCard';
import type { Category, Reminder } from '@/domain/types';

/**
 * Tests de la carte de rappel : contenu, état en retard, priorité,
 * catégorie et accessibilité.
 */

const NOW = new Date(2024, 0, 15, 10, 0, 0, 0).getTime();

/** Rappel de fabrication. */
function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'reminder-1',
    title: 'Appeler le fournisseur',
    notes: null,
    dueAt: new Date(2024, 0, 15, 14, 30).getTime(),
    hasTime: true,
    recurrence: 'none',
    weekday: null,
    priority: 'normal',
    categoryId: 'cat-travail',
    status: 'active',
    notificationIds: [],
    createdAt: 0,
    updatedAt: 0,
    completedAt: null,
    ...overrides,
  };
}

const WORK: Category = { id: 'cat-travail', name: 'Travail', color: '#4F80E1', icon: 'briefcase' };

describe('ReminderCard', () => {
  const onPress = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('affiche le titre et l\u2019heure formatée', () => {
    const { getByText } = render(
      <ReminderCard
        reminder={makeReminder()}
        category={WORK}
        onPress={onPress}
        formatWhen={() => 'Aujourd\u2019hui · 14:30'}
        now={NOW}
      />,
    );

    expect(getByText('Appeler le fournisseur')).toBeTruthy();
    expect(getByText('Aujourd\u2019hui · 14:30')).toBeTruthy();
  });

  it('affiche « Sans heure » quand le rappel n\u2019a pas de date', () => {
    const { getByText } = render(
      <ReminderCard
        reminder={makeReminder({ dueAt: null })}
        category={null}
        onPress={onPress}
        now={NOW}
      />,
    );

    expect(getByText('Sans heure')).toBeTruthy();
  });

  it('met en avant un rappel en retard avec la couleur d\u2019avertissement', () => {
    const overdue = makeReminder({ dueAt: new Date(2024, 0, 14, 8, 0).getTime() });
    const { getByText } = render(
      <ReminderCard reminder={overdue} category={null} onPress={onPress} now={NOW} />,
    );

    const when = getByText(/08:00/);
    expect(when.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: '#C77700' })]),
    );
  });

  it('mentionne la priorité haute dans le libellé accessible', () => {
    const { getByLabelText } = render(
      <ReminderCard
        reminder={makeReminder({ priority: 'high' })}
        category={null}
        onPress={onPress}
        now={NOW}
      />,
    );

    expect(
      getByLabelText('Appeler le fournisseur, Aujourd\u2019hui · 14:30, Priorité haute'),
    ).toBeTruthy();
  });

  it('appelle onPress avec le rappel au toucher', () => {
    const reminder = makeReminder();
    const { getByLabelText } = render(
      <ReminderCard reminder={reminder} category={WORK} onPress={onPress} now={NOW} />,
    );

    fireEvent.press(getByLabelText(/Appeler le fournisseur/));
    expect(onPress).toHaveBeenCalledWith(reminder);
  });

  it('compose un libellé accessible complet (retard, priorité, catégorie)', () => {
    const overdue = makeReminder({
      dueAt: new Date(2024, 0, 14, 8, 0).getTime(),
      priority: 'high',
    });
    const { getByLabelText } = render(
      <ReminderCard
        reminder={overdue}
        category={WORK}
        onPress={onPress}
        formatWhen={() => '08:00'}
        now={NOW}
      />,
    );

    expect(
      getByLabelText('Appeler le fournisseur, 08:00, En retard, Priorité haute, Travail'),
    ).toBeTruthy();
  });

  it('affiche la pastille de catégorie quand elle existe', () => {
    const { getByText } = render(
      <ReminderCard reminder={makeReminder()} category={WORK} onPress={onPress} now={NOW} />,
    );

    expect(getByText('Travail')).toBeTruthy();
  });
});
