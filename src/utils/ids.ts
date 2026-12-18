/**
 * Génère un identifiant UUID v4.
 * Basé sur Math.random : largement suffisant pour des identifiants locaux
 * uniques dans une application sans backend (ce n'est ni un secret ni une
 * donnée exposée), et cela évite une dépendance native supplémentaire.
 */
export function createId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
