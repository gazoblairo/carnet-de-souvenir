# Notifications Push d’appels

La migration `migrations/202612110001_call_push.sql` et la fonction `functions/call-push` sont préparées localement. Elles n’ont pas été appliquées ni déployées.

## Activation manuelle

1. Générez une paire VAPID avec une version Deno approuvée par votre équipe et `@negrel/webpush` (documentation : https://jsr.io/@negrel/webpush). Conservez l’objet JSON de clés en lieu sûr. Ne le commitez pas.
2. Configurez les secrets de la fonction : `VAPID_KEYS_JSON` (objet JSON public + privé), `VAPID_CONTACT` (URI `mailto:` de l’administrateur) et un secret aléatoire `CALL_PUSH_CHECK_SECRET` d’au moins 32 octets. `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont fournis par l’environnement Edge Functions. La clé de rôle service reste exclusivement côté serveur.
3. Copiez uniquement la clé publique VAPID URL-safe dans `js/call-push-config.js`.
4. Faites relire puis appliquez manuellement `migrations/202612110001_call_push.sql`, puis déployez `functions/call-push` avec le verrouillage JWT activé.
5. Servez l’application en HTTPS. Chaque appareil doit activer les notifications dans les réglages de Notre Carnet. Vérifiez l’envoi sur Android et sur les navigateurs de bureau avant mise en service.

La fonction ne pousse que si l’appel est encore `ringing`, créé depuis moins de 60 secondes et initié par l’utilisateur authentifié. Chaque couple appel/appareil est traité une seule fois; les endpoints 404/410 sont supprimés. Le Push a un TTL de 45 secondes. Le service worker valide un jeton HMAC de courte durée auprès de la fonction avant d’afficher l’alerte. À l’ouverture, `js/calls.js` relit également l’état courant dans Supabase avant d’afficher l’interface d’appel ou d’autoriser la réponse.

La disponibilité de Web Push et la présentation des notifications dépendent du navigateur et de ses réglages. Sur iOS/iPadOS 16.4+, l’application doit être ajoutée à l’écran d’accueil et l’autorisation doit venir d’un geste explicite. Le Push ne garantit jamais une sonnerie continue après fermeture de la PWA.
