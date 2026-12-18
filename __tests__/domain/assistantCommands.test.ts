import { parseAssistantCommand } from '@/domain/assistantCommands';

describe('commandes de Mr Robot', () => {
  it.each([
    'Mes tâches du jour',
    'Quels sont mes rappels aujourd’hui ?',
    'Qu’est-ce que j’ai à faire aujourd’hui ?',
  ])('reconnaît le programme du jour : %s', (phrase) => {
    expect(parseAssistantCommand(phrase)).toEqual({ type: 'today' });
  });

  it('prépare un rappel sans créer de tâche', () => {
    expect(parseAssistantCommand('Crée un rappel : appeler Paul demain à 10h')).toEqual({
      type: 'create', text: 'appeler Paul demain à 10h',
    });
    expect(parseAssistantCommand('Rappelle-moi de téléphoner demain')).toEqual({
      type: 'create', text: 'Rappelle-moi de téléphoner demain',
    });
  });

  it('demande un choix pour un report et refuse les autres commandes', () => {
    expect(parseAssistantCommand('Reporte cette tâche à demain')).toEqual({ type: 'postpone' });
    expect(parseAssistantCommand('Mr Robot, reporte mon rendez vous à demain')).toEqual({ type: 'postpone', target: 'rendez vous' });
    expect(parseAssistantCommand('Reporte mon rendez vous demain')).toEqual({ type: 'postpone', target: 'rendez vous' });
    expect(parseAssistantCommand('oui')).toEqual({ type: 'confirm' });
    expect(parseAssistantCommand('Reporte cette tâche dans 10 minutes')).toEqual({ type: 'unknown' });
    expect(parseAssistantCommand('Reporte cette tâche lundi')).toEqual({ type: 'unknown' });
    expect(parseAssistantCommand('Supprime tout')).toEqual({ type: 'unknown' });
  });

  it('comprend une note, une recherche et une durée de concentration', () => {
    expect(parseAssistantCommand('Retiens que mon numéro de client est dans le tiroir')).toEqual({ type: 'remember', subject: 'mon numéro de client', detail: 'dans le tiroir' });
    expect(parseAssistantCommand('Où est mon numéro de client ?')).toEqual({ type: 'recall', subject: 'mon numéro de client' });
    expect(parseAssistantCommand('Je veux travailler pendant 45 minutes')).toEqual({ type: 'focus', minutes: 45 });
    expect(parseAssistantCommand('Quand j’arrive au marché, rappelle-moi d’acheter du riz')).toEqual({ type: 'place', address: 'marché', title: 'acheter du riz' });
    expect(parseAssistantCommand('Aide-moi à préparer mon voyage')).toEqual({ type: 'project', title: 'préparer mon voyage' });
    expect(parseAssistantCommand('Mon bilan du soir')).toEqual({ type: 'daily', view: 'evening' });
  });
});
