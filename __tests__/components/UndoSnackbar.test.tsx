import { render, fireEvent, act } from '@testing-library/react-native';

import { UndoSnackbar } from '@/components/UndoSnackbar';

/**
 * Tests de la barre d'annulation : affichage, action « Annuler »,
 * disparition automatique après le délai.
 */

describe('UndoSnackbar', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('ne rend rien quand elle est cachée', () => {
    const { queryByText } = render(
      <UndoSnackbar
        visible={false}
        message="Rappel supprimé"
        onUndo={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );

    expect(queryByText('Rappel supprimé')).toBeNull();
  });

  it('affiche le message et le bouton Annuler', () => {
    const { getByText } = render(
      <UndoSnackbar
        visible
        message="Rappel supprimé"
        onUndo={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );

    expect(getByText('Rappel supprimé')).toBeTruthy();
    expect(getByText('Annuler')).toBeTruthy();
  });

  it('appelle onUndo au toucher sur Annuler', () => {
    const onUndo = jest.fn();
    const { getByText } = render(
      <UndoSnackbar visible message="Rappel supprimé" onUndo={onUndo} onDismiss={jest.fn()} />,
    );

    fireEvent.press(getByText('Annuler'));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('disparaît automatiquement après le délai', () => {
    const onDismiss = jest.fn();
    render(
      <UndoSnackbar
        visible
        message="Rappel supprimé"
        onUndo={jest.fn()}
        onDismiss={onDismiss}
        durationMs={3000}
      />,
    );

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('n\u2019appelle pas onDismiss avant le délai', () => {
    const onDismiss = jest.fn();
    render(
      <UndoSnackbar
        visible
        message="Rappel supprimé"
        onUndo={jest.fn()}
        onDismiss={onDismiss}
        durationMs={3000}
      />,
    );

    act(() => {
      jest.advanceTimersByTime(2999);
    });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
