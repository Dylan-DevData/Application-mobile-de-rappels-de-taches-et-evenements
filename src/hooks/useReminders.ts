import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { addDays, endOfDay } from 'date-fns';

import type { Category, Reminder } from '@/domain/types';
import { fr } from '@/i18n/fr';
import {
  useAppReminderService,
} from '@/hooks/useNotificationResponses';
import type { ReminderService } from '@/services/reminderService';

/**
 * Hook des listes de rappels : chargement, actions (terminer, supprimer) et
 * annulation via la barre Undo. Les écrans ne touchent jamais au service ni
 * à la base : ils appellent ce hook.
 */

/** Une action en attente d'annulation (fenêtre de quelques secondes). */
interface PendingUndo {
  /** Message à afficher dans la barre. */
  message: string;
  /** Instantané du rappel avant l'action. */
  snapshot: Reminder;
  /** Instant de l'action : les occurrences postérieures seront effacées. */
  actedFrom: number;
}

/** État renvoyé par le hook pour un onglet de liste. */
export interface RemindersState {
  service: ReminderService | null;
  reminders: Reminder[];
  categories: Category[];
  /** Rappels indexés par catégorie pour un accès rapide dans les cartes. */
  categoriesById: Map<string, Category>;
  loading: boolean;
  pendingUndo: PendingUndo | null;
  complete: (reminder: Reminder) => Promise<void>;
  remove: (reminder: Reminder) => Promise<void>;
  undo: () => Promise<void>;
  dismissUndo: () => void;
  refresh: () => Promise<void>;
}

/**
 * Charge les rappels d'un périmètre ('active' ou 'done') et fournit les
 * actions avec annulation. Le rechargement se fait au focus de l'écran :
 * revenir sur un onglet met toujours la liste à jour.
 */
export function useReminders(scope: 'active' | 'done'): RemindersState {
  const service = useAppReminderService();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);

  const refresh = useCallback(async () => {
    if (!service) {
      return;
    }
    try {
      const loaded =
        scope === 'active' ? service.listActive() : service.listDone();
      setReminders(loaded);
      setCategories(service.listCategories());
    } finally {
      setLoading(false);
    }
  }, [service, scope]);

  // Recharge quand le service devient disponible puis à chaque focus écran.
  useEffect(() => {
    refresh();
  }, [refresh]);
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  /** Termine un rappel en gardant un instantané pour « Annuler ». */
  const complete = useCallback(
    async (reminder: Reminder) => {
      if (!service) {
        return;
      }
      const actedFrom = Date.now();
      setPendingUndo({ message: fr.lists.completed, snapshot: reminder, actedFrom });
      await service.completeReminder(reminder.id);
      await refresh();
    },
    [service, refresh],
  );

  /** Supprime un rappel en gardant un instantané pour « Annuler ». */
  const remove = useCallback(
    async (reminder: Reminder) => {
      if (!service) {
        return;
      }
      const actedFrom = Date.now();
      setPendingUndo({ message: fr.lists.deleted, snapshot: reminder, actedFrom });
      await service.deleteReminder(reminder.id);
      await refresh();
    },
    [service, refresh],
  );

  /** Restaure le rappel tel qu'avant l'action annulée. */
  const undo = useCallback(async () => {
    if (!service || !pendingUndo) {
      return;
    }
    await service.restoreReminder(pendingUndo.snapshot, pendingUndo.actedFrom);
    setPendingUndo(null);
    await refresh();
  }, [service, pendingUndo, refresh]);

  /** Ferme la barre d'annulation sans restaurer. */
  const dismissUndo = useCallback(() => {
    setPendingUndo(null);
  }, []);

  const categoriesById = new Map(categories.map((category) => [category.id, category]));

  return {
    service,
    reminders,
    categories,
    categoriesById,
    loading,
    pendingUndo,
    complete,
    remove,
    undo,
    dismissUndo,
    refresh,
  };
}

/**
 * Nombre de rappels en retard ou restant aujourd'hui, pour la pastille de
 * l'onglet « Aujourd'hui ». Recalculé à chaque focus d'écran.
 */
export function useTodayBadgeCount(): number {
  const service = useAppReminderService();
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!service) {
      return;
    }
    const endOfToday = endOfDay(new Date()).getTime();
    const due = service
      .listActive()
      .filter((reminder) => reminder.dueAt !== null && reminder.dueAt <= endOfToday);
    setCount(due.length);
  }, [service]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return count;
}

/** Indique si un rappel tombe au plus tard à la fin d'aujourd'hui. */
export function isDueTodayOrOverdue(reminder: Reminder, now: Date): boolean {
  return reminder.dueAt !== null && reminder.dueAt <= endOfDay(now).getTime();
}

/** Indique si un rappel tombe après demain minuit (utile au tri « plus tard »). */
export function isDueAfterTomorrow(reminder: Reminder, now: Date): boolean {
  return reminder.dueAt !== null && reminder.dueAt > endOfDay(addDays(now, 1)).getTime();
}
