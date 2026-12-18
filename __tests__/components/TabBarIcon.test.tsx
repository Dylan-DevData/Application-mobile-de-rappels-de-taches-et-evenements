import { render, screen } from '@testing-library/react-native';

import { TabBarIcon } from '@/components/TabBarIcon';

describe('TabBarIcon', () => {
  it('affiche la pastille avec le nombre fourni', () => {
    render(<TabBarIcon routeName="today" focused color="#000000" size={24} badge={3} />);
    expect(screen.getByText('3')).toBeOnTheScreen();
  });

  it("n'affiche pas de pastille quand le badge vaut 0", () => {
    render(<TabBarIcon routeName="today" focused={false} color="#000000" size={24} badge={0} />);
    expect(screen.queryByText(/^[\d+]/)).toBeNull();
  });

  it("n'affiche pas de pastille quand le badge est absent", () => {
    render(<TabBarIcon routeName="today" focused={false} color="#000000" size={24} />);
    expect(screen.queryByText(/^[\d+]/)).toBeNull();
  });

  it('affiche 99+ au-delà de 99 rappels', () => {
    render(<TabBarIcon routeName="today" focused={false} color="#000000" size={24} badge={150} />);
    expect(screen.getByText('99+')).toBeOnTheScreen();
  });
});
