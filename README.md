# Notre Carnet

Amélioration de l'application pour gérer les informations du couple.

Fonctionnalités ajoutées:
- Écran de configuration initiale au premier lancement
- Gestion des prénoms, surnoms, date de début de relation et photo du couple
- Options de paramètres pour modifier ces informations à tout moment
- Affichage des surnoms sur la page d'accueil lorsqu'activé
- Verrouillage facultatif de l'application par PIN à 4 ou 6 chiffres, configuré localement sur chaque appareil
- Préférences de notifications locales par profil, avec alertes de nouveaux messages, sons, vibrations compatibles, plage « Ne pas déranger » et masquage du contenu
- Personnalisation visuelle par profil : palettes, couleurs, formes, fonds, taille du texte, animations et réglages par section, avec aperçu avant application
- Catégorie « Langue et accessibilité » : huit langues, taille du texte, contraste renforcé, réduction des effets et animations, grandes zones tactiles et navigation à une main sur mobile
- Paramètres réorganisés en six catégories avec une page dédiée, un retour vers la liste et des indicateurs pour les notifications ou le verrouillage actifs

Le verrouillage protège l'accès à l'interface, sans chiffrer les données locales. Le PIN est stocké sous forme de dérivé PBKDF2 avec sel dans le navigateur; l'activation nécessite HTTPS (ou localhost) et Web Crypto. Les tentatives sont limitées progressivement. Le déverrouillage biométrique utilise WebAuthn et Supabase Edge Functions après activation du déploiement décrit ci-dessous. Supabase ne reçoit que l'identifiant et la clé publique de l'authentificateur; aucune donnée biométrique n'est accessible à l'application. Le PIN reste disponible comme solution de récupération. La perte du stockage de ce navigateur fait perdre l'identité Supabase anonyme de l'appareil et la configuration locale du PIN.

Les alertes de nouveaux messages utilisent les événements Realtime et ne couvrent que les messages reçus pendant que l'application est ouverte. Les notifications système demandent une autorisation du navigateur et un contexte sécurisé (HTTPS ou localhost). Les sons personnalisés et les préférences sont conservés dans le stockage local de l'appareil, séparément pour chaque profil. La lecture audio automatique et la vibration dépendent des capacités et restrictions du navigateur/appareil. Les notifications lorsque l'application est fermée nécessitent un service Push serveur qui n'est pas configuré. Les appels, messages vocaux, médias partagés, souvenirs synchronisés et activités du partenaire sont désactivés tant qu'aucune source d'événements reçus n'est disponible.

La personnalisation visuelle est enregistrée localement par profil dans le navigateur et n'écrase pas les préférences de l'autre partenaire. L'aperçu applique temporairement les changements à l'interface; « Appliquer » les conserve, « Annuler » revient aux derniers réglages enregistrés et « Restaurer » rétablit puis enregistre le design d'origine. Les préférences n'incluent pas les réglages indépendants déjà présents dans les paramètres de conversation et des médias. Les couleurs, fonds et formes s'adaptent au thème clair/sombre; les options de section s'appliquent aux espaces de l'application concernés. La conservation dépend du stockage local du navigateur et ne synchronise pas les appareils.

La langue est appliquée immédiatement et conservée selon le profil local existant. Les réglages d'accessibilité utilisent le même stockage local par profil que la personnalisation visuelle. Le navigateur suit aussi les préférences système de réduction du mouvement et, lorsqu'elles sont disponibles, de contraste renforcé. La navigation à une main place la barre principale en bas uniquement sur les petits écrans; elle n'affecte pas l'ordinateur et est masquée dans la vue plein écran des messages pour ne pas recouvrir le compositeur. Aucun test sur un téléphone physique n'a été effectué.

Les paramètres principaux s'ouvrent désormais depuis une liste de catégories : apparence, notifications, confidentialité et sécurité, stockage, langue et accessibilité, informations et état de l'application. Les réglages de notification restent accessibles depuis le menu de la conversation, qui renvoie vers leur nouvelle page centralisée. L'état réseau reflète uniquement `navigator.onLine`; l'état hors ligne indique l'activation réelle du service worker. La sauvegarde et l'importation des données restent dans la catégorie d'informations.

Le bouton Retour ferme d'abord le dialogue, menu ou sous-page le plus proche; depuis une section, il revient directement à l'accueil sans modifier l'URL. À l'accueil, deux retours en moins de deux secondes tentent de fermer la fenêtre. Les navigateurs ne permettent pas toujours à une page de se fermer elle-même; l'application n'affiche donc aucune fausse confirmation et la fermeture peut nécessiter l'action du navigateur ou du système.

Le centre de stockage distingue les données locales de l'appareil des messages distants. Il mesure les fichiers audio et fonds IndexedDB, ainsi que les photos de galerie conservées en data URL; les tailles de LocalStorage sont des estimations et n'incluent pas les surcoûts internes du navigateur. L'estimation `navigator.storage.estimate()` concerne toute l'origine et peut inclure les ressources de l'application. La taille réelle de la base Supabase n'est pas exposée; seul le nombre de messages chargés est indiqué, et aucune donnée distante n'est modifiée.

L'inventaire local permet de trier, prévisualiser puis supprimer individuellement les photos locales, pistes musicales, fonds de conversation et sons de notification personnalisés, avec confirmation explicite. Les messages, souvenirs, données partagées et autres paramètres ne sont jamais supprimés depuis cet écran. La recherche de doublons utilise SHA-256 sur les fichiers comparables jusqu'à 32 Mio; elle ne supprime rien. Les navigateurs sans énumération IndexedDB ou Web Crypto affichent les mesures ou la comparaison comme indisponibles. Le nettoyage du cache ne concerne que les caches de ressources `carnet-*`, demande confirmation et peut interrompre l'accès hors ligne jusqu'au prochain chargement en ligne.

- Mise à jour instantanée sans rechargement

## Activer WebAuthn dans Supabase

Le code du projet est préparé dans `supabase/`. Le déploiement n'est pas effectué depuis ce dépôt : il faut appliquer la migration, activer les connexions anonymes Supabase et déployer la fonction dans le projet `bmuoiexhmpgvyqxzxtyi`.

1. Dans Supabase Dashboard → Authentication → Sign In / Providers, activez **Anonymous Sign-Ins**. L'application crée alors une identité anonyme persistante distincte de la session Supabase des autres fonctionnalités.
2. Dans SQL Editor, exécutez le contenu de `supabase/migrations/202611280001_webauthn.sql`. Les tables sont protégées par RLS et ne donnent aucun accès direct à `anon` ou `authenticated`; seule la fonction Edge utilise `service_role`.
3. Depuis le terminal, connectez le CLI et liez le projet :

   ```powershell
   supabase login
   supabase link --project-ref bmuoiexhmpgvyqxzxtyi
   ```

4. Configurez les secrets avec l'origine publique exacte de l'application et son RP ID (nom d'hôte, sans protocole ni chemin). Exemple à remplacer par le vrai domaine :

   ```powershell
   supabase secrets set WEBAUTHN_ORIGIN="https://carnet.example.com" WEBAUTHN_RP_ID="carnet.example.com" WEBAUTHN_RP_NAME="Notre Carnet" --project-ref bmuoiexhmpgvyqxzxtyi
   ```

   L'Edge Runtime fournit `SUPABASE_URL` et ses clés publishable/secret (noms historiques et nouveaux noms pris en charge par la fonction). Vérifiez leur présence dans Edge Function Secrets. La clé secrète n'est utilisée que côté fonction pour le stockage privé; ne la mettez jamais dans le dépôt ou dans `supabase.js`.
5. Déployez la fonction, dont `verify_jwt = true` est explicitement configuré :

   ```powershell
   supabase functions deploy webauthn --project-ref bmuoiexhmpgvyqxzxtyi
   ```

6. Publiez ensuite les fichiers web modifiés et attendez l'activation de la nouvelle version du service worker. Les passkeys sont liées à l'utilisateur Auth anonyme propre à ce navigateur/appareil; les clés privées et données biométriques restent gérées par le système de l'appareil.

La fonction exige un authentificateur de plateforme avec `userVerification: required` et demande une attestation WebAuthn `none`. Elle n'accepte donc pas de certificat d'attestation et ne collecte pas d'identifiant matériel. Une plateforme peut confirmer l'utilisateur par empreinte, visage ou code de l'appareil; le site ne peut pas imposer ni lire le facteur exact choisi par le système. Le PIN local reste disponible hors ligne et en secours.

La dépendance serveur est épinglée à SimpleWebAuthn 13.3.3 pour le runtime Deno 2.1 actuellement utilisé par Supabase Edge; l'API de décodage rejette toute attestation autre que `none` avant vérification. La version majeure 14 de SimpleWebAuthn demande Deno 2.4 ou plus récent.

### Parcours à valider après déploiement

- Enregistrer un authentificateur sur un appareil compatible; vérifier qu'il apparaît dans « Voir les appareils enregistrés » et que les tables ne contiennent que l'identifiant, la clé publique, le compteur, les transports et le nom d'appareil.
- Verrouiller puis valider une authentification valide; vérifier qu'une credential appartenant à un autre compte, une signature altérée, une origine/RP ID incorrecte, un challenge expiré ou réutilisé est refusé.
- Avec « Empreinte avec PIN de secours », refuser le dialogue système puis utiliser le PIN; vérifier qu'un mauvais PIN demeure soumis à la limitation existante.
- Tester hors ligne ou sans authentificateur : l'accès PIN doit rester possible si le PIN est configuré.
- Supprimer une credential; la suppression exige une nouvelle authentification WebAuthn avec la credential ciblée.

Les cérémonies réelles et ces scénarios d'intégration nécessitent le projet Supabase configuré et un appareil doté d'un authentificateur. Ils n'ont pas été exécutés depuis l'environnement de développement actuel.
