import { render, screen } from '@testing-library/react-native';

import { EmptyState } from '@/components/EmptyState';

describe('EmptyState', () => {
  it('affiche le titre et le message', () => {
    render(<EmptyState icon="today-outline" title="Rien" message="Pas de rappel" />);
    expect(screen.getByText('Rien')).toBeOnTheScreen();
    expect(screen.getByText('Pas de rappel')).toBeOnTheScreen();
  });

  it('affiche les phrases d\'exemple sous forme de chips', () => {
    render(
      <EmptyState
        icon="today-outline"
        title="Rien"
        message="Pas de rappel"
        examples={['Exemple un', 'Exemple deux']}
      />,
    );
    expect(screen.getByText('Exemple un')).toBeOnTheScreen();
    expect(screen.getByText('Exemple deux')).toBeOnTheScreen();
    expect(screen.getByText('Essayez :')).toBeOnTheScreen();
  });

  it("n'affiche pas la section exemples quand il n'y en a pas", () => {
    render(<EmptyState icon="today-outline" title="Rien" message="Pas de rappel" />);
    expect(screen.queryByText('Essayez :')).toBeNull();
  });

  it("n'affiche pas la section exemples quand la liste est vide", () => {
    render(<EmptyState icon="today-outline" title="Rien" message="Pas de rappel" examples={[]} />);
    expect(screen.queryByText('Essayez :')).toBeNull();
  });
});
