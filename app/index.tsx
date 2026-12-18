import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { useSettingsStore } from '@/store/settingsStore';
import { useAppTheme } from '@/theme/useAppTheme';

/**
 * Point d'entrée : attend que les réglages soient chargés depuis la base,
 * puis redirige vers l'onboarding (première ouverture) ou les onglets.
 * Une fois à bord, l'application souhaite la bienvenue à voix haute en
 * utilisant le prénom mémorisé.
 */
export default function Index() {
  const theme = useAppTheme();
  const settingsLoaded = useSettingsStore((state) => state.settingsLoaded);
  const onboarded = useSettingsStore((state) => state.onboarded);

  if (!settingsLoaded) {
    // Écran d'attente discret : la base s'ouvre en quelques millisecondes.
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <ActivityIndicator accessibilityLabel={fr.common.loading} />
      </View>
    );
  }

  return <Redirect href={onboarded ? '/(tabs)/today' : '/onboarding'} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
