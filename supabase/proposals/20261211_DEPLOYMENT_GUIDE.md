# Guide de mise en service — suppression définitive de conversation

Ce guide décrit uniquement les opérations futures. Aucun fichier SQL, aucune Edge Function, aucun secret et aucun scheduler ne sont actifs dans l'environnement Supabase actuel.

## 1. Ordre exact des opérations

1. Sauvegarder l'état actuel de la base et vérifier qu'aucune migration n'est en cours.
2. Vérifier le schéma réel des tables concernées avec les requêtes catalogues prévues dans la revue de mise en service.
3. Vérifier les clés étrangères, les actions `ON DELETE`, les contraintes, les index, les politiques RLS et les permissions.
4. Vérifier les buckets Storage, leurs politiques et les chemins réellement utilisés.
5. Vérifier que la publication `supabase_realtime` existe et contient la table `conversation_deletion_requests`.
6. Appliquer la proposition [`20261211_conversation_deletion_final.sql`](./20261211_conversation_deletion_final.sql).
7. Vérifier que les RPC, tables, index, RLS et publication ont été créés comme prévu.
8. Configurer les secrets de l'Edge Function sans les placer dans le frontend.
9. Déployer [`conversation-deletion-purge`](../functions/conversation-deletion-purge/index.ts).
10. Tester l'Edge Function avec une demande de test contrôlée et aucune donnée réelle sensible.
11. Vérifier les logs, les baux, les reprises et les erreurs.
12. Appliquer uniquement après validation la proposition [`20261211_conversation_deletion_scheduler.sql`](./20261211_conversation_deletion_scheduler.sql).
13. Vérifier que le job périodique apparaît dans `cron.job`.
14. Tester une interruption simulée puis vérifier la reprise automatique.
15. Exécuter les tests avec deux téléphones réels et deux comptes de test.
16. Conserver une procédure de rollback documentée avant toute activation utilisateur.

## 2. Configurations Supabase nécessaires

### Base de données

Vérifier avant application :

- tous les identifiants concernés sont des UUID ;
- `conversations.couple_id -> couples.id` utilise `ON DELETE CASCADE` ;
- `couple_members.couple_id -> couples.id` utilise `ON DELETE CASCADE` et une FK non différable ;
- `messages.conversation_id -> conversations.id` utilise `ON DELETE CASCADE` ;
- `message_receipts.message_id -> messages.id` utilise `ON DELETE CASCADE` ;
- `message_receipts.conversation_id -> conversations.id` utilise `ON DELETE CASCADE` ;
- `(couple_members.couple_id, couple_members.user_id)` est unique ;
- les RPC existantes de jumelage contrôlent toujours la limite à deux membres ;
- aucune autre RPC ou politique ne permet d'insérer directement un troisième membre ;
- les tables `messages` et `message_receipts` peuvent être supprimées par les cascades prévues ;
- aucune autre FK ne provoque une suppression hors périmètre.

### Realtime

Vérifier que :

- la publication `supabase_realtime` existe ;
- `public.conversation_deletion_requests` est publiée ;
- les politiques Realtime permettent aux deux membres de recevoir les changements ;
- les événements ne sont pas accessibles à un utilisateur extérieur.

### Storage

Vérifier que :

- `couple-photos`, `couple-music` et `couple-videos` existent ;
- les chemins suivent `<couple_id>/<user_id>/<message_id>.<extension>` ;
- les politiques RLS permettent au serveur de supprimer les objets ;
- aucune politique ne permet à un utilisateur de supprimer un objet hors de son périmètre ;
- les objets partagés sont détectés avant suppression.

### Scheduler

Vérifier avant application :

- `pg_cron` est installé ;
- `pg_net` est installé ;
- les fonctions de Vault sont disponibles ;
- les secrets Vault sont nommés exactement :
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
- le job est planifié toutes les cinq minutes ;
- le job possède un timeout adapté ;
- les journaux cron sont consultables.

## 3. Secrets à renseigner

Les variables suivantes sont nécessaires :

| Secret | Usage | Où le renseigner |
|---|---|---|
| `SUPABASE_URL` | URL du projet pour les clients serveur | Automatique dans Edge Functions ; aussi Vault pour le scheduler |
| `SUPABASE_ANON_KEY` | Client utilisateur authentifié | Automatique dans Edge Functions |
| `SUPABASE_SERVICE_ROLE_KEY` | Opérations serveur limitées à la purge | Automatique dans Edge Functions ; aussi Vault pour le scheduler |
| `CONVERSATION_DELETION_ALLOWED_ORIGIN` | Origine exacte autorisée pour les appels navigateur | Secret personnalisé à configurer |

Règles :

- ne jamais mettre ces valeurs dans `js/`, `index.html`, les tests, les fichiers publics ou les journaux ;
- ne jamais retourner `SUPABASE_SERVICE_ROLE_KEY` dans une réponse ;
- ne jamais écrire la clé dans une migration ou un fichier versionné ;
- ne pas renseigner manuellement `SUPABASE_URL`, `SUPABASE_ANON_KEY` ou `SUPABASE_SERVICE_ROLE_KEY` sauf si la configuration locale du projet exige explicitement leur injection ;
- utiliser uniquement les secrets Supabase Edge Function pour le secret personnalisé ;
- stocker `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` dans Vault pour le scheduler ;
- faire tourner les secrets en cas d'exposition éventuelle ;
- vérifier que les logs ne contiennent ni clé ni jeton.

## 4. Déploiement de l'Edge Function

Depuis la racine du projet :

```bash
deno check supabase/functions/conversation-deletion-purge/index.ts
deno fmt --check supabase/functions/conversation-deletion-purge/index.ts
supabase functions deploy conversation-deletion-purge --project-ref <PROJECT_REF>
```

Configurer ensuite uniquement le secret personnalisé dans Supabase :

```bash
supabase secrets set \
  CONVERSATION_DELETION_ALLOWED_ORIGIN="<ORIGINE_HTTPS>"
```

Ne pas exécuter ces commandes avant validation du schéma et des permissions.

La configuration locale [`supabase/config.toml`](../config.toml) doit conserver :

```toml
[functions.conversation-deletion-purge]
verify_jwt = true
```

## 5. Configuration du scheduler

1. Vérifier que les secrets sont présents dans Vault sous les noms indiqués.
2. Vérifier la proposition [`20261211_conversation_deletion_scheduler.sql`](./20261211_conversation_deletion_scheduler.sql).
3. Relire le job avant application.
4. Appliquer la proposition dans la base après validation.
5. Vérifier avec une requête de lecture que le job existe.
6. Vérifier que l'intervalle est `*/5 * * * *`.
7. Vérifier que le job est créé avec `active = false`.
8. Vérifier que le job utilise `service_role` et le header `x-conversation-deletion-scheduler: 1`.
9. Tester une tâche `accepted` contrôlée.
10. Vérifier qu'une tâche avec bail expiré est reprise une seule fois.
11. Activer explicitement le job uniquement après les tests.
12. Vérifier les journaux `cron.job_run_details`.

Le job doit rester désactivé jusqu'à la réussite des tests de la fonction Edge.

## 6. Vérifications de sécurité

- aucun secret n'est présent dans le frontend ;
- aucune clé service_role n'est utilisée dans `js/` ;
- la fonction vérifie le JWT utilisateur pour les appels navigateur ;
- le mode scheduler exige la clé service_role ;
- la RPC de revendication utilisateur vérifie le consentement ;
- la RPC de récupération est accordée uniquement à `service_role` ;
- les écritures directes sur les tables de purge sont interdites aux utilisateurs ;
- les fonctions privilégiées utilisent `search_path = pg_catalog` ;
- les fonctions sont propriétaires de `postgres` ;
- les baux empêchent deux workers simultanés ;
- les objets partagés ne sont jamais supprimés ;
- aucune suppression de couples, membres, comptes, profils ou paramètres n'est prévue ;
- aucune suppression directe de `storage.objects` n'est utilisée ;
- la conversation n'est supprimée qu'après vérification complète.
- le trigger `messages_conversation_deletion_storage_guard` bloque toute nouvelle référence à un objet marqué `pending`, `removing` ou `removed` pendant la purge.

## 7. Tests avec deux téléphones

Effectuer les tests avec deux comptes de test distincts :

1. Demandeur crée une demande.
2. Le partenaire reçoit une notification.
3. Refus : aucune donnée ni fichier ne change.
4. Nouvelle demande puis acceptation.
5. Les deux appareils affichent « Suppression en cours ».
6. Aucun appareil ne nettoie IndexedDB avant `completed`.
7. Couper le réseau pendant la purge.
8. Rouvrir l'application : la tâche doit reprendre.
9. Fermer les deux applications : le scheduler doit reprendre la tâche.
10. Vérifier les fichiers exclusifs supprimés.
11. Vérifier les fichiers partagés conservés.
12. Vérifier les messages et reçus supprimés par cascade.
13. Vérifier que le couple, les membres, les comptes, profils et paramètres restent inchangés.
14. Vérifier que les autres conversations restent intactes.
15. Vérifier que les deux appareils reçoivent `completed`.
16. Vérifier que le nettoyage local intervient uniquement après `completed`.
17. Recharger les deux applications : aucune donnée supprimée ne réapparaît.

Important : le projet ne contient actuellement aucun service Push. Une application entièrement fermée ne peut pas recevoir une notification système locale. La reprise serveur garantit néanmoins que l'état `completed` est persistant et sera récupéré à la prochaine ouverture. Pour une notification réellement poussée pendant que l'application est fermée, un service Push séparé doit être conçu et déployé ; cette fonctionnalité n'est pas incluse dans cette préparation.

## 8. Diagnostic en cas d'échec

1. Vérifier le statut dans `conversation_deletion_requests`.
2. Vérifier `conversation_deletion_purge_tasks`.
3. Vérifier `conversation_deletion_storage_items`.
4. Lire `failure_reason` et `last_error`.
5. Vérifier `phase`, `attempt_count`, `lease_until` et `worker_token`.
6. Vérifier les logs de la fonction Edge.
7. Vérifier les logs de `pg_cron` et `pg_net`.
8. Vérifier les erreurs Storage.
9. Vérifier les références actives depuis une autre conversation.
10. Vérifier les contraintes FK et les cascades.
11. Ne relancer aucune suppression manuelle tant que la cause n'est pas identifiée.
12. Si le bail est expiré, laisser le scheduler reprendre ou relancer une reprise contrôlée.
13. Si une erreur est permanente, conserver la tâche en `failed` et résoudre la cause avant reprise.

## 9. Éviter toute perte de données en cas d'interruption

- ne jamais supprimer la conversation avant la vérification Storage ;
- ne jamais supprimer les objets partagés ;
- conserver les inventaires persistants ;
- utiliser des baux expirables ;
- rendre chaque étape idempotente ;
- conserver les erreurs et les tentatives ;
- vérifier les données avant la suppression de la conversation ;
- vérifier les cascades après suppression ;
- ne passer à `completed` qu'après toutes les vérifications ;
- ne nettoyer IndexedDB qu'après `completed` ;
- conserver l'historique de la demande ;
- ne modifier ni les couples ni les comptes ;
- utiliser une base de test avant toute donnée réelle.

## 10. Checklist finale

- [ ] Schéma réel vérifié.
- [ ] FK et actions `ON DELETE` vérifiées.
- [ ] Unicité des membres vérifiée.
- [ ] RLS vérifiées.
- [ ] Permissions vérifiées.
- [ ] Publication Realtime vérifiée.
- [ ] Buckets et politiques Storage vérifiés.
- [ ] Secrets configurés sans fichier versionné.
- [ ] Edge Function validée avec `deno check`.
- [ ] Edge Function déployée.
- [ ] Proposition SQL appliquée.
- [ ] RPC testées.
- [ ] Reprise utilisateur testée.
- [ ] Scheduler configuré.
- [ ] Reprise automatique testée sans téléphone ouvert.
- [ ] Fichiers partagés conservés.
- [ ] Cascades vérifiées.
- [ ] Notifications des deux appareils vérifiées.
- [ ] Nettoyage IndexedDB vérifié après `completed`.
- [ ] Aucun impact sur les autres conversations.
- [ ] Aucun impact sur comptes, couples, profils ou paramètres.
- [ ] Journalisation vérifiée.
- [ ] Plan de diagnostic prêt.
- [ ] Tests réels sur deux téléphones réussis.

La fonctionnalité ne doit être déclarée opérationnelle qu'après la réussite de tous ces points.
