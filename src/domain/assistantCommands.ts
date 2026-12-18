/** Commandes comprises par la première version de l'assistant. */
export type AssistantCommand =
  | { type: 'today' }
  | { type: 'create'; text: string }
  | { type: 'postpone'; target?: string }
  | { type: 'remember'; subject: string; detail: string }
  | { type: 'recall'; subject: string }
  | { type: 'focus'; minutes: number }
  | { type: 'daily'; view: 'morning' | 'evening' | 'habits' }
  | { type: 'place'; address: string; title: string }
  | { type: 'project'; title: string }
  | { type: 'confirm' | 'cancel' }
  | { type: 'unknown' };

/** Reconnaît un petit ensemble de commandes explicites, sans modifier de données. */
export function parseAssistantCommand(input: string): AssistantCommand {
  const text = input.trim().replace(/^\s*(?:monsieur|mr\.?|mister)\s+robot\s*[,!:]?\s*/i, '').replace(/[.!?]+$/, '').trim();
  const normalized = text.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’ʼ]/g, "'");

  if (/^(?:oui|confirme|confirmer|d'accord)$/.test(normalized)) return { type: 'confirm' };
  if (/^(?:non|annule|annuler)$/.test(normalized)) return { type: 'cancel' };

  const place = /^quand\s+j['’]arrive\s+(?:à|a|au|aux|chez)\s+(.+?)[,\s]+rappelle[-\s]+moi\s+(?:de\s+|d['’])(.+)$/i.exec(text);
  if (place?.[1] && place[2]) return { type: 'place', address: place[1].trim(), title: place[2].trim() };
  const project = /^aide[-\s]+moi\s+(?:à|a)\s+(.+)$/i.exec(text);
  if (project?.[1]) return { type: 'project', title: project[1].trim() };
  if (/\b(?:bilan|resume)\b.*\bsoir\b/.test(normalized)) return { type: 'daily', view: 'evening' };
  if (/\b(?:programme|resume)\b.*\bmatin\b/.test(normalized)) return { type: 'daily', view: 'morning' };
  if (/^(?:mes|voir mes)\s+habitudes$/.test(normalized)) return { type: 'daily', view: 'habits' };

  const memory = /^retiens\s+que\s+(.+?)\s+(?:est|sont)\s+(.+)$/i.exec(text);
  if (memory?.[1] && memory[2]) return { type: 'remember', subject: memory[1], detail: memory[2] };
  const recall = /^(?:où|ou)\s+(?:est|sont)\s+(.+)$/i.exec(text);
  if (recall?.[1]) return { type: 'recall', subject: recall[1] };
  const focus = /(?:travailler|concentration|concentre[rz]?)\b.*?\b(\d{1,3})\s*(?:minutes?|min)\b/i.exec(normalized);
  if (focus?.[1]) return { type: 'focus', minutes: Number(focus[1]) };

  if (/\b(?:reporte|reporter|decale|decaler)\b/.test(normalized)) {
    // La première version ne propose que demain ; ne pas transformer une
    // autre échéance demandée en report à demain.
    if (/\d|\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|aujourd'hui|ce soir|heures?|minutes?|semaines?|mois)\b/.test(normalized)) {
      return { type: 'unknown' };
    }
    const target = normalized.replace(/^.*?\b(?:reporte|reporter|decale|decaler)\b\s*/, '')
      .replace(/\s+(?:(?:a|pour)\s+)?demain$/, '').replace(/^(?:mon|ma|mes|le|la|les|un|une)\s+/, '')
      .replace(/-/g, ' ').replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    return target && !/^(?:cette|ce|la|une)?\s*(?:tache|rappel)$/.test(target)
      ? { type: 'postpone', target } : { type: 'postpone' };
  }
  if ((/\b(?:taches|rappels|programme)\b/.test(normalized) && /\b(?:aujourd'hui|du jour|aujourd hui)\b/.test(normalized)) ||
      /(?:qu'est.ce que j'ai|que dois.je|quoi)\s+(?:a faire\s+)?aujourd'hui/.test(normalized)) {
    return { type: 'today' };
  }
  const create = /^(?:cr[ée]e(?:r)?|ajoute(?:r)?)\s+(?:un\s+)?(?:rappel|t[âa]che)\s*[:,]?\s*(.*)$/i.exec(text);
  if (create) {
    return { type: 'create', text: create[1]?.trim() ?? '' };
  }
  if (/^rappelle[- ]moi\b/i.test(text)) {
    return { type: 'create', text };
  }
  return { type: 'unknown' };
}
