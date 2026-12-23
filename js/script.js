/* ===== Carnet PWA — Application Logic ===== */

const STORAGE_KEYS = {
  settings: 'carnet_settings',
  memories: 'carnet_memories',
  gallery: 'carnet_gallery',
  audios: 'carnet_audios',
  challenge: 'carnet_challenge',
  challengeHistory: 'carnet_challenge_history',
  gameState: 'carnet_game_state',
  messages: 'carnet_messages',
  messageSettings: 'carnet_message_settings',
  dates: 'carnet_dates',
  goals: 'carnet_goals',
  places: 'carnet_places'
};

const GAME_CATEGORIES = {
  romantique: {
    label: '🟢 Romantique',
    labelKey: 'game.romantic',
    actions: [
      'Envoie un texto tendre à ton partenaire avec un mot doux et un cœur.',
      'Prépare un café ou un thé à deux et partage un moment sans téléphone.',
      'Fais un compliment sincère à ton partenaire en plein milieu de la journée.',
      'Organise une petite surprise avec une fleur, un mot ou une gourmandise.',
      'Propose une promenade romantique à la tombée de la nuit.',
      'Échangez vos plus beaux souvenirs de la première rencontre.',
      'Fais une carte manuscrite avec trois raisons pour lesquelles tu l’aimes.',
      'Prépare un dîner à la lumière des bougies, même en semaine.',
      'Offre un câlin d’au moins 30 secondes sans parler.',
      'Prends une photo de vous deux et publie-la avec un joli message.',
      'Lance un défi de câlin à chaque fois que l’un de vous dit “j’aime”.',
      'Écrivez ensemble une liste de 10 rêves de couple à réaliser.',
      'Choisissez une chanson romantique et dansez ensemble dans le salon.',
      'Préparez une mini escape game romantique à la maison.',
      'Faites une promenade main dans la main en silence pendant 10 minutes.',
      'Offrez un petit cadeau symbolique sans raison particulière.',
      'Échangez un compliment sur la façon dont l’autre vous fait rire.',
      'Créez une playlist spéciale “notre histoire”.',
      'Planifiez une date surprise pour le week-end prochain.',
      'Faites un “moment sans écran” pendant une heure entière.',
      'Écrivez une lettre d’amour et glissez-la dans sa poche.',
      'Envoyez un message vocal tendre au milieu de la journée.',
      'Faites une séance photo spontanée avec votre meilleur sourire.',
      'Organisez une soirée cuisine à deux avec un dessert spécial.',
      'Partagez un secret doux que vous n’avez jamais dit à voix haute.',
      'Choisissez un souvenir marquant et racontez-le comme si c’était un film.',
      'Proposez un rituel du soir à deux après le dîner.',
      'Mettez une musique romantique et faites une sieste blottie.',
      'Échangez vos plus beaux mots d’amour avant de dormir.',
      'Préparez une petite surprise cachée à découvrir demain.',
      'Faites un dessin de votre couple et offrez-le en cadeau.',
      'Mettez un post-it avec une phrase tendre sur le miroir.',
      'Racontez à l’autre ce qui vous fait le plus craquer chez lui ou elle.',
      'Prenez un moment pour remercier votre partenaire pour sa présence.',
      'Faites une promenade au coucher du soleil et prenez une photo.',
      'Offrez un baiser surprise quand l’autre s’y attend le moins.',
      'Écrivez un “merci” pour un geste souvent oublié.',
      'Planifiez un mini voyage en imagination pour ce soir.',
      'Organisez une soirée jeux de société à deux.',
      'Proposez une “date de la semaine” à garder dans votre agenda.',
      'Faites une déclaration romantique en utilisant un mot rare.',
      'Préparez un snack spécial pour votre partenaire à son retour.',
      'Renseignez-vous sur ses rêves de couple et partagez les vôtres.',
      'Échangez une carte “pour aujourd’hui” avec une phrase sincère.',
      'Faites un rituel de gratitude devant un verre de vin ou de thé.',
      'Partagez une chanson qui vous rappelle la première fois que vous vous êtes vus.',
      'Trouvez un moyen original de dire “je pense à toi”.',
      'Prenez un moment pour vous écouter sans interruption.',
      'Préparez un petit mot doux à glisser dans son sac ou sa poche.',
      'Faites un compliment sur sa façon de vous aider au quotidien.',
      'Proposez une “date de la pluie” avec musique, chocolat et câlins.',
      'Offrez un moment de calme sans plan, juste à deux.',
      'Invitez votre partenaire à raconter un rêve romantique qu’il aimerait vivre.',
      'Faites un cœur avec vos mains et offrez-le en silence.',
      'Mettez une phrase tendre en fond d’écran de votre téléphone.',
      'Préparez une surprise à base de dessert et de musique.',
      'Choisissez un endroit où vous voulez aller ensemble et discutez-en.',
      'Partagez un souvenir de votre première fête ou première escapade.',
      'Écrivez un petit poème à votre partenaire.',
      'Aidez l’autre à réaliser un petit geste de confort aujourd’hui.',
      'Faites un moment “juste nous” avec un thé et une chanson.',
      'Enregistrez un audio où vous dites ce que vous aimez chez lui ou elle.',
      'Dites “je suis fier de nous” au moins une fois aujourd’hui.',
      'Passez une heure à regarder des photos de vous deux.',
      'Faites un bilan doux de votre semaine à deux.',
      'Mettez un bouquet de fleurs ou un élément décoratif sur la table.',
      'Préparez un moment de détente avec un masque ou un soin.',
      'Échangez une caresse douce comme une petite marque d’amour.',
      'Faites un “merci” pour quelque chose de simple et quotidien.',
      'Choisissez un souvenir à mettre dans votre carnet de couple.',
      'Répétez à voix haute une phrase d’amour en regardant l’autre.',
      'Prenez le temps d’écouter ce qui vous a touché cette semaine.',
      'Proposez un moment de tendresse sans aucune autre attente.',
      'Faites un “jeu du compliment” pendant 5 minutes.',
      'Préparez une mini liste de “petits bonheurs à deux”.',
      'Donnez un petit baiser comme un signe de tendresse.',
      'Réveillez-vous un peu plus tôt pour un moment calme ensemble.',
      'Installez une ambiance douce avec des bougies ou de la lumière.',
      'Parlez de votre avenir comme si vous étiez déjà en train de le construire.',
      'Faites un rituel de “bonne nuit” avec un mot tendre.',
      'Préparez un événement simple mais spécial à partager ce soir.',
      'Dites à votre partenaire ce que vous appréciez vraiment chez lui ou elle.',
      'Faites un rituel de “bonjour” avec un sourire plus long que d’habitude.',
      'Préparez un mini goûter à deux et profitez du moment.',
      'Faites un souvenir avec une image ou une photo d’aujourd’hui.',
      'Invitez votre partenaire à choisir une activité romantique pour demain.',
      'Écrivez un message rempli d’amour et de gratitude.',
      'Échangez un câlin plus longtemps que d’habitude.',
      'Offrez un moment d’attention complète sans téléphone.',
      'Faites un “compliment surprise” à chaque fois que vous vous voyez.',
      'Prenez une photo de votre main dans la sienne.',
      'Mettez une musique douce et profitez d’un silence doux.',
      'Proposez une date improvisée à deux avec un thème romantique.',
      'Dites à voix haute ce que vous aimez dans votre relation.',
      'Faites un moment de complicité juste pour vous deux.',
      'Échangez un petit mot avec des mots que vous n’utilisez pas souvent.',
      'Faites une surprise au moment du repas pour rendre la journée plus belle.',
      'Mettez votre relation au centre d’un moment calme.',
      'Racontez un moment tendre de votre histoire à l’autre.',
      'Laissez un mot doux sur le téléphone de votre partenaire.',
      'Créez une image mentale de votre futur plus beau.',
      'Proposez une danse lente pour une chanson préférée.',
      'Choisissez un thème romantique et organisez une petite date.',
      'Faites un regard complice et partagez un sourire.',
      'Organisez un “moment de douceur” en fin de soirée.',
      'Offrez une petite attention sans même en parler.',
      'Demandez à l’autre ce qui lui ferait plaisir aujourd’hui.',
      'Faites un échange de compliments pendant cinq minutes.',
      'Partagez encore une fois votre plus beau souvenir.',
      'Mettez un mot doux sur sa serviette ou son oreiller.',
      'Prenez le temps de vous dire “je suis content de toi”.',
      'Faites un rituel avec votre parfum, votre chanson ou votre boisson préférée.',
      'Écrivez une citation qui vous représente tous les deux.',
      'Organisez un moment de calme avec un thé ou un chocolat chaud.',
      'Racontez le moment où vous vous êtes sentis le plus proches.',
      'Faites une petite surprise qu’il ou elle ne verra pas venir.',
      'Invitez l’autre à un moment jusqu’à la fin de la soirée.',
      'Dites à voix haute ce qui vous rend heureux dans votre couple.',
      'Échangez un mot doux à chacun de vos passages dans la journée.',
      'Écrivez un court texte qui pourrait devenir une carte de vœux.',
      'Proposez une nouvelle tradition romantique pour votre couple.',
      'Prenez un instant pour vous rappeler pourquoi vous êtes ensemble.',
      'Soyez attentif à une petite joie de votre partenaire aujourd’hui.',
      'Faites un petit dessin ou une carte improvisée.',
      'Dites “je t’aime” avec un regard tranquille et sincère.',
      'Passez un moment à rêver ensemble à un endroit spécial.',
      'Préparez un petit mot qui vous ressemble tous les deux.',
      'Racontez vous-même un épisode romantique de votre histoire.',
      'Choisissez une chanson et faites un échange de pensées.',
      'Faites un moment de tendresse avant de vous séparer.',
      'Revisitez un souvenir que vous aimez particulièrement.',
      'Proposez une activité à deux sans pression ni contrainte.',
      'Sortez un instant pour respirer et vous regarder.',
      'Faites une surprise simple mais pleine de douceur.',
      'Partagez un rêve futur de couple avec un grand sourire.',
      'Mettez une petite attention sur le téléphone de l’autre.',
      'Faites un geste tendre au bon moment, sans prévoir grand chose.',
      'Partagez un moment de calme à deux avant de dormir.',
      'Offrez un compliment sur quelque chose de rare chez votre partenaire.',
      'Écrivez aujourd’hui “ce que j’aime chez toi”.',
      'Choisissez un mot de tendresse à utiliser ce soir.',
      'Faites un échange de regards complice pendant quelques minutes.'
    ],
    truths: [
      'Quelle est la chose la plus romantique que vous ayez déjà faite ensemble ?',
      'Quel souvenir de notre histoire vous fait sourire quand vous y pensez ?',
      'Quel geste d’affection vous rend vraiment heureux ?',
      'Quelle qualité chez votre partenaire vous attire le plus ?',
      'Quel endroit vous ferait rêver pour une date parfaite ?',
      'Quel est votre plus beau souvenir de la dernière fois où vous vous êtes vus ?',
      'Quel mot ou phrase vous fait toujours craquer ?',
      'Que souhaitez-vous que votre partenaire fasse plus souvent ?',
      'Quel rêve de couple aimeriez-vous réaliser ensemble ?',
      'Qu’est-ce qui vous rend fier de votre relation ?',
      'Quelle chanson vous rappelle le plus votre histoire ?',
      'Quelle petite attention vous ferait le plus plaisir ?',
      'Comment aimeriez-vous vous sentir chouchouté ce week-end ?',
      'Quel moment de votre relation vous a le plus marqué ?',
      'Qu’est-ce qui vous a le plus surpris chez l’autre au début ?',
      'Quel souvenir de votre vie à deux vous voudriez garder éternellement ?',
      'Quel type de surprise vous plaît le plus ?',
      'Que souhaiteriez-vous partager d’unique avec l’autre ?',
      'Quel rêve romantique vous avez envie de concrétiser ?',
      'Quel petit rituel de couple aimeriez-vous créer ?',
      'Quelle place tient l’amour dans votre quotidien ?',
      'Quel compliment aimeriez-vous entendre aujourd’hui ?',
      'Quelle qualité chez l’autre vous apaise le plus ?',
      'Quel geste de tendresse vous fait vous sentir aimé ?',
      'Quel souvenir vous donne envie de revivre encore ?',
      'Quelle aventure romantique rêvez-vous de vivre ?',
      'Quelle tendance de couple aimeriez-vous essayer ?',
      'Quel moment de la journée vous semble le plus magique à deux ?',
      'Qu’est-ce qui vous fait rire quand vous pensez à votre partenaire ?',
      'Quelle chanson ferait le parfait fond sonore de votre relation ?',
      'Quel mot doux aimeriez-vous entendre aujourd’hui ?',
      'Quelle petite chose simple vous fait un grand bien ?',
      'Quel souvenir vous donne envie de raconter à vos enfants un jour ?',
      'Quel geste de couple vous semble particulièrement beau ?',
      'Quel rêve de futur aimeriez-vous partager ?',
      'Quelle qualité chez l’autre vous inspire le plus ?',
      'Quel moment à deux vous a rendu le plus heureux ?',
      'Quel objet de la maison vous rappelle le plus votre couple ?',
      'Quel endroit vous ferait vous sentir en paix à deux ?',
      'Quelle phrase de l’autre vous reste encore en tête ?',
      'Quel petit plaisir aimez-vous partager ensemble ?',
      'Quelle surprise simple vous ferait fondre ?',
      'Quelle aventure à deux avez-vous envie de refaire ?',
      'Quel souvenir d’une date spéciale vous reste gravé ?',
      'Comment aimeriez-vous célébrer votre prochain anniversaire ?',
      'Quel moment de votre histoire vous fait dire “on a de la chance” ?',
      'Quel endroit vous ferait vivre un moment romantique parfait ?',
      'Quelle petite attention vous rappelle que vous êtes aimé ?',
      'Quel rêve de couple voulez-vous garder secret ?',
      'Quel geste vous fait sentir à l’aise dans la relation ?',
      'Quel souvenir vous fait encore rougir ?',
      'Quel détail chez votre partenaire vous fait craquer ?',
      'Comment vous imaginez-vous dans 10 ans à deux ?',
      'Quelle belle tradition aimeriez-vous instaurer ?',
      'Quel moment à deux vous a donné la plus grande confiance ?',
      'Qu’est-ce qu’un “jour parfait” à deux pour vous ?',
      'Quel souvenir vous paraît encore plus beau au fil du temps ?',
      'Quelle phrase d’amour vous voudriez pouvoir dire aujourd’hui ?',
      'Qu’est-ce qui vous rend unique en couple ?',
      'Quel type de date vous plaît le plus ?',
      'Quelle sensation vous avez quand vous êtes avec l’autre ?',
      'Quel objet symbolise le mieux votre relation ?',
      'Quel moment à deux vous a rendu le plus nostalgique ?',
      'Quel geste d’amour aimeriez-vous recevoir aujourd’hui ?',
      'Quelle histoire de couple aimeriez-vous raconter à quelqu’un ?',
      'Quel moment à deux vous fait croire au destin ?',
      'Quelle surprise romantique vous souhaiteriez vivre ?',
      'Quelle étape de votre histoire vous semble la plus précieuse ?',
      'Quelle phrase simple vous représente tous les deux ?',
      'Quel sentiment vous voulez faire grandir dans votre couple ?',
      'Quel souvenir vous fait sourire à chaque fois ?',
      'Quel moment de tendresse à deux aimeriez-vous revivre ?',
      'Quelle idée de date vous semble parfaite pour le prochain week-end ?',
      'Quel geste d’amour vous plaît infiniment ?',
      'Quel rêve simple aimeriez-vous partager aujourd’hui ?',
      'Comment définiriez-vous votre amour en une phrase ?'
    ]
  },
  drole: {
    label: '🟡 Drôle',
    labelKey: 'game.funny',
    actions: [
      'Fais une imitation de ton partenaire pendant 30 secondes sans rire.',
      'Chante une chanson de votre choix en mode “téléphone portable au maximum”.',
      'Fais une petite danse de la victoire dès que l’autre entre dans la pièce.',
      'Raconte une blague romantique et fais semblant d’être sérieux.',
      'Joue à la “voix de robot” pendant 2 minutes pendant la préparation du repas.',
      'Fais un “discours” très solennel pour annoncer qu’un biscuit est devenu magique.',
      'Fais un “coup de théâtre” en entrant dans la pièce avec une serviette sur la tête.',
      'Invente une phrase de motivation ultra dramatique pour une tâche simple.',
      'Pense à un surnom ridicule pour l’autre pendant toute la journée.',
      'Fais un mini sketch sur la façon dont vous avez “gagné” votre relation.',
      'Réalise un moment de complicité à deux avec un petit mot doux et un câlin.',
      'Joue le rôle du chef cuisinier et donne un nom très dramatique à un sandwich.',
      'Fais une pose de mannequin à l’entrée du salon et laisse l’autre te prendre en photo.',
      'Prends une photo de toi en train de faire une “face de héros” après une tâche simple.',
      'Imite un personnage de film romantique pendant une minute entière.',
      'Fais une déclaration d’amour en mode “annonce de l’événement du siècle”.',
      'Fais un petit discours de remerciement à votre café du matin.',
      'Joue à l’agent secret qui doit protéger le dernier biscuit.',
      'Raconte une histoire absurde en partant d’un détail banal du quotidien.',
      'Fais un “quiz” de 3 questions sur l’autre avec des réponses très drôles.',
      'Fais une “publicité” hilarante pour votre partenaire.',
      'Fais un saut de joie à chaque fois que l’autre dit “ok”.',
      'Invente un slogan pour votre couple avec un ton absolument sérieux.',
      'Fais un mini “interview” de votre partenaire avec des questions ridicules.',
      'Joue au “chef” et sert un plat fait de tout ce qui est à portée de main.',
      'Fais un “speech” d’acceptation pour avoir été choisi comme partenaire.',
      'Imite un célèbre couple de films pendant 30 secondes.',
      'Fais une très grande révérence avant de donner un compliment.',
      'Joue au personnage d’un détective qui enquête sur un “mystère du linge”.',
      'Rends un objet banal “mystérieux” et fais une annonce très sérieuse.',
      'Fais une petite chanson sur le repas du soir.',
      'Propose un “prix” ridicule à l’autre pour sa journée.',
      'Fais un “tour de magie” avec un mouchoir et un objet quelconque.',
      'Joue à “ce qui est caché dans la boîte” avec un objet absolument normal.',
      'Fais une très grande description de quelqu’un qui a juste posé un verre.',
      'Invente une mission secrète pour la journée à partir d’une petite tâche.',
      'Déclame une phrase romantique avec une voix de super-héros.',
      'Fais une petite parade quand l’autre revient à la maison.',
      'Fais une “conférence” sur les avantages de la sieste en couple.',
      'Imite un animal adorable pendant 20 secondes à chaque fois que l’autre parle.',
      'Fais un “remake” comique d’une scène romantique classique.',
      'Organise une séance photo de “vous deux en mode sérieux”.',
      'Joue à la “personne la plus importante du monde” pour une minute.',
      'Fais une petite déclaration d’amour depuis la cuisine.',
      'Essaie de donner un titre grandiose à une action banale du quotidien.',
      'Fais un “discours du champion” à propos du dernier morceau de chocolat.',
      'Invente un nouveau mot pour un geste simple comme ouvrir une porte.',
      'Fais une petite bataille de coussins en mode “mission importante”.',
      'Fais un résumé très dramatique de votre journée en une phrase.',
      'Raconte une anecdote ridicule en gardant le visage très sérieux.',
      'Fais une imitation d’un personnage célèbre qui vous adore tous les deux.',
      'Donne un nom héroïque à une simple casserole.',
      'Fais une interview imaginaire de votre partenaire sur sa vie de héros.',
      'Cree un slogan comique pour votre routine du soir.',
      'Fais semblant de faire une annonce officielle sur votre “réunion romantique”.',
      'Joue à la “personne de la journée” avec un air solennel.',
      'Fais une petite chanson avec 3 mots sur votre journée.',
      'Fais un “tour de magie” avec une chaussette et un autre objet.',
      'Raconte l’histoire de votre couple comme une saga de super-héros.',
      'Fais comme si tu étais un critique de cinéma en parlant d’un repas de tous les jours.',
      'Fais une déclaration très élégante sur la dernière boisson que vous avez partagée.',
      'Fais une mini bataille d’éclats de rire pendant une minute.',
      'Imite la voix d’un présentateur de télévision pour annoncer une bonne nouvelle.',
      'Dis une phrase très importante avec le plus grand sérieux possible.',
      'Fais une “réunion d’urgence” pour décider qui a le meilleur goût de biscuits.',
      'Invente une devise drôle pour votre couple à partager ce soir.',
      'Fais une scène de “rendez-vous très officiel” en mode exagéré.',
      'Fais un mini concours de “mieux faire une face d’amoureux”.',
      'Dis une phrase complètement absurde avec le visage le plus sérieux possible.',
      'Fais une “campagne de promotion” pour votre partenaire.',
      'Joue à la “voix de narrateur” pour décrire votre dernière journée.',
      'Prépare une blague “très sérieuse” sur le dernier repas.',
      'Fais un mini “show” avec un geste de danse pour un objet banal.',
      'Dites à votre partenaire une phrase très dramatique sur son goût pour le café.',
      'Invente un “rituel comique” à faire à chaque fois que l’autre arrive.',
      'Fais une imitation de quelqu’un qui croit avoir une mission importante.',
      'Raconte les grandes aventures du canapé comme s’il s’agissait d’un héros.',
      'Fais un “appel d’urgence” pour une petite gourmandise.',
      'Fais une mini présentation de votre partenaire comme s’il s’agissait d’un produit exceptionnel.',
      'Imite un narrateur de documentaire sur votre relation.',
      'Fais un “toast” très sérieux à une tâche simple du quotidien.',
      'Fais une “sérieuse” déclaration sur le mérite du linge propre.',
      'Présente la dernière chose que vous avez mangée comme un chef-d’œuvre.',
      'Fais un “secret” étrange sur votre journée à l’autre.',
      'Invente une équipe de super-héros pour votre couple.',
      'Fais une petite scène théâtrale avec la phrase “c’est la vie”.',
      'Fais une “publication officielle” sur votre dernier moment ensemble.',
      'Raconte votre journée comme si c’était un épisode de série.',
      'Fais une petite guerre de regards complice pour 30 secondes.',
      'Dites un compliment de façon tellement exagérée que ça devient drôle.',
      'Fais un mini “documentaire” sur le canapé de votre salon.',
      'Fais comme si tu étais un chef étoilé et décris un repas très simple.',
      'Organise un “prix du plus grand sourire” pour ce soir.',
      'Réalise une petite “annonce officielle” pour une tasse de café.',
      'Fais une petite improvisation drôle en deux phrases sur la vie de couple.',
      'Dis une phrase très importante avec la plus grande gravité possible.',
      'Fais les gestes d’un personnage de film sur une action simple.'
    ],
    truths: [
      'Quelle est la chose la plus drôle que vous ayez faite ensemble sans le vouloir ?',
      'Quel moment de votre relation vous a fait éclater de rire ?',
      'Quel petit détail du quotidien vous fait toujours rire ?',
      'Quel souvenir comique vous racontez encore souvent ?',
      'Quelle anecdote embarrassante de l’autre vous fait rire ?',
      'Quel mot ou expression de votre partenaire vous fait toujours sourire ?',
      'Quel serait le titre du film de votre relation ?',
      'Quel serait votre slogan de couple le plus absurde ?',
      'Quel est le plus gros “gag” de votre quotidien ?',
      'Quel moment à deux vous a fait perdre votre sérieux ?',
      'Quel comportement de l’autre vous fait rire malgré vous ?',
      'Quelle phrase drôle vous aimez le plus chez l’autre ?',
      'Quel serait votre “super pouvoir” de couple le plus ridicule ?',
      'Quel petit détail du quotidien vous paraît hilarant ?',
      'Quel souvenir de votre première rencontre vous fait encore rire ?',
      'Quelle blague de votre partenaire vous a le plus fait rire ?',
      'Quel serait votre meilleur titre de chanson de couple ?',
      'Quelle scène de film romantique vous ferait rire en vrai ?',
      'Quel petit rituel absurde aimeriez-vous instaurer ?',
      'Quel moment ridicule de votre journée vous a surpris ?',
      'Quel mot drôle votre partenaire emploie souvent ?',
      'Quel serait le plus grand “malaise” romantique de votre vie ?',
      'Quel objet du quotidien vous fait rire en le voyant ?',
      'Quelle situation de couple vous a déjà fait vous demander “mais pourquoi ?” ?',
      'Quelle action de l’autre vous fait rire chaque fois ?',
      'Quel scénario de film de couple vous paraîtrait trop ridicule ?',
      'Quelle petite dispute de routine vous fait rire ensuite ?',
      'Quel moment de votre aventure à deux serait un excellent sketch ?',
      'Quel serait l’intrigue d’un film sur votre quotidien ?',
      'Quel détail de la vie de couple vous semble comique à la fin ?',
      'Quel moment à deux aurait besoin d’une musique de comédie ?',
      'Quelle anecdote drôle raconteriez-vous à vos amis ?',
      'Quel serait le titre du chapitre comique de votre histoire ?',
      'Quel petit “incident” de couple vous fait encore rire ?',
      'Quel moment de votre relation vous a fait croire à la folie ?',
      'Quel slogan comique de couple vous voudriez tester ?',
      'Quelle petite chose vous fait rire à chaque fois que vous la voyez ?',
      'Quel moment à deux semble sortir d’un film de comédie ?',
      'Quel serait votre “geste de couple” le plus ridicule mais adorable ?',
      'Quel petit mot incroyable vous a déjà fait rire ?',
      'Quel souvenir de vous deux aurait fait rire un public ?'
    ]
  },
  audacieux: {
    label: '🔴 Audacieux',
    labelKey: 'game.bold',
    actions: [
      'Propose à votre partenaire un baiser surprise avec un thème mystérieux.',
      'Créez un “rituel secret” à deux pour cette soirée.',
      'Faites une petite déclaration d’amour en plein milieu d’un lieu public.',
      'Organisez une mini-date en dehors de votre routine habituelle.',
      'Faites une surprise qui sort de l’ordinaire ce soir.',
      'Prenez un moment pour échanger un compliment très intime.',
      'Invitez l’autre à partager un secret dont personne ne sait rien.',
      'Faites une petite expérience de couple hors de votre zone de confort.',
      'Proposez un “murmure romantique” à l’oreille du partenaire.',
      'Prenez un moment pour vous regarder avec un regard plus intense.',
      'Faites une déclaration très sérieuse mais pleine de tendresse.',
      'Organisez une surprise de type “mystère” avec un petit détail secret.',
      'Proposez une date qui sort de l’ordinaire et qui vous fait vibrer.',
      'Offrez à l’autre un moment où les barrières tombent un peu plus.',
      'Choisissez une chanson et laissez-la vous guider pour une danse intense.',
      'Dites à votre partenaire ce que vous voudriez explorer ensemble.',
      'Proposez un moment unique et un peu osé dans un cadre différent.',
      'Faites une petite expérience audacieuse avec un thème de surprise.',
      'Partagez une envie que vous n’avez jamais osé dire à voix haute.',
      'Ayez un échange très sincère sur vos fantasmes de couple.',
      'Créer un moment de complicité où vous vous laissez porter.',
      'Faites un geste de tendresse qui sort vraiment de l’ordinaire.',
      'Invitez l’autre à un moment de confiance et de vulnérabilité.',
      'Proposez un thème de date qui vous fait sortir de la routine.',
      'Faites une surprise plus intense qu’un simple mot doux.',
      'Testez un petit rituel de couple très inattendu.',
      'Partagez une émotion profonde à voix haute sans vous cacher.',
      'Organisez un échange de mots en pleine nuit pour renforcer la connexion.',
      'Faites un geste qui marque la relation avec un peu d’audace.',
      'Proposez un moment de partage plus intime qu’à l’habitude.',
      'Offrez à votre partenaire une expérience pleine de tension et de douceur.',
      'Faites un moment de proximité plus intense que d’habitude.',
      'Choisissez un cadre original pour une petite déclaration émouvante.',
      'Proposez une surprise à laquelle l’autre ne s’attendait pas du tout.',
      'Privilégiez un échange sincère au lieu d’un simple petit mot.',
      'Faites un geste qui vous rend un peu plus vulnérables.',
      'Créez un moment qui vous fait sortir du quotidien.',
      'Proposez une expérience de couple plus osée que d’habitude.',
      'Faites une surprise qui demande un peu de courage.',
      'Choisissez un moment de la journée pour vous rapprocher davantage.',
      'Parlez franchement de ce que vous voudriez vivre ensemble.',
      'Faites un geste romantique qui demande un peu de bravoure.',
      'Créez un échange intime qui vous rapproche vraiment.',
      'Offrez un instant de confiance et de surprise à votre partenaire.',
      'Faites un “oui” plus audacieux à une idée de couple.',
      'Trouvez un moment pour dire ce que vous ressentez vraiment.',
      'Choisissez un cadre plus intense que d’habitude pour votre date.',
      'Faites un petit pas au-delà de votre confort.',
      'Proposez un moment de partage plus intime et plus sensuel.',
      'Mettez un peu de mystère dans votre prochain geste de tendresse.',
      'Créez un moment où votre relation devient plus intense.',
      'Invitez l’autre à se laisser porter par un moment audacieux.',
      'Faites une surprise plus spontanée, plus directe et plus sincère.',
      'Organisez un échange de mots et de regards plus profond.',
      'Faites un geste très doux mais très osé.',
      'Proposez une expérience qui fait battre le cœur plus fort.',
      'Choisissez un instant pour vous rapprocher vraiment sans filtre.',
      'Faites une surprise qui demande une vraie présence.',
      'Échangez un compliment qui va droit au cœur.',
      'Défiez votre timidité pour un moment de complicité.',
      'Proposez un moment de tendresse un peu plus intense.',
      'Faites une confidence qui vous rend plus ouvert.',
      'Créer un moment de couple qui sort du tout-venant.',
      'Faites un geste qui montre votre envie de vous rapprocher.',
      'Partagez une émotion qui vous tient vraiment à cœur.',
      'Donnez à l’autre une preuve d’attachement plus aventureuse.',
      'Faites une surprise qui reflète vraiment votre désir de connexion.',
      'Prenez un risque tendre pour un moment plus fort.',
      'Faites un pas de plus dans votre confiance à deux.',
      'Proposez quelque chose de plus libre et plus intime.',
      'Mettez un peu de magie dans un geste très simple.',
      'Rendez votre prochain moment à deux plus intense que d’habitude.'
    ],
    truths: [
      'Quel est le moment où vous vous êtes sentis le plus proches l’un de l’autre ?',
      'Quelle envie intime aimeriez-vous partager avec votre partenaire ?',
      'Quel sujet de conversation vous rapproche le plus profondément ?',
      'Quel geste de confiance aimeriez-vous recevoir aujourd’hui ?',
      'Quel moment de votre relation vous a fait sentir une vraie connexion ?',
      'Quelle émotion profonde aimeriez-vous faire émerger entre vous ?',
      'Quel rêve de couple vous fait vibrer ?',
      'Quel endroit vous ferait vous sentir vraiment libres à deux ?',
      'Qu’est-ce que vous aimeriez explorer ensemble de façon plus intense ?',
      'Quel type de surprise vous ferait vraiment ressentir l’amour ?',
      'Quel secret doux aimeriez-vous partager ?',
      'Quelle envie de proximité vous voulez exprimer aujourd’hui ?',
      'Quelles sensations vous voulez faire naître entre vous ?',
      'Quel moment de vulnérabilité vous aimeriez partager ?',
      'Quelle chose vous attire le plus dans l’intimité de votre relation ?',
      'Qu’est-ce qui vous rend vraiment libre avec l’autre ?',
      'Quelle profondeur de votre relation vous voulez explorer ?',
      'Quel geste vous pourrait rapprocher encore davantage ?',
      'Quelle aventure sentimentale vous inspire le plus ?',
      'Quel rêve de complicité vous avez envie de vivre ?',
      'Quelle émotion aimeriez-vous faire naître ce soir ?',
      'Quel moment de tendresse vous aimeriez revivre ?',
      'Qu’est-ce qui vous fait sentir vraiment vivant dans votre relation ?',
      'Quelle envie de connexion vous voulez exprimer aujourd’hui ?',
      'Quel passage de votre histoire vous semble le plus intense ?',
      'Quel souhait profond avez-vous pour votre couple ?',
      'Quelle profondeur aimeriez-vous donner à votre prochain moment à deux ?',
      'Quelle confession vous aimeriez faire à l’autre aujourd’hui ?',
      'Qu’est-ce que vous aimeriez transformer en souvenir marquant ?',
      'Quel sentiment de confiance voulez-vous renforcer ?',
      'Quelle aventure intérieure aimeriez-vous vivre avec l’autre ?',
      'Quel moment de complicité vous ferait progresser dans votre relation ?'
    ]
  }
};

const GAME_STORAGE_KEY = STORAGE_KEYS.gameState;
const GAME_HISTORY_LIMIT = 20;
let activeGameSpin = false;
let lastGameLoveMessageIndex = -1;
let lastGameResult = null;

function getGameState() {
  return load(GAME_STORAGE_KEY, { category: 'romantique', history: [], recent: [] });
}

function saveGameState(state) {
  save(GAME_STORAGE_KEY, state);
}

function getGamePool(category) {
  return GAME_CATEGORIES[category] || GAME_CATEGORIES.romantique;
}

function getGameCategoryLabel(category) {
  const pool = getGamePool(category);
  return window.I18n?.t(pool.labelKey) || pool.label;
}

function updateGameStatus(category, spinning = false) {
  const status = document.getElementById('gameStatus');
  if (!status) return;
  if (spinning) {
    status.textContent = window.I18n?.t('game.wheelSpinning') || 'Roulette en mouvement…';
    return;
  }

  let selectedLabel = document.getElementById('selectedCategoryLabel');
  if (!selectedLabel) {
    selectedLabel = document.createElement('span');
    selectedLabel.id = 'selectedCategoryLabel';
  }
  selectedLabel.textContent = getGameCategoryLabel(category);
  status.replaceChildren(
    document.createTextNode(`${window.I18n?.t('game.statusSelected') || 'Catégorie sélectionnée :'} `),
    selectedLabel
  );
}

function updateGameLanguage() {
  const category = document.querySelector('.category-btn.active')?.dataset.category || 'romantique';
  updateGameStatus(category, activeGameSpin);
  const spinButton = document.getElementById('spinGameBtn');
  if (spinButton && !activeGameSpin) {
    spinButton.textContent = window.I18n?.t('game.spin') || '❤️ FAIRE TOURNER';
  } else if (spinButton) {
    spinButton.textContent = window.I18n?.t('game.spinSpinning') || '✨ Roue en mouvement…';
  }

  if (!lastGameResult) return;
  document.getElementById('gameResultBadge').textContent = window.I18n?.t(
    lastGameResult.isAction ? 'game.action' : 'game.truth'
  ) || (lastGameResult.isAction ? '❤️ Action' : '💬 Vérité');
  document.getElementById('gameResultTitle').textContent = window.I18n?.t(
    lastGameResult.isAction ? 'game.actionChosen' : 'game.truthChosen'
  ) || (lastGameResult.isAction ? 'Action choisie' : 'Vérité choisie');
  document.getElementById('gameResultCategory').textContent = getGameCategoryLabel(lastGameResult.category);
  document.getElementById('gameResultLove').textContent = window.I18n?.t(
    `game.love.${lastGameResult.loveIndex}`
  ) || '';
}

function pickGameItem(category, isAction) {
  const pool = getGamePool(category);
  const state = getGameState();
  const recent = state.recent || [];
  const items = isAction ? pool.actions : pool.truths;
  const available = items.filter(item => !recent.includes(item));
  const source = available.length ? available : items;
  return source[Math.floor(Math.random() * source.length)];
}

function createConfettiBurst(container) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!container) return;

  const burst = document.createElement('div');
  burst.className = 'confetti-burst';
  const colors = ['#ff5e8a', '#ffd166', '#7ee787', '#8f7fff', '#44c4ff', '#ff7b54'];

  for (let i = 0; i < 20; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.setProperty('--confetti-color', colors[i % colors.length]);
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.top = `${Math.random() * 20 + 10}%`;
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 220}px`);
    piece.style.animationDelay = `${Math.random() * 0.12}s`;
    burst.appendChild(piece);
  }

  for (let i = 0; i < 10; i += 1) {
    const sparkle = document.createElement('span');
    sparkle.className = 'result-sparkle';
    sparkle.textContent = i % 2 === 0 ? '✦' : '·';
    sparkle.style.setProperty('--spark-angle', `${i * 36}deg`);
    sparkle.style.setProperty('--spark-distance', `${48 + (i % 3) * 18}px`);
    sparkle.style.animationDelay = `${i * 35}ms`;
    burst.appendChild(sparkle);
  }

  container.appendChild(burst);
  setTimeout(() => burst.remove(), 1400);
}

function getGameLoveMessage() {
  const available = Array.from({ length: 12 }, (_, index) => index + 1)
    .filter(index => index !== lastGameLoveMessageIndex);
  lastGameLoveMessageIndex = available[Math.floor(Math.random() * available.length)] || 1;
  return window.I18n?.t(`game.love.${lastGameLoveMessageIndex}`) || '';
}

function createWheelSparkles(wrapper) {
  const layer = document.createElement('div');
  layer.className = 'wheel-sparkles';
  layer.setAttribute('aria-hidden', 'true');

  for (let i = 0; i < 14; i += 1) {
    const sparkle = document.createElement('span');
    sparkle.className = 'wheel-sparkle';
    sparkle.textContent = i % 3 === 0 ? '✦' : '·';
    sparkle.style.setProperty('--spark-angle', `${Math.random() * 360}deg`);
    sparkle.style.setProperty('--spark-distance', `${42 + Math.random() * 52}px`);
    sparkle.style.animationDelay = `${Math.random() * 180}ms`;
    layer.appendChild(sparkle);
  }

  wrapper.appendChild(layer);
  window.setTimeout(() => layer.remove(), 1300);
}

function spinWheel(category, direction = 1) {
  if (activeGameSpin) return;
  const wheel = document.getElementById('gameWheel');
  const wrapper = document.getElementById('wheelWrapper');
  const resultDialog = document.getElementById('gameResultDialog');
  const resultCard = document.getElementById('gameResultCard');
  const resultBadge = document.getElementById('gameResultBadge');
  const resultTitle = document.getElementById('gameResultTitle');
  const resultLove = document.getElementById('gameResultLove');
  const resultText = document.getElementById('gameResultText');
  const resultCategory = document.getElementById('gameResultCategory');
  const spinButton = document.getElementById('spinGameBtn');
  const categoryButtons = document.querySelectorAll('.category-btn');
  if (!wheel || !wrapper || !resultDialog || !resultCard || !spinButton) return;

  const state = getGameState();
  const isAction = Math.random() > 0.5;
  const chosen = pickGameItem(category, isAction);
  const segmentIndexes = isAction ? [0, 2, 4, 6] : [1, 3, 5, 7];
  const targetSegment = segmentIndexes[Math.floor(Math.random() * segmentIndexes.length)];
  const segmentCenter = targetSegment * 45 + 22.5;
  const desiredRotation = (360 - segmentCenter + 360) % 360;
  const baseRotation = parseFloat(wheel.dataset.rotation || '0');
  const normalizedBase = ((baseRotation % 360) + 360) % 360;
  const spinDirection = direction < 0 ? -1 : 1;
  const alignmentDelta = spinDirection > 0
    ? (desiredRotation - normalizedBase + 360) % 360
    : -((normalizedBase - desiredRotation + 360) % 360);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spinTurns = reducedMotion ? 1 : 4 + Math.floor(Math.random() * 3);
  const spinDuration = reducedMotion ? 240 : 3300 + (spinTurns - 4) * 180;
  const targetRotation = baseRotation + spinDirection * spinTurns * 360 + alignmentDelta;

  activeGameSpin = true;
  resultCard.classList.remove('show');
  resultCard.hidden = true;
  let completionTimer;
  const finishSpin = () => {
    window.clearTimeout(completionTimer);
    wheel.removeEventListener('transitionend', onWheelTransitionEnd);

    const recent = state.recent || [];
    const updatedRecent = [chosen, ...recent].slice(0, GAME_HISTORY_LIMIT);
    state.recent = updatedRecent;
    saveGameState(state);

    wrapper.classList.remove('is-spinning');
    wheel.classList.remove('is-spinning');

    const loveMessage = getGameLoveMessage();
    lastGameResult = { isAction, category, loveIndex: lastGameLoveMessageIndex };
    resultBadge.textContent = window.I18n?.t(isAction ? 'game.action' : 'game.truth') || (isAction ? '❤️ Action' : '💬 Vérité');
    resultTitle.textContent = window.I18n?.t(isAction ? 'game.actionChosen' : 'game.truthChosen') || (isAction ? 'Action choisie' : 'Vérité choisie');
    if (resultLove) resultLove.textContent = loveMessage;
    resultText.removeAttribute('data-i18n');
    resultText.textContent = chosen;
    resultCategory.textContent = getGameCategoryLabel(category);
    updateGameStatus(category);
    resultCard.hidden = false;
    resultCard.classList.add('show');
    createConfettiBurst(resultDialog);
    resultDialog.showModal();
    activeGameSpin = false;
    categoryButtons.forEach(button => { button.disabled = false; });
    spinButton.disabled = false;
    spinButton.textContent = window.I18n?.t('game.spin') || '❤️ FAIRE TOURNER';
  };
  const onWheelTransitionEnd = event => {
    if (event.target === wheel && event.propertyName === 'transform') finishSpin();
  };
  wheel.addEventListener('transitionend', onWheelTransitionEnd);
  wheel.dataset.rotation = String(targetRotation);
  wheel.style.setProperty('--wheel-spin-duration', `${spinDuration}ms`);
  wheel.style.transform = `rotate(${targetRotation}deg)`;
  wrapper.classList.add('is-spinning');
  wheel.classList.add('is-spinning');
  categoryButtons.forEach(button => { button.disabled = true; });
  updateGameStatus(category, true);
  spinButton.disabled = true;
  spinButton.textContent = window.I18n?.t('game.spinSpinning') || '✨ Roue en mouvement…';
  createWheelSparkles(wrapper);
  if (!reducedMotion) {
    window.setTimeout(() => {
      if (activeGameSpin) createWheelSparkles(wrapper);
    }, Math.round(spinDuration * 0.62));
  }

  completionTimer = window.setTimeout(finishSpin, spinDuration + 1000);
}

function renderGameHistory() {
  const list = document.getElementById('gameHistoryList');
  if (!list) return;

  const state = getGameState();
  const items = (state.recent || []).slice(0, GAME_HISTORY_LIMIT);
  list.replaceChildren(...items.map(item => {
    const entry = document.createElement('li');
    entry.textContent = item;
    return entry;
  }));
}

function initGame() {
  const categoryButtons = document.querySelectorAll('.category-btn');
  const spinButton = document.getElementById('spinGameBtn');
  const resultDialog = document.getElementById('gameResultDialog');
  const resultCard = document.getElementById('gameResultCard');
  const closeResult = () => resultDialog.close();
  const wheel = document.getElementById('gameWheel');
  const wrapper = document.getElementById('wheelWrapper');
  let currentCategory = 'romantique';
  let dragState = null;

  categoryButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      categoryButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentCategory = btn.dataset.category;
      updateGameStatus(currentCategory);
    });
  });

  spinButton.addEventListener('click', () => {
    spinWheel(currentCategory);
  });

  document.getElementById('gameResultClose').addEventListener('click', closeResult);
  document.getElementById('gameResultCloseAction').addEventListener('click', closeResult);
  document.getElementById('gameResultReplay').addEventListener('click', () => {
    closeResult();
    spinWheel(currentCategory);
  });
  window.addEventListener('carnet:languagechange', updateGameLanguage);
  updateGameLanguage();
  resultDialog.addEventListener('click', event => {
    if (event.target === resultDialog) closeResult();
  });
  resultDialog.addEventListener('close', () => {
    resultCard.hidden = true;
    resultCard.classList.remove('show');
  });

  wheel.addEventListener('pointerdown', event => {
    if (activeGameSpin || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (event.target.closest('.wheel-center')) return;
    const bounds = wheel.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const startAngle = Math.atan2(event.clientY - centerY, event.clientX - centerX) * 180 / Math.PI;
    const startRadius = Math.hypot(event.clientX - centerX, event.clientY - centerY);
    const diameter = wheel.offsetWidth;
    if (startRadius < diameter * 0.24 || startRadius > diameter * 0.52) return;

    dragState = {
      pointerId: event.pointerId,
      centerX,
      centerY,
      lastAngle: startAngle,
      lastX: event.clientX,
      lastY: event.clientY,
      delta: 0,
      distance: 0,
      startRadius,
      maxRadiusDeviation: 0
    };
    wheel.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  wheel.addEventListener('pointermove', event => {
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    const angle = Math.atan2(event.clientY - dragState.centerY, event.clientX - dragState.centerX) * 180 / Math.PI;
    let delta = angle - dragState.lastAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    dragState.delta += delta;
    dragState.lastAngle = angle;
    dragState.distance += Math.hypot(event.clientX - dragState.lastX, event.clientY - dragState.lastY);
    const radius = Math.hypot(event.clientX - dragState.centerX, event.clientY - dragState.centerY);
    dragState.maxRadiusDeviation = Math.max(dragState.maxRadiusDeviation, Math.abs(radius - dragState.startRadius));
    dragState.lastX = event.clientX;
    dragState.lastY = event.clientY;
  });

  const endWheelDrag = event => {
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    const { delta, distance, maxRadiusDeviation } = dragState;
    dragState = null;
    if (Math.abs(delta) >= 42 && distance >= 40 && maxRadiusDeviation <= wheel.offsetWidth * 0.12) {
      spinWheel(currentCategory, Math.sign(delta));
    } else if (distance <= 8) {
      spinWheel(currentCategory);
    }
  };
  wheel.addEventListener('pointerup', endWheelDrag);
  wheel.addEventListener('pointercancel', event => {
    if (dragState?.pointerId === event.pointerId) dragState = null;
  });
}

const CHALLENGES = [
  { icon: '💌', text: 'Écrivez une lettre d\'amour à votre moitié et glissez-la dans sa poche.' },
  { icon: '🍳', text: 'Préparez le petit-déjeuner au lit pour surprendre votre partenaire.' },
  { icon: '🌅', text: 'Levez-vous tôt pour regarder le lever du soleil ensemble.' },
  { icon: '🎵', text: 'Créez une playlist de chansons qui racontent votre histoire.' },
  { icon: '📸', text: 'Prenez une photo créative et amusante à deux.' },
  { icon: '🍽️', text: 'Cuisinez un repas spécial ensemble, mains dans la main.' },
  { icon: '💃', text: 'Organisez une soirée danse dans le salon, juste tous les deux.' },
  { icon: '🌹', text: 'Offrez une fleur ou un petit geste attentionné sans raison particulière.' },
  { icon: '🎬', text: 'Regardez le film de votre premier rendez-vous ou un classique romantique.' },
  { icon: '📝', text: 'Listez 10 choses que vous aimez chez l\'autre et partagez-les ce soir.' },
  { icon: '🚶', text: 'Faites une promenade main dans la main dans un endroit que vous n\'avez jamais exploré.' },
  { icon: '🎁', text: 'Préparez une petite surprise cachée que votre partenaire découvrira dans la journée.' },
  { icon: '☕', text: 'Prenez un café ou un thé ensemble, loin des écrans, en parlant de vos rêves.' },
  { icon: '🌙', text: 'Contemplez les étoiles ensemble et faites un vœu pour votre couple.' },
  { icon: '🎨', text: 'Peignez ou dessinez quelque chose l\'un pour l\'autre.' },
  { icon: '💬', text: 'Racontez votre version de votre première rencontre — comparez les souvenirs !' },
  { icon: '🧁', text: 'Faites des gâteaux ou des cookies ensemble et décorez-les avec amour.' },
  { icon: '📱', text: 'Envoyez un message vocal tendre à votre moitié en pleine journée.' },
  { icon: '🛁', text: 'Préparez un bain relaxant avec des bougies et de la musique douce.' },
  { icon: '✨', text: 'Planifiez ensemble votre prochaine escapade romantique, même symbolique.' }
];

const DEFAULT_SETTINGS = {
  firstName1: 'Marie',
  firstName2: 'Thomas',
  nickname1: '',
  nickname2: '',
  showNicknames: false,
  coupleQuote: '« L\'amour ne consiste pas à se regarder l\'un l\'autre, mais à regarder ensemble dans la même direction. »',
  startDate: '2023-06-14',
  couplePhoto: 'assets/images/couple.svg',
  photo1: 'assets/images/couple.svg',
  photo2: 'assets/images/couple.svg',
  theme: 'dark'
};

const MESSAGE_HEADER_STORAGE_KEY = 'carnet_message_header';
const PAIRING_STORAGE_KEY = 'carnet_pairing_state';
const MESSAGE_BACKGROUND_LEGACY_ID = 'conversation-background';
const MESSAGE_SETTINGS_MIGRATED_KEY = 'carnet_message_settings_migrated';

let currentLightboxId = null;
let lightboxZoom = 1;
let lightboxRotation = 0;
let lightboxSlideshowTimer = null;
let lightboxSlideshowPaused = false;
let lightboxCloseTimer = null;
let galleryLongPressTimer = null;
let galleryLongPressStart = null;
let suppressGalleryClickUntil = 0;
let galleryContextPhotoId = null;
let lightboxReturnFocus = null;
let deferredPrompt = null;
let settingsPhotoDataUrl1 = null;
let settingsPhotoDataUrl2 = null;
let onboardingPhotoDataUrl = null;
let onboardingFormDraft = null;
let profileFormDraft = null;
let dateFormDraft = null;
let appFormDraftScopeKey = null;
let mediaDb = null;
let mediaDbScopeKey = null;
let messageBackgroundDb = null;
let messageBackgroundDbPromise = null;
let messageBackgroundObjectUrl = null;
let hasStoredMessageBackground = false;
let pendingMessageBackgroundFile = null;
let previewMessageBackgroundUrl = null;
let messageBackgroundLoadId = 0;
let messageBackgroundSelectionId = 0;
let messageBackgroundSaving = false;
const messageAttachmentObjectUrls = new Map();
let activeMessageAttachmentUrls = null;
let messageMediaDraftSequence = 0;
let profilePhotoDialogInitialized = false;
let profilePhotoTargets = new Map();
let activeProfilePhotoTarget = null;
let profilePhotoEditorImage = null;
let profilePhotoEditorObjectUrl = null;
let profilePhotoEditorLoadId = 0;
let profilePhotoPickerReturnsToViewer = false;
let profilePhotoEditorReturnsToViewer = false;
let profilePhotoViewerZoom = 1;
let profilePhotoEditorState = { zoom: 1, rotation: 0, offsetX: 0, offsetY: 0, shape: 'circle' };
let profilePhotoDragState = null;
const PROFILE_PHOTO_PREVIEW_SIZE = 720;
let playlistTracks = [];
const mediaSelectionIds = { photos: new Set(), music: new Set() };
const mediaSelectionMode = { photos: false, music: false };
let privateVaultGallerySelectionActive = false;
let pendingBulkDeleteKind = null;
const mediaSelectionSuppressClickUntil = { photos: 0, music: 0 };
let currentTrackIndex = -1;
let currentAudio = null;
let currentAudioObjectUrl = null;
let voiceMusicResumeState = null;
let activeVoicePlaybackAudio = null;
let musicWantsPlayback = false;
const audioInterruptions = new Set();

function reconcileMusicPlayback() {
  if (!currentAudio || !playlistTracks[currentTrackIndex]) return;
  if (audioInterruptions.size || !musicWantsPlayback) {
    if (!currentAudio.paused) currentAudio.pause();
    return;
  }
  const resumeState = voiceMusicResumeState;
  if (resumeState?.trackIndex === currentTrackIndex) {
    const duration = Number(currentAudio.duration);
    currentAudio.currentTime = Math.min(resumeState.currentTime,
      Number.isFinite(duration) ? duration : voiceMusicResumeState.currentTime);
  }
  voiceMusicResumeState = null;
  void currentAudio.play().catch(() => {
    musicWantsPlayback = false;
    showToast(window.I18n?.t('media.playbackError') || 'Lecture impossible pour cette piste.');
  });
}

function setAudioInterruption(reason, active) {
  if (active) {
    if (!audioInterruptions.has(reason) && currentAudio && !currentAudio.paused) {
      voiceMusicResumeState = {
        wasPlaying: true,
        currentTime: Number(currentAudio.currentTime) || 0,
        trackIndex: currentTrackIndex
      };
      musicWantsPlayback = true;
    }
    audioInterruptions.add(reason);
    currentAudio?.pause();
    return;
  }
  audioInterruptions.delete(reason);
  if (!audioInterruptions.size) reconcileMusicPlayback();
}

window.addEventListener('carnet:call-statechange', event => {
  const state = event.detail?.state;
  setAudioInterruption('call', ['incoming', 'outgoing', 'connecting', 'in-progress'].includes(state));
});

function pauseMusicForVoice() {
  setAudioInterruption('voice', true);
}

function resumeMusicAfterVoice() {
  setAudioInterruption('voice', false);
}

function stopVoicePlaybackForMusicCommand() {
  if (!activeVoicePlaybackAudio) return;
  const voiceAudio = activeVoicePlaybackAudio;
  activeVoicePlaybackAudio = null;
  voiceMusicResumeState = null;
  audioInterruptions.delete('voice');
  setMessageVoiceVisualState(voiceAudio, false);
  voiceAudio.pause();
}

function setMessageVoiceVisualState(audio, isPlaying) {
  const attachment = audio.closest('.message-voice-attachment');
  audio.classList.toggle('is-playing', isPlaying);
  attachment?.classList.toggle('is-playing', isPlaying);
  attachment?.closest('.message-bubble')?.classList.toggle('is-voice-playing', isPlaying);
}

function beginMessageVoicePlayback(audio) {
  if (typeof voiceRecorder !== 'undefined' && voiceRecorder?.state === 'recording') {
    audio.pause();
    showToast('Arrêtez l’enregistrement avant d’écouter un vocal.');
    return;
  }
  if (activeVoicePlaybackAudio && activeVoicePlaybackAudio !== audio) {
    const previousAudio = activeVoicePlaybackAudio;
    setMessageVoiceVisualState(previousAudio, false);
    previousAudio.pause();
  }
  activeVoicePlaybackAudio = audio;
  setMessageVoiceVisualState(audio, true);
  updateMessageVoiceProgress(audio);
  pauseMusicForVoice();
}

function endMessageVoicePlayback(audio) {
  setMessageVoiceVisualState(audio, false);
  if (audio !== activeVoicePlaybackAudio) return;
  activeVoicePlaybackAudio = null;
  window.setTimeout(() => {
    if (!activeVoicePlaybackAudio && voiceRecorder?.state !== 'recording') resumeMusicAfterVoice();
  }, 0);
}

function updateMessageVoiceProgress(audio) {
  const attachment = audio.closest('.message-voice-attachment');
  if (!attachment) return;
  const duration = Number(audio.duration);
  const currentTime = Number(audio.currentTime) || 0;
  const progress = audio.ended ? 100 : Number.isFinite(duration) && duration > 0
    ? Math.max(0, Math.min(100, currentTime / duration * 100))
    : 0;
  attachment.style.setProperty('--voice-progress', `${progress}%`);
  const seek = attachment.querySelector('.message-voice-seek');
  if (seek && document.activeElement !== seek) seek.value = String(progress);
  const elapsed = attachment.querySelector('.message-voice-current');
  if (elapsed) elapsed.textContent = formatMessageVoiceTime(audio.ended ? duration : currentTime);
  const durationLabel = attachment.querySelector('.message-voice-duration');
  if (durationLabel && Number.isFinite(duration) && duration > 0) durationLabel.textContent = formatMessageVoiceTime(duration);
  attachment.querySelectorAll('.message-voice-waveform span').forEach((bar, index) => {
    const fill = Math.max(0, Math.min(1, progress * fortyMessageVoiceWaveBars() / 100 - index));
    bar.style.setProperty('--bar-progress', `${fill * 100}%`);
  });
}
let artworkCacheTrackId = null;
let artworkCacheBlob = null;
let artworkCachePromise = null;
let playerArtworkDb = null;
let playerArtworkDbPromise = null;
const DEFAULT_PLAYER_ARTWORK_URL = '/assets/icons/app-icon-512.png';
const PLAYER_ARTWORK_ONBOARDING_CUTOFF = Date.parse('2026-12-17T12:59:56Z');
let customPlayerArtworkBlob = null;
let customPlayerArtworkObjectUrl = null;
let customPlayerArtworkObjectUrlBlob = null;
let playerArtworkPreviewObjectUrl = null;
let customVinylCenterArtworkBlob = null;
let customVinylCenterArtworkObjectUrl = null;
let customVinylCenterArtworkObjectUrlBlob = null;
let vinylCenterArtworkPreviewObjectUrl = null;
let playerArtworkWelcomePreviewUrl = null;
let playerArtworkWelcomeCandidate = null;
let playerArtworkWelcomeObserver = null;

function mediaSelectionText(key, values = {}) {
  return window.I18n?.t(`selection.${key}`, values) || key;
}

function getMediaSelectionItems(kind) {
  return kind === 'photos' ? getGallery() : playlistTracks;
}

function updateMediaSelectionUI(kind) {
  const photos = kind === 'photos';
  const mode = mediaSelectionMode[kind];
  const selected = mediaSelectionIds[kind];
  const items = getMediaSelectionItems(kind);
  const validIds = new Set(items.map(item => String(item.id)));
  [...selected].forEach(id => { if (!validIds.has(id)) selected.delete(id); });

  const toolbar = document.getElementById(photos ? 'gallerySelectionToolbar' : 'musicSelectionToolbar');
  const normalHeader = document.getElementById(photos ? 'galleryNormalHeader' : 'musicNormalHeader');
  const actionBar = document.getElementById(photos ? 'galleryBulkActionBar' : 'musicBulkActionBar');
  const count = document.getElementById(photos ? 'gallerySelectionCount' : 'musicSelectionCount');
  const privateImportButton = photos ? document.getElementById('privateGallerySelectionImport') : null;
  const privateReturnButton = photos ? document.getElementById('privateGallerySelectionReturn') : null;
  const lists = document.querySelectorAll(photos ? '#galleryGrid, #favoriteGalleryGrid' : '#playlistList');
  const activePage = document.getElementById('mediaPagesTrack')?.dataset.activePage || 'photos';
  const mediaSectionActive = document.getElementById('multimedia')?.classList.contains('active') !== false;

  if (toolbar) toolbar.hidden = !mode;
  if (normalHeader) normalHeader.hidden = mode;
  if (actionBar) actionBar.hidden = !mode || selected.size === 0 || activePage !== (photos ? 'photos' : 'music') || !mediaSectionActive || (photos && privateVaultGallerySelectionActive);
  if (privateImportButton) { privateImportButton.hidden = !privateVaultGallerySelectionActive; privateImportButton.disabled = selected.size === 0; }
  if (privateReturnButton) privateReturnButton.hidden = !privateVaultGallerySelectionActive;
  lists.forEach(list => list.classList.toggle('is-selecting', mode));
  if (count) count.textContent = mediaSelectionText(photos ? 'photoCount' : 'musicCount', {
    count: window.I18n?.formatNumber(selected.size) ?? selected.size
  });

  lists.forEach(list => list.querySelectorAll(photos ? '.gallery-item' : '.playlist-item').forEach(item => {
    const isSelected = selected.has(String(item.dataset.id));
    item.classList.toggle('is-selected', isSelected);
    const checkbox = item.querySelector('.media-selection-check');
    if (photos) item.setAttribute('aria-pressed', String(isSelected));
    else {
      item.removeAttribute('aria-pressed');
      item.tabIndex = -1;
    }
    if (checkbox) {
      checkbox.textContent = isSelected ? '✓' : '';
      if (!photos) {
        const name = item.querySelector('.playlist-title')?.textContent || '';
        checkbox.setAttribute('role', 'checkbox');
        checkbox.setAttribute('aria-checked', String(isSelected));
        checkbox.setAttribute('aria-label', `${mediaSelectionText(isSelected ? 'deselectItem' : 'selectItem')} ${name}`);
        checkbox.setAttribute('aria-hidden', String(!mode));
        checkbox.tabIndex = mode ? 0 : -1;
      }
    }
  }));
}

function updateAllMediaSelectionUI() {
  updateMediaSelectionUI('photos');
  updateMediaSelectionUI('music');
}

function setMediaSelectionMode(kind, enabled, initialId = null) {
  mediaSelectionMode[kind] = enabled;
  if (!enabled) mediaSelectionIds[kind].clear();
  else if (initialId !== null) mediaSelectionIds[kind].add(String(initialId));
  updateMediaSelectionUI(kind);
  if (enabled && initialId === null) {
    document.getElementById(kind === 'photos' ? 'gallerySelectionExit' : 'musicSelectionExit')?.focus({ preventScroll: true });
  }
}

function toggleMediaSelection(kind, id) {
  if (!mediaSelectionMode[kind]) return;
  const selected = mediaSelectionIds[kind];
  const normalizedId = String(id);
  if (selected.has(normalizedId)) selected.delete(normalizedId);
  else selected.add(normalizedId);
  updateMediaSelectionUI(kind);
}

function activateMediaSelection(kind, id) {
  if (!mediaSelectionMode[kind]) setMediaSelectionMode(kind, true, id);
  else toggleMediaSelection(kind, id);
}

function selectAllMedia(kind) {
  mediaSelectionMode[kind] = true;
  mediaSelectionIds[kind] = new Set(getMediaSelectionItems(kind).map(item => String(item.id)));
  updateMediaSelectionUI(kind);
}

function deselectAllMedia(kind) {
  mediaSelectionMode[kind] = true;
  mediaSelectionIds[kind].clear();
  updateMediaSelectionUI(kind);
}

function exitMediaSelection(kind) {
  setMediaSelectionMode(kind, false);
}

function finishPrivateVaultGallerySelection() {
  if (!privateVaultGallerySelectionActive) return;
  privateVaultGallerySelectionActive = false;
  exitMediaSelection('photos');
  document.getElementById('privateGallerySelectionImport')?.setAttribute('hidden', '');
  document.getElementById('privateGallerySelectionReturn')?.setAttribute('hidden', '');
  window.CarnetPrivateGalleryNavigation?.resume?.();
  window.dispatchEvent(new Event('carnet:private-gallery-source-returned'));
}

function openPrivateVaultGallerySelection() {
  if (!window.CarnetPrivateGalleryNavigation?.suspend?.()) return;
  privateVaultGallerySelectionActive = true;
  mediaSelectionIds.photos.clear();
  setAppActiveSection('multimedia');
  document.getElementById('mediaPhotosTab')?.click();
  setMediaSelectionMode('photos', true);
  document.getElementById('gallerySelectionToolbar')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function initPrivateVaultGallerySelection() {
  window.addEventListener('carnet:private-gallery-source-open', openPrivateVaultGallerySelection);
  window.addEventListener('carnet:private-gallery-source-return', finishPrivateVaultGallerySelection);
  document.getElementById('gallerySelectionExit')?.addEventListener('click', () => {
    if (privateVaultGallerySelectionActive) finishPrivateVaultGallerySelection();
  }, true);
  document.getElementById('privateGallerySelectionReturn')?.addEventListener('click', finishPrivateVaultGallerySelection);
  document.getElementById('privateGallerySelectionImport')?.addEventListener('click', () => {
    if (privateVaultGallerySelectionActive && mediaSelectionIds.photos.size) window.dispatchEvent(new Event('carnet:private-gallery-selection-confirm'));
  });
}

function requestBulkDelete(kind) {
  const count = mediaSelectionIds[kind].size;
  if (!count || pendingBulkDeleteKind) return;
  pendingBulkDeleteKind = kind;
  const messageKey = kind === 'photos' ? 'confirmPhotos' : 'confirmMusic';
  document.getElementById('mediaBulkDeleteMessage').textContent = mediaSelectionText(messageKey, {
    count: window.I18n?.formatNumber(count) ?? count
  });
  document.getElementById('mediaBulkDeleteDialog').showModal();
}

async function shareSelectedMedia(kind) {
  const selected = mediaSelectionIds[kind];
  if (!selected.size) return;
  const items = getMediaSelectionItems(kind).filter(item => selected.has(String(item.id)));
  let files;
  try {
    files = items.map(item => {
      const blob = kind === 'photos'
        ? (item.blob instanceof Blob ? item.blob : dataUrlToBlob(item.src))
        : item.file;
      if (!(blob instanceof Blob)) return null;
      const name = item.name || `${kind === 'photos' ? 'souvenir' : 'morceau'}-${item.id}.bin`;
      return new File([blob], name, { type: blob.type || (kind === 'photos' ? 'image/jpeg' : 'application/octet-stream') });
    }).filter(Boolean);
  } catch (error) {
    console.error('Impossible de lire les fichiers sélectionnés pour le partage :', error);
    showToast(mediaSelectionText('shareFailed'));
    return;
  }
  if (!files.length) {
    showToast(mediaSelectionText('shareFailed'));
    return;
  }

  try {
    if (navigator.share && navigator.canShare?.({ files })) {
      await navigator.share({ files, title: mediaSelectionText(kind === 'photos' ? 'photosTitle' : 'musicTitle') });
      return;
    }
    files.forEach(file => {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
    showToast(mediaSelectionText('shareFallback', { count: files.length }));
  } catch (error) {
    if (error.name === 'AbortError') return;
    console.error('Erreur lors du partage multiple :', error);
    showToast(mediaSelectionText('shareFailed'));
  }
}

async function deleteGalleryRecord(id) {
  const db = await openGalleryDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Suppression de la photo interrompue.'));
  });
}

async function deleteSelectedPhotos() {
  const selectedIds = [...mediaSelectionIds.photos];
  const selectedPhotos = getGallery().filter(photo => selectedIds.includes(String(photo.id)));
  const deleted = [];
  const failed = [];
  for (let index = 0; index < selectedPhotos.length; index += 1) {
    const photo = selectedPhotos[index];
    try {
      await deleteGalleryRecord(photo.id);
      deleted.push(photo);
    } catch (error) {
      console.error(`Impossible de supprimer ${photo.name || photo.id} :`, error);
      failed.push(photo.name || String(photo.id));
    }
    if (index % 8 === 7) await new Promise(resolve => setTimeout(resolve, 0));
  }

  const deletedIds = new Set(deleted.map(photo => String(photo.id)));
  galleryPhotosCache = getGallery().filter(photo => !deletedIds.has(String(photo.id)));
  deleted.forEach(photo => { if (photo.src?.startsWith('blob:')) URL.revokeObjectURL(photo.src); });
  document.getElementById('statPhotos').textContent = galleryPhotosCache.length;
  if (currentLightboxId && deletedIds.has(String(currentLightboxId))) {
    const next = galleryPhotosCache[0];
    if (next) { currentLightboxId = next.id; renderLightboxPhoto(); }
    else closeLightbox();
  }
  renderGallery();
  exitMediaSelection('photos');
  showToast(mediaSelectionText('deleteResult', {
    deleted: window.I18n?.formatNumber(deleted.length) ?? deleted.length,
    failed: window.I18n?.formatNumber(failed.length) ?? failed.length
  })
    + (failed.length ? ` ${mediaSelectionText('failedFiles')} ${failed.join(', ')}` : ''));
}

async function deleteSelectedMusic() {
  const selectedIds = [...mediaSelectionIds.music];
  const originalTracks = playlistTracks.slice();
  const currentId = originalTracks[currentTrackIndex]?.id;
  const deleted = [];
  const failed = [];
  let favoriteCleanupFailed = false;
  for (let index = 0; index < selectedIds.length; index += 1) {
    const id = selectedIds[index];
    const track = originalTracks.find(item => String(item.id) === id);
    if (!track) continue;
    try {
      await deleteAudioRecord(track.id);
      deleted.push(track);
    } catch (error) {
      console.error(`Impossible de supprimer ${track.name} :`, error);
      failed.push(track.name || String(track.id));
    }
    if (index % 8 === 7) await new Promise(resolve => setTimeout(resolve, 0));
  }

  const deletedIds = new Set(deleted.map(track => String(track.id)));
  if (deletedIds.size) {
    const preferences = getMediaPreferences();
    const favoriteTrackIds = preferences.favoriteTrackIds.filter(id => !deletedIds.has(String(id)));
    if (favoriteTrackIds.length !== preferences.favoriteTrackIds.length) {
      try { save(getMediaPreferencesStorageKey(), { ...preferences, favoriteTrackIds }); }
      catch (error) {
        favoriteCleanupFailed = true;
        console.error('Impossible de nettoyer les favoris des morceaux supprimés :', error);
      }
    }
  }

  playlistTracks = sortPlaylistTracks(await getStoredAudios());
  const currentWasDeleted = currentId !== undefined && deletedIds.has(String(currentId));
  if (currentWasDeleted) {
    currentAudio?.pause();
    if (currentAudio) { currentAudio.currentTime = 0; currentAudio.src = ''; currentAudio.load(); }
    if (currentAudioObjectUrl) URL.revokeObjectURL(currentAudioObjectUrl);
    currentAudioObjectUrl = null;
    const oldIndex = originalTracks.findIndex(track => String(track.id) === String(currentId));
    const nextTrack = originalTracks.slice(oldIndex + 1).find(track => !deletedIds.has(String(track.id)))
      || originalTracks.slice(0, oldIndex).reverse().find(track => !deletedIds.has(String(track.id)));
    currentTrackIndex = nextTrack ? playlistTracks.findIndex(track => String(track.id) === String(nextTrack.id)) : -1;
    if (currentTrackIndex >= 0) await playTrack(currentTrackIndex);
    else updatePlayerUI();
  } else if (currentId !== undefined) {
    currentTrackIndex = playlistTracks.findIndex(track => String(track.id) === String(currentId));
  } else if (currentTrackIndex >= playlistTracks.length) {
    currentTrackIndex = playlistTracks.length - 1;
  }

  await renderPlaylist();
  exitMediaSelection('music');
  showToast(mediaSelectionText('deleteResult', {
    deleted: window.I18n?.formatNumber(deleted.length) ?? deleted.length,
    failed: window.I18n?.formatNumber(failed.length) ?? failed.length
  })
    + (failed.length ? ` ${mediaSelectionText('failedFiles')} ${failed.join(', ')}` : ''));
  if (favoriteCleanupFailed) showToast(mediaSelectionText('favoritesCleanupFailed'));
}
let immersiveProgressFrame = null;
let vinylRotationAnimation = null;
let vinylDecelerationFrame = null;
let vinylDecelerationToken = 0;
const MEDIA_SETTINGS_STORAGE_KEY = 'carnet_media_preferences';
const MEDIA_SETTINGS_DEFAULTS = {
  animations: true,
  glass: true,
  density: 'comfortable',
  photoLayout: 'grid',
  photoSize: 'medium',
  photoEffect: 'zoom',
  showFavorites: true,
  autoNext: true,
  shuffle: false,
  repeat: 'all',
  playerStyle: 'signature',
  recordAnimation: true,
  lockScreen: true,
  visualizer: true,
  playlistOrder: 'added',
  slideshowEnabled: false,
  slideshowInterval: '3',
  customSlideshowSeconds: 5,
  favoriteTrackIds: []
};

/* ===== Storage Helpers ===== */

function load(key, fallback) {
  const scope = window.LocalDataScope;
  const scopedCollection = scope?.legacyKeys?.[key];
  if (scopedCollection) {
    const value = scope.read(scopedCollection, fallback);
    if (scopedCollection === 'settings') return { ...value, ...scope.readDevicePreferences() };
    return value;
  }
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, data) {
  const scope = window.LocalDataScope;
  const scopedCollection = scope?.legacyKeys?.[key];
  if (scopedCollection) {
    if (scopedCollection !== 'settings') return scope.write(scopedCollection, data);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    const profile = Object.fromEntries(scope.profileFields.filter(field => Object.prototype.hasOwnProperty.call(data, field)).map(field => [field, data[field]]));
    const device = Object.fromEntries(scope.deviceFields.filter(field => Object.prototype.hasOwnProperty.call(data, field)).map(field => [field, data[field]]));
    const current = scope.read('settings', {});
    const profileSaved = scope.write('settings', { ...current, ...profile });
    const deviceSaved = Object.keys(device).length ? scope.writeDevicePreferences(device) : true;
    return profileSaved && deviceSaved;
  }
  localStorage.setItem(key, JSON.stringify(data));
}

function refreshLocalDataViews() {
  if (!document.getElementById('appStartupScreen')) return;
  const settings = getSettings();
  renderCoupleInfo(settings);
  populateSettingsForm(settings);
  updateCounter(settings.startDate);
  renderMemories();
  renderDates();
  renderGoals();
  renderPlaces();
  renderTimeline();
  renderChallenge();
  renderGameHistory();
  updateStats();
  applyTheme(getThemeModePreference(), false);
  updateThemeControls(getThemeModePreference());
  updateThemeToggleButton(getThemeModePreference());
  updateMessageHeader();
}

const localDataTransactions = new Map();

function trackLocalDataTransaction(transaction, context) {
  if (!transaction || !context) return transaction;
  localDataTransactions.set(transaction, context);
  const release = () => localDataTransactions.delete(transaction);
  transaction.addEventListener?.('complete', release, { once: true });
  transaction.addEventListener?.('abort', release, { once: true });
  transaction.addEventListener?.('error', release, { once: true });
  return transaction;
}

function abortStaleLocalDataTransactions() {
  const activeContext = window.LocalDataScope?.getContext?.();
  for (const [transaction, context] of localDataTransactions) {
    if (!activeContext || !window.LocalDataScope.isCurrent(context)) {
      try { transaction.abort(); } catch { /* The transaction may already have finished. */ }
      localDataTransactions.delete(transaction);
    }
  }
}

function prepareLocalDataScope(authResult) {
  const scope = window.LocalDataScope;
  if (!scope) return false;
  const userId = authResult?.session?.user?.id;
  if (['valid', 'offline'].includes(authResult?.status) && userId) {
    const state = window.MessageModule?.getState?.();
    const identityReady = state?.userId === userId;
    const offlineWasVerified = authResult.status !== 'offline'
      || window.CarnetAuth?.getOfflineMessageCacheUserId?.() === userId;
    if (identityReady && offlineWasVerified) {
      const activated = scope.activateUser(userId, { verification: authResult.status === 'offline' ? 'offline-session' : 'verified' });
      abortStaleLocalDataTransactions();
      return activated;
    }
    scope.lock('session-or-cache-identity-unconfirmed');
    return false;
  }
  if (authResult?.status === 'guest') {
    const activated = scope.activateGuest();
    abortStaleLocalDataTransactions();
    return activated;
  }
  scope.lock('session-unavailable');
  abortStaleLocalDataTransactions();
  return false;
}

function refreshGalleryForLocalScope() {
  const scope = window.LocalDataScope?.getContext?.();
  for (const photo of galleryPhotosCache || []) {
    if (photo.blob instanceof Blob && typeof photo.src === 'string' && photo.src.startsWith('blob:')) URL.revokeObjectURL(photo.src);
  }
  galleryPhotosCache = [];
  currentLightboxId = null;
  const lightbox = document.getElementById('lightbox');
  if (lightbox) lightbox.hidden = true;
  renderGallery();
  updateStats();
  galleryReadyPromise = loadGalleryFromStorage().then(photos => {
    if (!scope || !window.LocalDataScope.isCurrent(scope)) {
      photos.forEach(photo => { if (photo.blob instanceof Blob && photo.src?.startsWith('blob:')) URL.revokeObjectURL(photo.src); });
      return false;
    }
    galleryPhotosCache = photos;
    renderGallery();
    updateStats();
    return true;
  }).catch(error => {
    if (scope && !window.LocalDataScope.isCurrent(scope)) return false;
    console.error('La Galerie locale n’a pas pu être chargée. Le démarrage reste bloqué pour éviter de présenter une bibliothèque vide.', error);
    return false;
  });
  return galleryReadyPromise;
}

function clearUnsavedAppFormDrafts() {
  memoryModalDrafts.clear();
  activeMemoryModalDraftKey = null;
  profileFormDraft = null;
  dateFormDraft = null;
  onboardingFormDraft = null;
  onboardingPhotoDataUrl = null;
  ['memoryModal', 'profileModal', 'dateModal', 'onboardingModal'].forEach(id => {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = true;
  });
}

async function handleLocalScopeTransition(user = null) {
  const context = window.LocalDataScope?.getContext?.();
  const scopeKey = context ? `${context.kind}:${context.userId}` : null;
  if (appFormDraftScopeKey !== scopeKey) {
    clearUnsavedAppFormDrafts();
    appFormDraftScopeKey = scopeKey;
  }
  const previousWelcomeCandidate = playerArtworkWelcomeCandidate;
  const sameWelcomeProfile = previousWelcomeCandidate && context
    && previousWelcomeCandidate.scope.kind === context.kind
    && previousWelcomeCandidate.scope.userId === context.userId;
  if (sameWelcomeProfile) previousWelcomeCandidate.scope = context;
  else {
    playerArtworkWelcomeCandidate = null;
    playerArtworkWelcomeObserver?.disconnect();
    playerArtworkWelcomeObserver = null;
    const welcomeDialog = document.getElementById('playerArtworkWelcomeDialog');
    if (welcomeDialog?.open) welcomeDialog.close();
  }
  if (mediaDb && mediaDbScopeKey !== scopeKey) {
    mediaDb.close();
    mediaDb = null;
    mediaDbScopeKey = null;
  }
  if (galleryDatabaseHandle && galleryDatabaseScopeKey !== scopeKey) {
    galleryDatabaseHandle.close();
    galleryDatabaseHandle = null;
    galleryDatabasePromise = null;
    galleryDatabaseScopeKey = null;
  }
  messageBackgroundLoadId += 1;
  if (previewMessageBackgroundUrl) URL.revokeObjectURL(previewMessageBackgroundUrl);
  if (messageBackgroundObjectUrl) URL.revokeObjectURL(messageBackgroundObjectUrl);
  previewMessageBackgroundUrl = null;
  messageBackgroundObjectUrl = null;
  pendingMessageBackgroundFile = null;
  hasStoredMessageBackground = false;
  applyMessageBubbleColors();
  if (!context) {
    resetPlayerArtworkForScope();
    return false;
  }
  const localScopeHealth = window.LocalDataScope?.checkHealth?.();
  if (!localScopeHealth?.ok || !window.LocalDataScope?.isCurrent?.(context)) {
    console.error('Les données locales du compte ne peuvent pas être validées. Le carnet reste verrouillé.', localScopeHealth);
    return false;
  }
  refreshLocalDataViews();
  await refreshPlayerArtworkForScope(context, user);
  await applyMessageBackground();
  const [galleryReady, playlistReady] = await Promise.all([
    typeof galleryPhotosCache !== 'undefined' ? refreshGalleryForLocalScope() : true,
    typeof renderPlaylist === 'function' ? renderPlaylist() : true
  ]);
  if (typeof initializeUnattributedDataPanel === 'function') initializeUnattributedDataPanel();
  return !!context && window.LocalDataScope?.isCurrent?.(context) === true && galleryReady !== false && playlistReady !== false;
}

function initializeUnattributedDataPanel() {
  const host = document.querySelector('#settingsPageStorage .settings-page-content');
  const scope = window.LocalDataScope;
  if (!host || !scope) return;
  let panel = document.getElementById('unattributedLocalDataPanel');
  if (!panel) {
    panel = document.createElement('article');
    panel.id = 'unattributedLocalDataPanel';
    panel.className = 'storage-card';
    panel.innerHTML = '<h4>Anciennes données locales non attribuées</h4><p>Ces données sont conservées à leur emplacement historique. Rien n’est associé automatiquement à un compte. Une importation copie les données dans le compte actif et laisse la source intacte.</p><div data-local-legacy-list></div><p data-local-legacy-status role="status" aria-live="polite"></p>';
    host.appendChild(panel);
  }
  const list = panel.querySelector('[data-local-legacy-list]');
  const status = panel.querySelector('[data-local-legacy-status]');
  list.replaceChildren();
  const context = scope.getContext();
  const labels = {
    settings: 'Profil et informations de couple', memories: 'Souvenirs', gallery: 'Galerie historique (données Base64)',
    dates: 'Dates', goals: 'Objectifs', places: 'Lieux', challenge: 'Défi actuel',
    challengeHistory: 'Historique des défis', gameState: 'État du jeu', messageHeader: 'En-tête de conversation'
  };
  const legacy = scope.listLegacy();
  if (!legacy.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Aucune ancienne clé locale compatible n’a été trouvée.';
    list.appendChild(empty);
  }
  legacy.forEach(item => {
    const row = document.createElement('div');
    row.className = 'storage-file-row';
    const description = document.createElement('span');
    description.textContent = `${labels[item.name] || item.name} · ${item.count} élément(s)`;
    row.appendChild(description);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'storage-action-button';
    button.textContent = 'Importer une copie';
    button.disabled = context?.kind !== 'account' || !item.valid;
    button.title = context?.kind !== 'account' ? 'Connectez-vous à un compte Supabase vérifié pour importer.' : '';
    button.addEventListener('click', async () => {
      button.disabled = true;
      status.textContent = 'Copie et vérification en cours…';
      const result = await scope.importLegacy(item.name, context?.generation);
      status.textContent = result.ok
        ? result.duplicate ? 'Cette source a déjà été importée dans ce compte.' : 'Copie vérifiée. La source historique est conservée.'
        : `Import interrompu (${result.reason || 'erreur'}). La source historique est conservée ; vous pouvez réessayer.`;
      if (result.ok) {
        refreshLocalDataViews();
        if (item.name === 'gallery') void refreshGalleryForLocalScope();
      }
      button.disabled = context?.kind !== 'account' || !item.valid;
    });
    row.appendChild(button);
    list.appendChild(row);
  });
  scope.listGuest().forEach(item => {
    const row = document.createElement('div');
    row.className = 'storage-file-row';
    const description = document.createElement('span');
    description.textContent = `Mode invité non attribué · ${labels[item.name] || item.name} · ${item.count} élément(s)`;
    row.appendChild(description);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'storage-action-button';
    button.textContent = 'Importer une copie';
    button.disabled = context?.kind !== 'account';
    button.addEventListener('click', async () => {
      button.disabled = true;
      status.textContent = 'Copie des données invitées en cours…';
      const result = await scope.importGuest(item.name, context?.generation);
      status.textContent = result.ok
        ? result.duplicate ? 'Ces données invitées ont déjà été importées.' : 'Copie vérifiée. Les données du mode invité sont conservées.'
        : `Import interrompu (${result.reason || 'erreur'}). Les données invitées sont conservées ; vous pouvez réessayer.`;
      if (result.ok) {
        refreshLocalDataViews();
        if (item.name === 'gallery') void refreshGalleryForLocalScope();
      }
      button.disabled = context?.kind !== 'account';
    });
    row.appendChild(button);
    list.appendChild(row);
  });
  const idbSources = [
    { name: 'carnet-gallery-db', store: 'photos', target: 'gallery', label: 'Anciennes photos de la Galerie (IndexedDB)', sourceKind: 'legacy' },
    { name: 'carnet-media-db', store: 'audios', target: 'audios', label: 'Anciennes musiques (IndexedDB)', sourceKind: 'legacy' },
    { name: 'carnet-player-artwork-db', store: 'artworks', target: 'artworks', label: 'Anciennes illustrations du lecteur', sourceKind: 'legacy' },
    { name: 'carnet-message-background-db', store: 'backgrounds', target: 'backgrounds', label: 'Anciens arrière-plans de conversation', sourceKind: 'legacy' },
    { name: 'carnet-gallery-db-v1-guest', store: 'photos', target: 'gallery', label: 'Galerie du mode invité', sourceKind: 'guest' },
    { name: 'carnet-media-db-v1-guest', store: 'audios', target: 'audios', label: 'Musiques du mode invité', sourceKind: 'guest' },
    { name: 'carnet-player-artwork-db', store: 'artworks', target: 'artworks', label: 'Illustrations du lecteur du mode invité', sourceKind: 'guest' },
    { name: 'carnet-message-background-db', store: 'backgrounds', target: 'backgrounds', label: 'Arrière-plan du mode invité', sourceKind: 'guest' }
  ];
  void appendIndexedDbLegacySources(list, status, context, idbSources);
  const note = document.createElement('p');
  note.className = 'storage-card-help';
  note.textContent = 'Les stickers (déjà isolés par utilisateur) et les données de messagerie, outbox, reprise et nettoyage restent hors de cet importateur.';
  list.appendChild(note);
  if (status && !status.textContent) status.textContent = context?.kind === 'account'
    ? 'Compte prêt : vous pouvez choisir les sources à copier.'
    : 'Import disponible après préparation d’un compte Supabase vérifié.';
}

async function appendIndexedDbLegacySources(list, status, context, sources) {
  if (!window.indexedDB?.databases) {
    const note = document.createElement('p');
    note.textContent = 'Ce navigateur ne permet pas de détecter les anciennes bases IndexedDB pour un import sûr.';
    list.appendChild(note);
    return;
  }
  try {
    const existingNames = new Set((await window.indexedDB.databases()).map(item => item.name));
    if (!window.LocalDataScope.isCurrent(context)) return;
    for (const source of sources) {
      if (!existingNames.has(source.name)) continue;
      const row = document.createElement('div');
      row.className = 'storage-file-row';
      const label = document.createElement('span');
      label.textContent = source.label;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'storage-action-button';
      button.textContent = 'Importer une copie';
      button.disabled = context?.kind !== 'account';
      button.addEventListener('click', async () => {
        button.disabled = true;
        status.textContent = 'Copie IndexedDB et vérification en cours…';
      const result = await importLegacyIndexedData(source, context);
        status.textContent = result.ok
          ? `Copie vérifiée : ${result.copied} élément(s) ajouté(s), ${result.existing} déjà présents. La source est conservée.`
          : `Import incomplet (${result.reason || 'erreur'}). Vous pouvez le reprendre ; la source est conservée.`;
        button.disabled = !window.LocalDataScope.isCurrent(context);
        if (result.ok && source.target === 'gallery') await refreshGalleryForLocalScope();
        if (result.ok && source.target === 'audios') await renderPlaylist();
      });
      row.append(label, button);
      list.appendChild(row);
    }
  } catch (error) {
    console.warn('Impossible de détecter les anciennes bases IndexedDB.', error);
    if (status) status.textContent = 'Les anciennes bases IndexedDB n’ont pas pu être vérifiées. Aucune source n’a été modifiée.';
  }
}

async function openExistingIndexedDatabase(databaseName) {
  const databases = await window.indexedDB.databases();
  if (!databases.some(database => database.name === databaseName)) return null;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error(`Impossible d’ouvrir ${databaseName}.`));
  });
}

function readIndexedStoreBatch(database, storeName, afterKey, limit = 5) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const range = afterKey === null ? null : window.IDBKeyRange?.lowerBound(afterKey, true);
    if (afterKey !== null && !range) { reject(new Error('Le navigateur ne permet pas une reprise sûre du curseur IndexedDB.')); return; }
    const request = store.openCursor(range);
    const records = [];
    let lastKey = afterKey;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { resolve({ records, lastKey, done: true }); return; }
      records.push(cursor.value);
      lastKey = cursor.key;
      if (records.length >= limit) { resolve({ records, lastKey, done: false }); return; }
      cursor.continue();
    };
    request.onerror = () => reject(request.error || new Error('Lecture de la source IndexedDB impossible.'));
    tx.onerror = () => reject(tx.error || new Error('Lecture de la source IndexedDB interrompue.'));
    tx.onabort = () => reject(tx.error || new Error('Lecture de la source IndexedDB annulée.'));
  });
}

async function localRecordIntegrity(record) {
  if (!window.crypto?.subtle || typeof Blob !== 'function') throw new Error('Cryptographie de vérification indisponible.');
  async function normalize(value) {
    if (value instanceof Blob) {
      const bytes = await value.arrayBuffer();
      const digest = await window.crypto.subtle.digest('SHA-256', bytes);
      return { blob: [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join(''), size: value.size, type: value.type, name: value.name || '', lastModified: value.lastModified || 0 };
    }
    if (Array.isArray(value)) return Promise.all(value.map(normalize));
    if (value && typeof value === 'object') {
      const output = {};
      for (const key of Object.keys(value).sort()) output[key] = await normalize(value[key]);
      return output;
    }
    return value;
  }
  return JSON.stringify(await normalize(record));
}

function getLegacyImportTarget(source, scope) {
  if (source.target === 'gallery') return openGalleryDatabase();
  if (source.target === 'audios') return getMediaDatabase();
  if (source.target === 'artworks') return getPlayerArtworkDatabase();
  if (source.target === 'backgrounds') return getMessageBackgroundDatabase();
  return Promise.reject(new Error('Type de source non reconnu.'));
}

function legacyImportedRecord(source, record, scope) {
  const originalId = String(record?.id || '');
  if (!originalId) return null;
  if (source.target === 'artworks') {
    const profileCode = readLegacyLocalProfileCode();
    const candidateIds = source.sourceKind === 'guest'
      ? ['player-artwork:guest', 'player-artwork-vinyl:guest']
      : profileCode ? [`${MEDIA_SETTINGS_STORAGE_KEY}:${profileCode}`, `${MEDIA_SETTINGS_STORAGE_KEY}:${profileCode}:vinyl-center`] : [];
    if (!candidateIds.includes(originalId)) return null;
    const vinyl = originalId.endsWith(':vinyl-center');
    return { ...record, id: vinyl ? `player-artwork-vinyl:${encodeURIComponent(scope.userId)}` : `player-artwork:${encodeURIComponent(scope.userId)}`, legacySourceId: originalId };
  }
  if (source.target === 'backgrounds') {
    const profileCode = readLegacyLocalProfileCode();
    const allowedIds = source.sourceKind === 'guest'
      ? [`${MESSAGE_BACKGROUND_LEGACY_ID}:account:guest`]
      : [MESSAGE_BACKGROUND_LEGACY_ID, ...(profileCode ? [`${MESSAGE_BACKGROUND_LEGACY_ID}:${profileCode}`] : [])];
    if (!allowedIds.includes(originalId)) return null;
    return { ...record, id: `${MESSAGE_BACKGROUND_LEGACY_ID}:account:${encodeURIComponent(scope.userId)}`, legacySourceId: originalId };
  }
  return { ...record, id: `legacy:${encodeURIComponent(source.name)}:${encodeURIComponent(originalId)}`, legacySourceId: originalId };
}

async function importLegacyIndexedData(source, context) {
  if (!context || context.kind !== 'account' || !window.LocalDataScope.isCurrent(context)) return { ok: false, reason: 'compte non prêt' };
  let sourceDb = null;
  try {
    sourceDb = await openExistingIndexedDatabase(source.name);
    if (!sourceDb || !sourceDb.objectStoreNames.contains(source.store)) return { ok: true, copied: 0, existing: 0 };
    if (!window.LocalDataScope.isCurrent(context)) return { ok: false, reason: 'compte changé' };
    const targetDb = await getLegacyImportTarget(source, context);
    let copied = 0;
    let existing = 0;
    const storeName = source.target === 'gallery' ? 'photos' : source.target === 'audios' ? 'audios'
      : source.target === 'artworks' ? 'artworks' : 'backgrounds';
    let afterKey = null;
    let finished = false;
    while (!finished) {
      if (!window.LocalDataScope.isCurrent(context)) return { ok: false, reason: 'compte changé' };
      const page = await readIndexedStoreBatch(sourceDb, source.store, afterKey, 5);
      const batch = page.records.map(record => legacyImportedRecord(source, record, context)).filter(Boolean);
      if (!window.LocalDataScope.isCurrent(context)) return { ok: false, reason: 'compte changé' };
      await new Promise((resolve, reject) => {
        if (!batch.length) { resolve(true); return; }
        const tx = targetDb.transaction(storeName, 'readwrite');
        trackLocalDataTransaction(tx, context);
        const store = tx.objectStore(storeName);
        let added = 0;
        let skipped = 0;
        batch.forEach(record => {
          const request = store.get(record.id);
          request.onsuccess = () => {
            if (request.result) { skipped += 1; return; }
            store.put(record);
            added += 1;
          };
          request.onerror = () => { try { tx.abort(); } catch { /* Transaction already finished. */ } };
        });
        tx.oncomplete = () => { copied += added; existing += skipped; resolve(true); };
        tx.onerror = () => reject(tx.error || new Error('Écriture IndexedDB impossible.'));
        tx.onabort = () => reject(tx.error || new Error('Copie IndexedDB interrompue.'));
      });
      if (!window.LocalDataScope.isCurrent(context)) return { ok: false, reason: 'compte changé' };
      const readback = await new Promise((resolve, reject) => {
        const tx = targetDb.transaction(storeName, 'readonly');
        trackLocalDataTransaction(tx, context);
        const store = tx.objectStore(storeName);
        const results = [];
        let remaining = batch.length;
        if (!remaining) { resolve(results); return; }
        batch.forEach((record, index) => {
          const request = store.get(record.id);
          request.onsuccess = () => { results[index] = request.result || null; remaining -= 1; if (!remaining) resolve(results); };
          request.onerror = () => reject(request.error || new Error('Lecture de vérification impossible.'));
        });
        tx.onerror = () => reject(tx.error || new Error('Transaction de vérification impossible.'));
        tx.onabort = () => reject(tx.error || new Error('Vérification interrompue.'));
      });
      if (!window.LocalDataScope.isCurrent(context)) return { ok: false, reason: 'compte changé' };
      for (let index = 0; index < batch.length; index += 1) {
        if (!readback[index] || await localRecordIntegrity(batch[index]) !== await localRecordIntegrity(readback[index])) {
          return { ok: false, reason: 'intégrité de copie non confirmée' };
        }
      }
      afterKey = page.lastKey;
      finished = page.done;
    }
    if (!window.LocalDataScope.isCurrent(context)) return { ok: false, reason: 'compte changé' };
    return { ok: true, copied, existing };
  } catch (error) {
    console.warn('L’import IndexedDB pourra être repris.', error);
    return { ok: false, reason: 'écriture ou intégrité indisponible' };
  } finally {
    sourceDb?.close();
  }
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function generatePairingCode() {
  const prefix = 'CARNET';
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${suffix}`;
}

function getPairingRpcErrorMessage(error, fallback) {
  const detail = [error?.message, error?.details, error?.hint].filter(Boolean).join(' ').toLowerCase();
  if (/expir|expired|expiration/.test(detail)) {
    return 'Ce code d’invitation a expiré. Demandez-en un nouveau.';
  }
  if (/already|déjà|another couple|different couple|autre couple|associated with a couple/.test(detail)) {
    return 'Ce compte semble déjà associé à un autre couple. Vérifiez son jumelage existant avant de continuer.';
  }
  if (/invalid|not found|unknown code|used code|invalide|introuvable/.test(detail)) {
    return 'Ce code d’invitation est invalide ou a déjà été utilisé.';
  }
  return fallback;
}

function openMediaDatabase(scope = window.LocalDataScope?.getContext?.()) {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB non pris en charge par ce navigateur.'));
      return;
    }

    if (!scope) return reject(new Error('L’espace audio attend une identité locale préparée.'));
    const databaseName = `carnet-media-db-v1-${encodeURIComponent(scope.userId)}`;
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('audios')) {
        db.createObjectStore('audios', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      if (!window.LocalDataScope.isCurrent(scope)) {
        request.result.close();
        reject(new Error('Le compte a changé pendant l’ouverture de la bibliothèque audio.'));
        return;
      }
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

function openPlayerArtworkDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB non pris en charge par ce navigateur.'));
      return;
    }

    const request = indexedDB.open('carnet-player-artwork-db', 1);
    request.onupgradeneeded = event => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('artworks')) {
        db.createObjectStore('artworks', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      playerArtworkDb = request.result;
      playerArtworkDb.onversionchange = () => {
        playerArtworkDb.close();
        playerArtworkDb = null;
      };
      resolve(playerArtworkDb);
    };
    request.onerror = () => reject(request.error);
  });
}

async function getPlayerArtworkDatabase() {
  if (playerArtworkDb) return playerArtworkDb;
  if (!playerArtworkDbPromise) {
    playerArtworkDbPromise = openPlayerArtworkDatabase().finally(() => {
      playerArtworkDbPromise = null;
    });
  }
  return playerArtworkDbPromise;
}

function getPlayerArtworkRecordId() {
  const scope = window.LocalDataScope?.getContext?.();
  return scope ? `player-artwork:${encodeURIComponent(scope.userId)}` : null;
}

function getPlayerArtworkWelcomeRecordId(scope = window.LocalDataScope?.getContext?.()) {
  return scope ? `player-artwork-welcome:${encodeURIComponent(scope.userId)}` : null;
}

async function savePlayerArtwork(blob, { markWelcomeSeen = false } = {}) {
  const scope = window.LocalDataScope?.getContext?.();
  const recordId = getPlayerArtworkRecordId();
  if (!scope || !recordId || !window.LocalDataScope.isCurrent(scope)) throw new Error('L’espace du lecteur est verrouillé.');
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant l’enregistrement de l’illustration.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('artworks').put({
      id: recordId,
      blob: blob.slice(0, blob.size, blob.type || 'application/octet-stream'),
      type: blob.type || 'image/*',
      updatedAt: Date.now()
    });
    if (markWelcomeSeen) {
      tx.objectStore('artworks').put({
        id: getPlayerArtworkWelcomeRecordId(scope),
        seen: true,
        updatedAt: Date.now()
      });
    }
    tx.oncomplete = () => {
      if (!window.LocalDataScope.isCurrent(scope)) {
        reject(new Error('Le compte a changé pendant l’enregistrement de l’illustration.'));
        return;
      }
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec de l’enregistrement de la photo du lecteur.'));
  });
}

async function getPlayerArtwork() {
  const recordId = getPlayerArtworkRecordId();
  const scope = window.LocalDataScope?.getContext?.();
  if (!recordId || !scope) return null;
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readonly');
    trackLocalDataTransaction(tx, scope);
    const request = tx.objectStore('artworks').get(recordId);
    request.onsuccess = () => resolve(window.LocalDataScope.isCurrent(scope) && request.result?.blob instanceof Blob ? request.result.blob : null);
    request.onerror = () => reject(request.error);
  });
}

async function deletePlayerArtwork() {
  const scope = window.LocalDataScope?.getContext?.();
  const recordId = getPlayerArtworkRecordId();
  if (!scope || !recordId) return;
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('artworks').delete(recordId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec de la suppression de la photo du lecteur.'));
  });
}

async function deleteAllPlayerArtworks() {
  const scope = window.LocalDataScope?.getContext?.();
  const playerRecordId = getPlayerArtworkRecordId();
  const vinylRecordId = getVinylCenterArtworkRecordId();
  if (!scope || !playerRecordId || !vinylRecordId || !window.LocalDataScope.isCurrent(scope)) {
    throw new Error('L’espace du lecteur est verrouillé.');
  }
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant la réinitialisation de l’illustration.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    const store = tx.objectStore('artworks');
    store.delete(playerRecordId);
    store.delete(vinylRecordId);
    tx.oncomplete = () => {
      if (!window.LocalDataScope.isCurrent(scope)) {
        reject(new Error('Le compte a changé pendant la réinitialisation de l’illustration.'));
        return;
      }
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec de la réinitialisation de l’illustration.'));
  });
}

async function getPlayerArtworkWelcomeSeen(scope = window.LocalDataScope?.getContext?.()) {
  const recordId = getPlayerArtworkWelcomeRecordId(scope);
  if (!recordId || !scope) return false;
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return false;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readonly');
    trackLocalDataTransaction(tx, scope);
    const request = tx.objectStore('artworks').get(recordId);
    request.onsuccess = () => resolve(window.LocalDataScope.isCurrent(scope) && request.result?.seen === true);
    request.onerror = () => reject(request.error);
  });
}

async function markPlayerArtworkWelcomeSeen(scope = window.LocalDataScope?.getContext?.()) {
  const recordId = getPlayerArtworkWelcomeRecordId(scope);
  if (!recordId || !scope || !window.LocalDataScope.isCurrent(scope)) throw new Error('L’espace du lecteur est verrouillé.');
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant la validation de la préférence.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('artworks').put({ id: recordId, seen: true, updatedAt: Date.now() });
    tx.oncomplete = () => {
      if (!window.LocalDataScope.isCurrent(scope)) {
        reject(new Error('Le compte a changé pendant la validation de la préférence.'));
        return;
      }
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Impossible d’enregistrer la préférence de bienvenue.'));
  });
}

function getVinylCenterArtworkRecordId() {
  const scope = window.LocalDataScope?.getContext?.();
  return scope ? `player-artwork-vinyl:${encodeURIComponent(scope.userId)}` : null;
}

async function saveVinylCenterArtwork(blob) {
  const scope = window.LocalDataScope?.getContext?.();
  const recordId = getVinylCenterArtworkRecordId();
  if (!scope || !recordId) throw new Error('L’espace du lecteur est verrouillé.');
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant l’enregistrement de l’illustration.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('artworks').put({
      id: recordId,
      blob: blob.slice(0, blob.size, blob.type || 'application/octet-stream'),
      type: blob.type || 'image/*',
      updatedAt: Date.now()
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec de l’enregistrement de la photo du disque.'));
  });
}

async function getVinylCenterArtwork() {
  const scope = window.LocalDataScope?.getContext?.();
  const recordId = getVinylCenterArtworkRecordId();
  if (!recordId || !scope) return null;
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readonly');
    trackLocalDataTransaction(tx, scope);
    const request = tx.objectStore('artworks').get(recordId);
    request.onsuccess = () => resolve(window.LocalDataScope.isCurrent(scope) && request.result?.blob instanceof Blob ? request.result.blob : null);
    request.onerror = () => reject(request.error);
  });
}

async function deleteVinylCenterArtwork() {
  const scope = window.LocalDataScope?.getContext?.();
  const recordId = getVinylCenterArtworkRecordId();
  if (!scope || !recordId) return;
  const db = await getPlayerArtworkDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('artworks', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('artworks').delete(recordId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec de la suppression de la photo du disque.'));
  });
}

async function getMediaDatabase() {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) throw new Error('L’espace audio est verrouillé.');
  const scopeKey = `${scope.kind}:${scope.userId}`;
  if (mediaDb && mediaDbScopeKey === scopeKey) return mediaDb;
  if (mediaDb) mediaDb.close();
  const opened = await openMediaDatabase(scope);
  if (!window.LocalDataScope.isCurrent(scope)) {
    opened.close();
    throw new Error('Le compte a changé pendant l’ouverture de l’espace audio.');
  }
  mediaDb = opened;
  mediaDbScopeKey = scopeKey;
  return mediaDb;
}

function getSupportedAudioFile(file) {
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  const allowed = ['.mp3', '.wav', '.ogg', '.m4a'];
  return allowed.some(ext => name.endsWith(ext)) || ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4'].includes(type);
}

async function saveAudioRecord(record) {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) throw new Error('L’espace audio est verrouillé.');
  const db = await getMediaDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant l’enregistrement audio.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audios', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    const store = tx.objectStore('audios');
    const request = store.put(record);
    request.onsuccess = () => resolve(record);
    request.onerror = () => reject(request.error);
  });
}

async function getStoredAudios() {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) return [];
  const db = await getMediaDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return [];
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audios', 'readonly');
    trackLocalDataTransaction(tx, scope);
    const store = tx.objectStore('audios');
    const request = store.getAll();
    request.onsuccess = () => resolve(window.LocalDataScope.isCurrent(scope) ? (request.result || []) : []);
    request.onerror = () => reject(request.error);
  });
}

async function deleteAudioRecord(id) {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) throw new Error('L’espace audio est verrouillé.');
  const db = await getMediaDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant la suppression audio.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audios', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    const store = tx.objectStore('audios');
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function openMessageBackgroundDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB non pris en charge par ce navigateur.'));
      return;
    }
    const request = indexedDB.open('carnet-message-background-db', 1);
    request.onupgradeneeded = event => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('backgrounds')) {
        db.createObjectStore('backgrounds', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      messageBackgroundDb = request.result;
      messageBackgroundDb.onversionchange = () => {
        messageBackgroundDb.close();
        messageBackgroundDb = null;
      };
      resolve(messageBackgroundDb);
    };
    request.onerror = () => reject(request.error);
  });
}

async function getMessageBackgroundDatabase() {
  if (messageBackgroundDb) return messageBackgroundDb;
  if (!messageBackgroundDbPromise) {
    messageBackgroundDbPromise = openMessageBackgroundDatabase().finally(() => {
      messageBackgroundDbPromise = null;
    });
  }
  return messageBackgroundDbPromise;
}

async function saveMessageBackgroundImage(file, selectionId, recordId) {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope || !recordId) return { saved: false, persistentStorageGranted: false, recordId };
  let persistentStorageGranted = false;
  if (navigator.storage?.persist) {
    try {
      persistentStorageGranted = await navigator.storage.persist();
      if (!persistentStorageGranted) {
        console.warn('Le navigateur n’a pas accordé le stockage persistant; le fond reste enregistré localement.');
      }
    } catch (error) {
      console.warn('Impossible de demander le stockage persistant pour le fond de discussion.', error);
    }
  }

  if (selectionId !== messageBackgroundSelectionId) {
    return { saved: false, persistentStorageGranted, recordId };
  }

  const db = await getMessageBackgroundDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return { saved: false, persistentStorageGranted, recordId };
  if (selectionId !== messageBackgroundSelectionId) {
    return { saved: false, persistentStorageGranted, recordId };
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction('backgrounds', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('backgrounds').put({
      id: recordId,
      blob: file.slice(0, file.size, file.type || 'application/octet-stream'),
      name: file.name || 'background-image',
      type: file.type || 'image/*',
      updatedAt: Date.now()
    });
    tx.oncomplete = () => resolve({ saved: true, persistentStorageGranted, recordId });
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec de l’enregistrement de l’image.'));
  });
}

async function getMessageBackgroundImage() {
  const recordId = getMessageBackgroundRecordId();
  const scope = window.LocalDataScope?.getContext?.();
  if (!recordId || !scope) return null;
  const db = await getMessageBackgroundDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('backgrounds', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    const store = tx.objectStore('backgrounds');
    let record = null;
    const request = store.get(recordId);
    request.onsuccess = () => {
      if (request.result) {
        record = request.result;
        return;
      }

    };
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => resolve(window.LocalDataScope.isCurrent(scope) ? record : null);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec du chargement de l’image de fond.'));
  });
}

async function deleteMessageBackgroundImage() {
  const recordId = getMessageBackgroundRecordId();
  if (!recordId) return false;
  const scope = window.LocalDataScope?.getContext?.();
  const db = await getMessageBackgroundDatabase();
  if (!scope || !window.LocalDataScope.isCurrent(scope)) return false;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('backgrounds', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('backgrounds').delete(recordId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Échec de la suppression de l’image.'));
  });
}

function getMessageBackgroundRecordId() {
  const scope = window.LocalDataScope?.getContext?.();
  return scope ? `${MESSAGE_BACKGROUND_LEGACY_ID}:account:${encodeURIComponent(scope.userId)}` : null;
}

function formatMediaTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

/* ===== Toast ===== */

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2800);
}

/* ===== Messages / Dates / Goals / Places ===== */

let activeReplyMessageId = null;
let activeEditMessageId = null;
window.MessageReplyBridge = {
  getId: () => activeReplyMessageId,
  clear: () => { activeReplyMessageId = null; updateComposerState(); }
};
let messageTypingTimer = null;
let activeMessageView = 'all';
let activeMessageMediaType = null;
let messageVisibilityObserver = null;
let messageReceiptVisibilityListenerBound = false;
const messageAttachmentActionListeners = new WeakMap();
let messageSelectionMode = false;
const selectedMessageIds = new Set();
let messageReactionPaletteCloseTimer = null;
let messagesInitialLatestPositioned = false;
let isSendingMessage = false;
let voiceRecorder = null;
let voiceRecorderStream = null;
let voiceRecorderChunks = [];
let voiceRecorderStartedAt = 0;
let voiceRecorderTimer = null;
let voiceRecordingCancelled = false;
let voiceDraft = null;

const MESSAGE_SETTINGS_DEFAULTS = {
  background: 'sunset',
  backgroundMode: 'preset',
  bubbleColor: 'rose',
  bubbleStyle: 'soft',
  theme: DEFAULT_SETTINGS.theme,
  textSize: 16,
  reactionSet: 'classic',
  showTimes: true,
  messageSpacing: 'comfortable',
  animations: true,
  voicePreload: 'none'
};
const MESSAGE_REACTION_SETS = {
  classic: ['❤️', '😂', '😍', '👍'],
  romantic: ['❤️', '🥰', '😘', '💕'],
  playful: ['😂', '🤭', '😜', '✨']
};
const MESSAGE_REACTION_CATEGORIES = [
  { id: 'faces', label: 'Visages', emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🥲', '😊', '😍', '🥰', '😘', '😎', '🤩', '🥳', '🤗', '😭', '😢', '😡', '😴', '🤔', '🙃'] },
  { id: 'love', label: 'Amour', emojis: ['❤️', '🩷', '🧡', '💛', '💚', '💙', '💜', '🤍', '🖤', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '🥰', '😘', '😍'] },
  { id: 'gestures', label: 'Gestes', emojis: ['👍', '👎', '👏', '🙌', '🙏', '🤝', '👋', '✋', '🤞', '🤟', '🤘', '💪', '🫶', '👌', '✌️', '🤗'] },
  { id: 'animals', label: 'Animaux', emojis: ['🐶', '🐱', '🐻', '🐼', '🐰', '🦊', '🐸', '🐵', '🦁', '🐧', '🦋', '🐝', '🐢', '🐬', '🦄', '🐹'] },
  { id: 'nature', label: 'Nature', emojis: ['🌹', '🌷', '🌻', '🌼', '🌸', '🌈', '☀️', '🌙', '⭐', '✨', '🔥', '🌊', '🍀', '🌱', '💐'] },
  { id: 'objects', label: 'Objets', emojis: ['🎁', '💍', '🕯️', '📸', '🎵', '💌', '☕', '🍰', '🍓', '🍕', '🎧', '📚', '💡', '🏡', '🧸'] },
  { id: 'celebrations', label: 'Célébrations', emojis: ['🎉', '🎊', '🥂', '🍾', '🎂', '🎈', '💃', '🕺', '🌟', '🏆', '🎀', '🥳', '🎆', '🎇', '🪩'] }
];

function getMessageSettings() {
  const storageKey = getMessageSettingsStorageKey();
  let stored = load(storageKey, null);
  if (stored === null) {
    const legacy = load(STORAGE_KEYS.messageSettings || 'carnet_message_settings', null);
    if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
      stored = legacy;
    } else if (!load(MESSAGE_SETTINGS_MIGRATED_KEY, false)) {
      stored = { ...MESSAGE_SETTINGS_DEFAULTS, theme: getSettings().theme || DEFAULT_SETTINGS.theme };
    }
    if (stored) save(storageKey, stored);
    save(MESSAGE_SETTINGS_MIGRATED_KEY, true);
  }
  if (!load(MESSAGE_SETTINGS_MIGRATED_KEY, false)) {
    save(MESSAGE_SETTINGS_MIGRATED_KEY, true);
  }
  return {
    ...MESSAGE_SETTINGS_DEFAULTS,
    ...(stored && typeof stored === 'object' ? stored : {})
  };
}

function getMessageSettingsStorageKey() {
  const myCode = getPairingState().myCode.trim().toUpperCase();
  return `${STORAGE_KEYS.messageSettings}:${myCode}`;
}

function saveMessageSettings(settings) {
  const next = { ...getMessageSettings(), ...settings };
  save(getMessageSettingsStorageKey(), next);
  applyMessageSettings();
  return next;
}

const MESSAGE_BUBBLE_COLOR_DEFAULTS = Object.freeze({ sent: '#e97798', received: '#c989a2', sentVoice: '#3478d4', receivedVoice: '#df8eaa' });
const MESSAGE_BUBBLE_COLOR_FIELDS = Object.freeze(['sent', 'received', 'sentVoice', 'receivedVoice']);
const MESSAGE_BUBBLE_PALETTES = Object.freeze({
  sent: Object.freeze([
    Object.freeze({ name: 'Bleu royal', color: '#4169E1' }),
    Object.freeze({ name: 'Violet électrique', color: '#8B5CF6' }),
    Object.freeze({ name: 'Vert émeraude', color: '#10B981' }),
    Object.freeze({ name: 'Bleu océan', color: '#0284C7' }),
    Object.freeze({ name: 'Rose fuchsia', color: '#E84393' }),
    Object.freeze({ name: 'Turquoise', color: '#06B6D4' }),
    Object.freeze({ name: 'Rouge corail', color: '#F45B69' }),
    Object.freeze({ name: 'Indigo premium', color: '#4F46E5' }),
    Object.freeze({ name: 'Orange coucher de soleil', color: '#F97316' }),
    Object.freeze({ name: 'Vert menthe intense', color: '#059669' })
  ]),
  received: Object.freeze([
    Object.freeze({ name: 'Gris perle', color: '#E5E7EB' }),
    Object.freeze({ name: 'Lavande pastel', color: '#EDE9FE' }),
    Object.freeze({ name: 'Bleu ciel', color: '#DBEAFE' }),
    Object.freeze({ name: 'Vert sauge', color: '#D1FAE5' }),
    Object.freeze({ name: 'Rose poudré', color: '#FCE7F3' }),
    Object.freeze({ name: 'Crème ivoire', color: '#FEF3C7' }),
    Object.freeze({ name: 'Turquoise pâle', color: '#CFFAFE' }),
    Object.freeze({ name: 'Pêche pastel', color: '#FFEDD5' }),
    Object.freeze({ name: 'Gris bleuté', color: '#E2E8F0' }),
    Object.freeze({ name: 'Mauve doux', color: '#F3E8FF' })
  ])
});

function getMessageBubbleColors() {
  const scope = window.LocalDataScope;
  const context = scope?.getContext?.();
  if (!context || context.kind !== 'account' || !scope.isCurrent(context)) return { ...MESSAGE_BUBBLE_COLOR_DEFAULTS };
  const storedValue = scope.read('bubbleColors', {});
  const stored = storedValue && typeof storedValue === 'object' && !Array.isArray(storedValue) ? storedValue : {};
  return Object.fromEntries(MESSAGE_BUBBLE_COLOR_FIELDS.map(key => [
    key,
    typeof stored[key] === 'string' && /^#[0-9a-f]{6}$/i.test(stored[key])
      ? stored[key].toLowerCase()
      : MESSAGE_BUBBLE_COLOR_DEFAULTS[key]
  ]));
}

function messageColorMix(color, background, colorShare) {
  const foregroundParts = color.match(/[0-9a-f]{2}/gi)?.map(part => parseInt(part, 16)) || [0, 0, 0];
  const backgroundParts = background.match(/[0-9a-f]{2}/gi)?.map(part => parseInt(part, 16)) || [0, 0, 0];
  return foregroundParts.map((channel, index) => Math.round(channel * colorShare + backgroundParts[index] * (1 - colorShare)));
}

function messageColorLuminance(rgb) {
  const channels = rgb.map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function messageColorContrast(first, second) {
  const light = Math.max(first, second);
  const dark = Math.min(first, second);
  return (light + 0.05) / (dark + 0.05);
}

function chooseMessageForeground(backgrounds) {
  const whiteContrast = Math.min(...backgrounds.map(color => messageColorContrast(1, messageColorLuminance(color))));
  const blackContrast = Math.min(...backgrounds.map(color => messageColorContrast(0, messageColorLuminance(color))));
  return whiteContrast >= blackContrast ? '#ffffff' : '#211923';
}

function applyMessageBubbleColors() {
  const colors = getMessageBubbleColors();
  const thread = document.getElementById('modernMessagesList');
  const colorTargets = [
    thread,
    document.getElementById('messageBubbleLivePreview'),
    document.getElementById('messageVoiceLivePreview')
  ].filter(target => target?.style?.setProperty);
  if (!colorTargets.length) return;
  const setColorProperty = (property, value) => colorTargets.forEach(target => target.style.setProperty(property, value));
  setColorProperty('--message-sent-color', colors.sent);
  setColorProperty('--message-received-color', colors.received);
  setColorProperty('--message-sent-voice-color', colors.sentVoice);
  setColorProperty('--message-received-voice-color', colors.receivedVoice);
  const voiceColorMix = (color, background, share) => messageColorMix(color, background, share).map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('');
  const sentVoiceShares = [0.45, 0.55];
  const sentVoiceBackgrounds = [
    messageColorMix(colors.sentVoice, '#ffffff', sentVoiceShares[0]),
    messageColorMix(colors.sentVoice, '#ffffff', sentVoiceShares[1])
  ];
  const receivedVoiceShares = [0.84, 0.7];
  const receivedVoiceBackgrounds = [
    messageColorMix(colors.receivedVoice, '#ffffff', receivedVoiceShares[0]),
    messageColorMix(colors.receivedVoice, '#fff4f7', receivedVoiceShares[1])
  ];
  setColorProperty('--message-sent-voice-start', `#${voiceColorMix(colors.sentVoice, '#ffffff', sentVoiceShares[0])}`);
  setColorProperty('--message-sent-voice-end', `#${voiceColorMix(colors.sentVoice, '#ffffff', sentVoiceShares[1])}`);
  setColorProperty('--message-received-voice-start', `#${voiceColorMix(colors.receivedVoice, '#ffffff', receivedVoiceShares[0])}`);
  setColorProperty('--message-received-voice-end', `#${voiceColorMix(colors.receivedVoice, '#fff4f7', receivedVoiceShares[1])}`);
  const sentVoiceForeground = chooseMessageForeground(sentVoiceBackgrounds);
  const receivedVoiceForeground = chooseMessageForeground(receivedVoiceBackgrounds);
  setColorProperty('--message-sent-voice-foreground', sentVoiceForeground);
  setColorProperty('--message-received-voice-foreground', receivedVoiceForeground);
  setColorProperty('--message-sent-voice-control-foreground', sentVoiceForeground === '#ffffff' ? '#211923' : '#ffffff');
  setColorProperty('--message-received-voice-control-foreground', receivedVoiceForeground === '#ffffff' ? '#211923' : '#ffffff');
  const receivedBackgrounds = [
    messageColorMix(colors.received, '#ffffff', 0.12),
    messageColorMix(colors.received, '#ffffff', 0.28)
  ];
  setColorProperty('--message-sent-foreground', chooseMessageForeground([
    messageColorMix(colors.sent, '#ffffff', 0.18), messageColorMix(colors.sent, '#ffffff', 0.36)
  ]));
  setColorProperty('--message-received-foreground', chooseMessageForeground(receivedBackgrounds));
  const scope = window.LocalDataScope;
  const context = scope?.getContext?.();
  const canEdit = context?.kind === 'account' && scope.isCurrent(context);
  MESSAGE_BUBBLE_COLOR_FIELDS.forEach(key => {
    const input = document.querySelector(`[data-message-bubble-color="${key}"]`);
    if (input) input.value = colors[key];
    if (input) input.disabled = !canEdit;
  });
  document.querySelectorAll('[data-message-bubble-option]').forEach(button => {
    const key = button.dataset.messageBubblePaletteKey;
    const selected = colors[key] === button.dataset.messageBubblePaletteColor;
    button.setAttribute('aria-pressed', String(selected));
    button.disabled = !canEdit;
  });
  document.querySelectorAll('[data-message-bubble-current]').forEach(output => {
    const key = output.dataset.messageBubbleCurrent;
    const color = colors[key];
    if (!color || !MESSAGE_BUBBLE_PALETTES[key]) return;
    const paletteEntry = MESSAGE_BUBBLE_PALETTES[key].find(entry => entry.color.toLowerCase() === color);
    const state = paletteEntry?.name
      || (color === MESSAGE_BUBBLE_COLOR_DEFAULTS[key] ? 'Par défaut' : 'Personnalisée');
    output.textContent = `Couleur actuelle : ${state} · ${color.toUpperCase()}`;
  });
  const reset = document.getElementById('resetMessageBubbleColors');
  if (reset) reset.disabled = !canEdit;
}

window.addEventListener('carnet:themechange', applyMessageBubbleColors);

function saveMessageBubbleColor(key, value) {
  if (!MESSAGE_BUBBLE_COLOR_FIELDS.includes(key) || typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) return false;
  const scope = window.LocalDataScope;
  const context = scope?.getContext?.();
  if (!context || context.kind !== 'account' || !scope.isCurrent(context)) return false;
  const storedValue = scope.read('bubbleColors', {});
  const stored = storedValue && typeof storedValue === 'object' && !Array.isArray(storedValue) ? storedValue : {};
  const normalizedValue = value.toLowerCase();
  const colors = { ...stored, ...getMessageBubbleColors(), [key]: normalizedValue };
  if (key === 'sent') colors.sentVoice = normalizedValue;
  if (key === 'received') colors.receivedVoice = normalizedValue;
  if (!scope.write('bubbleColors', colors) || !scope.isCurrent(context)) return false;
  applyMessageBubbleColors();
  return true;
}

function renderMessageBubblePalettes() {
  Object.entries(MESSAGE_BUBBLE_PALETTES).forEach(([key, palette]) => {
    const container = document.querySelector(`[data-message-bubble-palette="${key}"]`);
    if (!container) return;
    const buttons = palette.map(entry => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'message-bubble-palette-option';
      button.dataset.messageBubbleOption = 'true';
      button.dataset.messageBubblePaletteKey = key;
      button.dataset.messageBubblePaletteColor = entry.color.toLowerCase();
      button.setAttribute('aria-label', `${entry.name}, ${entry.color}`);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => saveMessageBubbleColor(key, entry.color));

      const preview = document.createElement('span');
      preview.className = `message-bubble-palette-preview message-bubble-palette-preview--${key}`;
      preview.style.setProperty('--message-bubble-preview-color', entry.color);
      preview.setAttribute('aria-hidden', 'true');
      const sample = document.createElement('span');
      sample.textContent = key === 'sent' ? 'Votre message' : 'Bonjour';
      preview.appendChild(sample);
      if (key === 'sent') {
        const status = document.createElement('small');
        status.textContent = '✓✓';
        preview.appendChild(status);
      }

      const name = document.createElement('span');
      name.className = 'message-bubble-palette-name';
      name.textContent = entry.name;
      const hex = document.createElement('small');
      hex.className = 'message-bubble-palette-hex';
      hex.textContent = entry.color;
      button.append(preview, name, hex);
      return button;
    });
    container.replaceChildren(...buttons);
  });
}

function resetMessageBubbleColors() {
  const scope = window.LocalDataScope;
  const context = scope?.getContext?.();
  if (!context || context.kind !== 'account' || !scope.isCurrent(context)) return false;
  const storedValue = scope.read('bubbleColors', {});
  const stored = storedValue && typeof storedValue === 'object' && !Array.isArray(storedValue) ? storedValue : {};
  if (!scope.write('bubbleColors', { ...stored, ...MESSAGE_BUBBLE_COLOR_DEFAULTS }) || !scope.isCurrent(context)) return false;
  applyMessageBubbleColors();
  return true;
}

function getMessageHeaderState() {
  const stored = load(MESSAGE_HEADER_STORAGE_KEY, {});
  const settings = getSettings();
  const photo1 = settings.photo1 !== DEFAULT_SETTINGS.photo1
    ? settings.photo1
    : stored.photo1 || settings.photo1 || settings.couplePhoto || DEFAULT_SETTINGS.photo1;
  const photo2 = settings.photo2 !== DEFAULT_SETTINGS.photo2
    ? settings.photo2
    : stored.photo2 || settings.photo2 || settings.couplePhoto || DEFAULT_SETTINGS.photo2;
  return {
    photo1,
    photo2,
    firstName1: settings.firstName1 || stored.firstName1 || DEFAULT_SETTINGS.firstName1,
    firstName2: settings.firstName2 || stored.firstName2 || DEFAULT_SETTINGS.firstName2,
    nickname1: settings.nickname1 || stored.nickname1 || '',
    nickname2: settings.nickname2 || stored.nickname2 || '',
    showNicknames: typeof settings.showNicknames === 'boolean' ? settings.showNicknames : !!stored.showNicknames
  };
}

function saveMessageHeaderState(partial = {}) {
  const current = getMessageHeaderState();
  const next = { ...current, ...partial };
  save(MESSAGE_HEADER_STORAGE_KEY, next);
  return next;
}

function updateMessageHeader() {
  const title = document.getElementById('messagesCoupleNames');
  const subtitle = document.getElementById('messagesStatusText');
  const avatarPrimary = document.getElementById('messageAvatarPrimary');
  const avatarSecondary = document.getElementById('messageAvatarSecondary');
  const partnerName = document.getElementById('messagesPartnerName');
  const partnerAvatar = document.getElementById('messagePartnerAvatar');
  const settings = getSettings();
  const state = getMessageHeaderState();
  const firstName1 = settings.firstName1 || state.firstName1 || DEFAULT_SETTINGS.firstName1;
  const firstName2 = settings.firstName2 || state.firstName2 || DEFAULT_SETTINGS.firstName2;
  const nickname1 = settings.nickname1 || state.nickname1 || '';
  const nickname2 = settings.nickname2 || state.nickname2 || '';
  const displayPartnerName = settings.showNicknames && nickname2 ? nickname2 : firstName2;

  if (title) {
    if (settings.showNicknames && (nickname1 || nickname2)) {
      title.textContent = `${nickname1 || firstName1} & ${nickname2 || firstName2}`;
    } else {
      title.textContent = `${firstName1} & ${firstName2}`;
    }
  }

  if (subtitle) {
    const onlineLabel = window.I18n?.t('chat.online') || 'en ligne';
    const detail = nickname2
      ? `${nickname2} • ${onlineLabel}`
      : window.I18n?.t('chat.onlineReady') || 'En ligne • prêt à s’écrire';
    subtitle.textContent = detail;
  }

  if (avatarPrimary) {
    avatarPrimary.src = state.photo1 || settings.photo1 || settings.couplePhoto || DEFAULT_SETTINGS.photo1;
  }

  if (avatarSecondary) {
    avatarSecondary.src = state.photo2 || settings.photo2 || settings.couplePhoto || DEFAULT_SETTINGS.photo2;
  }

  if (partnerName) {
    partnerName.textContent = displayPartnerName;
  }

  if (partnerAvatar) {
    partnerAvatar.src = state.photo2 || settings.photo2 || settings.couplePhoto || DEFAULT_SETTINGS.photo2;
  }

  saveMessageHeaderState({
    firstName1,
    firstName2,
    nickname1,
    nickname2,
    showNicknames: !!settings.showNicknames
  });
}

function getPairingState() {
  const stored = load(PAIRING_STORAGE_KEY, {});
  const baseState = {
    myCode: stored.myCode || generatePairingCode(),
    linked: !!stored.linked,
    partnerCode: stored.partnerCode || '',
    linkedAt: stored.linkedAt || null,
    invitationCode: stored.invitationCode || '',
    coupleId: stored.coupleId || null,
    conversationId: stored.conversationId || null
  };

  if (!stored.myCode || stored.myCode !== baseState.myCode) {
    save(PAIRING_STORAGE_KEY, baseState);
  }

  return baseState;
}

function readLegacyLocalProfileCode() {
  try {
    const stored = JSON.parse(localStorage.getItem(PAIRING_STORAGE_KEY) || 'null');
    return typeof stored?.myCode === 'string' && stored.myCode.trim()
      ? stored.myCode.trim().toUpperCase()
      : null;
  } catch { return null; }
}

function savePairingState(partial = {}) {
  const current = getPairingState();
  const next = { ...current, ...partial };
  save(PAIRING_STORAGE_KEY, next);
  return next;
}

function updateMessagesPairingUI() {
  const state = getPairingState();
  const pairingBlock = document.getElementById('messagesPairingBlock');
  const pairingStatus = document.getElementById('pairingStatus');
  const pairingJoinSection = document.getElementById('pairingJoinSection');
  const pairingCodeDisplay = document.getElementById('pairingCodeDisplay');
  const pairingGate = document.getElementById('messagesPairingGate');
  const thread = document.getElementById('modernMessagesList');
  const composer = document.getElementById('messageComposer');
  const sendButton = document.getElementById('messageSendBtn');
  const searchInput = document.getElementById('messageSearch');
  const videoCallButton = document.getElementById('messageVideoCallBtn');
  const inviteButton = document.getElementById('invitePartnerBtn');
  const joinTriggerButton = document.getElementById('joinPartnerTriggerBtn');
  const joinSubmitButton = document.getElementById('joinPartnerSubmitBtn');
  const partnerCodeInput = document.getElementById('partnerCodeInput');
  const messageState = window.MessageModule?.getState?.();
  const isLinked = !!state.linked;
  const hasConversation = isLinked || !!messageState?.conversationId;

  if (pairingStatus) {
    pairingStatus.textContent = isLinked
      ? (window.I18n?.t('chat.linkedStatus') || '✅ Compte lié à {code} — la messagerie est prête.')
        .replace('{code}', state.partnerCode || 'votre partenaire')
      : hasConversation
        ? 'Votre espace couple est prêt. Invitez votre partenaire pour démarrer la conversation.'
        : window.I18n?.t('chat.pairingGate') || 'Vous devez d\'abord inviter ou rejoindre votre partenaire pour utiliser les messages.';
  }

  if (pairingJoinSection) {
    pairingJoinSection.hidden = isLinked;
  }

  if (pairingCodeDisplay) {
    pairingCodeDisplay.hidden = isLinked;
    if (!isLinked) {
      const invitationLabel = window.I18n?.t('chat.invitationCode') || 'Code d’invitation';
      const invitationValue = state.invitationCode || 'Appuyez sur « Inviter mon partenaire » pour générer un code.';
      pairingCodeDisplay.innerHTML = `<strong>${escapeHtml(invitationLabel)}</strong><div>${escapeHtml(invitationValue)}</div>`;
    }
  }

  if (pairingGate) {
    pairingGate.hidden = true;
  }

  if (pairingBlock) {
    pairingBlock.hidden = isLinked;
  }

  if (thread) {
    thread.hidden = !hasConversation;
  }

  if (composer) {
    composer.disabled = false;
    composer.placeholder = activeEditMessageId ? composer.placeholder : 'Message';
  }

  if (sendButton) {
    sendButton.disabled = false;
  }

  if (searchInput) {
    searchInput.disabled = !hasConversation;
  }

  if (videoCallButton) {
    videoCallButton.disabled = !hasConversation;
    videoCallButton.title = hasConversation ? 'Appel vidéo' : 'Liez votre compte pour activer l’appel vidéo';
  }

  if (inviteButton) {
    inviteButton.disabled = isLinked;
  }

  if (joinTriggerButton) {
    joinTriggerButton.disabled = isLinked;
  }

  if (joinSubmitButton && partnerCodeInput) {
    joinSubmitButton.disabled = isLinked;
  }
}

function applyMessageSettings() {
  const thread = document.getElementById('modernMessagesList');
  const settings = getMessageSettings();

  if (thread) {
    thread.dataset.background = settings.background;
    thread.dataset.bubbleColor = settings.bubbleColor;
    thread.dataset.bubbleStyle = settings.bubbleStyle;
    thread.dataset.textSize = String(settings.textSize);
    thread.dataset.showTimes = String(settings.showTimes);
    thread.dataset.messageSpacing = settings.messageSpacing === 'compact' ? 'compact' : 'comfortable';
    thread.dataset.messageAnimations = String(settings.animations !== false);
    thread.style.setProperty('--message-text-size', `${settings.textSize}px`);
    const shell = thread.closest('.messages-v2-shell');
    if (shell) shell.dataset.background = settings.background;
    applyMessageBackgroundToThread(settings);
  }
  applyMessageBubbleColors();

  document.querySelectorAll('.message-quick-reaction').forEach((button, index) => {
    const reactions = MESSAGE_REACTION_SETS[settings.reactionSet] || MESSAGE_REACTION_SETS.classic;
    button.dataset.emoji = reactions[index] || reactions[0];
    button.textContent = button.dataset.emoji;
    button.setAttribute('aria-label', `Insérer ${button.dataset.emoji}`);
  });

  const themeMode = ['dark', 'light', 'auto'].includes(settings.theme) ? settings.theme : DEFAULT_SETTINGS.theme;
  applyTheme(themeMode, false, false);
  applyMessageBubbleColors();
  updateMessageSettingsControls(settings);
  updateMessageSettingsSummary();
}

function setMessageThreadBackgroundImage(url) {
  const shell = document.querySelector('#messages .messages-v2-shell');
  if (!shell) return;
  shell.classList.toggle('has-custom-background', !!url);
  shell.style.backgroundImage = url ? `url("${url}")` : '';
  if (url) {
    shell.style.backgroundSize = 'cover';
    shell.style.backgroundPosition = 'center';
    shell.style.backgroundRepeat = 'no-repeat';
  } else {
    shell.style.removeProperty('background-size');
    shell.style.removeProperty('background-position');
    shell.style.removeProperty('background-repeat');
  }
}

async function applyMessageBackgroundToThread(settings = getMessageSettings()) {
  const requestId = ++messageBackgroundLoadId;
  if (previewMessageBackgroundUrl) {
    setMessageThreadBackgroundImage(previewMessageBackgroundUrl);
    return;
  }
  if (settings.backgroundMode !== 'image') {
    setMessageThreadBackgroundImage('');
    return;
  }
  if (messageBackgroundObjectUrl) {
    setMessageThreadBackgroundImage(messageBackgroundObjectUrl);
    return;
  }

  setMessageThreadBackgroundImage('');
  try {
    const record = await getMessageBackgroundImage();
    if (requestId !== messageBackgroundLoadId || getMessageSettings().backgroundMode !== 'image') return;
    hasStoredMessageBackground = !!record?.blob;
    if (!record?.blob) {
      updateMessageBackgroundControls();
      return;
    }
    messageBackgroundObjectUrl = URL.createObjectURL(record.blob);
    setMessageThreadBackgroundImage(messageBackgroundObjectUrl);
    updateMessageBackgroundControls();
  } catch (error) {
    console.warn('Impossible de charger le fond personnel; le fond prédéfini reste actif.', error);
  }
}

async function loadStoredMessageBackgroundState() {
  if (getMessageSettings().backgroundMode === 'image') return applyMessageBackgroundToThread();
  try {
    const record = await getMessageBackgroundImage();
    hasStoredMessageBackground = !!record?.blob;
    updateMessageBackgroundControls();
  } catch (error) {
    console.warn('Impossible de vérifier le fond personnel enregistré.', error);
  }
}

function applyMessageBackground() {
  applyMessageSettings();
}

function updateMessageSettingsControls(settings = getMessageSettings()) {
  const controls = {
    conversationThemeSelect: settings.theme,
    messageBubbleColorSelect: settings.bubbleColor,
    messageBubbleStyleSelect: settings.bubbleStyle,
    messageTextSize: String(settings.textSize),
    messageReactionSet: settings.reactionSet
  };
  Object.entries(controls).forEach(([id, value]) => {
    const control = document.getElementById(id);
    if (control) {
      control.value = value;
      window.CarnetSelectMenus?.refresh(control);
    }
  });
  const timeToggle = document.getElementById('messageTimeToggle');
  if (timeToggle) timeToggle.checked = !!settings.showTimes;
  const spacingSelect = document.getElementById('messageSpacingSelect');
  if (spacingSelect) {
    spacingSelect.value = settings.messageSpacing === 'compact' ? 'compact' : 'comfortable';
    window.CarnetSelectMenus?.refresh(spacingSelect);
  }
  const animationsToggle = document.getElementById('messageAnimationsToggle');
  if (animationsToggle) animationsToggle.checked = settings.animations !== false;
  const voicePreload = document.getElementById('messageVoicePreload');
  if (voicePreload) {
    voicePreload.value = settings.voicePreload === 'metadata' ? 'metadata' : 'none';
    window.CarnetSelectMenus?.refresh(voicePreload);
  }
  const sizeValue = document.getElementById('messageTextSizeValue');
  if (sizeValue) sizeValue.textContent = `${settings.textSize} px`;
  document.querySelectorAll('[data-message-background]').forEach(button => {
    const selected = settings.backgroundMode !== 'image' && button.dataset.messageBackground === settings.background;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  updateMessageBackgroundControls(settings);
}

function updateMessageBackgroundControls(settings = getMessageSettings()) {
  const preview = document.getElementById('conversationBackgroundPreview');
  const previewImage = document.getElementById('conversationBackgroundPreviewImage');
  const previewLabel = document.getElementById('conversationBackgroundPreviewLabel');
  const chooseButton = document.getElementById('chooseConversationBackground');
  const applyButton = document.getElementById('applyConversationBackground');
  const cancelButton = document.getElementById('cancelConversationBackground');
  const removeButton = document.getElementById('removeConversationBackground');
  const previewUrl = previewMessageBackgroundUrl || ((settings.backgroundMode === 'image') ? messageBackgroundObjectUrl : null);
  const hasPendingImage = !!pendingMessageBackgroundFile && !!previewMessageBackgroundUrl;
  const hasSavedImage = settings.backgroundMode === 'image' && hasStoredMessageBackground;

  if (preview) preview.hidden = !previewUrl;
  if (previewImage && previewUrl && previewImage.src !== previewUrl) previewImage.src = previewUrl;
  if (previewLabel) {
    previewLabel.textContent = messageBackgroundSaving
      ? window.I18n?.t('chat.backgroundSaving') || 'Enregistrement de votre image…'
      : window.I18n?.t('chat.backgroundPreview') || 'Votre fond personnel';
  }
  if (chooseButton) chooseButton.textContent = window.I18n?.t(hasSavedImage ? 'chat.backgroundReplace' : 'chat.backgroundChoose')
    || (hasSavedImage ? '🖼️ Remplacer mon image' : '🖼️ Choisir dans ma galerie');
  if (applyButton) applyButton.hidden = !hasPendingImage;
  if (cancelButton) cancelButton.hidden = !hasPendingImage;
  if (removeButton) removeButton.hidden = !hasStoredMessageBackground && !hasPendingImage;
}

function getSettingsConversationMessages() {
  const state = window.MessageModule?.getState?.();
  return state?.ready ? window.MessageModule.getMessages() : [];
}

function updateMessageSettingsSummary() {
  const messages = getSettingsConversationMessages().filter(message => !message.deletedForEveryone && !message.deletedForMe);
  const counts = {
    settingsFavoriteCount: messages.filter(message => message.favorite).length,
    settingsPinnedCount: messages.filter(message => message.pinned).length,
    settingsPhotoCount: messages.filter(message => message.type === 'image').length,
    settingsSharedPhotoCount: messages.filter(message => message.type === 'image').length,
    settingsFileCount: messages.filter(message => ['document', 'music', 'voice'].includes(message.type)).length,
    settingsVideoCount: messages.filter(message => message.type === 'video').length,
    settingsLinkCount: messages.filter(message => /https?:\/\//i.test(message.text || '')).length,
    settingsMessageCount: messages.length
  };
  Object.entries(counts).forEach(([id, count]) => {
    const target = document.getElementById(id);
    if (target) target.textContent = window.I18n?.formatNumber(count) || String(count);
  });

  const createdDate = document.getElementById('settingsConversationDate');
  if (createdDate) createdDate.textContent = window.I18n?.t('chat.dateUnavailable') || 'Date indisponible';
  void updateMessageStorageEstimate();
}

async function updateMessageStorageEstimate() {
  const output = document.getElementById('messageStorageEstimate');
  if (!output) return;
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!Number.isFinite(estimate?.usage)) throw new Error('Storage usage estimate is unavailable.');
    const megabytes = estimate.usage / (1024 * 1024);
    output.textContent = `Utilisation estimée pour Notre Carnet sur cet appareil : ${megabytes < 1 ? `${Math.round(estimate.usage / 1024)} Ko` : `${megabytes.toFixed(1)} Mo`}. Cette estimation couvre les données du site, pas uniquement les messages.`;
  } catch {
    output.textContent = 'Estimation du stockage indisponible dans ce navigateur.';
  }
}

async function removeMessageBackgroundFromSettings() {
  messageBackgroundSelectionId += 1;
  messageBackgroundSaving = false;
  try {
    await deleteMessageBackgroundImage();
    if (previewMessageBackgroundUrl) URL.revokeObjectURL(previewMessageBackgroundUrl);
    if (messageBackgroundObjectUrl) URL.revokeObjectURL(messageBackgroundObjectUrl);
    previewMessageBackgroundUrl = null;
    messageBackgroundObjectUrl = null;
    pendingMessageBackgroundFile = null;
    hasStoredMessageBackground = false;
    saveMessageSettings({ backgroundMode: 'preset' });
    updateMessageBackgroundControls();
    showToast(window.I18n?.t('chat.backgroundDeleted') || 'Votre image de fond a été supprimée.');
    return true;
  } catch (error) {
    console.error('Échec de la suppression du fond personnel.', error);
    showToast(window.I18n?.t('chat.backgroundDeleteFailed') || 'Impossible de supprimer cette image.');
    return false;
  }
}

window.removeMessageBackgroundFromSettings = removeMessageBackgroundFromSettings;

function initMessageSettingsPanel() {
  const details = document.querySelector('.messages-settings-menu');
  if (!details) return;

  const tabs = Array.from(details.querySelectorAll('[data-settings-tab]'));
  const panels = Array.from(details.querySelectorAll('[data-settings-panel]'));
  const search = document.getElementById('settingsConversationSearch');
  const legacySearch = document.getElementById('messageSearch');
  const closeButton = document.getElementById('messagesSettingsClose');
  const deletionRequestButton = document.getElementById('requestConversationDeletion');
  const deletionConfirmDialog = document.getElementById('conversationDeletionConfirmDialog');
  const deletionStatus = document.getElementById('conversationDeletionStatus');
  const summary = details.querySelector(':scope > summary');
  const panel = details.querySelector('.messages-settings-panel');
  const chatHeader = details.closest('.messages-chat-header');
  const chatIdentity = chatHeader?.querySelector('.messages-chat-identity');
  let closeTimer = null;

  const closePanel = (returnFocus = false) => {
    if (!details.open) return;
    panel?.classList.add('is-closing');
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      details.open = false;
      panel?.classList.remove('is-closing');
      if (returnFocus) summary?.focus();
    }, 160);
  };

  const openPanel = () => {
    if (details.open) return;
    details.open = true;
    updateMessageSettingsSummary();
  };

  const updateConversationDeletionStatus = requests => {
    if (!deletionStatus || !deletionRequestButton) return;
    const pending = requests.find(request => request.status === 'pending');
    const latest = requests[0];
    deletionRequestButton.disabled = Boolean(pending || requests.some(request => ['accepted', 'purging'].includes(request.status)));
    deletionStatus.hidden = !latest;
    if (!latest) return;
    if (latest.status === 'pending') {
      const expiry = formatConversationDeletionExpiry(latest.expires_at);
      deletionStatus.textContent = `${window.I18n?.t('chat.deleteConversationPending') || 'Demande envoyée.'}${expiry ? ` Expire dans ${expiry}.` : ''}`;
    } else if (latest.status === 'accepted') {
      deletionStatus.textContent = window.I18n?.t('chat.deleteConversationPurging') || 'Suppression en cours.';
    } else if (latest.status === 'purging') {
      deletionStatus.textContent = window.I18n?.t('chat.deleteConversationPurging') || 'Suppression en cours.';
    } else if (latest.status === 'completed') {
      deletionStatus.textContent = window.I18n?.t('chat.deleteConversationCompleted') || 'La messagerie a été supprimée pour les deux partenaires.';
    } else if (latest.status === 'failed') {
      deletionStatus.textContent = window.I18n?.t('chat.deleteConversationFailed') || 'La suppression a échoué. Elle peut être relancée.';
    } else if (latest.status === 'rejected') {
      deletionStatus.textContent = window.I18n?.t('chat.deleteConversationRejected') || 'La suppression a été refusée. Aucun contenu n’a été supprimé.';
    } else if (latest.status === 'expired') {
      deletionStatus.textContent = window.I18n?.t('chat.deleteConversationExpired') || 'La demande a expiré. Aucun contenu n’a été supprimé.';
    } else {
      deletionStatus.textContent = '';
      deletionStatus.hidden = true;
    }
  };

  deletionRequestButton?.addEventListener('click', () => {
    if (!window.MessageModule?.getState?.()?.ready || window.MessageModule.getState().conversationPurging) {
      showToast(window.I18n?.t('chat.deleteConversationUnavailable') || 'La suppression complète est indisponible.');
      return;
    }
    if (!deletionConfirmDialog?.open) deletionConfirmDialog?.showModal();
  });
  document.getElementById('closeConversationDeletionConfirm')?.addEventListener('click', () => deletionConfirmDialog?.close());
  document.getElementById('cancelConversationDeletion')?.addEventListener('click', () => deletionConfirmDialog?.close());
  deletionConfirmDialog?.addEventListener('click', event => {
    if (event.target === deletionConfirmDialog) deletionConfirmDialog.close();
  });
  document.getElementById('confirmConversationDeletion')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await window.MessageModule?.requestConversationDeletion?.();
      deletionConfirmDialog?.close();
    } catch (error) {
      console.error('Conversation deletion request failed:', error);
      const detail = typeof error?.message === 'string' && error.message !== '[object Object]'
        ? ` ${error.message}`
        : '';
      showToast(`${window.I18n?.t('chat.deleteConversationFailed') || 'La demande n’a pas pu être enregistrée.'}${detail}`);
    } finally {
      button.disabled = false;
    }
  });
  window.MessageModule?.onConversationDeletionRequestsUpdated?.(updateConversationDeletionStatus);
  updateConversationDeletionStatus(window.MessageModule?.getState?.()?.deletionRequests || []);

  chatHeader?.addEventListener('click', event => {
    if (event.target.closest('.messages-chat-avatar, .messages-settings-menu, .messages-call-menu, button, a, input, select, textarea')) return;
    if (!details.open) openPanel();
  });
  chatIdentity?.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openPanel();
  });

  const activateTab = (tab, focus = false) => {
    const category = tab.dataset.settingsTab;
    tabs.forEach(item => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
    });
    panels.forEach(panel => {
      const active = panel.dataset.settingsPanel === category;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });
    if (focus) tab.focus();
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', event => {
      const directions = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
      if (!directions[event.key]) return;
      event.preventDefault();
      const nextIndex = (index + directions[event.key] + tabs.length) % tabs.length;
      activateTab(tabs[nextIndex], true);
    });
  });
  if (tabs[0]) activateTab(tabs[0]);

  summary?.addEventListener('click', event => {
    if (!details.open) return;
    event.preventDefault();
    closePanel();
  });
  closeButton?.addEventListener('click', () => closePanel(true));
  details.addEventListener('toggle', () => {
    if (details.open && !panel?.classList.contains('is-closing')) updateMessageSettingsSummary();
  });
  document.addEventListener('pointerdown', event => {
    if (details.open && !details.contains(event.target)) closePanel();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) {
      closePanel(true);
    }
  });

  const bindSelect = (id, setting) => {
    document.getElementById(id)?.addEventListener('change', event => {
      saveMessageSettings({ [setting]: event.target.value });
    });
  };
  details.querySelectorAll('[data-message-background]').forEach(button => {
    button.addEventListener('click', () => {
      messageBackgroundSelectionId += 1;
      messageBackgroundSaving = false;
      if (previewMessageBackgroundUrl) URL.revokeObjectURL(previewMessageBackgroundUrl);
      previewMessageBackgroundUrl = null;
      pendingMessageBackgroundFile = null;
      saveMessageSettings({ background: button.dataset.messageBackground, backgroundMode: 'preset' });
    });
  });

  const backgroundInput = document.getElementById('conversationBackgroundInput');
  const chooseBackgroundButton = document.getElementById('chooseConversationBackground');
  const removeBackgroundButton = document.getElementById('removeConversationBackground');
  chooseBackgroundButton?.addEventListener('click', () => backgroundInput?.click());
  backgroundInput?.addEventListener('change', async () => {
    const file = backgroundInput.files?.[0];
    backgroundInput.value = '';
    if (!file) return;
    const looksLikeImage = (file.type || '').startsWith('image/') || /\.(avif|gif|jpe?g|png|webp)$/i.test(file.name);
    if (!looksLikeImage) {
      showToast(window.I18n?.t('chat.backgroundInvalid') || 'Choisissez un fichier image valide.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showToast(window.I18n?.t('chat.backgroundTooLarge') || 'Cette image dépasse la limite de 20 Mo.');
      return;
    }
    const selectionId = ++messageBackgroundSelectionId;
    const recordId = getMessageBackgroundRecordId();
    if (previewMessageBackgroundUrl) URL.revokeObjectURL(previewMessageBackgroundUrl);
    pendingMessageBackgroundFile = null;
    previewMessageBackgroundUrl = URL.createObjectURL(file);
    messageBackgroundSaving = true;
    setMessageThreadBackgroundImage(previewMessageBackgroundUrl);
    updateMessageBackgroundControls();
    try {
      const saveResult = await saveMessageBackgroundImage(file, selectionId, recordId);
      if (selectionId !== messageBackgroundSelectionId || !saveResult.saved) return;
      if (recordId !== getMessageBackgroundRecordId()) {
        throw new Error('Le profil a changé pendant l’enregistrement de l’image.');
      }
      if (messageBackgroundObjectUrl && messageBackgroundObjectUrl !== previewMessageBackgroundUrl) {
        URL.revokeObjectURL(messageBackgroundObjectUrl);
      }
      messageBackgroundObjectUrl = previewMessageBackgroundUrl;
      previewMessageBackgroundUrl = null;
      hasStoredMessageBackground = true;
      messageBackgroundSaving = false;
      saveMessageSettings({ backgroundMode: 'image' });
      updateMessageBackgroundControls();
      showToast(saveResult.persistentStorageGranted
        ? window.I18n?.t('chat.backgroundSavedPersistent') || 'Votre fond personnel est enregistré durablement sur cet appareil.'
        : window.I18n?.t('chat.backgroundSavedLocal') || 'Votre fond est enregistré localement, mais le navigateur ne garantit pas sa conservation.');
    } catch (error) {
      if (selectionId !== messageBackgroundSelectionId) return;
      console.error('Échec de l’enregistrement du fond personnel.', error);
      if (previewMessageBackgroundUrl) URL.revokeObjectURL(previewMessageBackgroundUrl);
      previewMessageBackgroundUrl = null;
      pendingMessageBackgroundFile = null;
      messageBackgroundSaving = false;
      applyMessageSettings();
      updateMessageBackgroundControls();
      showToast(window.I18n?.t('chat.backgroundSaveFailed') || 'Impossible d’enregistrer cette image sur cet appareil.');
    }
  });
  removeBackgroundButton?.addEventListener('click', removeMessageBackgroundFromSettings);
  loadStoredMessageBackgroundState();

  renderMessageBubblePalettes();
  applyMessageBubbleColors();
  bindSelect('messageBubbleColorSelect', 'bubbleColor');
  bindSelect('messageBubbleStyleSelect', 'bubbleStyle');
  bindSelect('messageReactionSet', 'reactionSet');
  bindSelect('messageVoicePreload', 'voicePreload');
  document.getElementById('conversationThemeSelect')?.addEventListener('change', event => {
    saveSettings({ theme: event.target.value });
    saveMessageSettings({ theme: event.target.value });
  });
  document.getElementById('messageTextSize')?.addEventListener('input', event => {
    saveMessageSettings({ textSize: Number(event.target.value) });
  });
  document.getElementById('messageTimeToggle')?.addEventListener('change', event => {
    saveMessageSettings({ showTimes: event.target.checked });
  });
  document.getElementById('messageSpacingSelect')?.addEventListener('change', event => {
    saveMessageSettings({ messageSpacing: event.target.value === 'compact' ? 'compact' : 'comfortable' });
  });
  document.getElementById('messageAnimationsToggle')?.addEventListener('change', event => {
    saveMessageSettings({ animations: event.target.checked });
  });
  document.getElementById('restoreMessageAppearance')?.addEventListener('click', () => {
    saveSettings({ theme: DEFAULT_SETTINGS.theme });
    saveMessageSettings({ ...MESSAGE_SETTINGS_DEFAULTS, theme: DEFAULT_SETTINGS.theme });
    resetMessageBubbleColors();
    showToast(window.I18n?.t('chat.appearanceRestored') || 'Apparence de la conversation restaurée.');
  });
  document.getElementById('resetMessageBubbleColors')?.addEventListener('click', () => {
    resetMessageBubbleColors();
  });
  document.querySelectorAll('[data-message-bubble-color]').forEach(input => {
    input.addEventListener('input', event => {
      saveMessageBubbleColor(event.currentTarget.dataset.messageBubbleColor, event.currentTarget.value);
    });
  });
  document.getElementById('startMessageSelection')?.addEventListener('click', () => {
    setMessageSelectionMode(true);
    closePanel();
  });

  search?.addEventListener('input', () => {
    if (legacySearch) legacySearch.value = search.value;
    activeMessageView = 'all';
    activeMessageMediaType = null;
    renderMessages(search.value);
  });
  details.querySelectorAll('[data-message-filter]').forEach(button => {
    button.addEventListener('click', () => {
      activeMessageView = button.dataset.messageFilter;
      activeMessageMediaType = null;
      if (search) search.value = '';
      if (legacySearch) legacySearch.value = '';
      document.querySelectorAll('.message-filter-chip').forEach(item => {
        item.classList.toggle('active', item.dataset.view === activeMessageView);
      });
      renderMessages();
      closePanel();
    });
  });
  details.querySelectorAll('[data-media-filter]').forEach(button => {
    button.addEventListener('click', () => {
      if (button.disabled) return;
      activeMessageView = 'all';
      activeMessageMediaType = button.dataset.mediaFilter === 'document' ? 'file' : button.dataset.mediaFilter;
      if (search) search.value = '';
      if (legacySearch) legacySearch.value = '';
      renderMessages();
      closePanel();
    });
  });

  document.getElementById('exportConversationBtn')?.addEventListener('click', () => {
    const state = window.MessageModule?.getState?.();
    if (!state?.ready || !state.conversationId) {
      showToast(window.I18n?.t('chat.notLoaded') || 'La conversation n’est pas encore chargée.');
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      messages: getSettingsConversationMessages().filter(message => !message.deletedForEveryone && !message.deletedForMe)
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `notre-carnet-conversation-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  applyMessageSettings();
}

function normalizeMessage(message, index = 0) {
  if (!message || typeof message !== 'object') {
    return {
      id: generateId(),
      sender: 'me',
      text: '',
      type: 'text',
      createdAt: Date.now() + index,
      time: '',
      status: 'pending',
      reactions: {},
      pinned: false,
      favorite: false,
      edited: false,
      replyTo: null,
      deletedForMe: false,
      deletedForEveryone: false,
      metadata: null,
      author: 'Vous'
    };
  }

  const createdAt = message.createdAt || message.date || Date.now() + index;
  const sender = message.sender || (message.author === 'Vous' ? 'me' : 'partner');
  return {
    id: message.id || generateId(),
    sender,
    text: message.text || message.content || message.title || '',
    type: message.type || 'text',
    createdAt,
    time: message.time || new Date(createdAt).toLocaleTimeString(window.I18n?.getLocale() || 'fr-FR', { hour: '2-digit', minute: '2-digit' }),
    status: message.status || (sender === 'me' ? 'pending' : 'delivered'),
    deliveryState: message.deliveryState || null,
    openedAt: message.openedAt || message.opened_at || null,
    seenAt: message.seenAt || message.seen_at || message.readAt || null,
    deliveryProgress: Number.isFinite(Number(message.deliveryProgress)) ? Number(message.deliveryProgress) : 0,
    reactions: message.reactions || {},
    pinned: !!message.pinned,
    favorite: !!message.favorite,
    edited: !!message.edited,
    replyTo: message.replyTo || null,
    deletedForMe: !!message.deletedForMe,
    deletedForEveryone: !!message.deletedForEveryone,
    metadata: message.metadata || null,
    author: message.author || (sender === 'me' ? 'Vous' : 'Votre moitié')
  };
}

function getMessageReceiptStatusMarkup(message) {
  if (message.sender !== 'me' || message.deliveryState !== 'sent') return '';
  if (message.status === 'read') return '<span class="message-delivery-status message-delivery-status--receipt" aria-label="Vu">👀 Vu</span>';
  if (message.status === 'opened') return '<span class="message-delivery-status message-delivery-status--receipt" aria-label="Ouvert">💗 Ouvert</span>';
  return '<span class="message-delivery-status message-delivery-status--receipt" aria-label="Envoyé">📤 Envoyé</span>';
}

function getMessages() {
  if (window.MessageModule && typeof window.MessageModule.getMessages === 'function') {
    return window.MessageModule.getMessages();
  }
  return [];
}

function saveMessages(messages) {
  const normalized = messages.map((message, index) => normalizeMessage(message, index));
  renderMessages();
  renderTimeline();
  updateStats();
}

function getMessageDisplayName(sender) {
  const settings = getSettings();
  return sender === 'me' ? (settings.firstName1 || 'Vous') : (settings.firstName2 || 'Votre moitié');
}

function getMessageContentMarkup(message, allMessages) {
  if (message.type === 'sticker' && (message.metadata?.src || message.metadata?.localBlob || message.metadata?.path)) {
    let src = message.metadata?.src || '';
    if (!src && message.metadata?.localBlob && typeof URL?.createObjectURL === 'function') {
      let cached = messageAttachmentObjectUrls.get(String(message.id));
      if (!cached || cached.blob !== message.metadata.localBlob) {
        if (cached) URL.revokeObjectURL(cached.url);
        cached = { blob: message.metadata.localBlob, url: URL.createObjectURL(message.metadata.localBlob) };
        messageAttachmentObjectUrls.set(String(message.id), cached);
      }
      activeMessageAttachmentUrls?.add(String(message.id));
      src = cached.url;
    }
    const remote = !src && message.metadata?.bucket && message.metadata?.path;
    return `<div class="message-attachment message-sticker-attachment"><img${src ? ` src="${escapeHtml(src)}"` : ''}${remote ? ` data-message-media="sticker" data-message-id="${escapeHtml(message.id)}" data-media-bucket="${escapeHtml(message.metadata.bucket)}" data-media-path="${escapeHtml(message.metadata.path)}"` : ''} alt="${escapeHtml(message.metadata?.title || message.metadata?.name || 'Sticker')}" loading="lazy"><button type="button" data-save-sticker-id="${escapeHtml(message.id)}">Enregistrer</button></div>`;
  }

  if (message.type === 'image' && (message.metadata?.src || message.metadata?.localBlob || message.metadata?.path)) {
    let src = message.metadata?.src || '';
    if (!src && message.metadata?.localBlob && typeof URL?.createObjectURL === 'function') {
      let cached = messageAttachmentObjectUrls.get(String(message.id));
      if (!cached || cached.blob !== message.metadata.localBlob) {
        if (cached) URL.revokeObjectURL(cached.url);
        cached = { blob: message.metadata.localBlob, url: URL.createObjectURL(message.metadata.localBlob) };
        messageAttachmentObjectUrls.set(String(message.id), cached);
      }
      activeMessageAttachmentUrls?.add(String(message.id));
      src = cached.url;
    }
    const remote = !src && message.metadata?.bucket && message.metadata?.path;
    return `<div class="message-attachment message-image-attachment"><img class="message-image-preview-trigger" data-preview-message-image="${escapeHtml(message.id)}"${src ? ` src="${escapeHtml(src)}"` : ''}${remote ? ` data-message-media="image" data-message-id="${escapeHtml(message.id)}" data-media-bucket="${escapeHtml(message.metadata.bucket)}" data-media-path="${escapeHtml(message.metadata.path)}"` : ''} alt="${escapeHtml(message.metadata?.name || 'Photo envoyée')}" role="button" tabindex="0" aria-label="Agrandir l’image du message"></div>`;
  }

  if (message.type === 'music' && message.metadata?.name) {
    let src = '';
    if (message.metadata?.localBlob && typeof URL?.createObjectURL === 'function') {
      let cached = messageAttachmentObjectUrls.get(String(message.id));
      if (!cached || cached.blob !== message.metadata.localBlob) {
        if (cached) URL.revokeObjectURL(cached.url);
        cached = { blob: message.metadata.localBlob, url: URL.createObjectURL(message.metadata.localBlob) };
        messageAttachmentObjectUrls.set(String(message.id), cached);
      }
      activeMessageAttachmentUrls?.add(String(message.id));
      src = cached.url;
    }
    const remote = !src && message.metadata?.bucket && message.metadata?.path;
    const metadata = message.metadata;
    const title = metadata.title || String(metadata.name).replace(/\.[^.]+$/, '');
    const artwork = [metadata.artworkUrl, metadata.artwork, metadata.cover]
      .find(value => typeof value === 'string' && /^(https?:\/\/|data:image\/)/i.test(value));
    const details = [metadata.artist, metadata.album]
      .filter(value => typeof value === 'string' && value.trim())
      .join(' · ');
    const size = Number(metadata.size);
    const sizeLabel = Number.isFinite(size) && size > 0 ? `${(size / (1024 * 1024)).toFixed(1)} Mio` : '';
    const duration = Number(metadata.duration);
    const durationLabel = Number.isFinite(duration) && duration > 0 ? formatMediaTime(duration) : 'Durée en chargement';
    const fileDetails = [details, sizeLabel].filter(Boolean).join(' · ');
    return `<div class="message-attachment message-music-attachment"><div class="message-music-card"><div class="message-music-cover">${artwork ? `<img src="${escapeHtml(artwork)}" alt="" loading="lazy">` : '<span aria-hidden="true">♫</span>'}</div><div class="message-music-info"><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong><span>${escapeHtml(fileDetails || metadata.mimeType || 'Fichier audio')}</span><span class="message-music-duration" data-music-duration>${escapeHtml(durationLabel)}</span></div></div><audio class="message-music-player" controls preload="none" aria-label="Écouter ${escapeHtml(title)}"${src ? ` src="${escapeHtml(src)}"` : ''}${remote ? ` data-message-media="music" data-message-id="${escapeHtml(message.id)}" data-media-bucket="${escapeHtml(metadata.bucket)}" data-media-path="${escapeHtml(metadata.path)}"` : ''}></audio></div>`;
  }

  if (message.type === 'video' && (message.metadata?.src || message.metadata?.localBlob || message.metadata?.path)) {
    let src = message.metadata?.src || '';
    if (message.metadata?.localBlob && typeof URL?.createObjectURL === 'function') {
      let cached = messageAttachmentObjectUrls.get(String(message.id));
      if (!cached || cached.blob !== message.metadata.localBlob) {
        if (cached) URL.revokeObjectURL(cached.url);
        cached = { blob: message.metadata.localBlob, url: URL.createObjectURL(message.metadata.localBlob) };
        messageAttachmentObjectUrls.set(String(message.id), cached);
      }
      activeMessageAttachmentUrls?.add(String(message.id));
      src = cached.url;
    }
    const remote = !src && message.metadata?.bucket && message.metadata?.path;
    const duration = Number(message.metadata?.duration);
    const durationLabel = Number.isFinite(duration) && duration > 0
      ? `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}`
      : '';
    const sizeLabel = Number.isFinite(Number(message.metadata?.size))
      ? `${(Number(message.metadata.size) / (1024 * 1024)).toFixed(1)} Mio`
      : '';
    const pending = ['queued', 'preparing', 'sending'].includes(message.deliveryState);
    return `<div class="message-attachment message-video-attachment"><div class="message-video-stage"><video class="message-video-player" controls playsinline preload="metadata" aria-label="${escapeHtml(message.metadata?.name || window.I18n?.t('chat.video') || 'Vidéo du message')}"${src ? ` src="${escapeHtml(src)}"` : ''}${remote ? ` data-message-media="video" data-message-id="${escapeHtml(message.id)}" data-media-bucket="${escapeHtml(message.metadata.bucket)}" data-media-path="${escapeHtml(message.metadata.path)}"` : ''}></video><span class="message-video-duration" data-video-duration>${escapeHtml(durationLabel || 'Durée en chargement')}</span></div><span class="message-video-error" role="status" hidden></span><div class="message-video-details"><span>${escapeHtml(message.metadata?.name || window.I18n?.t('chat.video') || 'Vidéo')}</span><span>${escapeHtml([durationLabel, sizeLabel].filter(Boolean).join(' · '))}</span><button class="message-video-preview-trigger" type="button" data-preview-message-video="${escapeHtml(message.id)}">⛶ Aperçu agrandi</button><button type="button" data-video-download data-message-id="${escapeHtml(message.id)}" data-file-name="${escapeHtml(message.metadata?.name || 'video.mp4')}" data-media-bucket="${escapeHtml(message.metadata?.bucket || '')}" data-media-path="${escapeHtml(message.metadata?.path || '')}"${pending ? ' disabled' : ''}>${escapeHtml(window.I18n?.t('chat.downloadVideo') || 'Télécharger')}</button></div></div>`;
  }

  if (message.type === 'document' && message.metadata?.name) {
    return `<div class="message-attachment">📄 <strong>${escapeHtml(message.metadata.name)}</strong></div>`;
  }

  if (message.type === 'voice') {
    const src = message.metadata?.src;
    const remote = !src && message.metadata?.bucket && message.metadata?.path;
    if ((src && /^data:audio\//i.test(src)) || remote) {
      const duration = Number(message.metadata?.duration);
      const preload = getMessageSettings().voicePreload === 'metadata' ? 'metadata' : 'none';
      const waveform = createMessageVoiceWaveform();
      const voiceName = message.metadata?.name || 'Note vocale';
      return `<div class="message-attachment message-voice-attachment" title="${escapeHtml(voiceName)}"><div class="message-voice-player"><button class="message-voice-play" type="button" aria-label="Lire la note vocale" title="Lire"><svg class="message-voice-play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg><svg class="message-voice-pause-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"></path></svg></button><span class="message-voice-divider" aria-hidden="true"></span><div class="message-voice-track"><div class="message-voice-waveform" aria-hidden="true">${waveform}</div><input class="message-voice-seek" type="range" min="0" max="100" value="0" step="0.1" aria-label="Position de lecture du vocal"><div class="message-voice-times"><span class="message-voice-current">0:00</span></div></div><span class="message-voice-duration">${Number.isFinite(duration) && duration > 0 ? formatMessageVoiceTime(duration) : '0:00'}</span></div><audio class="message-voice-audio" preload="${preload}"${src ? ` src="${escapeHtml(src)}"` : ''}${remote ? ` data-message-media="voice" data-message-id="${escapeHtml(message.id)}" data-media-bucket="${escapeHtml(message.metadata.bucket)}" data-media-path="${escapeHtml(message.metadata.path)}"` : ''} aria-label="${escapeHtml(voiceName)}"${Number.isFinite(duration) && duration > 0 ? ` data-duration="${duration}"` : ''}></audio></div>`;
    }
    return `<div class="message-attachment">🎤 <strong>${escapeHtml(message.metadata?.name || 'Note vocale')}</strong></div>`;
  }

  const replyMarkup = message.replyTo ? (() => {
    const replied = allMessages.find(item => item.id === message.replyTo);
    return replied ? `<button class="reply-preview" type="button" data-reply-target="${escapeHtml(replied.id)}">↩ ${escapeHtml(replied.text || 'Pièce jointe')}</button>` : '';
  })() : '';

  return `${replyMarkup}<div>${escapeHtml(message.text || 'Message')}</div>`;
}

function createMessageVoiceWaveform() {
  return Array.from({ length: fortyMessageVoiceWaveBars() }, (_, index) => {
    const envelope = Math.abs(Math.sin((index + 1) * 1.17) * 0.58 + Math.sin((index + 1) * 0.43) * 0.34);
    const height = Math.round(22 + envelope * 72);
    return `<span style="--wave-height:${height}%;--wave-index:${index}"></span>`;
  }).join('');
}

function fortyMessageVoiceWaveBars() { return 40; }

async function updateMessageVoiceWaveform(audio) {
  const source = audio.currentSrc || audio.src;
  if (!/^(data:audio\/|blob:|https?:\/\/)/i.test(source)) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass || typeof fetch !== 'function') return;
  const attachment = audio.closest('.message-voice-attachment');
  if (!attachment) return;
  let context;
  try {
    context = new AudioContextClass();
    const response = await fetch(source, { credentials: 'omit' });
    if (!response.ok) throw new Error(`Voice waveform request failed with HTTP ${response.status}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (!attachment.isConnected || (audio.currentSrc || audio.src) !== source) return;
    const samples = Array.from({ length: fortyMessageVoiceWaveBars() }, (_, index) => {
      const start = Math.floor(index * buffer.length / fortyMessageVoiceWaveBars());
      const end = Math.max(start + 1, Math.floor((index + 1) * buffer.length / fortyMessageVoiceWaveBars()));
      let peak = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        const data = buffer.getChannelData(channel);
        for (let sample = start; sample < Math.min(end, buffer.length); sample += 1) peak = Math.max(peak, Math.abs(data[sample]));
      }
      return peak;
    });
    const maxPeak = Math.max(...samples, 0.001);
    attachment.querySelectorAll('.message-voice-waveform span').forEach((bar, index) => {
      const normalizedPeak = Math.sqrt(samples[index] / maxPeak);
      bar.style.setProperty('--wave-height', `${Math.round(15 + normalizedPeak * 78)}%`);
    });
  } catch (error) {
    console.warn('Could not analyze the voice note waveform; playback remains available.', error);
  } finally {
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }
}
function formatMessageVoiceTime(seconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
}

function updateMessagesJumpButton() {
  const list = document.getElementById('modernMessagesList');
  const button = document.getElementById('messagesJumpToLatest');
  if (!list || !button) return;
  button.hidden = list.scrollHeight - list.scrollTop - list.clientHeight <= 160;
}

function renderMessages(filter = '', sortValue = 'date_desc', preserveScroll = false) {
  const messages = getMessages();
  const list = document.getElementById('modernMessagesList');
  const empty = document.getElementById('modernMessagesEmpty');
  const previousScrollTop = list?.scrollTop ?? 0;
  const wasAtLatest = !list || list.scrollHeight - list.scrollTop - list.clientHeight <= 160;
  const search = document.getElementById('messageSearch');
  const searchValue = (filter || search?.value || '').toLowerCase();
  const typing = document.getElementById('typingIndicator');
  const thread = document.getElementById('modernMessagesList');
  const settings = getMessageSettings();

  if (thread) {
    thread.setAttribute('data-background', settings.background || 'sunset');
    const shell = thread.closest('.messages-v2-shell');
    if (shell) shell.dataset.background = settings.background || 'sunset';
  }

  const visible = messages
    .filter(message => {
      if (message.deletedForEveryone) return false;
      if (message.deletedForMe) return false;
      if (activeMessageView === 'favorites' && !message.favorite) return false;
      if (activeMessageView === 'pinned' && !message.pinned) return false;
      if (activeMessageMediaType === 'file' && !['document', 'music', 'voice'].includes(message.type)) return false;
      if (activeMessageMediaType === 'link' && !/https?:\/\//i.test(message.text || '')) return false;
      if (activeMessageMediaType && activeMessageMediaType !== 'file' && activeMessageMediaType !== 'link' && message.type !== activeMessageMediaType) return false;
      if (!searchValue) return true;
      const haystack = `${message.text || ''} ${message.metadata?.name || ''} ${message.author || ''}`.toLowerCase();
      return haystack.includes(searchValue);
    })
    .sort((a, b) => {
      return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
    });

  if (!list) return;
  activeMessageAttachmentUrls = new Set();
  list.innerHTML = '';
  updateMessageSelectionControls();

  if (visible.length === 0) {
    messageAttachmentObjectUrls.forEach((cached, id) => {
      if (!activeMessageAttachmentUrls.has(id)) { URL.revokeObjectURL(cached.url); messageAttachmentObjectUrls.delete(id); }
    });
    empty.hidden = false;
    if (typing) typing.hidden = true;
    updateMessagesJumpButton();
    observeVisiblePartnerMessages();
    activeMessageAttachmentUrls = null;
    return;
  }

  empty.hidden = true;

  let previousDate = '';
  visible.forEach(message => {
    const messageDate = new Date(message.createdAt || Date.now());
    const dateKey = `${messageDate.getFullYear()}-${messageDate.getMonth()}-${messageDate.getDate()}`;
    if (dateKey !== previousDate) {
      const separator = document.createElement('div');
      separator.className = 'message-date-separator';
      separator.textContent = messageDate.toLocaleDateString(window.I18n?.getLocale() || 'fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      list.appendChild(separator);
      previousDate = dateKey;
    }

    const bubble = document.createElement('article');
    const text = String(message.text || '');
    const longTextClass = message.type === 'text' && text.length > 32
      ? ' message-bubble--long-text'
      : '';
    const multilineTextClass = message.type === 'text' && /[\r\n]/.test(text)
      ? ' message-bubble--multiline-text'
      : '';
    const mediaBubbleClass = ['image', 'video', 'music', 'sticker'].includes(message.type) ? ' message-bubble--media' : '';
    const isSelected = selectedMessageIds.has(String(message.id));
    bubble.className = `message-bubble ${message.sender === 'me' ? 'message-bubble--mine' : 'message-bubble--their'} message-bubble--${message.type === 'voice' ? 'voice' : 'text'}${mediaBubbleClass}${longTextClass}${multilineTextClass}${isSelected ? ' is-selected-for-actions' : ''}${message.pinned ? ' is-pinned' : ''}${message.favorite ? ' is-favorite' : ''}`;
    bubble.dataset.messageId = message.id;
    const selectionMarkup = messageSelectionMode
      ? `<label class="message-select-control"><input type="checkbox" data-select-message="${escapeHtml(message.id)}" aria-label="Sélectionner ce message"${selectedMessageIds.has(String(message.id)) ? ' checked' : ''}></label>`
      : '';
    const reactions = Object.entries(message.reactions || {})
      .map(([emoji, count]) => `<button class="message-reaction-chip" type="button" data-action="react" data-reaction="${emoji}" data-message-id="${message.id}">${emoji} ${count}</button>`)
      .join('');
    const attachmentMarkup = getMessageContentMarkup(message, messages);
    const videoFailureText = message.deliveryErrorCategory === 'auth_required'
      ? window.I18n?.t('chat.videoSessionExpired') || 'La session a expiré. Reconnectez-vous.'
      : message.deliveryErrorCategory === 'file_too_large'
        ? window.I18n?.t('chat.videoTooLarge') || 'La vidéo dépasse la taille autorisée.'
        : message.deliveryErrorCategory === 'unsupported_media'
          ? window.I18n?.t('chat.videoUnsupported') || 'Le format vidéo n’est pas accepté.'
          : ['network_temporary', 'request_timeout', 'rate_limited', 'server_temporary', 'resume_resource_expired'].includes(message.deliveryErrorCategory)
            ? window.I18n?.t(message.deliveryErrorCategory === 'resume_resource_expired' ? 'chat.videoResumeFailed' : 'chat.videoTransferInterrupted') || 'Le transfert vidéo a été interrompu.'
            : window.I18n?.t('chat.videoFailed') || 'Échec de l’envoi';
    const readStatus = message.sender !== 'me'
      ? ''
      : ['queued', 'preparing', 'sending'].includes(message.deliveryState)
        ? `<span class="message-delivery-status" aria-label="${message.deliveryState === 'sending' ? window.I18n?.t('chat.videoSending', { percent: Number(message.deliveryProgress) || 0 }) || 'Envoi en cours' : message.deliveryState === 'preparing' ? window.I18n?.t('chat.videoPreparing') || 'Préparation' : window.I18n?.t('chat.videoPending') || 'En attente'}">${message.deliveryState === 'preparing' ? window.I18n?.t('chat.videoPreparing') || 'Préparation' : message.deliveryState === 'sending' ? window.I18n?.t('chat.videoSending', { percent: Math.max(0, Math.min(99, Number(message.deliveryProgress) || 0)) }) || `Envoi ${Math.max(0, Math.min(99, Number(message.deliveryProgress) || 0))}%` : window.I18n?.t('chat.videoPending') || 'En attente'}</span>`
        : message.deliveryState === 'failed'
          ? `<span title="${escapeHtml(videoFailureText)}" aria-label="${escapeHtml(videoFailureText)}">⚠ ${escapeHtml(videoFailureText)}</span>`
          : getMessageReceiptStatusMarkup(message);
    bubble.innerHTML = `
      ${selectionMarkup}
      ${message.edited ? '<div class="message-bubble-header"><span>Modifié</span></div>' : ''}
      <div class="message-bubble-content">${attachmentMarkup}</div>
      <div class="message-reactions">${reactions}</div>
      <div class="message-bubble-footer">
        <span>${readStatus}</span>
        <span>${escapeHtml(message.time || '')}</span>
      </div>
    `;
    const voiceContent = bubble.querySelector('.message-bubble-content');
    const voicePlayer = voiceContent?.querySelector('.message-voice-attachment');
    if (voiceContent && voicePlayer) {
      const profile = getMessageHeaderState();
      const senderIsMine = message.sender === 'me';
      const senderName = getMessageDisplayName(message.sender);
      const senderPhoto = senderIsMine ? profile.photo1 : profile.photo2;
      const fallbackPhotos = [DEFAULT_SETTINGS.photo1, DEFAULT_SETTINGS.photo2, DEFAULT_SETTINGS.couplePhoto];
      const initial = Array.from(senderName.trim())[0] || '♥';
      const avatar = document.createElement('span');
      avatar.className = 'message-voice-avatar';
      avatar.setAttribute('role', 'img');
      avatar.setAttribute('aria-label', senderName);

      if (senderPhoto && !fallbackPhotos.includes(senderPhoto)) {
        const image = document.createElement('img');
        image.className = 'message-voice-avatar-photo';
        image.src = senderPhoto;
        image.alt = '';
        image.loading = 'lazy';
        const fallback = document.createElement('span');
        fallback.className = 'message-voice-avatar-fallback';
        fallback.hidden = true;
        fallback.textContent = initial;
        image.addEventListener('error', () => {
          image.hidden = true;
          fallback.hidden = false;
        }, { once: true });
        avatar.append(image, fallback);
      } else {
        avatar.classList.add('message-voice-avatar--fallback');
        avatar.textContent = initial;
      }

      const voiceRow = document.createElement('div');
      voiceRow.className = `message-voice-row${senderIsMine ? ' message-voice-row--mine' : ''}`;
      voiceContent.replaceChildren();
      if (senderIsMine) voiceRow.append(voicePlayer, avatar);
      else voiceRow.append(avatar, voicePlayer);
      voiceContent.appendChild(voiceRow);
    }
    list.appendChild(bubble);
    const voiceAudio = bubble.querySelector('.message-voice-audio');
    if (voiceAudio) {
      voiceAudio.addEventListener('play', () => beginMessageVoicePlayback(voiceAudio));
      ['pause', 'ended', 'error'].forEach(type => voiceAudio.addEventListener(type, () => {
        updateMessageVoiceProgress(voiceAudio);
        endMessageVoicePlayback(voiceAudio);
      }));
      const playButton = voiceAudio.closest('.message-voice-attachment')?.querySelector('.message-voice-play');
      const seek = voiceAudio.closest('.message-voice-attachment')?.querySelector('.message-voice-seek');
      playButton?.addEventListener('click', () => {
        if (voiceAudio.paused) {
          if (voiceAudio.ended) voiceAudio.currentTime = 0;
          void voiceAudio.play().catch(() => {
          setMessageVoiceVisualState(voiceAudio, false);
          showToast('Impossible de lire cette note vocale.');
          });
        }
        else voiceAudio.pause();
      });
      seek?.addEventListener('input', () => {
        if (!Number.isFinite(voiceAudio.duration) || voiceAudio.duration <= 0) return;
        voiceAudio.currentTime = Math.max(0, Math.min(100, Number(seek.value))) / 100 * voiceAudio.duration;
        updateMessageVoiceProgress(voiceAudio);
      });
      ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking', 'seeked', 'ended'].forEach(type => {
        voiceAudio.addEventListener(type, () => updateMessageVoiceProgress(voiceAudio));
      });
      let waveformRequested = false;
      const analyzeWaveform = () => {
        if (waveformRequested) return;
        waveformRequested = true;
        void updateMessageVoiceWaveform(voiceAudio);
      };
      voiceAudio.addEventListener('loadedmetadata', analyzeWaveform, { once: true });
      if (voiceAudio.readyState >= 1) analyzeWaveform();
      voiceAudio.addEventListener('play', () => {
        playButton?.setAttribute('aria-label', 'Mettre en pause la note vocale');
        playButton?.setAttribute('title', 'Pause');
      });
      ['pause', 'ended', 'error'].forEach(type => voiceAudio.addEventListener(type, () => {
        playButton?.setAttribute('aria-label', 'Lire la note vocale');
        playButton?.setAttribute('title', 'Lire');
      }));
    }
    bindMessageMediaElements(bubble);
  });

  messageAttachmentObjectUrls.forEach((cached, id) => {
    if (!activeMessageAttachmentUrls.has(id)) { URL.revokeObjectURL(cached.url); messageAttachmentObjectUrls.delete(id); }
  });
  activeMessageAttachmentUrls = null;

  list.scrollTop = preserveScroll || !wasAtLatest ? previousScrollTop : list.scrollHeight;
  updateMessagesJumpButton();
  updateMessageSelectionControls();
  observeVisiblePartnerMessages();
}

function observeVisiblePartnerMessages() {
  messageVisibilityObserver?.disconnect();
  messageVisibilityObserver = null;
  const list = document.getElementById('modernMessagesList');
  if (!list || typeof window.IntersectionObserver !== 'function') return;

  const observer = new window.IntersectionObserver(entries => {
    const messagesSection = document.getElementById('messages');
    if (!messagesSection?.classList.contains('active') || document.visibilityState !== 'visible') return;
    const visibleIds = [];
    const visibleBubbles = [];
    entries.forEach(entry => {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.5
        || entry.isVisible === false || !entry.target.isConnected) return;
      const messageId = entry.target.dataset.messageId;
      const message = window.MessageModule?.getMessage?.(messageId);
      if (!message || message.sender !== 'partner') return;
      visibleIds.push(messageId);
      visibleBubbles.push(entry.target);
    });
    if (visibleIds.length) {
      Promise.resolve(window.MessageModule?.markMessagesSeen?.(visibleIds))
        .then(persisted => {
          visibleBubbles.forEach(bubble => {
            if (persisted) observer.unobserve(bubble);
            else if (bubble.isConnected) observer.observe(bubble);
          });
        })
        .catch(error => {
          console.error('Could not record visible message receipts:', error);
          visibleBubbles.forEach(bubble => {
            if (bubble.isConnected) observer.observe(bubble);
          });
        });
    }
  }, { root: list, threshold: 0.5 });

  messageVisibilityObserver = observer;
  list.querySelectorAll('.message-bubble[data-message-id]').forEach(bubble => {
    const message = window.MessageModule?.getMessage?.(bubble.dataset.messageId);
    if (message?.sender === 'partner' && !message.deletedForMe && !message.deletedForEveryone) {
      observer.observe(bubble);
    }
  });
}

function syncMessageReceiptConversationVisibility() {
  const messagesActive = document.getElementById('messages')?.classList.contains('active');
  const visible = messagesActive && document.visibilityState === 'visible';
  Promise.resolve(window.MessageModule?.setConversationActive?.(visible))
    .catch(error => console.error('Could not update message conversation visibility:', error));
  if (visible) observeVisiblePartnerMessages();
}

function bindMessageMediaElements(bubble) {
  bubble.querySelectorAll('.message-video-player').forEach(video => {
    const duration = video.closest('.message-video-stage')?.querySelector('[data-video-duration]');
    const updateDuration = () => {
      if (duration && Number.isFinite(video.duration) && video.duration > 0) duration.textContent = formatMediaTime(video.duration);
    };
    video.addEventListener('loadedmetadata', updateDuration);
    video.addEventListener('durationchange', updateDuration);
    updateDuration();
  });
  bubble.querySelectorAll('.message-music-player').forEach(audio => {
    const duration = audio.closest('.message-music-attachment')?.querySelector('[data-music-duration]');
    const updateDuration = () => {
      if (duration && Number.isFinite(audio.duration) && audio.duration > 0) duration.textContent = formatMediaTime(audio.duration);
    };
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('durationchange', updateDuration);
    updateDuration();
  });
  bubble.querySelectorAll('.message-music-cover img').forEach(image => {
    image.addEventListener('error', () => image.remove(), { once: true });
  });
  bubble.querySelectorAll('[data-message-media]').forEach(async element => {
    const messageId = element.dataset.messageId;
    const message = window.MessageModule?.getMessage?.(messageId);
    if (message?.metadata?.localBlob || !element.isConnected) return;
    const url = await window.MessageModule?.createSignedMediaUrl?.(element.dataset.mediaBucket, element.dataset.mediaPath);
    if (!url || !element.isConnected) return;
    element.src = url;
    if (element.tagName === 'VIDEO') {
      const errorLabel = element.closest('.message-video-attachment')?.querySelector('.message-video-error');
      const showPlaybackError = () => {
        if (errorLabel) {
          errorLabel.hidden = false;
          errorLabel.textContent = window.I18n?.t('chat.videoPlaybackFailed') || 'Cette vidéo ne peut pas être lue par ce navigateur.';
        }
      };
      const retrySignedUrl = async () => {
        if (element.dataset.signedUrlRetried === 'true') { showPlaybackError(); return; }
        element.dataset.signedUrlRetried = 'true';
        const time = Number(element.currentTime) || 0;
        const refreshed = await window.MessageModule?.createSignedMediaUrl?.(element.dataset.mediaBucket, element.dataset.mediaPath);
        if (!refreshed || !element.isConnected) {
          if (errorLabel && element.isConnected) {
            errorLabel.hidden = false;
            errorLabel.textContent = window.I18n?.t('chat.videoUrlExpired') || window.I18n?.t('chat.videoPlaybackFailed') || 'Le lien vidéo a expiré.';
          }
          return;
        }
        element.src = refreshed;
        element.addEventListener('error', showPlaybackError, { once: true });
        element.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(time) && time > 0 && time < element.duration) element.currentTime = time;
        }, { once: true });
      };
      element.addEventListener('error', retrySignedUrl, { once: true });
      element.addEventListener('play', () => { element.dataset.signedUrlRetried = 'false'; }, { once: true });
    } else if (element.tagName === 'IMG') {
      element.addEventListener('load', () => { void window.MessageModule?.cacheRemoteMedia?.(messageId); }, { once: true });
    } else {
      element.addEventListener('play', () => { void window.MessageModule?.cacheRemoteMedia?.(messageId); }, { once: true });
    }
  });
  bubble.querySelectorAll('[data-video-download]').forEach(button => button.addEventListener('click', async () => {
    const signedUrl = await window.MessageModule?.createSignedMediaUrl?.(
      button.dataset.mediaBucket,
      button.dataset.mediaPath,
      { download: button.dataset.fileName }
    );
    if (!signedUrl) {
      showToast(window.I18n?.t('chat.videoDownloadFailed') || 'Le lien de téléchargement a expiré ou la vidéo n’est pas accessible.');
      return;
    }
    const link = document.createElement('a');
    link.href = signedUrl;
    link.download = button.dataset.fileName || 'video.mp4';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }));
}

let messageMediaPreviewRequestId = 0;

function getPreviewableConversationMedia() {
  return getMessages().filter(message => !message.deletedForMe && !message.deletedForEveryone
    && ['image', 'video'].includes(message.type)
    && (message.metadata?.localBlob || message.metadata?.src || message.metadata?.path));
}

async function openMessageMediaPreview(messageId) {
  const dialog = document.getElementById('messageImagePreview');
  const image = document.getElementById('messageImagePreviewContent');
  const video = document.getElementById('messageVideoPreviewContent');
  const status = document.getElementById('messageMediaPreviewStatus');
  const counter = document.getElementById('messageMediaPreviewCounter');
  if (!dialog || !image || !video) return;
  const id = String(messageId || '');
  const media = getPreviewableConversationMedia();
  const index = media.findIndex(item => String(item.id) === id);
  if (index < 0) { showToast('Ce média n’est plus disponible dans la conversation.'); return; }

  const requestId = ++messageMediaPreviewRequestId;
  const message = media[index];
  const metadata = message.metadata || {};
  const name = String(metadata.name || `${message.type}-${message.id}`).split(/[\\/]/).pop();
  dialog.dataset.messageId = String(message.id);
  dialog.setAttribute('aria-label', message.type === 'video' ? 'Aperçu de la vidéo' : 'Aperçu de l’image');
  status.hidden = true;
  image.hidden = message.type !== 'image';
  video.hidden = message.type !== 'video';
  video.pause();
  video.removeAttribute('src');
  video.load();
  const source = message.type === 'image' ? image : video;
  source.removeAttribute('src');
  document.querySelectorAll('[data-message-preview-nav]').forEach(button => {
    button.hidden = media.length < 2;
  });
  if (counter) counter.textContent = `${index + 1} / ${media.length}`;

  if (!dialog.open) dialog.showModal();
  let url = '';
  try {
    if (metadata.bucket && metadata.path) {
      url = await window.MessageModule?.createSignedMediaUrl?.(metadata.bucket, metadata.path) || '';
    } else if (metadata.src) {
      url = metadata.src;
    } else if (metadata.localBlob instanceof Blob) {
      let cached = messageAttachmentObjectUrls.get(String(message.id));
      if (!cached || cached.blob !== metadata.localBlob) {
        if (cached) URL.revokeObjectURL(cached.url);
        cached = { blob: metadata.localBlob, url: URL.createObjectURL(metadata.localBlob) };
        messageAttachmentObjectUrls.set(String(message.id), cached);
      }
      url = cached.url;
    }
  } catch (error) {
    console.warn('Could not prepare the conversation media preview.', error);
  }
  if (requestId !== messageMediaPreviewRequestId || !dialog.open || String(dialog.dataset.messageId) !== String(message.id)) return;
  if (!url) {
    status.textContent = 'Ce média ne peut pas être chargé actuellement.';
    status.hidden = false;
    return;
  }
  if (message.type === 'image') {
    image.alt = name;
    image.src = url;
  } else {
    video.setAttribute('aria-label', `Lire ${name}`);
    video.src = url;
    video.load();
  }
}

function navigateMessageMediaPreview(direction) {
  const dialog = document.getElementById('messageImagePreview');
  if (!dialog?.open) return;
  const media = getPreviewableConversationMedia();
  const index = media.findIndex(item => String(item.id) === String(dialog.dataset.messageId));
  if (index < 0 || media.length < 2) return;
  const next = media[(index + direction + media.length) % media.length];
  void openMessageMediaPreview(next.id);
}

async function handleMessageImagePreviewAction(action) {
  const dialog = document.getElementById('messageImagePreview');
  const message = window.MessageModule?.getMessage?.(dialog?.dataset.messageId);
  if (!message || !['image', 'video'].includes(message.type)) {
    showToast('Ce média n’est plus disponible.');
    return;
  }

  const metadata = message.metadata || {};
  const fileName = String(metadata.name || `${message.type}-${message.id}.${message.type === 'video' ? 'mp4' : 'jpg'}`).split(/[\\/]/).pop();
  const localBlob = metadata.localBlob;
  const cachedUrl = messageAttachmentObjectUrls.get(String(message.id))?.url;
  let url = '';
  let temporaryObjectUrl = false;

  try {
    if (metadata.bucket && metadata.path) {
      url = await window.MessageModule?.createSignedMediaUrl?.(
        metadata.bucket,
        metadata.path,
        action === 'download' ? { download: fileName } : undefined
      ) || '';
    } else {
      url = metadata.src || cachedUrl || '';
      if (!url && localBlob) {
        url = URL.createObjectURL(localBlob);
        temporaryObjectUrl = true;
      }
    }
  } catch (error) {
    console.warn('Impossible de préparer l’action sur le média du message.', error);
    showToast(action === 'download' ? 'Impossible de préparer le téléchargement de ce média.' : 'Impossible de partager ce média.');
    return;
  }

  if (!url) {
    showToast(action === 'download' ? 'Impossible de préparer le téléchargement de ce média.' : 'Impossible de partager ce média.');
    return;
  }

  if (action === 'download') {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (temporaryObjectUrl) window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }

  if (action !== 'share') return;
  try {
    if (localBlob && typeof File === 'function') {
      const file = new File([localBlob], fileName, { type: metadata.mimeType || localBlob.type || (message.type === 'video' ? 'video/mp4' : 'image/*') });
      if (window.navigator.canShare?.({ files: [file] }) && window.navigator.share) {
        await window.navigator.share({ files: [file], title: metadata.name || (message.type === 'video' ? 'Vidéo' : 'Image') });
        return;
      }
    }
    if (window.navigator.share && /^https?:\/\//i.test(url)) {
      await window.navigator.share({ title: metadata.name || (message.type === 'video' ? 'Vidéo' : 'Image'), url });
      return;
    }
    if (!localBlob && window.navigator.clipboard?.writeText && /^https?:\/\//i.test(url)) {
      await window.navigator.clipboard.writeText(url);
      showToast('Lien temporaire du média copié.');
      return;
    }
    showToast('Le partage direct de fichier n’est pas pris en charge par ce navigateur.');
  } catch (error) {
    if (error?.name === 'AbortError') return;
    console.warn('Impossible de partager le média du message.', error);
    showToast('Impossible de partager ce média.');
  } finally {
    if (temporaryObjectUrl) window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

function renderMessageReactionPalette(categoryId = 'faces', query = '') {
  const categories = document.getElementById('messageReactionCategories');
  const grid = document.getElementById('messageReactionEmojiGrid');
  if (!categories || !grid) return;

  const normalizedQuery = query.trim().toLocaleLowerCase();
  categories.replaceChildren();
  MESSAGE_REACTION_CATEGORIES.forEach(category => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'message-reaction-category';
    tab.dataset.reactionCategory = category.id;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(category.id === categoryId));
    tab.textContent = category.label;
    categories.appendChild(tab);
  });

  const visibleCategories = normalizedQuery
    ? MESSAGE_REACTION_CATEGORIES.filter(category =>
      category.label.toLocaleLowerCase().includes(normalizedQuery)
      || category.emojis.some(emoji => emoji.includes(normalizedQuery)))
    : MESSAGE_REACTION_CATEGORIES.filter(category => category.id === categoryId);
  grid.replaceChildren();
  visibleCategories.forEach(category => {
    const emojis = normalizedQuery && !category.label.toLocaleLowerCase().includes(normalizedQuery)
      ? category.emojis.filter(emoji => emoji.includes(normalizedQuery))
      : category.emojis;
    emojis.forEach(emoji => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'message-reaction-emoji';
      button.dataset.reactionEmoji = emoji;
      button.setAttribute('aria-label', `Réagir avec ${emoji}`);
      button.textContent = emoji;
      grid.appendChild(button);
    });
  });
}

function positionMessageReactionPalette(anchor, palette) {
  if (!anchor || !palette || palette.hidden) return;
  const anchorRect = anchor.getBoundingClientRect();
  const paletteRect = palette.getBoundingClientRect();
  const margin = 12;
  const left = Math.min(
    Math.max(margin, anchorRect.left),
    Math.max(margin, window.innerWidth - paletteRect.width - margin)
  );
  const belowTop = anchorRect.bottom + 8;
  const top = belowTop + paletteRect.height <= window.innerHeight - margin
    ? belowTop
    : Math.max(margin, anchorRect.top - paletteRect.height - 8);
  palette.style.left = `${left}px`;
  palette.style.top = `${top}px`;
}

function openMessageReactionPalette(anchor, messageId) {
  const palette = document.getElementById('messageReactionPalette');
  const search = document.getElementById('messageReactionSearch');
  if (!palette || !anchor || !messageId) return;
  if (messageReactionPaletteCloseTimer) window.clearTimeout(messageReactionPaletteCloseTimer);
  messageReactionPaletteCloseTimer = null;
  palette.dataset.messageId = String(messageId);
  palette.hidden = false;
  palette.classList.remove('is-open');
  if (search) search.value = '';
  renderMessageReactionPalette();
  positionMessageReactionPalette(anchor, palette);
  anchor.setAttribute('aria-expanded', 'true');
  window.requestAnimationFrame(() => {
    if (palette.hidden) return;
    palette.classList.add('is-open');
    palette.querySelector('.message-reaction-category')?.focus({ preventScroll: true });
  });
}

function closeMessageReactionPalette(restoreFocus = false, immediate = false) {
  const palette = document.getElementById('messageReactionPalette');
  const anchor = document.querySelector('[data-selection-action="open-reactions"][aria-expanded="true"]');
  if (messageReactionPaletteCloseTimer) window.clearTimeout(messageReactionPaletteCloseTimer);
  messageReactionPaletteCloseTimer = null;
  anchor?.setAttribute('aria-expanded', 'false');
  palette?.classList.remove('is-open');
  if (palette) {
    delete palette.dataset.messageId;
    if (immediate) palette.hidden = true;
    else {
      messageReactionPaletteCloseTimer = window.setTimeout(() => {
        palette.hidden = true;
        messageReactionPaletteCloseTimer = null;
      }, 160);
    }
  }
  if (restoreFocus) anchor?.focus({ preventScroll: true });
}

function updateMessageSelectionControls() {
  const toolbar = document.getElementById('messageSelectionToolbar');
  const header = toolbar?.closest('.messages-chat-header');
  const count = document.getElementById('messageSelectionCount');
  const selectedCount = selectedMessageIds.size;
  const selectedMessage = selectedCount === 1
    ? getMessages().find(message => selectedMessageIds.has(String(message.id)))
    : null;

  if (toolbar) toolbar.hidden = !messageSelectionMode;
  header?.classList.toggle('is-selecting-messages', messageSelectionMode);
  if (count) count.textContent = `${selectedCount} sélectionné${selectedCount > 1 ? 's' : ''}`;

  toolbar?.querySelectorAll('[data-selection-action]').forEach(button => {
    const action = button.dataset.selectionAction;
    let visible = false;
    if (action === 'cancel') visible = true;
    else if (action === 'copy-selected') visible = selectedCount > 1;
    else if (action === 'delete') visible = selectedCount > 0;
    else if (selectedMessage && selectedCount === 1) {
      visible = action === 'reply'
        || action === 'pin'
        || action === 'favorite'
        || action === 'open-reactions'
        || (action === 'copy' && Boolean(selectedMessage.text || selectedMessage.metadata?.name || selectedMessage.type === 'voice'))
        || (action === 'edit' && selectedMessage.sender === 'me' && selectedMessage.type === 'text')
        || (action === 'retry-send' && selectedMessage.deliveryState === 'failed')
        || (action === 'preview-image' && ['image', 'video'].includes(selectedMessage.type)
          && Boolean(selectedMessage.metadata?.src || selectedMessage.metadata?.localBlob || selectedMessage.metadata?.path));
    }

    button.hidden = !visible;
    if (selectedMessage && selectedCount === 1) {
      button.dataset.messageId = String(selectedMessage.id);
      if (action === 'pin') {
        const label = selectedMessage.pinned ? 'Désépingler' : 'Épingler';
        button.setAttribute('aria-label', label);
        button.title = label;
        button.dataset.tooltip = label;
      } else if (action === 'favorite') {
        const label = selectedMessage.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris';
        button.setAttribute('aria-label', label);
        button.title = label;
        button.dataset.tooltip = label;
      }
    } else {
      delete button.dataset.messageId;
    }

    if (action === 'copy-selected') button.disabled = selectedCount < 2;
  });
}

function hideMessageSelectionActionTooltip() {
  document.getElementById('messageSelectionActionTooltip')?.remove();
  document.querySelectorAll('[aria-describedby="messageSelectionActionTooltip"]')
    .forEach(button => button.removeAttribute('aria-describedby'));
}

function syncRenderedMessageSelection() {
  const thread = document.getElementById('modernMessagesList');
  if (!thread) return;

  thread.querySelectorAll('.message-bubble').forEach(bubble => {
    const messageId = String(bubble.dataset.messageId || '');
    const selected = selectedMessageIds.has(messageId);
    bubble.classList.toggle('is-selected-for-actions', selected);
    let control = bubble.querySelector('.message-select-control');

    if (messageSelectionMode && !control) {
      control = document.createElement('label');
      control.className = 'message-select-control';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.selectMessage = messageId;
      checkbox.setAttribute('aria-label', 'Sélectionner ce message');
      control.appendChild(checkbox);
      bubble.prepend(control);
    } else if (!messageSelectionMode && control) {
      control.remove();
      control = null;
    }

    const checkbox = control?.querySelector('[data-select-message]');
    if (checkbox) checkbox.checked = selected;
  });
}

function setMessageSelectionMode(enabled, initialMessageId = null) {
  messageSelectionMode = !!enabled;
  if (!messageSelectionMode) selectedMessageIds.clear();
  else if (initialMessageId) selectedMessageIds.add(String(initialMessageId));
  if (!messageSelectionMode) {
    hideMessageSelectionActionTooltip();
    if (typeof closeMessageReactionPalette === 'function') closeMessageReactionPalette(false, true);
  }
  syncRenderedMessageSelection();
  updateMessageSelectionControls();
}

function shouldDismissMessageSelectionClick(target, toolbar) {
  if (toolbar?.contains(target)) return false;
  return !target?.closest?.('.message-bubble');
}

function toggleMessageSelection(messageId) {
  const id = String(messageId || '');
  if (!messageSelectionMode || !id) return;
  if (selectedMessageIds.has(id)) selectedMessageIds.delete(id);
  else selectedMessageIds.add(id);
  if (selectedMessageIds.size === 0) {
    setMessageSelectionMode(false);
    return;
  }
  syncRenderedMessageSelection();
  updateMessageSelectionControls();
}

function canDeleteMessageForEveryone(message) {
  const hasRemoteStorageReference = Boolean(message?.metadata?.bucket || message?.metadata?.path);
  const hasSupportedStorageCleanup = ['image', 'music', 'sticker', 'video'].includes(message?.type);
  const createdAt = Number(message?.createdAt);
  const withinDeleteWindow = Number.isFinite(createdAt) && Date.now() - createdAt < 24 * 60 * 60 * 1000;
  return message?.sender === 'me'
    && (!message.deliveryState || message.deliveryState === 'sent')
    && !message.deletedForMe
    && !message.deletedForEveryone
    && withinDeleteWindow
    && (!hasRemoteStorageReference || hasSupportedStorageCleanup);
}

async function copySelectedMessagesToClipboard() {
  const selected = getMessages().filter(message => selectedMessageIds.has(String(message.id))
    && !message.deletedForMe && !message.deletedForEveryone);
  const text = selected.map(message => message.text || message.metadata?.name || 'Note vocale').join('\n');
  if (!text) return;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
    await navigator.clipboard.writeText(text);
    showToast(window.I18n?.t('chat.messagesCopied') || 'Messages copiés');
    setMessageSelectionMode(false);
  } catch {
    showToast('Impossible de copier ces messages dans ce navigateur.');
  }
}

function updateComposerState() {
  const preview = document.getElementById('replyPreview');
  const composer = document.getElementById('messageComposer');
  if (!preview) return;

  if (activeReplyMessageId) {
    const target = getMessages().find(message => message.id === activeReplyMessageId);
    preview.hidden = false;
    preview.innerHTML = `↩ Réponse à <strong>${escapeHtml(target?.text || 'ce message')}</strong>`;
  } else {
    preview.hidden = true;
    preview.innerHTML = '';
  }

  if (composer && activeEditMessageId) {
    const target = getMessages().find(message => message.id === activeEditMessageId);
    composer.placeholder = `Modifier : ${target?.text || 'votre message'}`;
  } else if (composer) {
    composer.placeholder = 'Message';
  }

  if (composer) resizeMessageComposer(composer);
}

function resizeMessageComposer(composer) {
  composer.style.height = 'auto';
  composer.style.height = `${Math.min(composer.scrollHeight, 140)}px`;
}

function updateMessageSendButtonMode(composer = document.getElementById('messageComposer')) {
  const button = document.getElementById('messageSendBtn');
  if (!button || voiceRecorder?.state === 'recording') return;
  const hasText = !!composer?.value.trim();
  button.textContent = voiceDraft || hasText ? '➤' : '🎙';
  const label = voiceDraft ? 'Envoyer la note vocale' : hasText ? 'Envoyer le message' : 'Enregistrer une note vocale';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.dataset.mode = voiceDraft ? 'voice-send' : hasText ? 'send' : 'record';
}

function setTypingIndicator(active, label = 'Thomas est en train d\'écrire...') {
  const typing = document.getElementById('typingIndicator');
  const typingText = document.getElementById('typingText');
  if (!typing) return;
  if (typingText) typingText.textContent = label;
  typing.hidden = !active;
}

function createMessagePayload(text, type = 'text', metadata = null, replyId = null) {
  return {
    id: generateId(),
    sender: 'me',
    text: text || '',
    type,
    createdAt: Date.now(),
    time: new Date().toLocaleTimeString(window.I18n?.getLocale() || 'fr-FR', { hour: '2-digit', minute: '2-digit' }),
    status: 'pending',
    reactions: {},
    pinned: false,
    favorite: false,
    edited: false,
    replyTo: replyId,
    deletedForMe: false,
    deletedForEveryone: false,
    metadata,
    author: 'Vous'
  };
}

async function handleMessageAction(action, messageId, reaction = null) {
  const messages = getMessages();
  const target = messages.find(message => message.id === messageId);
  if (!target) return;

  if (action === 'preview-image' && ['image', 'video'].includes(target.type)) {
    void openMessageMediaPreview(target.id);
    return;
  }

  if (action === 'reply') {
    activeReplyMessageId = messageId;
    updateComposerState();
    showToast(window.I18n?.t('chat.replyPrepared') || 'Réponse préparée ✨');
    return;
  }

  if (action === 'edit') {
    if (target.sender !== 'me') {
      showToast(window.I18n?.t('chat.ownMessageEditOnly') || 'Seuls vos messages peuvent être modifiés');
      return;
    }
    activeEditMessageId = messageId;
    const composer = document.getElementById('messageComposer');
    if (composer) {
      composer.value = target.text || '';
      composer.focus();
      updateMessageSendButtonMode(composer);
    }
    updateComposerState();
    showToast(window.I18n?.t('chat.editingEnabled') || 'Édition activée');
    return;
  }

  if (action === 'retry-send') {
    const result = await window.MessageModule?.retryQueuedMessage?.(messageId);
    if (result?.saved) showToast('Le message reste dans la file et sera réessayé.');
    else showToast('Impossible de réessayer ce message pour le moment.');
    return;
  }

  if (action === 'copy') {
    const text = target.text || target.metadata?.name || (target.type === 'voice' ? 'Note vocale' : '');
    if (!text) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(text);
      showToast(window.I18n?.t('chat.messageCopied') || 'Message copié');
    } catch {
      showToast('Impossible de copier ce message dans ce navigateur.');
    }
    return;
  }

  if (action === 'pin') {
    const next = { pinned: !target.pinned };
    if (window.MessageModule && window.MessageModule.getState && window.MessageModule.getState().ready) {
      await window.MessageModule.updateMessage(messageId, next);
    } else {
      target.pinned = !target.pinned;
      saveMessages(messages);
    }
    showToast(window.I18n?.t(next.pinned ? 'chat.messagePinned' : 'chat.messageUnpinned'));
    return;
  }

  if (action === 'favorite') {
    const next = { favorite: !target.favorite };
    if (window.MessageModule && window.MessageModule.getState && window.MessageModule.getState().ready) {
      await window.MessageModule.updateMessage(messageId, next);
    } else {
      target.favorite = !target.favorite;
      saveMessages(messages);
    }
    showToast(window.I18n?.t(next.favorite ? 'chat.addedToFavorites' : 'chat.removedFromFavorites'));
    return;
  }

  if (action === 'react') {
    const selectedReaction = reaction || '❤️';
    if (window.MessageModule && window.MessageModule.getState && window.MessageModule.getState().ready) {
      await window.MessageModule.addReaction(messageId, selectedReaction);
    } else {
      target.reactions[selectedReaction] = (target.reactions[selectedReaction] || 0) + 1;
      saveMessages(messages);
    }
    showToast(`Réaction ${selectedReaction} ajoutée`);
    return;
  }

  if (action === 'delete-for-me') {
    if (!window.MessageModule?.getState?.()?.ready || !window.MessageModule?.deleteMessage) {
      showToast('La suppression locale est indisponible tant que la messagerie n’est pas prête.');
      return;
    }
    const deleted = await window.MessageModule.deleteMessage(messageId, false);
    if (!deleted) { showToast(window.I18n?.t('chat.messageUnavailable') || 'La suppression locale n’a pas pu être enregistrée.'); return; }
    showToast(window.I18n?.t('chat.deletedForYou') || 'Supprimé pour vous');
    return;
  }

  if (action === 'delete-for-everyone') {
    if (!canDeleteMessageForEveryone(target)
      || !window.MessageModule?.getState?.().ready
      || !window.MessageModule?.deleteMessage) {
      showToast('Suppression globale indisponible : seuls vos messages déjà envoyés peuvent être supprimés.');
      return;
    }
    const deleted = await window.MessageModule.deleteMessage(messageId, true);
    if (!deleted) {
      showToast('Le message n’a pas pu être supprimé pour tout le monde. Il reste sélectionnable.');
      return;
    }
    showToast(window.I18n?.t('chat.deletedForEveryone') || 'Supprimé pour tout le monde');
  }
}

function formatConversationDeletionExpiry(expiresAt) {
  const timestamp = Date.parse(expiresAt || '');
  if (!Number.isFinite(timestamp)) return '';
  const minutes = Math.max(0, Math.ceil((timestamp - Date.now()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.ceil(minutes / 60)} h`;
}

function triggerMessageHeartBurst() {
  const burst = document.getElementById('messageHeartBurst');
  if (!burst) return;
  const hearts = ['💗', '💖', '💕'];
  burst.innerHTML = '';
  hearts.forEach((emoji, index) => {
    const heart = document.createElement('span');
    heart.textContent = emoji;
    heart.style.left = `${12 + index * 10}px`;
    heart.style.top = `${-6 + index * 6}px`;
    burst.appendChild(heart);
  });
  setTimeout(() => { burst.innerHTML = ''; }, 900);
}

async function sendTextMessage(text) {
  const trimmed = text.trim();
  if (!trimmed || isSendingMessage) return;
  const initialMessageState = window.MessageModule?.getState?.();
  const localQueueMode = initialMessageState?.offlineReadOnly || navigator.onLine === false;
  if (activeEditMessageId
    && !await window.CarnetAuth?.requireSession?.('Connectez-vous pour modifier des messages en ligne.')) return;

  const composer = document.getElementById('messageComposer');
  if (!initialMessageState?.conversationId) {
    showToast(window.I18n?.t('chat.linkPartnerToSend') || 'Liez votre compte à votre partenaire pour envoyer des messages.');
    return;
  }

  const messageModuleReady = !!initialMessageState.ready;
  if (!localQueueMode && (!messageModuleReady || !window.supabaseClient)) {
    showToast(window.I18n?.t('chat.connectionSendError') || 'La messagerie n’est pas connectée. Votre message n’a pas été envoyé.');
    return;
  }

  isSendingMessage = true;
  const sendButton = document.getElementById('messageSendBtn');
  if (sendButton) sendButton.disabled = true;
  if (activeEditMessageId) {
    const messages = getMessages();
    const target = messages.find(message => message.id === activeEditMessageId);
    if (!target) {
      isSendingMessage = false;
      if (sendButton) sendButton.disabled = false;
      showToast(window.I18n?.t('chat.messageUnavailable') || 'Ce message n’est plus disponible.');
      return;
    }

    try {
      const updated = await window.MessageModule.updateMessage(activeEditMessageId, {
        text: trimmed,
        edited: true,
        time: new Date().toLocaleTimeString(window.I18n?.getLocale() || 'fr-FR', { hour: '2-digit', minute: '2-digit' })
      });
      if (!updated) throw new Error('Message update failed');
      activeEditMessageId = null;
      showToast(window.I18n?.t('chat.messageEdited') || 'Message modifié ✨');
    } finally {
      isSendingMessage = false;
      if (sendButton) sendButton.disabled = false;
    }
  } else {
    try {
      const result = await window.MessageModule.sendTextMessage(trimmed, activeReplyMessageId);
      if (!result?.saved) {
        showToast('Le message n’a pas pu être sauvegardé localement. Le texte est conservé.');
        return;
      }
      const currentMessageState = window.MessageModule.getState();
      if (currentMessageState.userId !== initialMessageState.userId
        || currentMessageState.conversationId !== initialMessageState.conversationId) return;
      if (result.status === 'sent') showToast(window.I18n?.t('chat.messageSent') || 'Message envoyé ✨');
      else if (result.status === 'failed') showToast('Message sauvegardé, mais envoi en échec. Vous pourrez réessayer.');
      else if (currentMessageState.offlineReadOnly || navigator.onLine === false) {
        showToast('Message sauvegardé. En attente de connexion pour l’envoi.');
      } else {
        showToast('Message sauvegardé. Synchronisation en cours…');
      }
    } finally {
      isSendingMessage = false;
      if (sendButton) sendButton.disabled = false;
    }
  }

  triggerMessageHeartBurst();
  activeReplyMessageId = null;
  if (composer) {
    composer.value = '';
    resizeMessageComposer(composer);
  }
  updateComposerState();
  updateMessageSendButtonMode(composer);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function attachMedia(type, inputId, fallbackText) {
  const input = document.getElementById(inputId);
  if (!input) return;
  input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    const messages = getMessages();
    let metadata = null;
    let messageText = fallbackText;

    if (type === 'photo') {
      const src = await readFileAsDataUrl(file);
      metadata = { src, name: file.name, mimeType: file.type };
      messageText = '📷 Photo envoyée';
    } else if (type === 'music') {
      const src = await readFileAsDataUrl(file);
      metadata = { src, name: file.name, mimeType: file.type };
      messageText = '🎵 Musique envoyée';
    } else if (type === 'document') {
      metadata = { name: file.name, mimeType: file.type };
      messageText = '📄 Document envoyé';
    } else if (type === 'voice') {
      const src = await readFileAsDataUrl(file);
      metadata = { src, name: file.name, mimeType: file.type };
      messageText = '🎤 Note vocale envoyée';
    }

    messages.push(createMessagePayload(messageText, type, metadata, activeReplyMessageId));
    saveMessages(messages);
    showToast(window.I18n?.t('chat.attachmentSent') || 'Pièce jointe envoyée');
    activeReplyMessageId = null;
    updateComposerState();
  };
}

function ensureDefaultMessages(messages) {
  if (messages.length > 0) return messages;
  const initialMessages = [
    createMessagePayload('Bonjour mon cœur 💕', 'text', null, null),
    createMessagePayload('Je pensais à toi et à notre histoire.', 'text', null, null),
    createMessagePayload('On a déjà tant de beaux moments à partager.', 'text', null, null)
  ];
  initialMessages[0].sender = 'partner';
  initialMessages[0].author = 'Votre moitié';
  initialMessages[0].status = 'delivered';
  initialMessages[1].sender = 'me';
  initialMessages[1].author = 'Vous';
  initialMessages[2].sender = 'partner';
  initialMessages[2].author = 'Votre moitié';
  initialMessages[2].status = 'delivered';
  return initialMessages;
}

async function deleteTimelineItem(id, type) {
  if (!window.confirm(window.I18n?.t('timeline.deleteConfirm') || 'Supprimer cet élément de la chronologie ?')) return;

  if (type === 'Souvenir') {
    const memories = getMemories().filter(memory => memory.id !== id);
    saveMemories(memories);
  } else if (type === 'Message') {
    if (window.MessageModule && window.MessageModule.getState && window.MessageModule.getState().ready) {
      await window.MessageModule.deleteMessage(id, true);
    } else {
      const messages = getMessages().filter(message => message.id !== id);
      saveMessages(messages);
    }
  } else if (type === 'Événement') {
    const dates = getDates().filter(entry => entry.id !== id);
    saveDates(dates);
  }

  showToast(window.I18n?.t('timeline.deleted') || '✅ Événement supprimé.');
}

function getDates() {
  return load(STORAGE_KEYS.dates, []);
}

function saveDates(dates) {
  save(STORAGE_KEYS.dates, dates);
  renderDates();
  renderTimeline();
  updateStats();
}

function renderDates() {
  const dates = getDates();
  const list = document.getElementById('datesList');
  const empty = document.getElementById('datesEmpty');

  list.innerHTML = '';

  if (dates.length === 0) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;

  dates
    .slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .forEach(entry => {
      const card = document.createElement('div');
      card.className = 'memory-card';
      card.innerHTML = `
        <span class="memory-mood">📅</span>
        <div class="memory-content">
          <div class="memory-title">${escapeHtml(entry.title)}</div>
          <div class="memory-date">${formatDate(entry.date)}</div>
        </div>
        <div class="memory-actions">
          <button data-action="delete-date" data-id="${entry.id}" title="${window.I18n?.t('gallery.delete') || 'Supprimer'}">🗑️</button>
        </div>
      `;
      list.appendChild(card);
    });

  list.querySelectorAll('[data-action="delete-date"]').forEach(btn => {
    btn.addEventListener('click', () => deleteDate(btn.dataset.id));
  });
}

function addDateEntry() {
  const title = window.prompt(window.I18n?.t('dates.titlePrompt') || 'Nom de l’événement', '');
  if (title === null) return;
  const date = window.prompt(window.I18n?.t('dates.datePrompt') || 'Date (AAAA-MM-JJ)', new Date().toISOString().split('T')[0]);
  if (date === null) return;
  if (!title.trim() || !date.trim()) return;

  const dates = getDates();
  dates.push({ id: generateId(), title: title.trim(), date: date.trim() });
  saveDates(dates);
  showToast(window.I18n?.t('dates.added') || 'Événement ajouté 📅');
}

function deleteDate(id) {
  if (!window.confirm(window.I18n?.t('dates.deleteConfirm') || 'Supprimer cet événement ?')) return;
  const dates = getDates().filter(entry => entry.id !== id);
  saveDates(dates);
  showToast(window.I18n?.t('dates.deleted') || 'Événement supprimé');
}

function getGoals() {
  return load(STORAGE_KEYS.goals, []);
}

function saveGoals(goals) {
  save(STORAGE_KEYS.goals, goals);
  renderGoals();
  updateStats();
}

function renderGoals() {
  const goals = getGoals();
  const list = document.getElementById('goalsList');
  const completedEl = document.getElementById('goalsCompleted');
  const totalEl = document.getElementById('goalsTotal');
  const progressEl = document.getElementById('goalsProgress');

  if (!list) return;

  const completed = goals.filter(goal => goal.completed).length;
  const total = goals.length;
  completedEl.textContent = completed;
  totalEl.textContent = total;
  progressEl.style.width = total ? `${(completed / total) * 100}%` : '0%';

  list.innerHTML = '';

  if (goals.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `<span class="empty-icon">🎯</span><p>${window.I18n?.t('goals.empty') || 'Aucun objectif pour l’instant'}</p><p class="empty-sub">${window.I18n?.t('goals.emptyHelp') || 'Ajoutez vos rêves de couple.'}</p>`;
    list.appendChild(empty);
    return;
  }

  goals.forEach(goal => {
    const item = document.createElement('div');
    item.className = 'memory-card';
    item.innerHTML = `
      <span class="memory-mood">${goal.completed ? '✅' : '🎯'}</span>
      <div class="memory-content">
        <div class="memory-title">${escapeHtml(goal.title)}</div>
      </div>
      <div class="memory-actions">
        <button data-action="toggle-goal" data-id="${goal.id}" title="${window.I18n?.t('goals.markDone') || 'Marquer comme fait'}">✓</button>
        <button data-action="delete-goal" data-id="${goal.id}" title="${window.I18n?.t('gallery.delete') || 'Supprimer'}">🗑️</button>
      </div>
    `;
    list.appendChild(item);
  });

  list.querySelectorAll('[data-action="toggle-goal"]').forEach(btn => {
    btn.addEventListener('click', () => toggleGoal(btn.dataset.id));
  });

  list.querySelectorAll('[data-action="delete-goal"]').forEach(btn => {
    btn.addEventListener('click', () => deleteGoal(btn.dataset.id));
  });
}

function addGoal() {
  const title = window.prompt(window.I18n?.t('goals.newPrompt') || 'Nouvel objectif', '');
  if (title === null) return;
  const value = title.trim();
  if (!value) return;

  const goals = getGoals();
  goals.push({ id: generateId(), title: value, completed: false });
  saveGoals(goals);
  showToast(window.I18n?.t('goals.added') || 'Objectif ajouté 🎯');
}

function toggleGoal(id) {
  const goals = getGoals().map(goal => goal.id === id ? { ...goal, completed: !goal.completed } : goal);
  saveGoals(goals);
}

function deleteGoal(id) {
  if (!window.confirm(window.I18n?.t('goals.deleteConfirm') || 'Supprimer cet objectif ?')) return;
  const goals = getGoals().filter(goal => goal.id !== id);
  saveGoals(goals);
  showToast(window.I18n?.t('goals.deleted') || 'Objectif supprimé');
}

function getPlaces() {
  return load(STORAGE_KEYS.places, []);
}

function savePlaces(places) {
  save(STORAGE_KEYS.places, places);
  renderPlaces();
}

function renderPlaces() {
  const container = document.getElementById('mapContainer');
  const places = getPlaces();
  if (!container) return;

  if (places.length === 0) {
    container.innerHTML = `<div class="empty-state"><span class="empty-icon">🗺️</span><p>${window.I18n?.t('places.empty') || 'Aucun lieu enregistré'}</p><p class="empty-sub">${window.I18n?.t('places.emptyHelp') || 'Ajoutez vos endroits préférés.'}</p></div>`;
    return;
  }

  container.innerHTML = '';
  const list = document.createElement('div');
  list.className = 'dates-grid';
  places.forEach(place => {
    const card = document.createElement('div');
    card.className = 'memory-card';
    card.innerHTML = `
      <span class="memory-mood">📍</span>
      <div class="memory-content">
        <div class="memory-title">${escapeHtml(place.name)}</div>
        <div class="memory-date">${escapeHtml(place.note || window.I18n?.t('places.defaultName') || 'Lieu')}</div>
      </div>
    `;
    list.appendChild(card);
  });
  container.appendChild(list);
}

function addPlace() {
  const name = window.prompt(window.I18n?.t('places.namePrompt') || 'Nom du lieu', '');
  if (name === null) return;
  const note = window.prompt(window.I18n?.t('places.notePrompt') || 'Note ou souvenir associé', '');
  if (note === null) return;
  const places = getPlaces();
  places.push({ id: generateId(), name: name.trim() || window.I18n?.t('places.defaultName') || 'Lieu', note: note.trim() || '' });
  savePlaces(places);
  showToast(window.I18n?.t('places.added') || 'Lieu ajouté 📍');
}

function renderTimeline() {
  const list = document.getElementById('timelineList');
  if (!list) return;

  const items = [
    ...getMemories().map(memory => ({ id: memory.id, title: memory.title, date: memory.date, type: 'Souvenir', icon: '📝' })),
    ...getMessages().map(message => ({ id: message.id, title: message.text || message.title || 'Message', date: message.createdAt || Date.now(), type: 'Message', icon: '💌' })),
    ...getDates().map(entry => ({ id: entry.id, title: entry.title, date: entry.date || Date.now(), type: 'Événement', icon: '📅' }))
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  list.innerHTML = '';

  if (items.length === 0) {
    list.innerHTML = `<div class="empty-state"><span class="empty-icon">⏳</span><p>${window.I18n?.t('timeline.empty') || 'Votre histoire commence ici.'}</p><p class="empty-sub">${window.I18n?.t('timeline.emptyHelp') || 'Ajoutez des souvenirs, messages ou dates.'}</p></div>`;
    return;
  }

  items.forEach(item => {
    const entry = document.createElement('div');
    entry.className = 'memory-card';
    entry.innerHTML = `
      <span class="memory-mood">${item.icon}</span>
      <div class="memory-content">
        <div class="memory-title">${escapeHtml(item.title)}</div>
        <div class="memory-date">${escapeHtml(window.I18n?.t(
          item.type === 'Souvenir' ? 'timeline.typeMemory'
            : item.type === 'Message' ? 'timeline.typeMessage' : 'timeline.typeEvent'
        ) || item.type)} · ${formatDate(item.date)}</div>
      </div>
      <div class="memory-actions">
        <button type="button" data-action="delete-timeline-item" data-id="${item.id}" data-type="${item.type}" title="${window.I18n?.t('gallery.delete') || 'Supprimer'}">🗑️</button>
      </div>
    `;
    list.appendChild(entry);
  });

  list.querySelectorAll('[data-action="delete-timeline-item"]').forEach(btn => {
    btn.addEventListener('click', () => deleteTimelineItem(btn.dataset.id, btn.dataset.type));
  });
}

function updateStats() {
  const settings = getSettings();
  const memories = getMemories();
  const photos = getGallery();
  const messages = getMessages();
  const dates = getDates();
  const goals = getGoals();
  const challengeHistory = load(STORAGE_KEYS.challengeHistory, []);

  const start = new Date(settings.startDate || DEFAULT_SETTINGS.startDate);
  const days = Math.max(0, Math.floor((new Date() - start) / (1000 * 60 * 60 * 24)));

  const elements = [
    ['statDays', days],
    ['statMemoriesCount', memories.length],
    ['statPhotoCount', photos.length],
    ['statMessagesCount', messages.length],
    ['statChallengesCount', challengeHistory.length],
    ['statGoalsCount', goals.filter(goal => goal.completed).length],
    ['statDatesCount', dates.length]
  ];

  elements.forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  });
}

function bindEnterToFormSubmit(form) {
  if (!form) return;

  form.addEventListener('keydown', (event) => {
    const target = event.target;
    const isInputField = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
    const isFileInput = target && target.tagName === 'INPUT' && target.type === 'file';

    if (!isInputField || isFileInput || event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    event.preventDefault();
    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else {
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
  });
}

function profilePhotoText(key, fallback) {
  return window.I18n?.t(`profilePhoto.${key}`) || fallback;
}

function discardProfilePhotoEditorImage() {
  profilePhotoEditorLoadId += 1;
  if (profilePhotoEditorObjectUrl) URL.revokeObjectURL(profilePhotoEditorObjectUrl);
  profilePhotoEditorObjectUrl = null;
  profilePhotoEditorImage = null;
}

function updateProfilePhotoDialogTitle(editing) {
  const title = document.getElementById('profilePhotoDialogTitle');
  if (title) {
    title.textContent = editing
      ? profilePhotoText('editTitle', 'Recadrer et ajuster')
      : profilePhotoText('viewTitle', 'Photo de profil');
  }
}

function drawProfilePhotoCrop(context, size, offsetScale = 1) {
  if (!profilePhotoEditorImage) return;

  const imageWidth = profilePhotoEditorImage.naturalWidth;
  const imageHeight = profilePhotoEditorImage.naturalHeight;
  const radians = profilePhotoEditorState.rotation * Math.PI / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  const rotatedWidth = imageWidth * cosine + imageHeight * sine;
  const rotatedHeight = imageHeight * cosine + imageWidth * sine;
  const coverScale = Math.max(size / rotatedWidth, size / rotatedHeight);

  context.clearRect(0, 0, size, size);
  context.save();
  if (profilePhotoEditorState.shape === 'circle') {
    context.beginPath();
    context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    context.clip();
  }
  context.translate(
    size / 2 + profilePhotoEditorState.offsetX * offsetScale,
    size / 2 + profilePhotoEditorState.offsetY * offsetScale
  );
  context.rotate(radians);
  context.scale(coverScale * profilePhotoEditorState.zoom, coverScale * profilePhotoEditorState.zoom);
  context.drawImage(profilePhotoEditorImage, -imageWidth / 2, -imageHeight / 2);
  context.restore();
}

function renderProfilePhotoCrop() {
  const canvas = document.getElementById('profilePhotoEditorCanvas');
  const context = canvas?.getContext('2d');
  if (!canvas || !context || !profilePhotoEditorImage) return;
  canvas.width = PROFILE_PHOTO_PREVIEW_SIZE;
  canvas.height = PROFILE_PHOTO_PREVIEW_SIZE;
  drawProfilePhotoCrop(context, PROFILE_PHOTO_PREVIEW_SIZE);
}

function setProfilePhotoCropShape(shape) {
  profilePhotoEditorState.shape = shape;
  const stage = document.getElementById('profilePhotoEditorStage');
  const freeButton = document.getElementById('profilePhotoCropFree');
  const circleButton = document.getElementById('profilePhotoCropCircle');
  stage?.classList.toggle('is-circular', shape === 'circle');
  freeButton?.setAttribute('aria-pressed', String(shape === 'free'));
  circleButton?.setAttribute('aria-pressed', String(shape === 'circle'));
  renderProfilePhotoCrop();
}

function openProfilePhotoViewer(target) {
  activeProfilePhotoTarget = target;
  profilePhotoPickerReturnsToViewer = false;
  profilePhotoViewerZoom = 1;
  document.getElementById('profilePhotoViewer').hidden = false;
  document.getElementById('profilePhotoEditor').hidden = true;
  document.getElementById('profilePhotoDeleteConfirmation').hidden = true;
  updateProfilePhotoDialogTitle(false);
  const image = document.getElementById('profilePhotoViewerImage');
  image.src = target.read();
  image.style.transform = 'scale(1)';
  document.getElementById('profilePhotoViewerZoomValue').textContent = '100%';
  const dialog = document.getElementById('profilePhotoDialog');
  if (!dialog.open) dialog.showModal();
}

function openProfilePhotoPicker(target, returnToViewer = false) {
  const input = document.querySelector(`[data-profile-photo-input="${target.id}"]`);
  if (!input) return;
  activeProfilePhotoTarget = target;
  profilePhotoPickerReturnsToViewer = returnToViewer;
  input.click();
}

function openProfilePhotoEditor(target, source, returnToViewer = false) {
  const loadId = ++profilePhotoEditorLoadId;
  const objectUrl = source instanceof Blob ? URL.createObjectURL(source) : null;
  const src = objectUrl || source;
  if (profilePhotoEditorObjectUrl) URL.revokeObjectURL(profilePhotoEditorObjectUrl);
  profilePhotoEditorObjectUrl = objectUrl;
  activeProfilePhotoTarget = target;
  profilePhotoEditorReturnsToViewer = returnToViewer;

  const image = new Image();
  image.onload = () => {
    if (loadId !== profilePhotoEditorLoadId) return;
    if (!image.naturalWidth || !image.naturalHeight) {
      image.onerror();
      return;
    }
    profilePhotoEditorImage = image;
    profilePhotoEditorState = { zoom: 1, rotation: 0, offsetX: 0, offsetY: 0, shape: 'circle' };
    document.getElementById('profilePhotoViewer').hidden = true;
    document.getElementById('profilePhotoEditor').hidden = false;
    document.getElementById('profilePhotoDeleteConfirmation').hidden = true;
    document.getElementById('profilePhotoEditorZoom').value = '1';
    setProfilePhotoCropShape('circle');
    updateProfilePhotoDialogTitle(true);
    const dialog = document.getElementById('profilePhotoDialog');
    if (!dialog.open) dialog.showModal();
    document.getElementById('profilePhotoEditorCancel').focus();
  };
  image.onerror = () => {
    if (loadId !== profilePhotoEditorLoadId) return;
    discardProfilePhotoEditorImage();
    console.error('Impossible de décoder la photo de profil sélectionnée.');
    showToast(profilePhotoText('readError', 'Impossible d’ouvrir cette image avec ce navigateur.'));
  };
  image.src = src;
}

function closeProfilePhotoDialog() {
  const dialog = document.getElementById('profilePhotoDialog');
  if (dialog?.open) dialog.close();
  discardProfilePhotoEditorImage();
  profilePhotoDragState = null;
  profilePhotoPickerReturnsToViewer = false;
  profilePhotoEditorReturnsToViewer = false;
  activeProfilePhotoTarget = null;
}

function updateProfilePhotoViewerZoom(amount) {
  profilePhotoViewerZoom = Math.max(0.5, Math.min(5, profilePhotoViewerZoom + amount));
  document.getElementById('profilePhotoViewerImage').style.transform = `scale(${profilePhotoViewerZoom})`;
  document.getElementById('profilePhotoViewerZoomValue').textContent = `${Math.round(profilePhotoViewerZoom * 100)}%`;
}

function updateProfilePhotoEditorZoom(value) {
  const zoom = document.getElementById('profilePhotoEditorZoom');
  const nextZoom = Number(value);
  if (!zoom || !Number.isFinite(nextZoom)) return;
  profilePhotoEditorState.zoom = Math.max(Number(zoom.min), Math.min(Number(zoom.max), nextZoom));
  zoom.value = String(profilePhotoEditorState.zoom);
  renderProfilePhotoCrop();
}

function initializeProfilePhotoDialog() {
  if (profilePhotoDialogInitialized) return;
  profilePhotoDialogInitialized = true;

  const dialog = document.getElementById('profilePhotoDialog');
  const editorStage = document.getElementById('profilePhotoEditorStage');
  const closeButton = document.getElementById('profilePhotoClose');
  closeButton.addEventListener('click', closeProfilePhotoDialog);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeProfilePhotoDialog();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeProfilePhotoDialog();
  });
  window.addEventListener('carnet:languagechange', () => {
    if (dialog.open) updateProfilePhotoDialogTitle(!document.getElementById('profilePhotoEditor').hidden);
  });

  document.getElementById('profilePhotoEdit').addEventListener('click', () => {
    if (activeProfilePhotoTarget) {
      openProfilePhotoEditor(activeProfilePhotoTarget, activeProfilePhotoTarget.read(), true);
    }
  });
  document.getElementById('profilePhotoReplace').addEventListener('click', () => {
    if (activeProfilePhotoTarget) openProfilePhotoPicker(activeProfilePhotoTarget, true);
  });
  document.getElementById('profilePhotoViewerZoomOut').addEventListener('click', () => updateProfilePhotoViewerZoom(-0.2));
  document.getElementById('profilePhotoViewerZoomIn').addEventListener('click', () => updateProfilePhotoViewerZoom(0.2));
  document.getElementById('profilePhotoDelete').addEventListener('click', () => {
    document.getElementById('profilePhotoDeleteConfirmation').hidden = false;
    document.getElementById('profilePhotoDeleteCancel').focus();
  });
  document.getElementById('profilePhotoDeleteCancel').addEventListener('click', () => {
    document.getElementById('profilePhotoDeleteConfirmation').hidden = true;
    document.getElementById('profilePhotoDelete').focus();
  });
  document.getElementById('profilePhotoDeleteConfirm').addEventListener('click', () => {
    if (!activeProfilePhotoTarget) return;
    try {
      activeProfilePhotoTarget.reset();
      closeProfilePhotoDialog();
      showToast(profilePhotoText('deleted', 'Photo de profil supprimée.'));
    } catch (error) {
      console.error('Impossible de supprimer la photo de profil.', error);
      showToast(profilePhotoText('saveError', 'Impossible d’enregistrer cette modification.'));
    }
  });

  document.getElementById('profilePhotoCropFree').addEventListener('click', () => setProfilePhotoCropShape('free'));
  document.getElementById('profilePhotoCropCircle').addEventListener('click', () => setProfilePhotoCropShape('circle'));
  document.getElementById('profilePhotoEditorZoom').addEventListener('input', event => updateProfilePhotoEditorZoom(event.target.value));
  document.getElementById('profilePhotoEditorZoomOut').addEventListener('click', () => updateProfilePhotoEditorZoom(profilePhotoEditorState.zoom - 0.1));
  document.getElementById('profilePhotoEditorZoomIn').addEventListener('click', () => updateProfilePhotoEditorZoom(profilePhotoEditorState.zoom + 0.1));
  document.getElementById('profilePhotoRotateLeft').addEventListener('click', () => {
    profilePhotoEditorState.rotation = (profilePhotoEditorState.rotation - 90 + 360) % 360;
    renderProfilePhotoCrop();
  });
  document.getElementById('profilePhotoRotateRight').addEventListener('click', () => {
    profilePhotoEditorState.rotation = (profilePhotoEditorState.rotation + 90) % 360;
    renderProfilePhotoCrop();
  });
  document.getElementById('profilePhotoReset').addEventListener('click', () => {
    profilePhotoEditorState = { zoom: 1, rotation: 0, offsetX: 0, offsetY: 0, shape: 'circle' };
    document.getElementById('profilePhotoEditorZoom').value = '1';
    setProfilePhotoCropShape('circle');
  });
  document.getElementById('profilePhotoEditorCancel').addEventListener('click', () => {
    const returnToViewer = profilePhotoEditorReturnsToViewer;
    const target = activeProfilePhotoTarget;
    discardProfilePhotoEditorImage();
    if (returnToViewer && target) openProfilePhotoViewer(target);
    else closeProfilePhotoDialog();
  });
  document.getElementById('profilePhotoSave').addEventListener('click', () => {
    if (!activeProfilePhotoTarget || !profilePhotoEditorImage) return;
    try {
      const size = Math.floor(Math.min(
        PROFILE_PHOTO_PREVIEW_SIZE,
        profilePhotoEditorImage.naturalWidth,
        profilePhotoEditorImage.naturalHeight
      ));
      if (!size) throw new Error('L’image sélectionnée ne contient aucun pixel lisible.');
      const output = document.createElement('canvas');
      output.width = size;
      output.height = size;
      const context = output.getContext('2d');
      if (!context) throw new Error('Le navigateur ne permet pas de recadrer cette image.');
      drawProfilePhotoCrop(context, size, size / PROFILE_PHOTO_PREVIEW_SIZE);
      const dataUrl = output.toDataURL('image/webp', 0.9);
      if (!dataUrl.startsWith('data:image/')) {
        throw new Error('Le navigateur ne peut pas produire un aperçu de cette résolution.');
      }
      const target = activeProfilePhotoTarget;
      const returnToViewer = profilePhotoEditorReturnsToViewer;
      target.write(dataUrl);
      if (target.read() !== dataUrl) {
        throw new Error('La photo de profil enregistrée ne peut pas être relue.');
      }
      const targetImage = document.getElementById(target.imageId);
      if (!targetImage) throw new Error('L’emplacement de la photo de profil est introuvable.');
      targetImage.src = dataUrl;
      discardProfilePhotoEditorImage();
      if (returnToViewer) openProfilePhotoViewer(target);
      else closeProfilePhotoDialog();
      showToast(profilePhotoText('saved', 'Photo de profil mise à jour.'));
    } catch (error) {
      console.error('Impossible d’enregistrer la photo de profil recadrée.', error);
      showToast(profilePhotoText('saveError', 'Impossible d’enregistrer cette modification.'));
    }
  });

  editorStage.addEventListener('pointerdown', event => {
    if (!profilePhotoEditorImage || event.button !== 0) return;
    profilePhotoDragState = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      offsetX: profilePhotoEditorState.offsetX,
      offsetY: profilePhotoEditorState.offsetY
    };
    editorStage.setPointerCapture(event.pointerId);
  });
  editorStage.addEventListener('pointermove', event => {
    if (!profilePhotoDragState || profilePhotoDragState.pointerId !== event.pointerId) return;
    const bounds = editorStage.getBoundingClientRect();
    const scaleX = PROFILE_PHOTO_PREVIEW_SIZE / bounds.width;
    const scaleY = PROFILE_PHOTO_PREVIEW_SIZE / bounds.height;
    profilePhotoEditorState.offsetX = profilePhotoDragState.offsetX + (event.clientX - profilePhotoDragState.x) * scaleX;
    profilePhotoEditorState.offsetY = profilePhotoDragState.offsetY + (event.clientY - profilePhotoDragState.y) * scaleY;
    renderProfilePhotoCrop();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
    editorStage.addEventListener(type, () => { profilePhotoDragState = null; });
  });
}

function registerProfilePhotoTarget(target) {
  if (profilePhotoTargets.has(target.id)) return;
  initializeProfilePhotoDialog();
  profilePhotoTargets.set(target.id, target);

  const image = document.getElementById(target.imageId);
  if (image) {
    image.addEventListener('click', () => openProfilePhotoViewer(target));
    image.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openProfilePhotoViewer(target);
    });
    image.addEventListener('error', () => {
      image.src = createPlaceholderSVG('💕');
    });
  }

  document.querySelectorAll(`[data-profile-photo-picker="${target.id}"]`).forEach(button => {
    button.addEventListener('click', () => openProfilePhotoPicker(target));
  });
  document.querySelectorAll(`[data-profile-photo-input="${target.id}"]`).forEach(input => {
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) {
        profilePhotoPickerReturnsToViewer = false;
        return;
      }
      const returnToViewer = profilePhotoPickerReturnsToViewer && activeProfilePhotoTarget?.id === target.id;
      profilePhotoPickerReturnsToViewer = false;
      openProfilePhotoEditor(target, file, returnToViewer);
    });
  });
}

function initMessageProfilePhotos() {
  registerProfilePhotoTarget({
    id: 'messages-partner',
    imageId: 'messagePartnerAvatar',
    read: () => getMessageHeaderState().photo2,
    write: dataUrl => {
      if (!saveSettings({ photo2: dataUrl })) throw new Error('Impossible d’enregistrer la photo du second partenaire.');
      saveMessageHeaderState({ photo2: dataUrl });
      renderCoupleInfo(getSettings());
    },
    reset: () => {
      saveMessageHeaderState({ photo2: DEFAULT_SETTINGS.photo2 });
      if (!saveSettings({ photo2: DEFAULT_SETTINGS.photo2 })) throw new Error('Impossible de réinitialiser la photo du second partenaire.');
      renderCoupleInfo(getSettings());
    }
  });
}

function canUseComposerGesture(composer, lastKeyboardActivity, now, isComposing) {
  return Boolean(composer)
    && !composer.disabled
    && !composer.readOnly
    && !isComposing
    && composer.value.length === 0
    && composer.selectionStart === composer.selectionEnd
    && (!lastKeyboardActivity || now - lastKeyboardActivity > 900);
}

function setComposerQuickActionMenuOpen(composerArea, controls, menu, isOpen) {
  if (!composerArea || !controls || !menu) return false;
  composerArea.classList.toggle('has-quick-actions', isOpen);
  menu.classList.remove('is-closing');
  menu.hidden = !isOpen;
  controls.toggleAttribute('inert', isOpen);
  menu.toggleAttribute('inert', !isOpen);
  menu.setAttribute('aria-hidden', String(!isOpen));
  return true;
}

function insertTextAtComposerSelection(composer, text) {
  if (!composer || typeof text !== 'string' || text.length === 0) return false;
  const valueLength = composer.value.length;
  const start = Math.min(valueLength, Math.max(0, Number.isInteger(composer.selectionStart) ? composer.selectionStart : valueLength));
  const end = Math.min(valueLength, Math.max(start, Number.isInteger(composer.selectionEnd) ? composer.selectionEnd : start));
  composer.setRangeText(text, start, end, 'end');
  composer.dispatchEvent(new Event('input', { bubbles: true }));
  composer.focus({ preventScroll: true });
  return true;
}

function readComposerClipboardText(clipboard) {
  if (typeof clipboard?.readText !== 'function') throw new Error('Clipboard text reading is unavailable.');
  return clipboard.readText();
}

function bindMessageAttachmentAction(button, action) {
  if (!button) return false;
  const previousListener = messageAttachmentActionListeners.get(button);
  if (previousListener) button.removeEventListener('click', previousListener, true);
  const listener = event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    action(event);
  };
  button.addEventListener('click', listener, true);
  messageAttachmentActionListeners.set(button, listener);
  return true;
}

function registerComposerTripleTap(tapState, event, now) {
  const sameTapSequence = tapState.count > 0
    && now - tapState.lastAt <= 700
    && now - tapState.startedAt <= 1400
    && tapState.pointerType === event.pointerType
    && Math.hypot(event.clientX - tapState.lastX, event.clientY - tapState.lastY) <= 64;
  tapState.count = sameTapSequence ? tapState.count + 1 : 1;
  tapState.startedAt = sameTapSequence ? tapState.startedAt : now;
  tapState.lastAt = now;
  tapState.lastX = event.clientX;
  tapState.lastY = event.clientY;
  tapState.pointerType = event.pointerType;
  if (tapState.count < 3) return false;
  tapState.count = 0;
  tapState.lastAt = 0;
  tapState.startedAt = 0;
  return true;
}

function getMessageCameraErrorMessage(errorName, secureContext) {
  if (secureContext === false) {
    return 'La caméra nécessite une connexion sécurisée. Ouvrez cette page en HTTPS ou sur localhost.';
  }
  if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError' || errorName === 'SecurityError') {
    return 'Accès à la caméra refusé. Autorisez la caméra dans les paramètres du site (icône à gauche de l’adresse), puis réessayez.';
  }
  if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
    return 'Aucune caméra n’est disponible sur cet appareil.';
  }
  if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
    return 'La caméra est déjà utilisée ou ne peut pas démarrer. Fermez les autres applications qui l’utilisent, puis réessayez.';
  }
  if (errorName === 'OverconstrainedError' || errorName === 'ConstraintNotSatisfiedError') {
    return 'Cette caméra ne prend pas en charge les réglages demandés. Essayez de changer de caméra.';
  }
  if (errorName === 'NotSupportedError') {
    return 'Ce navigateur ne prend pas en charge l’accès direct à la caméra. Utilisez un navigateur récent sur HTTPS ou localhost.';
  }
  return 'Impossible d’ouvrir la caméra. Vérifiez les autorisations du navigateur et réessayez.';
}

function getCameraRecordingMimeType(MediaRecorderConstructor) {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4'
  ];
  if (typeof MediaRecorderConstructor?.isTypeSupported !== 'function') return '';
  return candidates.find(type => {
    try {
      return MediaRecorderConstructor.isTypeSupported(type);
    } catch {
      return false;
    }
  }) || '';
}

function getCameraRecordingExtension(mimeType) {
  const type = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (type === 'video/webm') return 'webm';
  if (type === 'video/mp4') return 'mp4';
  return '';
}

function formatCameraRecordingTime(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(Number(milliseconds) / 1000) || 0);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

async function initMessages() {
  window.StickerModule?.initialize?.();
  if (!messageReceiptVisibilityListenerBound) {
    document.addEventListener('visibilitychange', syncMessageReceiptConversationVisibility);
    messageReceiptVisibilityListenerBound = true;
  }
  syncMessageReceiptConversationVisibility();
  const btn = document.getElementById('messageSendBtn');
  const search = document.getElementById('messageSearch');
  const composer = document.getElementById('messageComposer');
  const composerArea = composer?.closest('.composer-area');
  const composerControls = document.getElementById('composerControls');
  const composerQuickMenu = document.getElementById('composerQuickMenu');
  const composerPasteButton = document.getElementById('composerPasteButton');
  const composerStickersButton = document.getElementById('composerStickersButton');
  const emojiButtons = document.querySelectorAll('.message-quick-reaction');
  const thread = document.getElementById('modernMessagesList');
  const selectionToolbar = document.getElementById('messageSelectionToolbar');
  const reactionPalette = document.getElementById('messageReactionPalette');
  const reactionSearch = document.getElementById('messageReactionSearch');
  const filterButtons = document.querySelectorAll('.message-filter-chip');
  const inviteButton = document.getElementById('invitePartnerBtn');
  const joinTriggerButton = document.getElementById('joinPartnerTriggerBtn');
  const joinSubmitButton = document.getElementById('joinPartnerSubmitBtn');
  const partnerCodeInput = document.getElementById('partnerCodeInput');
  const pairingJoinSection = document.getElementById('pairingJoinSection');
  const voiceRecordingPanel = document.getElementById('voiceRecordingPanel');
  const voiceRecordingDuration = document.getElementById('voiceRecordingDuration');
  const voiceRecordingPreview = document.getElementById('voiceRecordingPreview');
  const voiceRecordingCancel = document.getElementById('voiceRecordingCancel');
  const jumpToLatest = document.getElementById('messagesJumpToLatest');
  const imagePreviewDialog = document.getElementById('messageImagePreview');
  const imagePreview = document.getElementById('messageImagePreviewContent');
  const attachmentDialog = document.getElementById('messageAttachmentMenu');
  const cameraDialog = document.getElementById('messageCameraDialog');
  const cameraVideo = document.getElementById('messageCameraVideo');
  const cameraCapturePreview = document.getElementById('messageCameraCapturePreview');
  const cameraRecordingPreview = document.getElementById('messageCameraRecordingPreview');
  const cameraPlaceholder = document.getElementById('messageCameraPlaceholder');
  const cameraStatus = document.getElementById('messageCameraStatus');
  const cameraError = document.getElementById('messageCameraError');
  const cameraLiveControls = document.getElementById('messageCameraLiveControls');
  const cameraReviewControls = document.getElementById('messageCameraReviewControls');
  const cameraTitle = document.getElementById('messageCameraTitle');
  const cameraModeButtons = Array.from(cameraDialog?.querySelectorAll('[data-camera-mode]') || []);
  const cameraSwitchButton = document.getElementById('switchMessageCamera');
  const cameraCaptureButton = document.getElementById('captureMessagePhoto');
  const cameraStartRecordingButton = document.getElementById('startMessageVideoRecording');
  const cameraStopRecordingButton = document.getElementById('stopMessageVideoRecording');
  const cameraRecordingTime = document.getElementById('messageCameraRecordingTime');
  const cameraDeviceSelect = document.getElementById('messageCameraDeviceSelect');
  const cameraRetakeButton = document.getElementById('retakeMessagePhoto');
  const cameraCancelButton = document.getElementById('cancelMessagePhoto');
  const cameraSendButton = document.getElementById('sendMessageCameraPhoto');
  const closeCameraButton = document.getElementById('closeMessageCamera');
  const photoInput = document.getElementById('messagePhotosInput');
  const musicInput = document.getElementById('messageMusicInput');
  const videoInput = document.getElementById('messageVideosInput');
  const mediaDraftPanel = document.getElementById('messageMediaDraftPanel');
  const mediaDraftList = document.getElementById('messageMediaDraftList');
  const mediaDraftSendButton = document.getElementById('sendMessageMediaDrafts');
  const messageDeleteDialog = document.getElementById('messageDeleteDialog');
  const messageDeleteCount = document.getElementById('messageDeleteCount');
  const messageDeleteChoices = document.getElementById('messageDeleteChoices');
  const messageDeleteEveryoneConfirmation = document.getElementById('messageDeleteEveryoneConfirmation');
  const messageDeleteGlobalUnavailable = document.getElementById('messageDeleteGlobalUnavailable');
  const messageDeleteLocalDescription = document.getElementById('messageDeleteLocalDescription');
  const messageDeleteEveryoneChoice = messageDeleteDialog?.querySelector('[data-message-delete-choice="everyone"]');
  const incomingConversationDeletionDialog = document.getElementById('incomingConversationDeletionDialog');
  const incomingConversationDeletionExpiry = document.getElementById('incomingConversationDeletionExpiry');
  let activeIncomingDeletionRequestId = null;
  const notifiedConversationDeletionRequests = new Set();
  let mediaDrafts = [];
  let pendingDeletionIds = [];
  let messageDeletionInProgress = false;
  let cameraStream = null;
  let cameraRequestId = 0;
  let cameraOpeningRequestId = null;
  let cameraDevices = [];
  let cameraDeviceId = null;
  let capturedCameraFile = null;
  let cameraCapturePreviewUrl = null;
  let cameraMode = 'photo';
  let cameraRecordingSession = null;
  let cameraRecordingTimer = null;
  const cameraUserAgent = navigator.userAgent || '';
  const cameraIsMobile = Boolean(navigator.userAgentData?.mobile)
    || /Android|iPhone|iPad|iPod/i.test(cameraUserAgent);
  const cameraPlatform = /Android/i.test(cameraUserAgent)
    ? 'Android'
    : /Windows/i.test(cameraUserAgent)
      ? 'Windows'
      : /iPhone|iPad|iPod/i.test(cameraUserAgent)
        ? 'iOS'
        : navigator.userAgentData?.platform || navigator.platform || 'Inconnue';
  const cameraBrowser = /Edg(?:A|iOS)?\//i.test(cameraUserAgent)
    ? 'Microsoft Edge'
    : /SamsungBrowser\//i.test(cameraUserAgent)
      ? 'Samsung Internet'
      : /(?:Chrome|CriOS)\//i.test(cameraUserAgent)
        ? 'Google Chrome'
        : /Firefox|FxiOS/i.test(cameraUserAgent)
          ? 'Firefox'
          : /Safari\//i.test(cameraUserAgent)
            ? 'Safari'
            : 'Navigateur inconnu';
  const videoText = (key, fallback, values) => window.I18n?.t(`chat.${key}`, values) || fallback;
  const showMessageDeleteChoices = () => {
    if (messageDeleteChoices) messageDeleteChoices.hidden = false;
    if (messageDeleteEveryoneConfirmation) messageDeleteEveryoneConfirmation.hidden = true;
  };
  const openMessageDeleteDialog = () => {
    if (!messageDeleteDialog) {
      showToast('Le menu de suppression n’est pas disponible.');
      return;
    }
    const selected = getMessages().filter(message => selectedMessageIds.has(String(message.id))
      && !message.deletedForMe && !message.deletedForEveryone);
    if (!selected.length) {
      showToast('Aucun message à supprimer.');
      return;
    }
    pendingDeletionIds = selected.map(message => String(message.id));
    if (messageDeleteCount) {
      messageDeleteCount.textContent = `${selected.length} message${selected.length > 1 ? 's' : ''} sélectionné${selected.length > 1 ? 's' : ''}`;
    }
    if (messageDeleteLocalDescription) {
      const includesPending = selected.some(message => ['queued', 'preparing', 'sending', 'failed'].includes(message.deliveryState));
      messageDeleteLocalDescription.textContent = includesPending
        ? 'Masque ces messages sur cet appareil; les envois en attente seront annulés.'
        : 'Masque ces messages uniquement sur cet appareil.';
    }
    const moduleReady = window.MessageModule?.getState?.()?.ready === true
      && typeof window.MessageModule?.deleteMessage === 'function';
    const canDeleteEveryone = moduleReady && selected.every(canDeleteMessageForEveryone);
    const hasUnsupportedStorage = selected.some(message => Boolean(message.metadata?.bucket || message.metadata?.path)
      && !['image', 'music', 'sticker', 'video'].includes(message.type));
    if (messageDeleteEveryoneChoice) {
      messageDeleteEveryoneChoice.disabled = !canDeleteEveryone;
      messageDeleteEveryoneChoice.hidden = !canDeleteEveryone;
    }
    if (messageDeleteGlobalUnavailable) {
      messageDeleteGlobalUnavailable.hidden = canDeleteEveryone;
      messageDeleteGlobalUnavailable.textContent = !moduleReady
        ? 'La suppression globale nécessite une connexion active au service de messagerie.'
        : hasUnsupportedStorage
          ? 'Le fichier joint n’a pas de référence de stockage prise en charge pour un nettoyage distant sûr.'
          : selected.some(message => Number.isFinite(Number(message.createdAt))
            && Date.now() - Number(message.createdAt) >= 24 * 60 * 60 * 1000)
            ? 'La suppression pour tout le monde n’est disponible que pendant 24 heures après l’envoi.'
            : 'Seuls vos messages déjà envoyés et confirmés peuvent être supprimés pour tout le monde.';
    }
    showMessageDeleteChoices();
    if (!messageDeleteDialog.open) messageDeleteDialog.showModal();
  };
  const executeMessageDeletion = async forEveryone => {
    if (messageDeletionInProgress || !pendingDeletionIds.length) return;
    const ids = [...pendingDeletionIds];
    const selected = getMessages().filter(message => ids.includes(String(message.id))
      && !message.deletedForMe && !message.deletedForEveryone);
    if (selected.length !== ids.length) {
      showToast('La sélection a changé. Vérifiez les messages avant de réessayer.');
      return;
    }
    if (forEveryone && (!(window.MessageModule?.getState?.()?.ready)
      || selected.some(message => !canDeleteMessageForEveryone(message)))) {
      showToast('La suppression globale est indisponible pour un ou plusieurs messages sélectionnés.');
      showMessageDeleteChoices();
      openMessageDeleteDialog();
      return;
    }
    if (forEveryone) {
      try {
        const eligibleIds = await window.MessageModule?.getGlobalDeleteEligibleMessageIds?.(ids);
        if (!Array.isArray(eligibleIds) || eligibleIds.length !== ids.length
          || eligibleIds.some(id => !ids.includes(String(id)))) {
          showToast('La limite de 24 heures a été vérifiée par le serveur. Certains messages ne peuvent plus être supprimés pour tout le monde.');
          showMessageDeleteChoices();
          openMessageDeleteDialog();
          return;
        }
      } catch (error) {
        console.error('Server-side message deletion eligibility failed:', error);
        showToast('La limite de 24 heures n’a pas pu être vérifiée. Aucun message n’a été supprimé.');
        return;
      }
    }
    if (!window.MessageModule?.getState?.()?.ready || !window.MessageModule?.deleteMessage) {
      showToast('La suppression est indisponible tant que la messagerie n’est pas prête.');
      return;
    }

    messageDeletionInProgress = true;
    messageDeleteDialog?.querySelectorAll('button').forEach(button => {
      button.dataset.disabledBeforeDeletion = String(button.disabled);
      button.disabled = true;
    });
    const deletedIds = [];
    let failed = false;
    for (const id of ids) {
      try {
        const deleted = await window.MessageModule.deleteMessage(id, forEveryone);
        if (!deleted) {
          failed = true;
          break;
        }
        deletedIds.push(id);
        selectedMessageIds.delete(id);
      } catch (error) {
        console.warn('Message deletion failed:', error);
        failed = true;
        break;
      }
    }

    const remainingIds = ids.filter(id => !deletedIds.includes(id));
    pendingDeletionIds = remainingIds;
    messageDeletionInProgress = false;
    messageDeleteDialog?.querySelectorAll('button').forEach(button => {
      button.disabled = button.dataset.disabledBeforeDeletion === 'true';
      delete button.dataset.disabledBeforeDeletion;
    });
    if (messageDeleteDialog?.open) messageDeleteDialog.close();
    if (remainingIds.length) {
      syncRenderedMessageSelection();
      updateMessageSelectionControls();
      showToast(failed && !deletedIds.length
        ? forEveryone
          ? 'La suppression globale a échoué. Les messages sont conservés.'
          : 'La suppression locale a échoué. Les messages sont conservés.'
        : `${deletedIds.length} sur ${ids.length} message${ids.length > 1 ? 's' : ''} supprimé${deletedIds.length > 1 ? 's' : ''}. Le reste est conservé et toujours sélectionné.`);
    } else {
      setMessageSelectionMode(false);
      showToast(forEveryone
        ? `${deletedIds.length} message${deletedIds.length > 1 ? 's' : ''} supprimé${deletedIds.length > 1 ? 's' : ''} pour tout le monde.`
        : `${deletedIds.length} message${deletedIds.length > 1 ? 's' : ''} supprimé${deletedIds.length > 1 ? 's' : ''} pour vous.`);
    }
  };

  const setCameraError = message => {
    if (!cameraError) return;
    cameraError.textContent = message;
    cameraError.hidden = !message;
  };
  const setCameraStatus = message => {
    if (!cameraStatus) return;
    cameraStatus.textContent = message;
    cameraStatus.hidden = !message;
  };
  const updateCameraModeControls = () => {
    const hasCapture = Boolean(capturedCameraFile);
    const busy = cameraOpeningRequestId !== null || cameraRecordingSession !== null || hasCapture;
    if (cameraDialog) cameraDialog.dataset.cameraMode = cameraMode;
    cameraModeButtons.forEach(button => {
      const selected = button.dataset.cameraMode === cameraMode;
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = busy;
    });
    if (cameraTitle && !hasCapture) cameraTitle.textContent = cameraMode === 'video' ? 'Mode vidéo' : 'Mode photo';
  };
  const updateCameraControls = () => {
    const isVideoMode = cameraMode === 'video';
    const isRecording = cameraRecordingSession?.recorder?.state === 'recording';
    if (cameraCaptureButton) {
      cameraCaptureButton.hidden = isVideoMode;
      cameraCaptureButton.disabled = !cameraStream || cameraOpeningRequestId !== null;
    }
    if (cameraStartRecordingButton) {
      cameraStartRecordingButton.hidden = !isVideoMode || cameraRecordingSession !== null || Boolean(capturedCameraFile);
      cameraStartRecordingButton.disabled = !cameraStream || cameraOpeningRequestId !== null;
    }
    if (cameraStopRecordingButton) {
      cameraStopRecordingButton.hidden = !isRecording;
      cameraStopRecordingButton.disabled = !isRecording;
    }
    if (cameraRecordingTime) {
      cameraRecordingTime.hidden = !isVideoMode || cameraRecordingSession === null;
    }
    if (cameraSwitchButton) {
      cameraSwitchButton.disabled = cameraRecordingSession !== null || cameraOpeningRequestId !== null;
    }
    if (cameraDeviceSelect) {
      cameraDeviceSelect.disabled = cameraRecordingSession !== null || cameraOpeningRequestId !== null;
    }
    updateCameraModeControls();
  };
  const stopCameraPreview = () => {
    cameraStream?.getTracks?.().forEach(track => track.stop());
    cameraStream = null;
    cameraVideo?.pause?.();
    if (cameraVideo) {
      cameraVideo.srcObject = null;
      cameraVideo.hidden = true;
    }
  };
  const clearCameraCapture = () => {
    capturedCameraFile = null;
    if (cameraCapturePreviewUrl) URL.revokeObjectURL(cameraCapturePreviewUrl);
    cameraCapturePreviewUrl = null;
    if (cameraCapturePreview) {
      cameraCapturePreview.removeAttribute('src');
      cameraCapturePreview.hidden = true;
    }
    if (cameraRecordingPreview) {
      cameraRecordingPreview.pause();
      cameraRecordingPreview.removeAttribute('src');
      cameraRecordingPreview.load?.();
      cameraRecordingPreview.hidden = true;
    }
  };
  const discardCameraRecording = () => {
    const session = cameraRecordingSession;
    if (!session) return;
    session.discarded = true;
    cameraRecordingSession = null;
    if (cameraRecordingTimer !== null) window.clearInterval(cameraRecordingTimer);
    cameraRecordingTimer = null;
    if (session.recorder.state !== 'inactive') {
      try {
        session.recorder.stop();
      } catch (error) {
        console.warn('Camera recording could not be stopped cleanly:', error);
      }
    }
    stopCameraPreview();
    if (cameraRecordingTime) {
      cameraRecordingTime.textContent = '0:00';
      cameraRecordingTime.hidden = true;
    }
    updateCameraControls();
  };
  const resetCameraSession = () => {
    cameraRequestId += 1;
    cameraOpeningRequestId = null;
    discardCameraRecording();
    stopCameraPreview();
    clearCameraCapture();
    cameraDevices = [];
    cameraDeviceId = null;
    if (cameraDeviceSelect) {
      cameraDeviceSelect.replaceChildren();
      cameraDeviceSelect.hidden = true;
    }
    cameraMode = 'photo';
    setCameraError('');
    setCameraStatus('');
    if (cameraPlaceholder) cameraPlaceholder.hidden = false;
    if (cameraLiveControls) cameraLiveControls.hidden = false;
    if (cameraReviewControls) cameraReviewControls.hidden = true;
    if (cameraSwitchButton) cameraSwitchButton.hidden = true;
    if (cameraRecordingTime) cameraRecordingTime.textContent = '0:00';
    if (cameraTitle) cameraTitle.textContent = 'Caméra';
    updateCameraControls();
  };
  const closeCameraDialog = () => {
    resetCameraSession();
    if (cameraDialog?.open) cameraDialog.close();
  };
  const startCameraPreview = async (deviceId = null) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      const error = new Error('navigator.mediaDevices.getUserMedia n’est pas disponible.');
      error.name = 'NotSupportedError';
      setCameraError(getMessageCameraErrorMessage(error.name, window.isSecureContext));
      return;
    }
    if (cameraOpeningRequestId !== null) return;
    const requestId = ++cameraRequestId;
    cameraOpeningRequestId = requestId;
    stopCameraPreview();
    setCameraError('');
    setCameraStatus(cameraMode === 'video' ? 'Connexion à la caméra et au microphone…' : 'Connexion à la caméra…');
    if (cameraPlaceholder) cameraPlaceholder.hidden = false;
    if (cameraSwitchButton) cameraSwitchButton.hidden = true;
    updateCameraControls();
    const video = deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };
    let audioUnavailable = false;
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: cameraMode === 'video', video });
      } catch (error) {
        if (cameraMode !== 'video' || error?.name !== 'NotFoundError') throw error;
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
        audioUnavailable = true;
      }
      if (requestId !== cameraRequestId || !cameraDialog?.open) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      cameraStream = stream;
      if (cameraMode === 'video' && !stream.getAudioTracks?.().length) audioUnavailable = true;
      cameraVideo.srcObject = stream;
      cameraVideo.hidden = false;
      await cameraVideo.play();
      if (requestId !== cameraRequestId || !cameraDialog.open) return;
      if (cameraPlaceholder) cameraPlaceholder.hidden = true;
      const activeDeviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
      cameraDeviceId = activeDeviceId || deviceId || null;
      try {
        cameraDevices = (await navigator.mediaDevices.enumerateDevices())
          .filter(device => device.kind === 'videoinput');
        if (requestId !== cameraRequestId || !cameraDialog.open) return;
        if (cameraSwitchButton) cameraSwitchButton.hidden = cameraDevices.length < 2 || !cameraIsMobile;
        if (cameraDeviceSelect) {
          cameraDeviceSelect.replaceChildren();
          cameraDevices.forEach((device, index) => {
            const option = document.createElement('option');
            option.value = device.deviceId;
            option.textContent = device.label || `Caméra ${index + 1}`;
            cameraDeviceSelect.appendChild(option);
          });
          cameraDeviceSelect.value = cameraDeviceId || '';
          cameraDeviceSelect.hidden = cameraDevices.length < 2 || cameraIsMobile;
          window.CarnetSelectMenus?.refresh(cameraDeviceSelect);
        }
      } catch {
        cameraDevices = [];
        if (cameraSwitchButton) cameraSwitchButton.hidden = true;
        if (cameraDeviceSelect) {
          cameraDeviceSelect.replaceChildren();
          cameraDeviceSelect.hidden = true;
          window.CarnetSelectMenus?.refresh(cameraDeviceSelect);
        }
        setCameraError('L’aperçu fonctionne, mais la liste des caméras n’a pas pu être chargée.');
      }
      if (audioUnavailable) setCameraStatus('Aucun microphone disponible : la vidéo sera enregistrée sans son.');
    } catch (error) {
      if (requestId === cameraRequestId) {
        stopCameraPreview();
        setCameraError(cameraMode === 'video' && error?.name === 'NotAllowedError'
          ? 'Autorisez l’accès à la caméra et au microphone dans les paramètres du site, puis réessayez.'
          : getMessageCameraErrorMessage(error?.name, window.isSecureContext));
      }
    } finally {
      if (cameraOpeningRequestId === requestId) cameraOpeningRequestId = null;
      if (requestId === cameraRequestId && !audioUnavailable) setCameraStatus('');
      updateCameraControls();
    }
  };
  const openMessageCamera = async () => {
    if (!cameraDialog || !cameraVideo) {
      showToast('L’interface caméra n’est pas disponible.');
      return;
    }
    if (cameraDialog.open || cameraStream || cameraOpeningRequestId !== null) return;
    if (attachmentDialog?.open) attachmentDialog.close();
    if (!cameraDialog.open) cameraDialog.showModal();
    cameraMode = 'photo';
    clearCameraCapture();
    if (cameraPlaceholder) cameraPlaceholder.hidden = false;
    if (cameraLiveControls) cameraLiveControls.hidden = false;
    if (cameraReviewControls) cameraReviewControls.hidden = true;
    updateCameraControls();
    setCameraError('');
    if (window.isSecureContext === false) {
      const error = new Error('Contexte non sécurisé : getUserMedia() n’a pas été appelé.');
      error.name = 'SecurityError';
      recordCameraAccessError(error, 'Bloquée avant getUserMedia()');
      setCameraError(getMessageCameraErrorMessage('', false));
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      const error = new Error('navigator.mediaDevices.getUserMedia n’est pas disponible.');
      error.name = 'NotSupportedError';
      recordCameraAccessError(error, 'getUserMedia() indisponible');
      setCameraError(getMessageCameraErrorMessage('NotSupportedError', window.isSecureContext));
      return;
    }
    await startCameraPreview(cameraDeviceId);
  };
  const openMessagePhotos = () => {
    if (!photoInput) {
      showToast('La galerie photo n’est pas disponible.');
      return;
    }
    if (attachmentDialog?.open) attachmentDialog.close();
    photoInput.click();
  };
  const setCameraMode = async mode => {
    if (!['photo', 'video'].includes(mode) || mode === cameraMode
      || cameraOpeningRequestId !== null || cameraRecordingSession || capturedCameraFile) return;
    if (mode === 'video' && !window.MediaRecorder) {
      setCameraError('L’enregistrement vidéo n’est pas disponible dans ce navigateur.');
      return;
    }
    cameraMode = mode;
    setCameraError('');
    updateCameraControls();
    if (cameraDialog?.open) await startCameraPreview(cameraDeviceId);
  };
  const captureCameraPhoto = async () => {
    if (cameraMode !== 'photo' || !cameraStream || !cameraVideo?.videoWidth || !cameraVideo.videoHeight || !cameraCaptureButton) return;
    cameraCaptureButton.disabled = true;
    const requestId = cameraRequestId;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = cameraVideo.videoWidth;
      canvas.height = cameraVideo.videoHeight;
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('La capture photo n’est pas prise en charge par ce navigateur.');
      context.drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('La photo n’a pas pu être créée. Réessayez.');
      if (requestId !== cameraRequestId || !cameraDialog?.open) return;
      const timestamp = Date.now();
      capturedCameraFile = new File([blob], `photo-${timestamp}.jpg`, { type: 'image/jpeg', lastModified: timestamp });
      cameraCapturePreviewUrl = URL.createObjectURL(capturedCameraFile);
      cameraCapturePreview.src = cameraCapturePreviewUrl;
      cameraCapturePreview.hidden = false;
      stopCameraPreview();
      if (cameraPlaceholder) cameraPlaceholder.hidden = true;
      if (cameraLiveControls) cameraLiveControls.hidden = true;
      if (cameraReviewControls) cameraReviewControls.hidden = false;
      if (cameraTitle) cameraTitle.textContent = 'Aperçu de la photo';
      updateCameraControls();
      setCameraError('');
    } catch (error) {
      setCameraError(error?.message || 'La photo n’a pas pu être capturée. Réessayez.');
      updateCameraControls();
    }
  };
  const resumeCameraPreview = async () => {
    clearCameraCapture();
    if (cameraPlaceholder) cameraPlaceholder.hidden = false;
    if (cameraLiveControls) cameraLiveControls.hidden = false;
    if (cameraReviewControls) cameraReviewControls.hidden = true;
    if (cameraTitle) cameraTitle.textContent = cameraMode === 'video' ? 'Mode vidéo' : 'Mode photo';
    updateCameraControls();
    await startCameraPreview(cameraDeviceId);
  };
  const startCameraRecording = () => {
    if (cameraMode !== 'video' || !cameraStream || cameraRecordingSession) return;
    if (!window.MediaRecorder) {
      setCameraError('L’enregistrement vidéo n’est pas disponible dans ce navigateur.');
      return;
    }
    const mimeType = getCameraRecordingMimeType(window.MediaRecorder);
    let recorder;
    try {
      recorder = new window.MediaRecorder(cameraStream, mimeType ? { mimeType } : undefined);
    } catch (error) {
      setCameraError(error?.message || 'Impossible de démarrer l’enregistrement vidéo sur cet appareil.');
      return;
    }
    const session = { recorder, mimeType, chunks: [], startedAt: Date.now(), discarded: false, error: '' };
    cameraRecordingSession = session;
    recorder.addEventListener('dataavailable', event => {
      if (!session.discarded && event.data?.size) session.chunks.push(event.data);
    });
    recorder.addEventListener('error', event => {
      session.error = event.error?.message || 'Une erreur a interrompu l’enregistrement vidéo.';
      if (recorder.state === 'recording') {
        try {
          recorder.stop();
        } catch (error) {
          console.warn('Camera recorder error could not be finalized:', error);
          discardCameraRecording();
          setCameraStatus('');
          setCameraError(session.error);
        }
      }
    });
    recorder.addEventListener('stop', () => {
      if (cameraRecordingSession === session && cameraRecordingTimer !== null) {
        window.clearInterval(cameraRecordingTimer);
        cameraRecordingTimer = null;
      }
      stopCameraPreview();
      if (cameraRecordingSession !== session || session.discarded || !cameraDialog?.open) return;
      cameraRecordingSession = null;
      if (cameraRecordingTime) cameraRecordingTime.hidden = true;
      if (session.error) {
        updateCameraControls();
        setCameraStatus('');
        setCameraError(session.error);
        return;
      }
      try {
        const recordedBlob = new Blob(session.chunks, { type: recorder.mimeType || session.mimeType });
        const actualMimeType = recordedBlob.type || recorder.mimeType || session.mimeType;
        const extension = getCameraRecordingExtension(actualMimeType);
        if (!recordedBlob.size || !extension) {
          updateCameraControls();
          setCameraStatus('');
          setCameraError('Le navigateur a produit un format vidéo non pris en charge. Essayez un autre navigateur.');
          return;
        }
        const normalizedMimeType = String(actualMimeType).toLowerCase().split(';')[0].trim();
        capturedCameraFile = new File(
          [recordedBlob],
          `video-${Date.now()}.${extension}`,
          { type: normalizedMimeType, lastModified: Date.now() }
        );
        cameraCapturePreviewUrl = URL.createObjectURL(capturedCameraFile);
        cameraRecordingPreview.src = cameraCapturePreviewUrl;
        cameraRecordingPreview.hidden = false;
        if (cameraPlaceholder) cameraPlaceholder.hidden = true;
        if (cameraLiveControls) cameraLiveControls.hidden = true;
        if (cameraReviewControls) cameraReviewControls.hidden = false;
        if (cameraTitle) cameraTitle.textContent = 'Aperçu de la vidéo';
        setCameraStatus('');
        updateCameraControls();
        setCameraError('');
      } catch (error) {
        updateCameraControls();
        setCameraStatus('');
        setCameraError(error?.message || 'La vidéo enregistrée n’a pas pu être préparée.');
      }
    });
    try {
      recorder.start();
      if (cameraRecordingTime) {
        const updateDuration = () => {
          cameraRecordingTime.textContent = formatCameraRecordingTime(Date.now() - session.startedAt);
        };
        updateDuration();
        cameraRecordingTimer = window.setInterval(updateDuration, 1000);
      }
      setCameraError('');
      setCameraStatus('Enregistrement vidéo en cours…');
      updateCameraControls();
    } catch (error) {
      session.discarded = true;
      cameraRecordingSession = null;
      if (cameraRecordingTimer !== null) window.clearInterval(cameraRecordingTimer);
      cameraRecordingTimer = null;
      updateCameraControls();
      setCameraError(error?.message || 'L’enregistrement vidéo n’a pas pu démarrer.');
    }
  };
  const stopCameraRecording = () => {
    const recorder = cameraRecordingSession?.recorder;
    if (!recorder || recorder.state !== 'recording') return;
    setCameraStatus('Préparation de l’aperçu vidéo…');
    if (cameraStopRecordingButton) cameraStopRecordingButton.disabled = true;
    try {
      recorder.stop();
    } catch (error) {
      discardCameraRecording();
      setCameraStatus('');
      setCameraError(error?.message || 'L’enregistrement vidéo n’a pas pu être arrêté.');
    }
  };
  const switchCamera = async () => {
    if (cameraDevices.length < 2 || cameraRecordingSession) return;
    const activeId = cameraStream?.getVideoTracks?.()[0]?.getSettings?.().deviceId || cameraDeviceId;
    const activeIndex = cameraDevices.findIndex(device => device.deviceId === activeId);
    const nextDevice = cameraDevices[(activeIndex + 1 + cameraDevices.length) % cameraDevices.length];
    cameraDeviceId = nextDevice?.deviceId || null;
    await startCameraPreview(cameraDeviceId);
  };
  cameraDialog?.addEventListener('close', () => {
    if (!cameraDialog.open) resetCameraSession();
  });

  const clearMediaDrafts = () => {
    mediaDrafts.forEach(draft => URL.revokeObjectURL(draft.previewUrl));
    mediaDrafts = [];
    if (mediaDraftList) mediaDraftList.replaceChildren();
    if (mediaDraftPanel) mediaDraftPanel.hidden = true;
  };
  const renderMediaDrafts = () => {
    if (!mediaDraftList || !mediaDraftPanel) return;
    mediaDraftList.replaceChildren();
    mediaDraftPanel.hidden = mediaDrafts.length === 0;
    mediaDrafts.forEach(draft => {
      const item = document.createElement('article');
      item.className = 'message-media-draft-item';
      if (draft.type === 'image') {
        const image = document.createElement('img');
        image.src = draft.previewUrl;
        image.alt = draft.file.name;
        item.appendChild(image);
      } else if (draft.type === 'video') {
        const video = document.createElement('video');
        video.controls = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.src = draft.previewUrl;
        video.setAttribute('aria-label', `Lire ${draft.file.name} avant l’envoi`);
        item.appendChild(video);
      } else {
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = 'metadata';
        audio.src = draft.previewUrl;
        audio.setAttribute('aria-label', `Écouter ${draft.file.name} avant l’envoi`);
        item.appendChild(audio);
      }
      const name = document.createElement('span');
      name.className = 'message-media-draft-name';
      const size = `${(draft.file.size / (1024 * 1024)).toFixed(1)} Mio`;
      const videoDuration = draft.type === 'video' ? ` · ${Math.floor(draft.duration / 60)}:${String(Math.floor(draft.duration % 60)).padStart(2, '0')}` : '';
      name.textContent = `${draft.type === 'image' ? 'Photo' : draft.type === 'video' ? videoText('video', 'Vidéo') : 'Musique'} · ${draft.file.name} · ${size}${videoDuration}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'message-media-draft-remove';
      remove.textContent = 'Retirer';
      remove.setAttribute('aria-label', `Retirer ${draft.file.name}`);
      remove.addEventListener('click', () => {
        URL.revokeObjectURL(draft.previewUrl);
        mediaDrafts = mediaDrafts.filter(itemDraft => itemDraft.id !== draft.id);
        renderMediaDrafts();
      });
      item.append(name, remove);
      mediaDraftList.appendChild(item);
    });
  };
  const addMediaDrafts = (files, type) => {
    const allowedExtensions = type === 'image'
      ? ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif']
      : ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'];
    const limit = type === 'image' ? 50 * 1024 * 1024 : 100 * 1024 * 1024;
    const acceptedTypes = type === 'image'
      ? ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif']
      : null;
    const addedDrafts = [];
    Array.from(files || []).forEach(file => {
      const extension = file.name.split('.').pop().toLowerCase();
      const valid = type === 'image'
        ? acceptedTypes.includes(file.type) || allowedExtensions.includes(extension)
        : file.type.startsWith('audio/') || allowedExtensions.includes(extension);
      if (!valid || !file.size || file.size > limit) {
        showToast(!valid ? `Format non pris en charge : ${file.name}` : `${file.name} dépasse la limite de ${type === 'image' ? '50' : '100'} Mio.`);
        return;
      }
      const draft = {
        id: `draft-${Date.now()}-${++messageMediaDraftSequence}`,
        file,
        type,
        previewUrl: URL.createObjectURL(file)
      };
      mediaDrafts.push(draft);
      addedDrafts.push(draft);
    });
    renderMediaDrafts();
    return addedDrafts;
  };

  const addVideoDrafts = async files => {
    const selected = Array.from(files || []);
    const addedDrafts = [];
    for (const file of selected) {
      if (mediaDrafts.filter(draft => draft.type === 'video').length >= 3) {
        showToast(videoText('videoBatchCount', 'Vous pouvez préparer au maximum 3 vidéos à la fois.'));
        continue;
      }
      const currentTotal = mediaDrafts.filter(draft => draft.type === 'video').reduce((total, draft) => total + draft.file.size, 0);
      const mimeType = String(file?.type || '').toLowerCase().split(';')[0];
      const extension = String(file?.name || '').split('.').pop().toLowerCase();
      const mimeSupported = mimeType === 'video/mp4' || mimeType === 'video/webm';
      const extensionMatches = (mimeType === 'video/mp4' && extension === 'mp4') || (mimeType === 'video/webm' && extension === 'webm');
      if (!mimeSupported || !extensionMatches) {
        showToast(videoText('videoUnsupported', 'Choisissez un MP4 ou WebM reconnu par ce navigateur.'));
        continue;
      }
      if (!file.size || file.size > 25 * 1024 * 1024) {
        showToast(videoText('videoTooLarge', 'Chaque vidéo doit peser au maximum 25 Mio.'));
        continue;
      }
      if (currentTotal + file.size > 50 * 1024 * 1024) {
        showToast(videoText('videoBatchSize', 'La sélection de vidéos dépasse la limite totale de 50 Mio.'));
        continue;
      }
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const support = video.canPlayType(mimeType);
      if (!support) {
        showToast(videoText('videoBrowser', `Ce navigateur ne déclare pas la lecture de ${extension.toUpperCase()}.`, { format: extension.toUpperCase() }));
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      const duration = await new Promise(resolve => {
        let settled = false;
        const finish = value => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          video.removeAttribute('src');
          video.load?.();
          resolve(value);
        };
        const timeout = window.setTimeout(() => finish(null), 10000);
        video.addEventListener('loadedmetadata', () => finish(Number.isFinite(video.duration) ? video.duration : null), { once: true });
        video.addEventListener('error', () => finish(null), { once: true });
        video.src = previewUrl;
      });
      if (!Number.isFinite(duration) || duration <= 0) {
        URL.revokeObjectURL(previewUrl);
        showToast(videoText('videoMetadata', `Impossible de lire les métadonnées de ${file.name}. Le format ou le codec n’est peut-être pas pris en charge.`, { name: file.name }));
        continue;
      }
      if (duration > 90) {
        URL.revokeObjectURL(previewUrl);
        showToast(videoText('videoTooLong', 'Chaque vidéo doit durer au maximum 90 secondes.'));
        continue;
      }
      const draft = {
        id: `draft-${Date.now()}-${++messageMediaDraftSequence}`,
        file,
        type: 'video',
        duration,
        previewUrl
      };
      mediaDrafts.push(draft);
      addedDrafts.push(draft);
    }
    renderMediaDrafts();
    return addedDrafts;
  };

  document.getElementById('openMessageAttachments')?.addEventListener('click', () => {
    if (!attachmentDialog?.open) attachmentDialog?.showModal();
  });
  const chooseMessagePhotosButton = document.getElementById('chooseMessagePhotos');
  document.getElementById('chooseMessageMusic')?.addEventListener('click', () => {
    attachmentDialog?.close();
    musicInput?.click();
  });
  document.getElementById('chooseMessageVideos')?.addEventListener('click', () => {
    attachmentDialog?.close();
    videoInput?.click();
  });
  const chooseMessageCameraButton = document.getElementById('chooseMessageCamera');
  if (!bindMessageAttachmentAction(chooseMessagePhotosButton, openMessagePhotos)) {
    console.error('The message Photos button is unavailable; its action was not bound.');
  }
  if (!bindMessageAttachmentAction(chooseMessageCameraButton, () => { void openMessageCamera(); })) {
    console.error('The message Camera button is unavailable; its action was not bound.');
  }
  cameraModeButtons.forEach(button => {
    button.addEventListener('click', () => { void setCameraMode(button.dataset.cameraMode); });
  });
  closeCameraButton?.addEventListener('click', closeCameraDialog);
  cameraDialog?.addEventListener('click', event => {
    if (event.target === cameraDialog) closeCameraDialog();
  });
  cameraDialog?.addEventListener('cancel', event => {
    event.preventDefault();
    closeCameraDialog();
  });
  cameraSwitchButton?.addEventListener('click', () => { void switchCamera(); });
  cameraDeviceSelect?.addEventListener('change', () => {
    const selectedDeviceId = cameraDeviceSelect.value;
    if (!selectedDeviceId || selectedDeviceId === cameraDeviceId) return;
    cameraDeviceId = selectedDeviceId;
    void startCameraPreview(selectedDeviceId);
  });
  cameraCaptureButton?.addEventListener('click', () => { void captureCameraPhoto(); });
  cameraStartRecordingButton?.addEventListener('click', startCameraRecording);
  cameraStopRecordingButton?.addEventListener('click', stopCameraRecording);
  cameraRetakeButton?.addEventListener('click', () => { void resumeCameraPreview(); });
  cameraCancelButton?.addEventListener('click', closeCameraDialog);
  attachmentDialog?.addEventListener('click', event => {
    if (event.target === attachmentDialog) attachmentDialog.close();
  });
  photoInput?.addEventListener('change', () => {
    addMediaDrafts(photoInput.files, 'image');
    photoInput.value = '';
  });
  musicInput?.addEventListener('change', () => {
    addMediaDrafts(musicInput.files, 'music');
    musicInput.value = '';
  });
  videoInput?.addEventListener('change', () => {
    void addVideoDrafts(videoInput.files);
    videoInput.value = '';
  });
  document.getElementById('cancelMessageMediaDrafts')?.addEventListener('click', clearMediaDrafts);
  const sendMediaDrafts = async (draftsToSend = [...mediaDrafts]) => {
    if (!draftsToSend.length || !mediaDraftSendButton || mediaDraftSendButton.disabled) return;
    mediaDraftSendButton.disabled = true;
    const failed = [];
    try {
      for (const draft of [...draftsToSend]) {
        if (!mediaDrafts.some(item => item.id === draft.id)) continue;
        const result = await window.MessageModule?.sendMediaFiles?.(
          [draft.file],
          draft.type,
          activeReplyMessageId,
          draft.type === 'video' ? [draft.duration] : []
        );
        if (result?.messages?.length) {
          URL.revokeObjectURL(draft.previewUrl);
          mediaDrafts = mediaDrafts.filter(item => item.id !== draft.id);
        } else {
          const errorMessage = result?.errors?.[0]?.error;
          failed.push(draft.type === 'video' && !errorMessage
            ? window.I18n?.t('chat.videoSendFailed', { name: draft.file.name }) || `Impossible d’envoyer ${draft.file.name}.`
            : `${draft.file.name}: ${errorMessage || 'envoi indisponible'}`);
        }
      }
    } catch (error) {
      const failedVideo = draftsToSend.find(draft => draft.type === 'video');
      failed.push(failedVideo
        ? window.I18n?.t('chat.videoSendFailed', { name: failedVideo.file.name }) || `Impossible d’envoyer ${failedVideo.file.name}.`
        : String(error?.message || error));
    } finally {
      mediaDraftSendButton.disabled = false;
      renderMediaDrafts();
    }
    if (failed.length) {
      const hasFailedVideo = mediaDrafts.some(draft => draft.type === 'video');
      showToast(hasFailedVideo ? failed.join(' · ') : `Certains fichiers restent à envoyer. ${failed.join(' · ')}`);
    }
    else {
      activeReplyMessageId = null;
      showToast(navigator.onLine === false ? 'Fichier(s) enregistré(s), en attente de connexion.' : 'Fichier(s) ajouté(s) à la conversation.');
    }
  };
  mediaDraftSendButton?.addEventListener('click', () => { void sendMediaDrafts(); });
  const sendCameraCapture = async () => {
    if (!capturedCameraFile) return;
    if (mediaDraftSendButton?.disabled) {
      setCameraError('Un envoi est déjà en cours. Attendez qu’il se termine, puis réessayez.');
      return;
    }
    const isVideo = capturedCameraFile.type.startsWith('video/');
    const [draft] = isVideo
      ? await addVideoDrafts([capturedCameraFile])
      : addMediaDrafts([capturedCameraFile], 'image');
    if (!draft) return;
    closeCameraDialog();
    mediaDraftPanel?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    await sendMediaDrafts([draft]);
  };
  cameraSendButton?.addEventListener('click', () => { void sendCameraCapture(); });

  const updateVoiceButton = () => updateMessageSendButtonMode(composer);
  const formatVoiceDuration = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const finishVoiceAction = () => {
    resumeMusicAfterVoice();
  };
  const stopVoiceTracks = () => {
    voiceRecorderStream?.getTracks?.().forEach(track => track.stop());
    voiceRecorderStream = null;
  };
  const cancelVoiceDraft = () => {
    if (voiceRecorder?.state === 'recording') {
      voiceRecordingCancelled = true;
      voiceRecorder.stop();
    }
    voiceDraft = null;
    if (voiceRecorderTimer) window.clearInterval(voiceRecorderTimer);
    voiceRecorderTimer = null;
    if (voiceRecordingPanel) voiceRecordingPanel.hidden = true;
    if (voiceRecordingPreview) voiceRecordingPreview.removeAttribute('src');
    if (composer) composer.disabled = false;
    stopVoiceTracks();
    finishVoiceAction();
    updateVoiceButton();
  };
  const blobToDataUrl = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Lecture audio impossible.'));
    reader.readAsDataURL(blob);
  });
  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      showToast('L’enregistrement vocal n’est pas disponible dans ce navigateur.');
      return;
    }
    btn.disabled = true;
    try {
      voiceRecorderStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find(type => window.MediaRecorder.isTypeSupported?.(type));
      voiceRecorder = new window.MediaRecorder(voiceRecorderStream, mimeType ? { mimeType, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 });
      voiceRecorderChunks = [];
      voiceRecordingCancelled = false;
      voiceRecorderStartedAt = Date.now();
      voiceRecorder.addEventListener('dataavailable', event => { if (event.data?.size) voiceRecorderChunks.push(event.data); });
      voiceRecorder.addEventListener('stop', async () => {
        if (voiceRecorderTimer) window.clearInterval(voiceRecorderTimer);
        voiceRecorderTimer = null;
        stopVoiceTracks();
        if (voiceRecordingCancelled) { finishVoiceAction(); btn.disabled = false; return; }
        const blob = new Blob(voiceRecorderChunks, { type: voiceRecorder.mimeType || mimeType || 'audio/webm' });
        if (!blob.size) {
          if (voiceRecordingPanel) voiceRecordingPanel.hidden = true;
          if (composer) composer.disabled = false;
          showToast('Aucun son n’a été enregistré.');
          finishVoiceAction();
          btn.disabled = false;
          updateVoiceButton();
          return;
        }
        if (blob.size > 600 * 1024) {
          if (voiceRecordingPanel) voiceRecordingPanel.hidden = true;
          if (composer) composer.disabled = false;
          voiceRecorderChunks = [];
          showToast('Cette note est trop longue pour l’envoi fiable. Enregistrez un extrait plus court.');
          finishVoiceAction();
          btn.disabled = false;
          updateVoiceButton();
          return;
        }
        try {
          const src = await blobToDataUrl(blob);
          const voice = { src, mimeType: blob.type || mimeType || 'audio/webm', duration: Math.max(1, Math.round((Date.now() - voiceRecorderStartedAt) / 1000)) };
          if (voiceRecordingDuration) voiceRecordingDuration.textContent = 'Enregistrement vocal en cours d’envoi…';
          btn.dataset.mode = 'voice-sending';
          btn.setAttribute('aria-label', 'Envoi de la note vocale');
          btn.title = 'Envoi de la note vocale';
          await sendVoicePayload(voice);
        } catch (error) {
          console.warn('Could not prepare the voice note preview:', error);
          showToast('Impossible d’enregistrer ou de mettre la note en attente. Réessayez.');
          finishVoiceAction();
          if (composer) composer.disabled = false;
          if (voiceRecordingPanel) voiceRecordingPanel.hidden = true;
          btn.disabled = false;
          updateVoiceButton();
        }
      });
      voiceRecorder.start(250);
      if (activeVoicePlaybackAudio) {
        const previousVoiceAudio = activeVoicePlaybackAudio;
        activeVoicePlaybackAudio = null;
        setMessageVoiceVisualState(previousVoiceAudio, false);
        previousVoiceAudio.pause();
      }
      pauseMusicForVoice();
      if (voiceRecordingPanel) voiceRecordingPanel.hidden = false;
      if (voiceRecordingDuration) voiceRecordingDuration.textContent = 'Enregistrement · 0:00';
      if (composer) composer.disabled = true;
      btn.textContent = '■';
      btn.disabled = false;
      btn.setAttribute('aria-label', 'Arrêter l’enregistrement');
      btn.title = 'Arrêter l’enregistrement';
      btn.dataset.mode = 'recording';
      voiceRecorderTimer = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - voiceRecorderStartedAt) / 1000);
        if (voiceRecordingDuration) voiceRecordingDuration.textContent = `Enregistrement · ${formatVoiceDuration(elapsed)}`;
        if (elapsed >= 45 && voiceRecorder?.state === 'recording') {
          btn.disabled = true;
          voiceRecorder.stop();
          showToast('La durée maximale de 45 secondes est atteinte. Envoi de la note…');
        }
      }, 250);
    } catch (error) {
      stopVoiceTracks();
      btn.disabled = false;
      console.warn('Could not start voice recording:', error);
      showToast('Autorisez le microphone pour enregistrer une note vocale.');
    }
  };

  const sendVoicePayload = async voice => {
    const messageState = window.MessageModule?.getState?.();
    if (!messageState?.conversationId) {
      voiceDraft = voice;
      if (voiceRecordingPreview) voiceRecordingPreview.src = voice.src;
      if (voiceRecordingPanel) voiceRecordingPanel.hidden = false;
      if (composer) composer.disabled = true;
      finishVoiceAction();
      showToast(window.I18n?.t('profile.pairRequired') || 'Vous devez d’abord lier votre compte à votre partenaire.');
      btn.disabled = false;
      updateVoiceButton();
      return false;
    }
    btn.disabled = true;
    try {
      const result = await window.MessageModule.sendVoiceMessage(voice.src, voice.mimeType, voice.duration, activeReplyMessageId);
      if (!result?.saved) {
        voiceDraft = voice;
        if (voiceRecordingPreview) voiceRecordingPreview.src = voice.src;
        if (voiceRecordingPanel) voiceRecordingPanel.hidden = false;
        if (composer) composer.disabled = true;
        showToast('La note reste prête à être réessayée.');
        return false;
      }
      voiceDraft = null;
      if (voiceRecordingPanel) voiceRecordingPanel.hidden = true;
      if (voiceRecordingPreview) voiceRecordingPreview.removeAttribute('src');
      if (composer) composer.disabled = false;
      activeReplyMessageId = null;
      updateComposerState();
      const currentState = window.MessageModule.getState();
      showToast(result.status === 'sent'
        ? 'Note vocale envoyée.'
        : currentState.offlineReadOnly || navigator.onLine === false
          ? 'Note vocale enregistrée. En attente de connexion pour l’envoi.'
          : 'Note vocale enregistrée. Synchronisation en cours…');
      return true;
    } catch (error) {
      console.warn('Failed to send voice note:', error);
      voiceDraft = voice;
      if (voiceRecordingPreview) voiceRecordingPreview.src = voice.src;
      if (voiceRecordingPanel) voiceRecordingPanel.hidden = false;
      if (composer) composer.disabled = true;
      showToast('Impossible d’envoyer la note. Elle reste prête à être réessayée.');
      return false;
    } finally {
      finishVoiceAction();
      btn.disabled = false;
      updateVoiceButton();
    }
  };
  voiceRecordingCancel?.addEventListener('click', cancelVoiceDraft);

  document.getElementById('messagesBackBtn')?.addEventListener('click', () => {
    navigateBackInApp();
  });

  if (btn) {
    btn.addEventListener('click', async () => {
      if (voiceRecorder?.state === 'recording') {
        btn.disabled = true;
        voiceRecorder.stop();
        return;
      }
      if (voiceDraft) {
        await sendVoicePayload(voiceDraft);
        return;
      }
      const messageState = window.MessageModule?.getState?.();
      if (!messageState?.conversationId) {
        showToast(window.I18n?.t('profile.pairRequired') || 'Vous devez d\'abord lier votre compte à votre partenaire.');
        return;
      }
      if (composer?.value.trim()) {
        try {
          await sendTextMessage(composer.value);
        } catch (error) {
          console.warn('Failed to send message', error);
          showToast(window.I18n?.t('profile.sendFailed') || 'Impossible d\'envoyer le message.');
        }
      } else {
        await startVoiceRecording();
      }
    });
  }

  let lastComposerKeyboardActivity = 0;
  let composerIsComposing = false;
  let composerPress = null;
  let composerLongPressTimer = null;
  let composerQuickMenuCloseTimer = null;
  let composerClickSuppressionUntil = 0;
  let lastCameraGestureAt = 0;
  const composerTapState = { count: 0, startedAt: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
  const clearComposerLongPress = () => {
    if (composerLongPressTimer) window.clearTimeout(composerLongPressTimer);
    composerLongPressTimer = null;
  };
  const resetComposerTaps = () => {
    composerTapState.count = 0;
    composerTapState.startedAt = 0;
    composerTapState.lastAt = 0;
  };
  const openComposerCamera = () => {
    const now = Date.now();
    if (now - lastCameraGestureAt < 500) return;
    lastCameraGestureAt = now;
    clearComposerLongPress();
    composerPress = null;
    resetComposerTaps();
    composer?.blur();
    void openMessageCamera();
  };
  const isComposerPointInside = press => {
    const rect = composer.getBoundingClientRect();
    return press.currentX >= rect.left && press.currentX <= rect.right
      && press.currentY >= rect.top && press.currentY <= rect.bottom;
  };
  const closeComposerQuickMenu = (animate = false) => {
    if (!composerQuickMenu || composerQuickMenu.hidden) return;
    if (composerQuickMenuCloseTimer) {
      window.clearTimeout(composerQuickMenuCloseTimer);
      composerQuickMenuCloseTimer = null;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) animate = false;
    if (!animate) {
      setComposerQuickActionMenuOpen(composerArea, composerControls, composerQuickMenu, false);
      return;
    }
    composerQuickMenu.classList.add('is-closing');
    composerQuickMenu.toggleAttribute('inert', true);
    composerQuickMenu.setAttribute('aria-hidden', 'true');
    composerQuickMenuCloseTimer = window.setTimeout(() => {
      composerQuickMenuCloseTimer = null;
      setComposerQuickActionMenuOpen(composerArea, composerControls, composerQuickMenu, false);
    }, 160);
  };
  window.CarnetComposer = Object.freeze({
    closeQuickMenu: () => closeComposerQuickMenu(false)
  });
  const openComposerQuickMenu = () => {
    const press = composerPress;
    if (!press || press.moved || press.longPressTriggered) return;
    if (!composerQuickMenu || !composerArea || !composerControls) {
      console.error('The message composer quick-action menu is unavailable.');
      return;
    }
    if (!composerQuickMenu.hidden
      || !isComposerPointInside(press)
      || !canUseComposerGesture(composer, lastComposerKeyboardActivity, Date.now(), composerIsComposing)
      || (voiceRecordingPanel && !voiceRecordingPanel.hidden)
      || (mediaDraftPanel && !mediaDraftPanel.hidden)) return;
    if (!setComposerQuickActionMenuOpen(composerArea, composerControls, composerQuickMenu, true)) {
      console.error('The message composer quick-action menu is unavailable.');
      return;
    }
    press.longPressTriggered = true;
    composerClickSuppressionUntil = Date.now() + 700;
    resetComposerTaps();
    clearComposerLongPress();
    composer.blur();
    composerQuickMenu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  };
  const showClipboardUnavailable = () => {
    composer?.focus({ preventScroll: true });
    showToast(window.I18n?.t?.('chat.clipboardUnavailable')
      || 'Le collage direct est indisponible. Utilisez l’icône Presse-papiers de Gboard ou le raccourci Coller du clavier.');
  };
  const pasteFromComposerClipboard = async () => {
    let clipboardRead;
    try {
      clipboardRead = readComposerClipboardText(navigator.clipboard);
    } catch (error) {
      closeComposerQuickMenu();
      console.warn('Cannot access the clipboard for message paste:', error);
      showClipboardUnavailable();
      return;
    }

    closeComposerQuickMenu();
    let text;
    try {
      text = await clipboardRead;
    } catch (error) {
      console.warn('Cannot read clipboard text for message paste:', error);
      showClipboardUnavailable();
      return;
    }
    if (typeof text !== 'string') {
      console.error('The clipboard returned a non-text value for message paste.');
      showClipboardUnavailable();
      return;
    }
    if (text.length === 0) {
      composer?.focus({ preventScroll: true });
      showToast(window.I18n?.t?.('chat.clipboardEmpty') || 'Aucun texte à coller dans le presse-papiers.');
      return;
    }
    if (!insertTextAtComposerSelection(composer, text)) {
      console.error('Clipboard text could not be inserted into the message composer.');
      showClipboardUnavailable();
    }
  };

  if (composer) {
    document.addEventListener('pointerdown', event => {
      if (event.target === composer) return;
      resetComposerTaps();
      if (composerPress && composerPress.pointerId !== event.pointerId) {
        composerPress.moved = true;
        clearComposerLongPress();
      }
    }, true);
    composer.addEventListener('pointerdown', event => {
      if (event.target !== composer || event.isPrimary === false || event.button > 0) return;
      clearComposerLongPress();
      const press = {
        pointerId: event.pointerId,
        pointerType: event.pointerType || 'mouse',
        startedAt: Date.now(),
        startX: event.clientX,
        startY: event.clientY,
        currentX: event.clientX,
        currentY: event.clientY,
        moved: false,
        longPressTriggered: false
      };
      composerPress = press;
      if (!canUseComposerGesture(composer, lastComposerKeyboardActivity, Date.now(), composerIsComposing)) return;
      composerLongPressTimer = window.setTimeout(() => {
        if (composerPress === press) openComposerQuickMenu();
      }, 540);
    });
    document.addEventListener('pointermove', event => {
      if (!composerPress || composerPress.pointerId !== event.pointerId) return;
      composerPress.currentX = event.clientX;
      composerPress.currentY = event.clientY;
      if (Math.hypot(event.clientX - composerPress.startX, event.clientY - composerPress.startY) > 12) {
        composerPress.moved = true;
        clearComposerLongPress();
        resetComposerTaps();
      }
    }, true);
    document.addEventListener('pointerup', event => {
      if (!composerPress || composerPress.pointerId !== event.pointerId) return;
      const press = composerPress;
      composerPress = null;
      clearComposerLongPress();
      press.currentX = event.clientX;
      press.currentY = event.clientY;
      if (Math.hypot(press.currentX - press.startX, press.currentY - press.startY) > 12) press.moved = true;
      if (press.longPressTriggered) {
        event.preventDefault();
        return;
      }
      if (!isComposerPointInside(press) || press.moved || Date.now() - press.startedAt > 400
        || !canUseComposerGesture(composer, lastComposerKeyboardActivity, Date.now(), composerIsComposing)) {
        resetComposerTaps();
        return;
      }
      if (registerComposerTripleTap(composerTapState, event, Date.now())) {
        event.preventDefault();
        openComposerCamera();
      }
    }, true);
    document.addEventListener('pointercancel', event => {
      if (!composerPress || composerPress.pointerId !== event.pointerId) return;
      clearComposerLongPress();
      composerPress = null;
      resetComposerTaps();
    }, true);
    composer.addEventListener('contextmenu', event => {
      if (composerQuickMenu && !composerQuickMenu.hidden) {
        event.preventDefault();
        return;
      }
      if (!composerPress || composerPress.pointerType === 'mouse') return;
      if (!canUseComposerGesture(composer, lastComposerKeyboardActivity, Date.now(), composerIsComposing)) return;
      openComposerQuickMenu();
      if (composerPress?.longPressTriggered) event.preventDefault();
    });
    composer.addEventListener('click', event => {
      if (Date.now() < composerClickSuppressionUntil) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    });
    composer.addEventListener('compositionstart', () => {
      composerIsComposing = true;
      clearComposerLongPress();
      closeComposerQuickMenu();
    });
    composer.addEventListener('compositionend', () => { composerIsComposing = false; });
    composer.addEventListener('keydown', async (event) => {
      lastComposerKeyboardActivity = Date.now();
      resetComposerTaps();
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        try {
          await sendTextMessage(composer.value);
        } catch (error) {
          console.warn('Failed to send message', error);
          showToast(window.I18n?.t('profile.sendFailed') || 'Impossible d\'envoyer le message.');
        }
      }
    });
    composer.addEventListener('input', () => {
      if (composer.value.length > 0) closeComposerQuickMenu();
      resizeMessageComposer(composer);
      updateVoiceButton();
    });
    composer.addEventListener('focus', () => {
      requestAnimationFrame(() => composer.scrollIntoView({ block: 'nearest' }));
    });
  }
  composerPasteButton?.addEventListener('click', () => { void pasteFromComposerClipboard(); });
  composerStickersButton?.addEventListener('click', () => {
    closeComposerQuickMenu();
    const stickerTrigger = document.getElementById('chooseMessageStickers');
    if (stickerTrigger) {
      stickerTrigger.click();
    } else {
      console.error('The message sticker picker trigger is unavailable.');
      showToast(window.I18n?.t?.('chat.stickersUnavailable') || 'Le sélecteur de stickers est indisponible.');
    }
  });
  composerQuickMenu?.addEventListener('click', event => {
    if (event.target === composerQuickMenu) closeComposerQuickMenu(true);
  });
  composerQuickMenu?.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    closeComposerQuickMenu(true);
  });
  document.addEventListener('pointerdown', event => {
    if (!composerQuickMenu || composerQuickMenu.hidden || composerQuickMenu.contains(event.target)) return;
    closeComposerQuickMenu(true);
  }, true);
  updateVoiceButton();

  const updateMessagesViewportHeight = () => {
    const viewport = window.visualViewport;
    document.documentElement.style.setProperty('--messages-visual-height', `${viewport?.height || window.innerHeight}px`);
    document.documentElement.style.setProperty('--messages-visual-offset-top', `${viewport?.offsetTop || 0}px`);
  };
  updateMessagesViewportHeight();
  window.visualViewport?.addEventListener('resize', updateMessagesViewportHeight);
  window.visualViewport?.addEventListener('scroll', updateMessagesViewportHeight);
  window.addEventListener('resize', updateMessagesViewportHeight);

  if (search) {
    search.addEventListener('input', (e) => renderMessages(e.target.value));
  }

  emojiButtons.forEach(button => {
    button.addEventListener('click', () => {
      if (composer) {
        composer.value += button.dataset.emoji || '';
        resizeMessageComposer(composer);
        updateMessageSendButtonMode(composer);
        composer.focus();
      }
      button.closest('.message-emoji-picker')?.removeAttribute('open');
    });
  });

  filterButtons.forEach(button => {
    button.addEventListener('click', () => {
      activeMessageView = button.dataset.view || 'all';
      filterButtons.forEach(item => item.classList.toggle('active', item === button));
      renderMessages(search?.value || '');
    });
  });

  let actionTooltipTimer = null;
  let actionTooltipHideTimer = null;
  let pressedActionButton = null;
  let pressedActionPointerId = null;
  let pressStartPoint = null;
  let actionTooltipShownForPress = false;
  let suppressedActionClick = null;
  const clearActionTooltipTimer = () => {
    if (actionTooltipTimer) window.clearTimeout(actionTooltipTimer);
    actionTooltipTimer = null;
  };
  const showActionTooltip = button => {
    hideMessageSelectionActionTooltip();
    const tooltip = document.createElement('span');
    tooltip.id = 'messageSelectionActionTooltip';
    tooltip.className = 'message-selection-action-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.textContent = button.dataset.tooltip || button.getAttribute('aria-label') || '';
    document.body.appendChild(tooltip);
    button.setAttribute('aria-describedby', tooltip.id);
    const rect = button.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - tooltip.offsetWidth - 8, rect.left + rect.width / 2 - tooltip.offsetWidth / 2));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(8, rect.top - tooltip.offsetHeight - 8)}px`;
    if (actionTooltipHideTimer) window.clearTimeout(actionTooltipHideTimer);
    actionTooltipHideTimer = window.setTimeout(() => {
      if (tooltip.isConnected) tooltip.remove();
      button.removeAttribute('aria-describedby');
      actionTooltipHideTimer = null;
    }, 1500);
  };

  messageDeleteDialog?.querySelectorAll('[data-message-delete-choice]').forEach(button => {
    button.addEventListener('click', () => {
      if (button.disabled) return;
      if (button.dataset.messageDeleteChoice === 'me') {
        void executeMessageDeletion(false);
      } else {
        if (messageDeleteChoices) messageDeleteChoices.hidden = true;
        if (messageDeleteEveryoneConfirmation) messageDeleteEveryoneConfirmation.hidden = false;
      }
    });
  });
  document.getElementById('confirmMessageDeleteEveryone')?.addEventListener('click', () => {
    void executeMessageDeletion(true);
  });
  document.getElementById('backMessageDeleteChoices')?.addEventListener('click', showMessageDeleteChoices);
  document.getElementById('cancelMessageDelete')?.addEventListener('click', () => messageDeleteDialog?.close());
  document.getElementById('closeMessageDelete')?.addEventListener('click', () => messageDeleteDialog?.close());
  messageDeleteDialog?.addEventListener('click', event => {
    if (event.target === messageDeleteDialog) messageDeleteDialog.close();
  });
  messageDeleteDialog?.addEventListener('cancel', event => {
    if (messageDeletionInProgress) event.preventDefault();
  });
  messageDeleteDialog?.addEventListener('close', () => {
    if (messageDeletionInProgress) return;
    pendingDeletionIds = [];
    showMessageDeleteChoices();
  });

  const updateIncomingConversationDeletionRequest = requests => {
    const state = window.MessageModule?.getState?.();
    const pending = (requests || []).find(request => request.status === 'pending'
      && request.recipient_id === state?.userId);
    if (!pending) {
      if (incomingConversationDeletionDialog?.open) incomingConversationDeletionDialog.close();
      activeIncomingDeletionRequestId = null;
      return;
    }
    activeIncomingDeletionRequestId = String(pending.id);
    if (!notifiedConversationDeletionRequests.has(activeIncomingDeletionRequestId)) {
      notifiedConversationDeletionRequests.add(activeIncomingDeletionRequestId);
      void window.NotificationCenter?.showConversationDeletionRequest?.(pending);
    }
    if (incomingConversationDeletionExpiry) {
      const expiry = formatConversationDeletionExpiry(pending.expires_at);
      incomingConversationDeletionExpiry.textContent = expiry
        ? `${window.I18n?.t('chat.deleteConversationConfirmWarning') || 'Aucun contenu ne sera supprimé avant ton accord.'} Expire dans ${expiry}.`
        : window.I18n?.t('chat.deleteConversationConfirmWarning') || 'Aucun contenu ne sera supprimé avant ton accord.';
    }
    if (!incomingConversationDeletionDialog?.open) incomingConversationDeletionDialog.showModal();
  };
  window.MessageModule?.onConversationDeletionRequestsUpdated?.(updateIncomingConversationDeletionRequest);
  updateIncomingConversationDeletionRequest(window.MessageModule?.getState?.()?.deletionRequests || []);

  const respondToIncomingConversationDeletion = async accept => {
    if (!activeIncomingDeletionRequestId) return;
    const requestId = activeIncomingDeletionRequestId;
    const buttons = incomingConversationDeletionDialog?.querySelectorAll('button') || [];
    buttons.forEach(button => { button.disabled = true; });
    try {
      await window.MessageModule?.respondToConversationDeletion?.(requestId, accept);
      incomingConversationDeletionDialog?.close();
      showToast(accept
        ? window.I18n?.t('chat.deleteConversationAccepted') || 'Accord enregistré. Suppression en cours.'
        : window.I18n?.t('chat.deleteConversationRejected') || 'La suppression a été refusée. Aucun contenu n’a été supprimé.');
    } catch (error) {
      console.error('Conversation deletion response failed:', error);
      showToast(window.I18n?.t('chat.deleteConversationFailed') || 'La réponse n’a pas pu être enregistrée.');
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  };
  document.getElementById('acceptConversationDeletion')?.addEventListener('click', () => {
    void respondToIncomingConversationDeletion(true);
  });
  document.getElementById('rejectConversationDeletion')?.addEventListener('click', () => {
    void respondToIncomingConversationDeletion(false);
  });
  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin || event.data?.type !== 'conversation-deletion-response') return;
    const requestId = String(event.data.requestId || '');
    if (!requestId) return;
    activeIncomingDeletionRequestId = requestId;
    void respondToIncomingConversationDeletion(event.data.accept === true);
  });

  if (selectionToolbar) {
    selectionToolbar.addEventListener('pointerdown', event => {
      const button = event.target.closest('.message-selection-action');
      if (!button || button.disabled) return;
      suppressedActionClick = null;
      clearActionTooltipTimer();
      hideMessageSelectionActionTooltip();
      pressedActionButton = button;
      pressedActionPointerId = event.pointerId;
      pressStartPoint = { x: event.clientX, y: event.clientY };
      actionTooltipShownForPress = false;
      actionTooltipTimer = window.setTimeout(() => {
        if (pressedActionButton !== button) return;
        actionTooltipShownForPress = true;
        showActionTooltip(button);
      }, 480);
    });
    selectionToolbar.addEventListener('pointermove', event => {
      if (!pressedActionButton || event.pointerId !== pressedActionPointerId || !pressStartPoint) return;
      if (Math.abs(event.clientX - pressStartPoint.x) > 10 || Math.abs(event.clientY - pressStartPoint.y) > 10) {
        clearActionTooltipTimer();
        pressedActionButton = null;
        pressedActionPointerId = null;
      }
    });
    selectionToolbar.addEventListener('pointerup', event => {
      if (!pressedActionButton || event.pointerId !== pressedActionPointerId) return;
      clearActionTooltipTimer();
      if (actionTooltipShownForPress) {
        suppressedActionClick = pressedActionButton;
        const suppressedButton = pressedActionButton;
        event.preventDefault();
        window.setTimeout(() => {
          if (suppressedActionClick === suppressedButton) suppressedActionClick = null;
        }, 700);
      }
      pressedActionButton = null;
      pressedActionPointerId = null;
      pressStartPoint = null;
      actionTooltipShownForPress = false;
    });
    selectionToolbar.addEventListener('pointercancel', () => {
      clearActionTooltipTimer();
      pressedActionButton = null;
      pressedActionPointerId = null;
      pressStartPoint = null;
      actionTooltipShownForPress = false;
      hideMessageSelectionActionTooltip();
    });
    selectionToolbar.addEventListener('click', event => {
      const button = event.target.closest('.message-selection-action');
      if (!button) return;
      if (suppressedActionClick === button) {
        suppressedActionClick = null;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const action = button.dataset.selectionAction;
      if (action === 'cancel') {
        setMessageSelectionMode(false);
        return;
      }
      if (action === 'copy-selected') {
        void copySelectedMessagesToClipboard();
        return;
      }
      if (action === 'delete') {
        hideMessageSelectionActionTooltip();
        openMessageDeleteDialog();
        return;
      }
      const messageId = button.dataset.messageId;
      if (!messageId) return;
      if (action === 'open-reactions') {
        if (!reactionPalette?.hidden && reactionPalette?.dataset.messageId === messageId) {
          closeMessageReactionPalette(true);
        } else {
          openMessageReactionPalette(button, messageId);
        }
        return;
      }
      hideMessageSelectionActionTooltip();
      void handleMessageAction(action, messageId, button.dataset.reaction || null)
        .catch(error => console.warn('Message action failed:', error))
        .finally(() => setMessageSelectionMode(false));
    });
  }

  if (reactionPalette) {
    reactionPalette.addEventListener('click', event => {
      const target = event.target;
      const categoryButton = target.closest('[data-reaction-category]');
      if (categoryButton) {
        if (reactionSearch) reactionSearch.value = '';
        renderMessageReactionPalette(categoryButton.dataset.reactionCategory || 'faces');
        return;
      }

      if (target.closest('.message-reaction-palette-close')) {
        closeMessageReactionPalette(true);
        return;
      }

      const emojiButton = target.closest('[data-reaction-emoji]');
      const messageId = reactionPalette.dataset.messageId;
      if (!emojiButton || !messageId) return;
      const reaction = emojiButton.dataset.reactionEmoji;
      closeMessageReactionPalette(false, true);
      hideMessageSelectionActionTooltip();
      void handleMessageAction('react', messageId, reaction)
        .catch(error => console.warn('Message reaction failed:', error))
        .finally(() => setMessageSelectionMode(false));
    });

    reactionSearch?.addEventListener('input', () => {
      const activeCategory = reactionPalette.querySelector('[aria-selected="true"]')?.dataset.reactionCategory || 'faces';
      renderMessageReactionPalette(activeCategory, reactionSearch.value);
    });

    document.addEventListener('pointerdown', event => {
      if (reactionPalette.hidden || reactionPalette.contains(event.target)) return;
      if (event.target.closest?.('[data-selection-action="open-reactions"]')) return;
      closeMessageReactionPalette();
    }, true);

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !reactionPalette.hidden) {
        event.preventDefault();
        closeMessageReactionPalette(true);
      }
    });

    const repositionReactionPalette = () => {
      if (reactionPalette.hidden) return;
      const anchor = document.querySelector('[data-selection-action="open-reactions"][aria-expanded="true"]');
      positionMessageReactionPalette(anchor, reactionPalette);
    };
    window.addEventListener('resize', repositionReactionPalette, { passive: true });
    document.addEventListener('scroll', repositionReactionPalette, { passive: true, capture: true });
  }

  if (thread) {
    let swipeStart = null;
    let longPressTimer = null;
    let longPressTriggered = false;
    let longPressBubble = null;
    let longPressClickMessageId = null;
    let clearLongPressClickTimer = null;
    document.getElementById('messages')?.addEventListener('click', event => {
      if (!messageSelectionMode
        || !shouldDismissMessageSelectionClick(event.target, selectionToolbar)) return;
      setMessageSelectionMode(false);
    }, true);
    thread.addEventListener('change', event => {
      const checkbox = event.target.closest('[data-select-message]');
      if (!checkbox) return;
      if (checkbox.checked) selectedMessageIds.add(String(checkbox.dataset.selectMessage));
      else selectedMessageIds.delete(String(checkbox.dataset.selectMessage));
      if (selectedMessageIds.size === 0) {
        setMessageSelectionMode(false);
        return;
      }
      syncRenderedMessageSelection();
      updateMessageSelectionControls();
    });
    thread.addEventListener('click', event => {
      const bubble = event.target.closest('.message-bubble');
      if (longPressClickMessageId && bubble?.dataset.messageId === longPressClickMessageId) {
        longPressClickMessageId = null;
        if (clearLongPressClickTimer) window.clearTimeout(clearLongPressClickTimer);
        clearLongPressClickTimer = null;
        event.preventDefault();
        return;
      }
      if (event.target.closest('.message-select-control')) return;
      if (messageSelectionMode && bubble) {
        event.preventDefault();
        toggleMessageSelection(bubble.dataset.messageId);
        return;
      }
      const mediaTrigger = event.target.closest('[data-preview-message-image], [data-preview-message-video]');
      if (mediaTrigger && imagePreviewDialog && imagePreview) {
        void openMessageMediaPreview(mediaTrigger.dataset.previewMessageImage || mediaTrigger.dataset.previewMessageVideo);
        return;
      }
      const replyPreview = event.target.closest('[data-reply-target]');
      if (replyPreview) {
        const targetId = replyPreview.dataset.replyTarget;
        const searchInput = document.getElementById('messageSearch');
        const settingsSearchInput = document.getElementById('settingsConversationSearch');
        if (searchInput) searchInput.value = '';
        if (settingsSearchInput) settingsSearchInput.value = '';
        activeMessageView = 'all';
        activeMessageMediaType = null;
        document.querySelectorAll('.message-filter-chip').forEach(item => item.classList.toggle('active', item.dataset.view === 'all'));
        renderMessages();
        window.setTimeout(() => {
          const target = Array.from(thread.querySelectorAll('.message-bubble')).find(item => item.dataset.messageId === targetId);
          target?.scrollIntoView({ behavior: getMessageSettings().animations === false ? 'auto' : 'smooth', block: 'center' });
          target?.classList.add('is-reply-target');
          window.setTimeout(() => target?.classList.remove('is-reply-target'), 1200);
        }, 0);
        return;
      }
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const { action, messageId, reaction } = button.dataset;
      void handleMessageAction(action, messageId, reaction)
        .catch(error => console.warn('Message action failed:', error));
    });
    thread.addEventListener('keydown', event => {
      if (!['Enter', ' '].includes(event.key)) return;
      const mediaTrigger = event.target.closest('[data-preview-message-image], [data-preview-message-video]');
      if (!mediaTrigger || !imagePreviewDialog || !imagePreview) return;
      event.preventDefault();
      void openMessageMediaPreview(mediaTrigger.dataset.previewMessageImage || mediaTrigger.dataset.previewMessageVideo);
    });
    thread.addEventListener('contextmenu', event => {
      const bubble = event.target.closest('.message-bubble');
      if (!bubble || event.target.closest('button, input, summary')) return;
      event.preventDefault();
      if (!messageSelectionMode) setMessageSelectionMode(true, bubble.dataset.messageId);
      longPressTriggered = true;
      longPressClickMessageId = bubble.dataset.messageId;
      if (longPressTimer) window.clearTimeout(longPressTimer);
      longPressTimer = null;
      if (clearLongPressClickTimer) window.clearTimeout(clearLongPressClickTimer);
      clearLongPressClickTimer = window.setTimeout(() => {
        longPressClickMessageId = null;
        clearLongPressClickTimer = null;
      }, 700);
    });
    thread.addEventListener('pointerdown', event => {
      const bubble = event.target.closest('.message-bubble');
      if (longPressClickMessageId) {
        longPressClickMessageId = null;
        if (clearLongPressClickTimer) window.clearTimeout(clearLongPressClickTimer);
        clearLongPressClickTimer = null;
      }
      if (messageSelectionMode || !bubble || event.target.closest('button, input, summary')) {
        swipeStart = null;
        return;
      }
      swipeStart = { id: bubble.dataset.messageId, x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      longPressTriggered = false;
      longPressBubble = bubble;
      longPressTimer = window.setTimeout(() => {
        if (!swipeStart || swipeStart.pointerId !== event.pointerId) return;
        longPressTriggered = true;
        setMessageSelectionMode(true, bubble.dataset.messageId);
      }, 520);
    });
    thread.addEventListener('pointermove', event => {
      if (!swipeStart || swipeStart.pointerId !== event.pointerId) return;
      if (Math.abs(event.clientX - swipeStart.x) > 10 || Math.abs(event.clientY - swipeStart.y) > 10) {
        if (longPressTimer) window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    });
    thread.addEventListener('pointerup', event => {
      if (!swipeStart || swipeStart.pointerId !== event.pointerId) return;
      if (longPressTimer) window.clearTimeout(longPressTimer);
      longPressTimer = null;
      if (longPressTriggered) {
        longPressClickMessageId = longPressBubble?.dataset.messageId || swipeStart.id;
        if (clearLongPressClickTimer) window.clearTimeout(clearLongPressClickTimer);
        clearLongPressClickTimer = window.setTimeout(() => {
          longPressClickMessageId = null;
          clearLongPressClickTimer = null;
        }, 700);
        event.preventDefault();
        swipeStart = null;
        longPressBubble = null;
        return;
      }
      const deltaX = event.clientX - swipeStart.x;
      const deltaY = event.clientY - swipeStart.y;
      if (Math.abs(deltaX) >= 64 && Math.abs(deltaY) <= 40) void handleMessageAction('reply', swipeStart.id);
      swipeStart = null;
      longPressBubble = null;
    });
    thread.addEventListener('pointercancel', () => {
      if (longPressTimer) window.clearTimeout(longPressTimer);
      longPressTimer = null;
      swipeStart = null;
      longPressBubble = null;
    });
    thread.addEventListener('scroll', updateMessagesJumpButton, { passive: true });
  }

  imagePreviewDialog?.querySelector('.message-image-preview-close')?.addEventListener('click', () => imagePreviewDialog.close());
  imagePreviewDialog?.querySelectorAll('[data-message-preview-nav]').forEach(button => {
    button.addEventListener('click', () => navigateMessageMediaPreview(Number(button.dataset.messagePreviewNav) || 0));
  });
  imagePreviewDialog?.querySelector('[data-image-preview-action="delete"]')?.addEventListener('click', () => {
    const messageId = String(imagePreviewDialog.dataset.messageId || '');
    if (!messageId) return;
    imagePreviewDialog.close();
    setMessageSelectionMode(false);
    setMessageSelectionMode(true, messageId);
    openMessageDeleteDialog();
  });
  imagePreviewDialog?.querySelector('[data-image-preview-action="select"]')?.addEventListener('click', () => {
    const messageId = String(imagePreviewDialog.dataset.messageId || '');
    if (!messageId) return;
    imagePreviewDialog.close();
    setMessageSelectionMode(false);
    setMessageSelectionMode(true, messageId);
  });
  imagePreviewDialog?.querySelectorAll('[data-image-preview-action]').forEach(button => {
    button.addEventListener('click', () => void handleMessageImagePreviewAction(button.dataset.imagePreviewAction));
  });
  const messageMediaPreviewStatus = document.getElementById('messageMediaPreviewStatus');
  imagePreview?.addEventListener('error', () => {
    if (!imagePreviewDialog?.open || !messageMediaPreviewStatus
      || !(imagePreview.currentSrc || imagePreview.getAttribute('src'))) return;
    messageMediaPreviewStatus.textContent = 'Cette image ne peut pas être affichée dans ce navigateur.';
    messageMediaPreviewStatus.hidden = false;
  });
  document.getElementById('messageVideoPreviewContent')?.addEventListener('error', event => {
    const failedVideo = event.currentTarget;
    if (!imagePreviewDialog?.open || !messageMediaPreviewStatus
      || !(failedVideo.currentSrc || failedVideo.getAttribute('src'))) return;
    messageMediaPreviewStatus.textContent = 'Cette vidéo ou son codec n’est pas pris en charge par ce navigateur.';
    messageMediaPreviewStatus.hidden = false;
  });
  imagePreviewDialog?.addEventListener('click', event => {
    if (event.target === imagePreviewDialog) imagePreviewDialog.close();
  });
  imagePreviewDialog?.addEventListener('close', () => {
    messageMediaPreviewRequestId += 1;
    const previewVideo = document.getElementById('messageVideoPreviewContent');
    previewVideo?.pause();
    previewVideo?.removeAttribute('src');
    previewVideo?.load();
    if (previewVideo) previewVideo.hidden = true;
    if (imagePreview) imagePreview.removeAttribute('src');
    const status = document.getElementById('messageMediaPreviewStatus');
    if (status) status.hidden = true;
    if (imagePreviewDialog) delete imagePreviewDialog.dataset.messageId;
  });
  jumpToLatest?.addEventListener('click', () => {
    if (thread) thread.scrollTo({ top: thread.scrollHeight, behavior: getMessageSettings().animations === false ? 'auto' : 'smooth' });
  });

  if (inviteButton) {
    inviteButton.addEventListener('click', async () => {
      if (!await window.CarnetAuth?.requireSession?.('Connectez-vous pour créer une invitation.')) return;
      const client = window.supabaseClient;
      if (!client?.rpc) {
        showToast(window.I18n?.t('profile.backendUnavailable') || 'Erreur : Supabase indisponible');
        return;
      }

      try {
        const { data, error } = await client.rpc('create_couple_invitation');
        if (error) throw error;
        const code = typeof data === 'string' ? data.trim() : '';
        if (!code) throw new Error('The invitation function returned no code.');

        savePairingState({ invitationCode: code });
        await window.MessageModule?.reset?.();
        await window.MessageModule?.initialize?.();
        updateMessagesPairingUI();
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(code);
            showToast(window.I18n?.t('profile.invitationCopied') || 'Code d’invitation copié');
          } catch (error) {
            showToast(window.I18n?.t('profile.invitationReady') || 'Code d’invitation prêt à partager');
          }
        } else {
          showToast(window.I18n?.t('profile.invitationReady') || 'Code d’invitation prêt à partager');
        }
      } catch (error) {
        console.error('Could not create a couple invitation.', error);
        showToast(getPairingRpcErrorMessage(error, 'Impossible de créer une invitation. Vérifiez que votre compte appartient à un couple puis réessayez.'));
      }
    });
  }

  if (joinTriggerButton) {
    joinTriggerButton.addEventListener('click', () => {
      if (pairingJoinSection) {
        pairingJoinSection.hidden = !pairingJoinSection.hidden;
      }
      if (partnerCodeInput) {
        partnerCodeInput.focus();
      }
    });
  }

  if (joinSubmitButton && partnerCodeInput) {
    joinSubmitButton.addEventListener('click', async () => {
      const code = partnerCodeInput.value.trim();

      if (!code) {
        showToast(window.I18n?.t('profile.enterValidCode') || 'Saisissez un code valide.');
        return;
      }

      if (!await window.CarnetAuth?.requireSession?.('Connectez-vous pour lier votre carnet à celui de votre partenaire. Vos données locales restent disponibles.')) return;
      const client = window.supabaseClient;
      if (!client?.rpc || !client?.auth) {
        showToast(window.I18n?.t('profile.backendUnavailable') || 'Erreur : Supabase indisponible');
        return;
      }

      let acceptanceRpcSucceeded = false;
      try {
        const { data: sessionResult, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        const userId = sessionResult?.session?.user?.id;
        if (!userId) throw new Error('The authenticated user could not be identified.');

        const { data: previousMembership, error: previousMembershipError } = await client
          .from('couple_members')
          .select('couple_id')
          .eq('user_id', userId)
          .maybeSingle();
        if (previousMembershipError) throw previousMembershipError;

        if (previousMembership?.couple_id) {
          const coupleId = previousMembership.couple_id;
          const { data: isMember, error: membershipCheckError } = await client.rpc(
            'is_couple_member',
            { p_couple_id: coupleId }
          );
          if (membershipCheckError) throw membershipCheckError;
          if (isMember !== true) throw new Error('The server did not confirm this account as a couple member.');

          const { data: conversation, error: conversationError } = await client
            .from('conversations')
            .select('id')
            .eq('couple_id', coupleId)
            .maybeSingle();
          if (conversationError) throw conversationError;
          if (!conversation?.id) {
            throw new Error('The existing couple was confirmed, but its conversation was not found.');
          }

          savePairingState({
            linked: true,
            partnerCode: '',
            linkedAt: new Date().toISOString(),
            invitationCode: '',
            coupleId,
            conversationId: conversation.id
          });
          await window.MessageModule?.reset?.();
          await window.MessageModule?.initialize?.();
          updateMessagesPairingUI();
          showToast('Ce compte appartient déjà à un couple. Le code saisi n’a pas été appliqué et ce jumelage est conservé.');
          partnerCodeInput.value = '';
          return;
        }

        const { data: acceptedCoupleId, error: acceptError } = await client.rpc(
          'accept_couple_invitation',
          { p_code: code }
        );
        if (acceptError) throw acceptError;
        acceptanceRpcSucceeded = true;
        if (typeof acceptedCoupleId !== 'string' || !acceptedCoupleId.trim()) {
          throw new Error('The invitation function returned no couple id.');
        }
        const coupleId = acceptedCoupleId.trim();

        const { data: isMember, error: membershipCheckError } = await client.rpc(
          'is_couple_member',
          { p_couple_id: coupleId }
        );
        if (membershipCheckError) throw membershipCheckError;
        if (isMember !== true) throw new Error('The server did not confirm this account as a couple member.');

        const { data: membership, error: membershipError } = await client
          .from('couple_members')
          .select('couple_id')
          .eq('user_id', userId)
          .maybeSingle();
        if (membershipError) throw membershipError;
        if (membership?.couple_id !== coupleId) {
          throw new Error('The confirmed membership does not match the invitation couple.');
        }

        const { data: conversation, error: conversationError } = await client
          .from('conversations')
          .select('id')
          .eq('couple_id', coupleId)
          .maybeSingle();
        if (conversationError) throw conversationError;
        if (!conversation?.id) {
          throw new Error('The couple invitation was accepted, but its conversation was not found.');
        }

        // Update browser state only after the RPC and membership/conversation checks succeed.
        savePairingState({
          linked: true,
          partnerCode: '',
          linkedAt: new Date().toISOString(),
          invitationCode: '',
          coupleId,
          conversationId: conversation.id
        });
        await window.MessageModule?.reset?.();
        await window.MessageModule?.initialize?.();
        updateMessagesPairingUI();
        showToast(window.I18n?.t('profile.pairingEstablished') || '✅ Liaison établie avec votre partenaire !');
        partnerCodeInput.value = '';  // Clear input after success
      } catch (error) {
        console.error('❌ Linking error:', error);
        showToast(getPairingRpcErrorMessage(
          error,
          acceptanceRpcSucceeded
            ? 'Le code a été accepté, mais la vérification de l’appartenance ou de la conversation a échoué. Réessayez ou contactez votre assistance.'
            : 'Impossible d’accepter ce code. Il peut être invalide ou expiré, ou ce compte peut déjà être associé à un autre couple.'
        ));
      }
    });
  }

  if (partnerCodeInput) {
    partnerCodeInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        joinSubmitButton?.click();
      }
    });
  }

  window.addEventListener('storage', async (event) => {
    if (event.key === PAIRING_STORAGE_KEY) {
      updateMessagesPairingUI();
      if (window.MessageModule && typeof window.MessageModule.initialize === 'function') {
        await window.MessageModule.initialize();
      }
    }
    if (event.key === getMessageSettingsStorageKey() || event.key === STORAGE_KEYS.messageSettings) {
      applyMessageBackground();
    }
  });

  initMessageProfilePhotos();
  updateComposerState();
  updateMessageHeader();
  applyMessageBackground();
  initMessageSettingsPanel();
  updateMessagesPairingUI();

  if (window.MessageModule && typeof window.MessageModule.onMessagesUpdated === 'function') {
    window.MessageModule.onMessagesUpdated(() => {
      renderMessages('', 'date_desc', true);
      renderTimeline();
      updateStats();
      updateMessageSettingsSummary();
      syncMessageReceiptConversationVisibility();
    });
  }

  if (window.MessageModule && typeof window.MessageModule.initialize === 'function') {
    void window.MessageModule.initialize()
      .then(() => {
        updateMessagesPairingUI();
        syncMessageReceiptConversationVisibility();
        observeVisiblePartnerMessages();
      })
      .catch(error => console.warn('Message synchronization will continue in the background:', error));
  }

  updateMessageSettingsSummary();
  renderMessages();
}

function initDates() {
  const btn = document.getElementById('addDateBtn');
  if (btn) {
    btn.addEventListener('click', addDateEntry);
  }
  bindEnterToFormSubmit(document.getElementById('dateForm'));
  renderDates();
  renderTimeline();
}

function initGoals() {
  const btn = document.getElementById('addGoalBtn');
  if (btn) {
    btn.addEventListener('click', addGoal);
  }
  renderGoals();
}

function initPlaces() {
  const btn = document.getElementById('addPlaceBtn');
  if (btn) {
    btn.addEventListener('click', addPlace);
  }
  renderPlaces();
}

function initBackup() {
  initializeUnattributedDataPanel();
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importInput = document.getElementById('importInput');

  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      const gallery = await Promise.all(getGallery().map(async photo => ({
        ...photo,
        src: photo.blob instanceof Blob ? await blobToGalleryDataUrl(photo.blob) : photo.src
      })));
      gallery.forEach(photo => { delete photo.blob; delete photo.size; delete photo.type; });
      const payload = {
        settings: getSettings(),
        memories: getMemories(),
        audios: load(STORAGE_KEYS.audios, []),
        gallery,
        messages: getMessages(),
        messageSettings: getMessageSettings(),
        dates: getDates(),
        goals: getGoals(),
        places: getPlaces(),
        challenge: load(STORAGE_KEYS.challenge, null),
        challengeHistory: load(STORAGE_KEYS.challengeHistory, []),
        gameState: load(STORAGE_KEYS.gameState, { category: 'romantique', history: [], recent: [] })
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'carnet-export.json';
      link.click();
      URL.revokeObjectURL(url);
      showToast(window.I18n?.t('profile.exportReady') || 'Export JSON prêt à télécharger');
    });
  }

  if (importBtn && importInput) {
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const payload = JSON.parse(text);
        await galleryReadyPromise;
        if (payload.settings) save(STORAGE_KEYS.settings, payload.settings);
        if (payload.memories) save(STORAGE_KEYS.memories, payload.memories);
        if (Array.isArray(payload.audios)) save(STORAGE_KEYS.audios, payload.audios);
        if (Array.isArray(payload.gallery)) {
          const existingIds = new Set(getGallery().map(photo => photo.id));
          for (const photo of payload.gallery) {
            if (!photo?.src || existingIds.has(photo.id)) continue;
            const blob = dataUrlToBlob(photo.src);
            const record = { ...photo, blob, size: blob.size, type: blob.type };
            await persistGalleryPhoto(record, blob);
            getGallery().push(galleryRecordToPhoto(record));
            existingIds.add(photo.id);
          }
        }
        if (payload.messages) save(STORAGE_KEYS.messages, payload.messages);
        if (payload.messageSettings) saveMessageSettings(payload.messageSettings);
        if (payload.dates) save(STORAGE_KEYS.dates, payload.dates);
        if (payload.goals) save(STORAGE_KEYS.goals, payload.goals);
        if (Array.isArray(payload.places)) save(STORAGE_KEYS.places, payload.places);
        if (payload.challenge) save(STORAGE_KEYS.challenge, payload.challenge);
        if (payload.challengeHistory) save(STORAGE_KEYS.challengeHistory, payload.challengeHistory);
        if (payload.gameState) save(STORAGE_KEYS.gameState, payload.gameState);

        renderCoupleInfo(getSettings());
        populateSettingsForm(getSettings());
        renderMemories();
        renderGallery();
        renderMessages();
        renderDates();
        renderGoals();
        renderPlaces();
        renderTimeline();
        renderChallenge();
        renderGameHistory();
        updateStats();
        showToast(window.I18n?.t('profile.importSuccess') || 'Import JSON réussi');
      } catch (error) {
        console.error('Erreur lors de l’import JSON', error);
        showToast(window.I18n?.t('profile.invalidImport') || 'Fichier JSON invalide');
      } finally {
        importInput.value = '';
      }
    });
  }
}

/* ===== Settings ===== */

function getSettings() {
  return { ...DEFAULT_SETTINGS, ...load(STORAGE_KEYS.settings, {}) };
}

function saveSettings(partial) {
  const current = getSettings();
  return save(STORAGE_KEYS.settings, { ...current, ...partial }) !== false;
}

function initSettings() {
  const settings = getSettings();
  renderCoupleInfo(settings);
  populateSettingsForm(settings);
}

function getDisplayNames(settings) {
  const first1 = settings.firstName1?.trim() || 'Moi';
  const first2 = settings.firstName2?.trim() || 'Toi';
  const nick1 = settings.nickname1?.trim() || first1;
  const nick2 = settings.nickname2?.trim() || first2;

  if (settings.showNicknames && (settings.nickname1?.trim() || settings.nickname2?.trim())) {
    return `${nick1} & ${nick2}`;
  }

  return `${first1} & ${first2}`;
}

function renderCoupleInfo(settings) {
  document.getElementById('coupleNames').textContent = getDisplayNames(settings);
  document.getElementById('coupleQuote').textContent = settings.coupleQuote || DEFAULT_SETTINGS.coupleQuote;

  const photo1 = settings.photo1 || settings.couplePhoto || DEFAULT_SETTINGS.photo1;
  const photo2 = settings.photo2 || settings.couplePhoto || DEFAULT_SETTINGS.photo2;

  const heroPhoto1 = document.getElementById('partnerPhoto1');
  const heroPhoto2 = document.getElementById('partnerPhoto2');
  if (heroPhoto1) heroPhoto1.src = photo1;
  if (heroPhoto2) heroPhoto2.src = photo2;

  document.getElementById('showNicknames').checked = !!settings.showNicknames;

  const settingsPreview1 = document.getElementById('settingsPhotoPreview1')?.querySelector('img');
  const settingsPreview2 = document.getElementById('settingsPhotoPreview2')?.querySelector('img');
  if (settingsPreview1) settingsPreview1.src = photo1;
  if (settingsPreview2) settingsPreview2.src = photo2;

  const onboardingPreview = document.querySelector('#onboardingPhotoPreview img');
  if (onboardingPreview) onboardingPreview.src = photo1 || DEFAULT_SETTINGS.photo1;
  updateCounter(settings.startDate);
  updateMessageHeader();
}

const coupleCheckByUser = new Map();
const coupleCheckInFlight = new Map();
let appStartupModulesReady = false;
let onboardingSubmitInProgress = false;

async function verifyCoupleForSession(session, openIfMissing = true) {
  const userId = session?.user?.id;
  const client = window.supabaseClient;
  if (!userId || !client || window.CarnetAuth?.isGuestMode?.()) return 'guest';
  if (coupleCheckByUser.has(userId)) return coupleCheckByUser.get(userId);
  if (coupleCheckInFlight.has(userId)) return coupleCheckInFlight.get(userId);

  const check = (async () => {
    try {
      // RLS must scope visible couples to the authenticated user; select * avoids assuming
      // a column layout that is not defined in this frontend repository.
      const { data, error } = await client.from('couples').select('*').limit(1).maybeSingle();
      if (error) throw error;
      const status = data ? 'existing' : 'missing';
      coupleCheckByUser.set(userId, status);
      if (data) {
        window.carnetCouple = data;
        window.carnetCoupleUserId = userId;
      } else {
        if (window.carnetCoupleUserId === userId) {
          delete window.carnetCouple;
          delete window.carnetCoupleUserId;
        }
        // openOnboardingModal pre-fills names and photos from the existing local settings.
        if (openIfMissing && document.getElementById('onboardingModal')?.hidden) openOnboardingModal();
      }
      return status;
    } catch (error) {
      console.error('Could not check the signed-in user couple.', error);
      showToast('Impossible de vérifier votre espace couple. Vérifiez votre connexion puis réessayez.');
      return 'error';
    } finally {
      coupleCheckInFlight.delete(userId);
    }
  })();
  coupleCheckInFlight.set(userId, check);
  return check;
}

function openOnboardingModal() {
  const modal = document.getElementById('onboardingModal');
  const settings = getSettings();
  const savedProfile = load(STORAGE_KEYS.settings, {});
  const draft = onboardingFormDraft;
  document.getElementById('onboardFirstName1').value = draft?.firstName1 ?? savedProfile.firstName1 ?? '';
  document.getElementById('onboardFirstName2').value = draft?.firstName2 ?? savedProfile.firstName2 ?? '';
  document.getElementById('onboardNickname1').value = draft?.nickname1 ?? settings.nickname1 ?? '';
  document.getElementById('onboardNickname2').value = draft?.nickname2 ?? settings.nickname2 ?? '';
  document.getElementById('onboardStartDate').value = draft?.startDate ?? settings.startDate ?? DEFAULT_SETTINGS.startDate;
  onboardingPhotoDataUrl = draft?.photoDataUrl
    || settings.photo1 || settings.photo2 || settings.couplePhoto || DEFAULT_SETTINGS.photo1;
  const preview = document.querySelector('#onboardingPhotoPreview img');
  if (preview) preview.src = onboardingPhotoDataUrl;

  modal.hidden = false;
}

function initOnboarding() {
  const modal = document.getElementById('onboardingModal');
  const form = document.getElementById('onboardingForm');
  const photoInput = document.getElementById('onboardingPhotoInput');
  const photoBtn = document.getElementById('onboardingPhotoBtn');
  const preview = document.querySelector('#onboardingPhotoPreview img');
  const saveDraft = () => {
    onboardingFormDraft = {
      firstName1: document.getElementById('onboardFirstName1').value,
      firstName2: document.getElementById('onboardFirstName2').value,
      nickname1: document.getElementById('onboardNickname1').value,
      nickname2: document.getElementById('onboardNickname2').value,
      startDate: document.getElementById('onboardStartDate').value,
      photoDataUrl: onboardingPhotoDataUrl
    };
  };

  photoBtn.addEventListener('click', () => photoInput.click());
  photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      onboardingPhotoDataUrl = e.target.result;
      if (preview) preview.src = onboardingPhotoDataUrl;
      saveDraft();
    };
    reader.readAsDataURL(file);
    photoInput.value = '';
  });

  bindEnterToFormSubmit(form);

  bindEnterToFormSubmit(form);

  form.addEventListener('input', saveDraft);
  form.addEventListener('change', saveDraft);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (onboardingSubmitInProgress) return;
    onboardingSubmitInProgress = true;
    const settings = {
      firstName1: document.getElementById('onboardFirstName1').value.trim(),
      firstName2: document.getElementById('onboardFirstName2').value.trim(),
      nickname1: document.getElementById('onboardNickname1').value.trim(),
      nickname2: document.getElementById('onboardNickname2').value.trim(),
      startDate: document.getElementById('onboardStartDate').value,
      photo1: onboardingPhotoDataUrl || DEFAULT_SETTINGS.photo1,
      photo2: onboardingPhotoDataUrl || DEFAULT_SETTINGS.photo2,
      couplePhoto: onboardingPhotoDataUrl || DEFAULT_SETTINGS.couplePhoto,
      showNicknames: false
    };

    const errorMessage = document.getElementById('onboardingError');
    const submitButton = form.querySelector('[type="submit"]');
    if (errorMessage) {
      errorMessage.hidden = true;
      errorMessage.textContent = '';
    }

    let session = null;
    const client = window.supabaseClient;
    if (client?.auth) {
      try {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        session = data.session;
      } catch (error) {
        console.warn('Could not verify the session before onboarding.', error);
        const guestMode = window.CarnetAuth?.isGuestMode?.() || !navigator.onLine;
        if (!guestMode) {
          if (errorMessage) {
            errorMessage.textContent = 'Impossible de vérifier votre connexion. Réessayez, ou continuez en mode invité.';
            errorMessage.hidden = false;
          } else {
            showToast('Impossible de vérifier votre connexion. Réessayez.');
          }
          onboardingSubmitInProgress = false;
          return;
        }
      }
    }

    if (session?.user) {
      const coupleStatus = await verifyCoupleForSession(session, false);
      if (coupleStatus === 'error') {
        if (errorMessage) {
          errorMessage.textContent = 'Impossible de vérifier votre espace couple. Vérifiez votre connexion puis réessayez.';
          errorMessage.hidden = false;
        }
        onboardingSubmitInProgress = false;
        return;
      }
      if (coupleStatus === 'existing' && window.carnetCoupleUserId === session.user.id) {
        // Reuse the couple returned by the existence check; do not invoke create_couple again.
        if (!saveSettings(settings)) {
          if (errorMessage) {
            errorMessage.textContent = 'Les informations ne peuvent pas être enregistrées dans cet espace. Vos données restent intactes.';
            errorMessage.hidden = false;
          }
          onboardingSubmitInProgress = false;
          return;
        }
        renderCoupleInfo(getSettings());
        populateSettingsForm(getSettings());
        onboardingFormDraft = null;
        modal.hidden = true;
        showToast(window.I18n?.t('profile.welcomeSaved') || 'Bienvenue ! Vos informations ont été enregistrées 💕');
        onboardingSubmitInProgress = false;
        return;
      }
      if (!client?.rpc) {
        if (errorMessage) {
          errorMessage.textContent = 'Le service de création du profil est indisponible. Vos informations restent dans le formulaire ; réessayez.';
          errorMessage.hidden = false;
        }
        onboardingSubmitInProgress = false;
        return;
      }
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.dataset.originalText = submitButton.textContent;
        submitButton.textContent = 'Enregistrement en cours…';
      }
      try {
        const displayName = `${settings.firstName1} & ${settings.firstName2}`;
        const { data: couple, error } = await client.rpc('create_couple', { p_display_name: displayName });
        if (error) throw error;
        // Keep the server-returned couple available to the app; create_couple is responsible
        // for returning the existing couple when this user already has one.
        if (couple !== null && couple !== undefined) {
          window.carnetCouple = couple;
          window.dispatchEvent(new CustomEvent('carnet:couple-ready', { detail: couple }));
        }
        window.carnetCoupleUserId = session.user.id;
        coupleCheckByUser.set(session.user.id, 'existing');
      } catch (error) {
        console.error('Couple profile creation failed:', error);
        if (errorMessage) {
          errorMessage.textContent = 'Impossible de créer ou récupérer votre espace couple. Vérifiez votre connexion puis réessayez. Vos informations n’ont pas été perdues.';
          errorMessage.hidden = false;
        } else {
          showToast('Impossible de créer ou récupérer votre espace couple. Vérifiez votre connexion puis réessayez.');
        }
        onboardingSubmitInProgress = false;
        return;
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = submitButton.dataset.originalText || 'Démarrer';
          delete submitButton.dataset.originalText;
        }
      }
    }

    if (!saveSettings(settings)) {
      if (errorMessage) {
        errorMessage.textContent = 'Les informations ne peuvent pas être enregistrées dans cet espace. Vos données restent intactes.';
        errorMessage.hidden = false;
      }
      onboardingSubmitInProgress = false;
      return;
    }
    renderCoupleInfo(getSettings());
    populateSettingsForm(getSettings());
    onboardingFormDraft = null;
    modal.hidden = true;
    showToast(window.I18n?.t('profile.welcomeSaved') || 'Bienvenue ! Vos informations ont été enregistrées 💕');
    onboardingSubmitInProgress = false;
  });

}

function ensureOnboardingProfileConfigured() {
  const settings = load(STORAGE_KEYS.settings, {});
  if (settings.firstName1?.trim() && settings.firstName2?.trim()) return true;
  if (document.getElementById('onboardingModal')?.hidden) openOnboardingModal();
  return false;
}

function populateSettingsForm(settings) {
  document.getElementById('firstName1').value = settings.firstName1 || '';
  document.getElementById('firstName2').value = settings.firstName2 || '';
  document.getElementById('nickname1').value = settings.nickname1 || '';
  document.getElementById('nickname2').value = settings.nickname2 || '';
  document.getElementById('showNicknames').checked = !!settings.showNicknames;

  settingsPhotoDataUrl1 = settings.photo1 || settings.couplePhoto || DEFAULT_SETTINGS.photo1;
  settingsPhotoDataUrl2 = settings.photo2 || settings.couplePhoto || DEFAULT_SETTINGS.photo2;

  const preview1 = document.getElementById('settingsPhotoPreview1')?.querySelector('img');
  const preview2 = document.getElementById('settingsPhotoPreview2')?.querySelector('img');
  if (preview1) preview1.src = settingsPhotoDataUrl1;
  if (preview2) preview2.src = settingsPhotoDataUrl2;

  const themeMode = settings.theme || DEFAULT_SETTINGS.theme;
  const hiddenInput = document.getElementById('themeModeInput');
  if (hiddenInput) {
    hiddenInput.value = themeMode;
  }
  updateThemeControls(themeMode);
}

function initEditableFields() {
  const quoteEl = document.getElementById('coupleQuote');

  quoteEl.addEventListener('blur', () => {
    saveSettings({ coupleQuote: quoteEl.textContent.trim() });
  });

  quoteEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); quoteEl.blur(); }
  });
}

/* ===== Days Counter ===== */

function updateCounter(startDate) {
  const start = new Date(startDate);
  const now = new Date();
  const diff = Math.floor((now - start) / (1000 * 60 * 60 * 24));
  const days = Math.max(0, diff);

  document.getElementById('daysCounter').textContent = window.I18n?.formatNumber(days) || days.toLocaleString('fr-FR');

  const years = Math.floor(days / 365);
  const months = Math.floor((days % 365) / 30);
  let sub = window.I18n?.t('home.happyDays') || 'jours de bonheur';
  if (years > 0) {
    const unit = window.I18n?.t(years === 1 ? 'time.year.one' : 'time.year.other') || (years === 1 ? 'an' : 'ans');
    sub += ` · ${window.I18n?.formatNumber(years) || years} ${unit}`;
  }
  if (months > 0) {
    const unit = window.I18n?.t(months === 1 ? 'time.month.one' : 'time.month.other') || 'mois';
    sub += ` · ${window.I18n?.formatNumber(months) || months} ${unit}`;
  }
  document.getElementById('counterSub').textContent = sub;
  document.getElementById('statYears').textContent = years;
}

function initDateModal() {
  const modal = document.getElementById('dateModal');
  const form = document.getElementById('dateForm');

  document.getElementById('editDateBtn').addEventListener('click', () => {
    document.getElementById('startDate').value = dateFormDraft ?? getSettings().startDate;
    modal.hidden = false;
  });

  document.getElementById('closeDateModal').addEventListener('click', closeDateModal);
  document.getElementById('cancelDateBtn').addEventListener('click', closeDateModal);

  bindEnterToFormSubmit(form);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('startDate').value;
    saveSettings({ startDate: date });
    renderCoupleInfo(getSettings());
    dateFormDraft = null;
    modal.hidden = true;
    showToast(window.I18n?.t('profile.startDateUpdated') || 'Date de rencontre mise à jour 💕');
  });
}

function closeDateModal() {
  dateFormDraft = document.getElementById('startDate').value;
  document.getElementById('dateModal').hidden = true;
}

/* ===== Couple Photo ===== */

function initCouplePhoto() {
  registerProfilePhotoTarget({
    id: 'home-first',
    imageId: 'partnerPhoto1',
    read: () => {
      const settings = getSettings();
      return settings.photo1 || settings.couplePhoto || DEFAULT_SETTINGS.photo1;
    },
    write: dataUrl => {
      if (!saveSettings({ photo1: dataUrl })) throw new Error('Impossible d’enregistrer la photo du premier partenaire.');
      saveMessageHeaderState({ photo1: dataUrl });
      renderCoupleInfo(getSettings());
    },
    reset: () => {
      saveMessageHeaderState({ photo1: DEFAULT_SETTINGS.photo1 });
      if (!saveSettings({ photo1: DEFAULT_SETTINGS.photo1 })) throw new Error('Impossible de réinitialiser la photo du premier partenaire.');
      renderCoupleInfo(getSettings());
    }
  });
  registerProfilePhotoTarget({
    id: 'home-second',
    imageId: 'partnerPhoto2',
    read: () => {
      const settings = getSettings();
      return settings.photo2 || settings.couplePhoto || DEFAULT_SETTINGS.photo2;
    },
    write: dataUrl => {
      if (!saveSettings({ photo2: dataUrl })) throw new Error('Impossible d’enregistrer la photo du second partenaire.');
      saveMessageHeaderState({ photo2: dataUrl });
      renderCoupleInfo(getSettings());
    },
    reset: () => {
      saveMessageHeaderState({ photo2: DEFAULT_SETTINGS.photo2 });
      if (!saveSettings({ photo2: DEFAULT_SETTINGS.photo2 })) throw new Error('Impossible de réinitialiser la photo du second partenaire.');
      renderCoupleInfo(getSettings());
    }
  });
}

function createPlaceholderSVG(emoji) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
    <rect width="200" height="200" fill="#fd79a8" rx="100"/>
    <text x="100" y="115" font-size="60" text-anchor="middle">${emoji}</text>
  </svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

/* ===== Navigation ===== */

function getSettingsCategoryPage() {
  return document.querySelector('[data-settings-category-page]:not([hidden])');
}

function refreshSettingsCategoryIndicators() {
  const activeSettings = {
    notifications: !!document.getElementById('notificationAllEnabled')?.checked,
    privacy: !!document.getElementById('appLockEnabled')?.checked
  };
  document.querySelectorAll('[data-settings-indicator]').forEach(indicator => {
    const active = !!activeSettings[indicator.dataset.settingsIndicator];
    indicator.hidden = !active;
    indicator.textContent = active ? (window.I18n?.t('settingsHub.active') || 'Enabled') : '';
  });
}

function closeSettingsCategoryPage(returnFocus = true) {
  const page = getSettingsCategoryPage();
  if (!page) return false;
  const category = page.dataset.settingsCategoryPage;
  page.hidden = true;
  page.inert = true;
  const hub = document.getElementById('settingsCategoryHub');
  if (hub) {
    hub.hidden = false;
    hub.inert = false;
  }
  refreshSettingsCategoryIndicators();
  if (returnFocus) {
    document.querySelector(`[data-settings-open-category="${category}"]`)?.focus();
  }
  return true;
}

function openSettingsCategory(category, focusHeading = true) {
  const page = document.querySelector(`[data-settings-category-page="${category}"]`);
  const hub = document.getElementById('settingsCategoryHub');
  if (!page || !hub) return false;

  document.querySelectorAll('[data-settings-category-page]').forEach(item => {
    item.hidden = item !== page;
    item.inert = item !== page;
  });
  hub.hidden = true;
  hub.inert = true;
  refreshSettingsCategoryIndicators();
  if (focusHeading) page.querySelector('[id$="Title"]')?.focus();
  syncAppBackSentinel();
  return true;
}

function initSettingsNavigation() {
  const hub = document.getElementById('settingsCategoryHub');
  const notificationPanel = document.getElementById('settingsPanelNotifications');
  const notificationHost = document.getElementById('settingsNotificationsContent');
  if (!hub) return;

  if (notificationPanel && notificationHost) {
    notificationPanel.id = 'appNotificationSettings';
    notificationPanel.classList.remove('messages-settings-view', 'is-active');
    notificationPanel.removeAttribute('role');
    notificationPanel.removeAttribute('aria-labelledby');
    notificationPanel.removeAttribute('data-settings-panel');
    notificationPanel.hidden = false;
    notificationPanel.querySelector('.messages-settings-note')?.classList.add('notification-settings-note');

    const card = document.createElement('div');
    card.className = 'feature-card plus-feature-card';
    card.append(notificationPanel);
    notificationHost.append(card);
  } else {
    console.error('The notification settings panel could not be moved into the settings category.');
  }

  document.addEventListener('click', event => {
    const openButton = event.target.closest('[data-settings-open-category]');
    if (openButton) {
      event.preventDefault();
      const messageSettings = openButton.closest('.messages-settings-menu');
      if (messageSettings) messageSettings.open = false;
      if (getAppCurrentSection() !== 'plus') {
        recordAppSection('plus');
        setAppActiveSection('plus');
      }
      openSettingsCategory(openButton.dataset.settingsOpenCategory);
      return;
    }

    const backButton = event.target.closest('[data-settings-back]');
    if (backButton && closeSettingsCategoryPage()) syncAppBackSentinel();
  });

  document.getElementById('notificationAllEnabled')?.addEventListener('change', refreshSettingsCategoryIndicators);
  document.getElementById('appLockEnabled')?.addEventListener('change', refreshSettingsCategoryIndicators);
  window.addEventListener('carnet:languagechange', refreshSettingsCategoryIndicators);
  refreshSettingsCategoryIndicators();
}

const APP_BACK_SENTINEL_KEY = '__notreCarnetBackSentinel';
const APP_SECTION_HISTORY_KEY = '__notreCarnetSectionHistory';
const VINYL_FULLSCREEN_HISTORY_KEY = '__notreCarnetVinylFullscreen';
const APP_SECTION_HISTORY_LIMIT = 50;
let appBackSentinelActive = false;
let appSectionHistory = [];
let appBackSurfaceObserver = null;
let appBackSurfaceStack = [];
let appLastBackSurfaceTrigger = null;
let appLastHomeBackAt = 0;
let appBackExitPending = false;
let vinylImmersivePreviousHistoryState = null;
let vinylImmersivePreviousUrl = '';
let vinylImmersivePreviousFocus = null;
let vinylImmersiveExitTimer = null;
let vinylImmersiveLastTap = null;
let vinylImmersiveScrollPosition = null;
let vinylImmersivePreviousScrollOffsets = null;

function getAppCurrentSection() {
  return document.querySelector('.section.active')?.id || 'accueil';
}

function normalizeAppSectionHistory(sections) {
  const validSections = new Set(Array.from(document.querySelectorAll('.section'), section => section.id));
  const normalized = [];
  if (!Array.isArray(sections)) return normalized;
  sections.forEach(section => {
    if (!validSections.has(section) || normalized.at(-1) === section) return;
    normalized.push(section);
  });
  return normalized.slice(-APP_SECTION_HISTORY_LIMIT);
}

function recordAppSectionNavigation(sections, currentSection, targetSection) {
  let historyStack = normalizeAppSectionHistory(sections);
  if (!historyStack.length) historyStack = [currentSection];
  if (historyStack.at(-1) !== currentSection) {
    const currentIndex = historyStack.lastIndexOf(currentSection);
    historyStack = currentIndex >= 0 ? historyStack.slice(0, currentIndex + 1) : [currentSection];
  }
  if (targetSection !== currentSection) historyStack.push(targetSection);
  return historyStack.slice(-APP_SECTION_HISTORY_LIMIT);
}

function popAppSectionHistory(sections, currentSection) {
  let historyStack = normalizeAppSectionHistory(sections);
  if (historyStack.at(-1) !== currentSection) {
    const currentIndex = historyStack.lastIndexOf(currentSection);
    historyStack = currentIndex >= 0 ? historyStack.slice(0, currentIndex + 1) : [currentSection];
  }
  if (historyStack.length < 2) return { history: historyStack, section: null };
  historyStack.pop();
  return { history: historyStack, section: historyStack.at(-1) || null };
}

function updateSmartNavigation(activeSection = getAppCurrentSection()) {
  const link = document.getElementById('smartNavLink');
  if (!link) return;

  const destination = activeSection === 'multimedia' ? 'jeux' : 'multimedia';
  const labelKey = destination === 'jeux' ? 'nav.smartGames' : 'nav.smartMedia';
  const fallbackLabel = destination === 'jeux' ? 'Jeux' : 'Médias';
  const label = link.querySelector('.nav-smart-label');
  const text = window.I18n?.t?.(labelKey) || fallbackLabel;
  if (!label || (link.dataset.destination === destination && label.textContent === text)) return;

  link.classList.add('is-changing');
  link.href = `#${destination}`;
  link.dataset.section = destination;
  link.dataset.destination = destination;
  label.textContent = text;
  link.setAttribute('aria-label', text);
  link.title = text;
  requestAnimationFrame(() => requestAnimationFrame(() => link.classList.remove('is-changing')));
}

function updateNavMenuForActiveSection() {
  const activeSection = getAppCurrentSection();
  document.querySelectorAll('#navLinks a.nav-link[data-section]').forEach(link => {
    if (link.dataset.section === activeSection) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function setNavDrawerOpen(isOpen) {
  const navDrawer = document.getElementById('navDrawer');
  const navLinks = document.getElementById('navLinks');
  const navToggle = document.getElementById('navToggle');
  const navBackdrop = document.getElementById('navBackdrop');

  navDrawer?.toggleAttribute('inert', !isOpen);
  navDrawer?.setAttribute('aria-hidden', String(!isOpen));
  navLinks?.classList.toggle('open', isOpen);
  navLinks?.toggleAttribute('inert', !isOpen);
  navLinks?.setAttribute('aria-hidden', String(!isOpen));
  navToggle?.setAttribute('aria-expanded', String(isOpen));
  navBackdrop?.classList.toggle('open', isOpen);
  navBackdrop?.toggleAttribute('inert', !isOpen);
  navBackdrop?.setAttribute('aria-hidden', String(!isOpen));
}

function getOpenBackSurfaceElements() {
  const selectors = [
    'dialog[open]',
    '#appLockScreen:not([hidden])',
    '#callScreen:not([hidden])',
    '.modal-overlay:not([hidden])',
    '.lightbox:not([hidden])',
    '#galleryActionMenu:not([hidden])',
    '#messageReactionPalette:not([hidden])',
    '#composerQuickMenu:not([hidden])',
    '#messagesSettingsPanel',
    '.private-media-import-dialog:not([hidden])',
    '.slideshow-overlay:not([hidden]):not(.is-closing)',
    '[data-private-vault-screen]:not([hidden])',
    '#navLinks.open',
    'details[open]',
    '.settings-category-page:not([hidden]):not([inert])',
    '#playlistPlayer.is-vinyl-fullscreen'
  ].join(', ');
  const elements = Array.from(document.querySelectorAll(selectors));
  const selectPortal = document.querySelector('.select-menu-portal');
  if (selectPortal && !selectPortal.hidden) {
    if (document.querySelector('.select-menu-trigger[aria-expanded="true"]')
      || selectPortal.querySelector('.select-menu-panel.is-open')) {
      elements.push(selectPortal);
    }
  }

  return elements.filter(element => {
    if (element.id === 'messagesSettingsPanel' && !element.closest('details[open]')) return false;
    if (element.classList.contains('settings-category-page') && getAppCurrentSection() !== 'plus') return false;
    if (element.id === 'onboardingModal') return !element.hidden;
    return !element.parentElement?.closest('[hidden], [inert], .section:not(.active)');
  });
}

function syncAppBackSurfaceStack() {
  const openElements = getOpenBackSurfaceElements();
  const openSet = new Set(openElements);
  appBackSurfaceStack = appBackSurfaceStack.filter(surface => openSet.has(surface.element));

  openElements.forEach(element => {
    if (appBackSurfaceStack.some(surface => surface.element === element)) return;
    const activeElement = document.activeElement;
    const fallbackFocus = appLastBackSurfaceTrigger;
    const returnFocus = activeElement && !element.contains(activeElement)
      ? activeElement
      : fallbackFocus && !element.contains(fallbackFocus)
        ? fallbackFocus
        : null;
    appBackSurfaceStack.push({ element, returnFocus });
  });
}

function getOpenBackSurface() {
  syncAppBackSurfaceStack();
  const appLockScreen = document.getElementById('appLockScreen');
  if (appLockScreen && (
    document.documentElement.dataset.appLockBoot === 'locked' ||
    (!appLockScreen.hidden && appLockScreen.classList.contains('is-locked'))
  )) {
    return { type: 'app-lock', element: appLockScreen };
  }
  if (appLockScreen && !appLockScreen.hidden) {
    return { type: 'app-lock-configuration', element: appLockScreen };
  }

  const element = appBackSurfaceStack.at(-1)?.element;
  if (!element) return null;
  if (element.matches('dialog[open]')) return { type: 'dialog', element };
  if (element.id === 'callScreen') return { type: 'call-screen', element };
  if (element.id === 'lightbox') {
    return { type: element.classList.contains('is-closing') ? 'lightbox-closing' : 'lightbox', element };
  }
  if (element.id === 'galleryActionMenu') return { type: 'gallery-menu', element };
  if (element.id === 'messageReactionPalette') return { type: 'message-reactions', element };
  if (element.id === 'composerQuickMenu') return { type: 'composer-menu', element };
  if (element.id === 'messagesSettingsPanel') return { type: 'messages-settings', element };
  if (element.matches('.private-media-import-dialog')) return { type: 'private-media-import', element };
  if (element.matches('.slideshow-overlay')) return { type: 'slideshow', element };
  if (element.matches('[data-private-vault-screen]')) return { type: 'private-vault', element };
  if (element.matches('.select-menu-portal')) return { type: 'select-menu', element };
  if (element.id === 'navLinks') return { type: 'navigation', element };
  if (element.matches('details[open]')) return { type: 'details', element };
  if (element.id === 'playlistPlayer') return { type: 'vinyl-fullscreen', element };
  if (element.matches('.settings-category-page')) return { type: 'settings-category', element };
  if (element.id === 'onboardingModal') return { type: 'onboarding', element };
  if (element.classList.contains('modal-overlay')) return { type: 'overlay', element };
  return null;
}

function closeTopmostBackSurface() {
  const surface = getOpenBackSurface();
  if (!surface) return false;
  const returnFocus = appBackSurfaceStack.find(item => item.element === surface.element)?.returnFocus;

  if (surface.type === 'dialog') {
    if (surface.element.id === 'profilePhotoDialog') {
      closeProfilePhotoDialog();
    } else if (surface.element.id === 'playerArtworkWelcomeDialog') {
      document.getElementById('playerArtworkWelcomeSkip')?.click();
    } else if (surface.element.id === 'mediaSettingsDialog') {
      document.getElementById('mediaSettingsClose')?.click();
    } else {
      if (typeof surface.element.requestClose === 'function') {
        surface.element.requestClose();
      } else {
        const cancelEvent = new Event('cancel', { cancelable: true });
        if (surface.element.dispatchEvent(cancelEvent)) surface.element.close();
      }
    }
  } else if (surface.type === 'app-lock') {
    return true;
  } else if (surface.type === 'app-lock-configuration') {
    document.getElementById('appLockCancel')?.click();
  } else if (surface.type === 'call-screen') {
    void window.CarnetCalls?.close?.();
  } else if (surface.type === 'vinyl-fullscreen') {
    toggleVinylFullscreen(false, { instant: true });
  } else if (surface.type === 'lightbox') {
    closeLightbox();
  } else if (surface.type === 'lightbox-closing') {
    return true;
  } else if (surface.type === 'gallery-menu') {
    closeGalleryActionMenu(true);
  } else if (surface.type === 'message-reactions') {
    closeMessageReactionPalette(true, true);
  } else if (surface.type === 'composer-menu') {
    window.CarnetComposer?.closeQuickMenu?.();
  } else if (surface.type === 'messages-settings') {
    document.getElementById('messagesSettingsClose')?.click();
  } else if (surface.type === 'private-media-import') {
    if (window.confirm('Annuler cette importation ? Les fichiers sélectionnés ne seront pas ajoutés.')) {
      surface.element.querySelector('[data-private-media-cancel]')?.click();
    }
  } else if (surface.type === 'slideshow') {
    surface.element.querySelector('[data-slide="close"]')?.click();
  } else if (surface.type === 'private-vault') {
    window.dispatchEvent(new Event('carnet:private-vault-close'));
  } else if (surface.type === 'select-menu') {
    window.CarnetSelectMenus?.close?.(true);
  } else if (surface.type === 'overlay') {
    if (surface.element.id === 'memoryModal') closeMemoryModal();
    else if (surface.element.id === 'dateModal') closeDateModal();
    else if (surface.element.id === 'profileModal') closeProfileModal();
    else surface.element.hidden = true;
  } else if (surface.type === 'onboarding') {
    return true;
  } else if (surface.type === 'details') {
    surface.element.open = false;
  } else if (surface.type === 'settings-category') {
    closeSettingsCategoryPage();
  } else if (surface.type === 'navigation') {
    setNavDrawerOpen(false);
    document.getElementById('navToggle')?.focus();
  } else if (surface.element.id === 'onboardingModal') {
    return true;
  }

  syncAppBackSurfaceStack();
  const remainsOpen = appBackSurfaceStack.some(item => item.element === surface.element);
  const activeElement = document.activeElement;
  const focusNeedsRestore = !activeElement || activeElement === document.body || surface.element.contains(activeElement);
  if (!remainsOpen && focusNeedsRestore && returnFocus?.isConnected) {
    requestAnimationFrame(() => {
      if (returnFocus.isConnected && !returnFocus.closest('[hidden], [inert]')) {
        returnFocus.focus?.({ preventScroll: true });
      }
    });
  }
  return true;
}

function setAppActiveSection(target, options = {}) {
  if (!document.getElementById(target)?.classList.contains('section')) return;
  const currentSection = getAppCurrentSection();
  if (target !== currentSection && window.CarnetCalls?.isVideoCallActive?.()) {
    window.CarnetCalls.notifyVideoNavigationBlocked?.();
    return;
  }
  if (options.recordNavigation !== false) {
    appSectionHistory = recordAppSectionNavigation(appSectionHistory, currentSection, target);
  }
  const wasMessagesActive = document.getElementById('messages')?.classList.contains('active');
  appLastHomeBackAt = 0;
  appBackExitPending = false;
  if (target !== 'plus') closeSettingsCategoryPage(false);

  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset.section === target);
  });
  document.querySelectorAll('.section').forEach(section => {
    section.classList.toggle('active', section.id === target);
  });
  updateNavMenuForActiveSection();
  updateSmartNavigation(target);
  document.body.classList.toggle('messages-open', target === 'messages');
  syncMessageReceiptConversationVisibility();
  if (target === 'messages' && !wasMessagesActive) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const messageThread = document.getElementById('modernMessagesList');
      if (!messageThread) return;
      messageThread.scrollTo({ top: messageThread.scrollHeight, behavior: 'instant' });
      messagesInitialLatestPositioned = true;
      updateMessagesJumpButton();
      observeVisiblePartnerMessages();
    }));
  }

  setNavDrawerOpen(false);
  updateAllMediaSelectionUI();
  if (options.syncHistory !== false) syncAppBackSentinel();
}

function initMediaPageNavigation() {
  const viewport = document.querySelector('#multimedia .media-pages-viewport');
  const track = document.getElementById('mediaPagesTrack');
  const tablist = document.querySelector('#multimedia .media-page-tabs');
  const tabs = Array.from(tablist?.querySelectorAll('[data-media-page]') || []);
  const pages = Object.fromEntries(
    tabs.map(tab => [tab.dataset.mediaPage, document.getElementById(tab.getAttribute('aria-controls'))])
  );
  if (!viewport || !track || tabs.length !== 2 || Object.values(pages).some(page => !page)) return;

  const mediaNavigation = document.querySelector('#multimedia .media-navigation');
  const navigationSentinel = document.querySelector('#multimedia .media-navigation-sentinel');
  const mediaSection = document.getElementById('multimedia');
  if ('IntersectionObserver' in window && mediaNavigation && navigationSentinel) {
    const stickyTop = getComputedStyle(mediaNavigation).top;
    const stickyObserver = new IntersectionObserver(([entry]) => {
      mediaNavigation.classList.toggle('is-stuck', !entry.isIntersecting);
    }, { rootMargin: `-${stickyTop} 0px 0px 0px` });
    stickyObserver.observe(navigationSentinel);
  }

  let activePage = 'photos';
  let pointerStart = null;
  let suppressSwipeClick = false;
  let lastScrollY = window.scrollY;
  let scrollDirection = 0;
  let scrollDistance = 0;

  const setMediaBarsHidden = hidden => {
    document.body.classList.toggle('media-bars-hidden', hidden);
    document.querySelector('.navbar')?.toggleAttribute('inert', hidden);
    mediaNavigation?.toggleAttribute('inert', hidden);
  };
  const resetScrollDirection = () => {
    lastScrollY = window.scrollY;
    scrollDirection = 0;
    scrollDistance = 0;
  };
  const handleMediaScroll = () => {
    const currentScrollY = window.scrollY;
    if (!mediaSection?.classList.contains('active')) {
      if (document.body.classList.contains('media-bars-hidden')) setMediaBarsHidden(false);
      resetScrollDirection();
      return;
    }
    if (pointerStart?.axis === 'horizontal') {
      lastScrollY = currentScrollY;
      scrollDirection = 0;
      scrollDistance = 0;
      return;
    }

    const delta = currentScrollY - lastScrollY;
    lastScrollY = currentScrollY;
    if (currentScrollY <= 24) {
      setMediaBarsHidden(false);
      scrollDirection = 0;
      scrollDistance = 0;
      return;
    }
    if (Math.abs(delta) < 4) return;
    const direction = Math.sign(delta);
    if (direction !== scrollDirection) {
      scrollDirection = direction;
      scrollDistance = 0;
    }
    scrollDistance += Math.abs(delta);
    if (direction > 0 && scrollDistance >= 24) setMediaBarsHidden(true);
    else if (direction < 0 && scrollDistance >= 18) setMediaBarsHidden(false);
  };
  window.addEventListener('scroll', handleMediaScroll, { passive: true });

  if (mediaSection && 'MutationObserver' in window) {
    const sectionObserver = new MutationObserver(() => {
      setMediaBarsHidden(false);
      resetScrollDirection();
    });
    sectionObserver.observe(mediaSection, { attributes: true, attributeFilter: ['class'] });
  }
  setMediaBarsHidden(false);
  resetScrollDirection();

  const updateViewportHeight = () => {
    const page = pages[activePage];
    if (page) viewport.style.height = `${page.scrollHeight}px`;
  };

  const selectPage = (pageName, focusTab = false) => {
    if (!pages[pageName]) return;
    if (window.CarnetCalls?.isVideoCallActive?.()) {
      window.CarnetCalls.notifyVideoNavigationBlocked?.();
      return;
    }
    activePage = pageName;
    track.dataset.activePage = pageName;
    tabs.forEach(tab => {
      const selected = tab.dataset.mediaPage === pageName;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    });
    Object.entries(pages).forEach(([name, page]) => {
      const selected = name === pageName;
      page.classList.toggle('is-active', selected);
      page.setAttribute('aria-hidden', String(!selected));
      page.inert = !selected;
    });
    updateViewportHeight();
    updateAllMediaSelectionUI();
    resetScrollDirection();
  };

  tabs.forEach(tab => tab.addEventListener('click', () => selectPage(tab.dataset.mediaPage)));
  tablist.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextPage = event.key === 'Home' ? 'photos'
      : event.key === 'End' ? 'music'
        : event.key === 'ArrowRight' ? 'music' : 'photos';
    selectPage(nextPage, true);
  });

  viewport.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 ||
      event.target.closest('button, input, select, textarea, a, [contenteditable="true"], audio, video, [role="slider"], .media-selection-check')) return;
    pointerStart = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      axis: null
    };
  });

  window.addEventListener('pointermove', event => {
    if (!pointerStart || event.pointerId !== pointerStart.id) return;
    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (!pointerStart.axis) {
      if (absX < 8 && absY < 8) return;
      if (absX > absY * 1.2) {
        pointerStart.axis = 'horizontal';
        track.classList.add('is-swiping');
        viewport.classList.add('is-dragging');
        setMediaBarsHidden(false);
      } else if (absY > absX * 1.2) {
        pointerStart.axis = 'vertical';
      } else {
        return;
      }
    }
    if (pointerStart.axis !== 'horizontal') return;

    const width = viewport.clientWidth || viewport.getBoundingClientRect().width;
    if (!width) return;
    const canNavigate = (activePage === 'photos' && deltaX < 0) || (activePage === 'music' && deltaX > 0);
    const offset = canNavigate
      ? Math.max(-width, Math.min(width, deltaX))
      : Math.max(-width * 0.12, Math.min(width * 0.12, deltaX * 0.18));
    const baseOffset = activePage === 'music' ? '-50%' : '0%';
    track.style.transform = `translate3d(calc(${baseOffset} + ${offset}px), 0, 0)`;
  });

  window.addEventListener('pointerup', event => {
    if (!pointerStart || event.pointerId !== pointerStart.id) return;
    const gesture = pointerStart;
    const deltaX = event.clientX - gesture.x;
    const deltaY = event.clientY - gesture.y;
    const threshold = Math.max(58, Math.min(96, (viewport.clientWidth || 320) * 0.18));
    const shouldNavigate = gesture.axis === 'horizontal'
      && Math.abs(deltaX) >= threshold
      && Math.abs(deltaX) > Math.abs(deltaY) * 1.35;

    if (gesture.axis === 'horizontal') {
      track.classList.remove('is-swiping');
      viewport.classList.remove('is-dragging');
    }
    pointerStart = null;
    if (gesture.axis === 'horizontal' && Math.abs(deltaX) >= 12) {
      suppressSwipeClick = true;
      window.setTimeout(() => { suppressSwipeClick = false; }, 0);
    }
    if (shouldNavigate) {
      if (activePage === 'photos' && deltaX < 0) selectPage('music');
      else if (activePage === 'music' && deltaX > 0) selectPage('photos');
    }
    track.style.removeProperty('transform');
    if (gesture.axis === 'horizontal') resetScrollDirection();
  });

  window.addEventListener('pointercancel', () => {
    if (pointerStart?.axis === 'horizontal') {
      track.classList.remove('is-swiping');
      track.style.removeProperty('transform');
      viewport.classList.remove('is-dragging');
    }
    pointerStart = null;
    resetScrollDirection();
  });

  document.addEventListener('click', event => {
    if (!suppressSwipeClick || !event.target.closest('#multimedia')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(updateViewportHeight);
    Object.values(pages).forEach(page => resizeObserver.observe(page));
  }
  selectPage('photos');
}

function ensureAppBackSentinel() {
  if (!window.history?.pushState) return;
  const state = history.state && typeof history.state === 'object' ? { ...history.state } : {};
  if (appBackSentinelActive && state[APP_BACK_SENTINEL_KEY]) {
    state[APP_SECTION_HISTORY_KEY] = normalizeAppSectionHistory(appSectionHistory);
    history.replaceState(state, '', location.href);
    return;
  }
  state[APP_BACK_SENTINEL_KEY] = true;
  state[APP_SECTION_HISTORY_KEY] = normalizeAppSectionHistory(appSectionHistory);
  history.pushState(state, '', location.href);
  appBackSentinelActive = true;
}

function syncAppBackSentinel() {
  if (appBackExitPending && !getOpenBackSurface()) return;
  appBackExitPending = false;
  ensureAppBackSentinel();
}

function resumeAppBackNavigation() {
  if (!appBackExitPending) return;
  appBackExitPending = false;
  syncAppBackSentinel();
}

function isStandaloneApp() {
  const displayMode = window.matchMedia?.('(display-mode: standalone)').matches;
  return displayMode === true || window.navigator.standalone === true;
}

function requestAppClose() {
  try {
    window.close();
  } catch (error) {
    console.warn('The browser did not allow the app window to close.', error);
  }
}

function handleHomeBack() {
  const now = Date.now();
  if (appLastHomeBackAt && now - appLastHomeBackAt <= 2000) {
    appLastHomeBackAt = 0;
    appBackExitPending = isStandaloneApp();
    const toast = document.getElementById('toast');
    const exitPrompt = window.I18n?.t?.('navigation.exitPrompt') || 'Appuyez encore une fois pour quitter';
    if (toast.textContent === exitPrompt) {
      toast.classList.remove('show');
      toast.textContent = '';
    }
    requestAppClose();
    if (!appBackExitPending) syncAppBackSentinel();
    return;
  }

  appLastHomeBackAt = now;
  showToast(window.I18n?.t?.('navigation.exitPrompt') || 'Appuyez encore une fois pour quitter');
  syncAppBackSentinel();
}

function navigateBackInApp() {
  if (closeTopmostBackSurface()) {
    appLastHomeBackAt = 0;
    syncAppBackSentinel();
    return;
  }
  if (window.CarnetCalls?.isVideoCallActive?.()) {
    window.CarnetCalls.notifyVideoNavigationBlocked?.();
    syncAppBackSentinel();
    return;
  }
  const currentSection = getAppCurrentSection();
  const previous = popAppSectionHistory(appSectionHistory, currentSection);
  if (previous.section) {
    appSectionHistory = previous.history;
    setAppActiveSection(previous.section, { recordNavigation: false });
    appLastHomeBackAt = 0;
    syncAppBackSentinel();
    return;
  }
  if (currentSection !== 'accueil') {
    appSectionHistory = ['accueil'];
    setAppActiveSection('accueil', { recordNavigation: false });
    syncAppBackSentinel();
    return;
  }
  handleHomeBack();
}

function initNavigation() {
  const links = document.querySelectorAll('.nav-link');
  const navLinks = document.getElementById('navLinks');
  const navToggle = document.getElementById('navToggle');
  const navBackdrop = document.getElementById('navBackdrop');
  appBackSentinelActive = !!history.state?.[APP_BACK_SENTINEL_KEY];
  appSectionHistory = normalizeAppSectionHistory(history.state?.[APP_SECTION_HISTORY_KEY]);
  if (!appBackSentinelActive || !appSectionHistory.length) {
    appSectionHistory = [getAppCurrentSection()];
  } else {
    const restoredSection = appSectionHistory.at(-1);
    if (restoredSection !== getAppCurrentSection()) {
      setAppActiveSection(restoredSection, { recordNavigation: false });
    }
  }
  setNavDrawerOpen(false);
  updateNavMenuForActiveSection();
  updateSmartNavigation();
  window.addEventListener('carnet:languagechange', () => updateSmartNavigation());
  document.addEventListener('click', event => {
    const target = event.target instanceof Element
      ? event.target.closest('button, a, summary, [tabindex]:not([tabindex="-1"])')
      : null;
    if (target) appLastBackSurfaceTrigger = target;
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    if (!getOpenBackSurface()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeTopmostBackSurface();
    syncAppBackSentinel();
  }, true);

  window.addEventListener('popstate', event => {
    const player = document.getElementById('playlistPlayer');
    if (player?.classList.contains('is-vinyl-fullscreen')) {
      const topSurface = getOpenBackSurface();
      if (topSurface && topSurface.type !== 'vinyl-fullscreen') {
        appBackSentinelActive = !!event.state?.[APP_BACK_SENTINEL_KEY];
        closeTopmostBackSurface();
        if (!history.state?.[VINYL_FULLSCREEN_HISTORY_KEY]) {
          if (!history.state?.[APP_BACK_SENTINEL_KEY]) ensureAppBackSentinel();
          vinylImmersivePreviousHistoryState = history.state;
          vinylImmersivePreviousUrl = location.href;
          history.pushState(
            { ...(history.state && typeof history.state === 'object' ? history.state : {}), [VINYL_FULLSCREEN_HISTORY_KEY]: true },
            '',
            location.href
          );
        }
        return;
      }
      appBackSentinelActive = !!event.state?.[APP_BACK_SENTINEL_KEY];
      toggleVinylFullscreen(false, { instant: true });
      if (!appBackSentinelActive) syncAppBackSentinel();
      return;
    }

    if (event.state?.[VINYL_FULLSCREEN_HISTORY_KEY]) {
      const restoredState = vinylImmersivePreviousHistoryState
        && typeof vinylImmersivePreviousHistoryState === 'object'
        ? vinylImmersivePreviousHistoryState
        : { ...event.state };
      if (restoredState && typeof restoredState === 'object') {
        delete restoredState[VINYL_FULLSCREEN_HISTORY_KEY];
      }
      history.replaceState(restoredState, '', vinylImmersivePreviousUrl || location.href);
      appBackSentinelActive = !!restoredState?.[APP_BACK_SENTINEL_KEY];
      vinylImmersivePreviousHistoryState = null;
      vinylImmersivePreviousUrl = '';
      return;
    }

    if (event.state?.[APP_BACK_SENTINEL_KEY]) {
      const restoredHistory = normalizeAppSectionHistory(event.state[APP_SECTION_HISTORY_KEY]);
      const restoredSection = restoredHistory.at(-1);
      if (restoredSection && restoredSection !== getAppCurrentSection() && getOpenBackSurface()) {
        appBackSentinelActive = true;
        closeTopmostBackSurface();
        syncAppBackSentinel();
        return;
      }
      if (restoredSection && restoredSection !== getAppCurrentSection()
        && window.CarnetCalls?.isVideoCallActive?.()) {
        window.CarnetCalls.notifyVideoNavigationBlocked?.();
        syncAppBackSentinel();
        return;
      }
      appBackSentinelActive = true;
      if (restoredHistory.length) appSectionHistory = restoredHistory;
      if (restoredSection && restoredSection !== getAppCurrentSection()) {
        setAppActiveSection(restoredSection, { recordNavigation: false });
      } else {
        syncAppBackSentinel();
      }
      return;
    }

    if (!appBackSentinelActive) {
      return;
    }

    appBackSentinelActive = false;
    navigateBackInApp();
  });

  if (!appBackSurfaceObserver && document.body) {
    appBackSurfaceObserver = new MutationObserver(() => {
      syncAppBackSurfaceStack();
      syncAppBackSentinel();
    });
    appBackSurfaceObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'hidden', 'open'],
      childList: true,
      subtree: true
    });
  }

  syncAppBackSentinel();

  const memoriesNotice = document.createElement('dialog');
  memoriesNotice.className = 'memories-unavailable-dialog';
  memoriesNotice.setAttribute('aria-labelledby', 'memoriesUnavailableTitle');
  memoriesNotice.innerHTML = '<section class="memories-unavailable-shell"><span aria-hidden="true">♡</span><h2 id="memoriesUnavailableTitle">Souvenirs</h2><p>Cette page n’est pas encore fonctionnelle. Nous travaillons actuellement à son amélioration. Elle sera disponible prochainement. ❤️</p><button type="button" class="btn-primary" data-memories-notice-close>Compris</button></section>';
  document.body.append(memoriesNotice);
  memoriesNotice.querySelector('[data-memories-notice-close]').addEventListener('click', () => memoriesNotice.close());
  memoriesNotice.addEventListener('close', () => navToggle?.focus());

  links.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = link.dataset.section;
      if (target === 'souvenirs' && navLinks?.contains(link)) {
        setNavDrawerOpen(false);
        memoriesNotice.showModal();
        return;
      }
      setAppActiveSection(target);
    });
  });

  navToggle?.addEventListener('click', () => {
    setNavDrawerOpen(!navLinks?.classList.contains('open'));
  });
  navBackdrop?.addEventListener('click', () => {
    setNavDrawerOpen(false);
    navToggle?.focus();
  });

  document.addEventListener('keydown', resumeAppBackNavigation);
  document.addEventListener('pointerdown', event => {
    resumeAppBackNavigation();
    if (!navLinks?.classList.contains('open')) return;
    if (navLinks.contains(event.target) || navToggle?.contains(event.target) || navBackdrop?.contains(event.target)) return;
    setNavDrawerOpen(false);
  });
}

/* ===== Theme Toggle ===== */

function getThemeModePreference() {
  const saved = getSettings().theme;
  return saved && ['dark', 'light', 'auto'].includes(saved) ? saved : DEFAULT_SETTINGS.theme;
}

function getEffectiveTheme(themeMode = getThemeModePreference()) {
  if (themeMode === 'auto') {
    const hour = new Date().getHours();
    return hour >= 6 && hour < 18 ? 'light' : 'dark';
  }
  return themeMode === 'light' ? 'light' : 'dark';
}

function applyTheme(themeMode, persist = true, notify = false) {
  const safeMode = ['dark', 'light', 'auto'].includes(themeMode) ? themeMode : DEFAULT_SETTINGS.theme;
  const effectiveTheme = getEffectiveTheme(safeMode);

  document.documentElement.setAttribute('data-theme', effectiveTheme);
  document.documentElement.setAttribute('data-theme-mode', safeMode);
  window.dispatchEvent(new CustomEvent('carnet:themechange', {
    detail: { mode: safeMode, theme: effectiveTheme }
  }));

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', effectiveTheme === 'dark' ? '#2b1537' : '#fff8f8');
  }

  updateThemeControls(safeMode);
  updateThemeToggleButton(safeMode);

  if (persist) {
    saveSettings({ theme: safeMode });
  }

  if (notify) {
    const messages = {
      dark: window.I18n?.t('theme.darkActivated') || 'Mode sombre activé 🌙',
      light: window.I18n?.t('theme.lightActivated') || 'Mode clair activé ☀️',
      auto: window.I18n?.t('theme.autoActivated') || 'Mode automatique activé 🌗'
    };
    showToast(messages[safeMode] || window.I18n?.t('theme.updated') || 'Thème mis à jour');
  }
}

function updateThemeControls(themeMode) {
  document.querySelectorAll('.theme-option').forEach(button => {
    const isActive = button.dataset.themeChoice === themeMode;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });

  const hiddenInput = document.getElementById('themeModeInput');
  if (hiddenInput) {
    hiddenInput.value = themeMode;
  }
}

function updateThemeToggleButton(themeMode) {
  const button = document.getElementById('themeToggle');
  if (!button) return;

  const labels = {
    dark: window.I18n?.t('theme.changeToLight') || 'Changer vers le mode clair',
    light: window.I18n?.t('theme.changeToAuto') || 'Changer vers le mode automatique',
    auto: window.I18n?.t('theme.changeToDark') || 'Changer vers le mode sombre'
  };

  button.setAttribute('aria-label', labels[themeMode] || window.I18n?.t('theme.change') || 'Changer le thème');
  const lightIcon = button.querySelector('.theme-icon-light');
  const darkIcon = button.querySelector('.theme-icon-dark');

  if (lightIcon && darkIcon) {
    if (themeMode === 'light') {
      lightIcon.textContent = '☀️';
      darkIcon.textContent = '🌗';
    } else if (themeMode === 'auto') {
      lightIcon.textContent = '🌗';
      darkIcon.textContent = '🌙';
    } else {
      lightIcon.textContent = '☀️';
      darkIcon.textContent = '🌙';
    }
  }
}

function initTheme() {
  const button = document.getElementById('themeToggle');
  if (button) {
    button.addEventListener('click', () => {
      const currentMode = document.documentElement.getAttribute('data-theme-mode') || getThemeModePreference();
      const order = ['dark', 'light', 'auto'];
      const currentIndex = order.indexOf(currentMode);
      const nextMode = order[(currentIndex + 1) % order.length];
      applyTheme(nextMode, true, true);
    });
  }

  document.querySelectorAll('.theme-option').forEach(button => {
    button.onclick = () => {
      const nextMode = button.dataset.themeChoice;
      applyTheme(nextMode, true, true);
    };
  });

  const themeMode = getThemeModePreference();
  applyTheme(themeMode, false, false);
  updateThemeControls(themeMode);
}

function initSettingsForm() {
  const form = document.getElementById('profileForm');
  const modal = document.getElementById('profileModal');
  const showNicknames = document.getElementById('showNicknames');

  document.getElementById('editCoupleProfileBtn').addEventListener('click', () => {
    populateSettingsForm(getSettings());
    if (profileFormDraft) {
      document.getElementById('firstName1').value = profileFormDraft.firstName1;
      document.getElementById('firstName2').value = profileFormDraft.firstName2;
      document.getElementById('nickname1').value = profileFormDraft.nickname1;
      document.getElementById('nickname2').value = profileFormDraft.nickname2;
    }
    modal.hidden = false;
  });
  document.getElementById('closeProfileModal').addEventListener('click', closeProfileModal);
  document.getElementById('cancelProfileBtn').addEventListener('click', closeProfileModal);

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    const settings = {
      firstName1: document.getElementById('firstName1').value.trim(),
      firstName2: document.getElementById('firstName2').value.trim(),
      nickname1: document.getElementById('nickname1').value.trim(),
      nickname2: document.getElementById('nickname2').value.trim()
    };

    saveSettings(settings);
    renderCoupleInfo(getSettings());
    populateSettingsForm(getSettings());
    profileFormDraft = null;
    modal.hidden = true;
    showToast(window.I18n?.t('profile.coupleUpdated') || 'Informations du couple mises à jour 💕');
  });

  showNicknames.addEventListener('change', () => {
    saveSettings({ showNicknames: showNicknames.checked });
    renderCoupleInfo(getSettings());
  });
}

function closeProfileModal() {
  profileFormDraft = {
    firstName1: document.getElementById('firstName1').value,
    firstName2: document.getElementById('firstName2').value,
    nickname1: document.getElementById('nickname1').value,
    nickname2: document.getElementById('nickname2').value
  };
  document.getElementById('profileModal').hidden = true;
}


/* ===== Memories CRUD ===== */

const memoryModalDrafts = new Map();
let activeMemoryModalDraftKey = null;

function getMemories() {
  return load(STORAGE_KEYS.memories, []);
}

function saveMemories(memories) {
  save(STORAGE_KEYS.memories, memories);
  document.getElementById('statMemories').textContent = memories.length;
  renderMemories();
  renderTimeline();
  updateStats();
}

function renderMemories(filter = '') {
  const memories = getMemories();
  const list = document.getElementById('memoriesList');
  const empty = document.getElementById('memoriesEmpty');

  const filtered = filter
    ? memories.filter(m =>
        m.title.toLowerCase().includes(filter.toLowerCase()) ||
        m.text.toLowerCase().includes(filter.toLowerCase())
      )
    : memories;

  list.innerHTML = '';

  if (filtered.length === 0) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;

  filtered
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .forEach(memory => {
      const card = document.createElement('div');
      card.className = 'memory-card';
      card.innerHTML = `
        <span class="memory-mood">${memory.mood}</span>
        <div class="memory-content">
          <div class="memory-title">${escapeHtml(memory.title)}</div>
          <div class="memory-date">${formatDate(memory.date)}</div>
          <div class="memory-text">${escapeHtml(memory.text)}</div>
        </div>
        <div class="memory-actions">
          <button data-action="edit" data-id="${memory.id}" title="${window.I18n?.t('memories.editAction') || 'Modifier'}">✏️</button>
          <button data-action="delete" data-id="${memory.id}" title="${window.I18n?.t('gallery.delete') || 'Supprimer'}">🗑️</button>
        </div>
      `;
      list.appendChild(card);
    });

  list.querySelectorAll('[data-action="edit"]').forEach(btn => {
    btn.addEventListener('click', () => openMemoryModal(btn.dataset.id));
  });

  list.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => deleteMemory(btn.dataset.id));
  });
}

function openMemoryModal(id = null) {
  const modal = document.getElementById('memoryModal');
  const form = document.getElementById('memoryForm');
  const draftKey = id ? `edit:${id}` : 'new';
  form.reset();

  if (id) {
    const memory = getMemories().find(m => m.id === id);
    if (!memory) return;
    const title = document.getElementById('memoryModalTitle');
    title.dataset.i18n = 'memories.editTitle';
    title.textContent = window.I18n?.t('memories.editTitle') || 'Modifier le souvenir';
    document.getElementById('memoryId').value = memory.id;
    document.getElementById('memoryTitle').value = memory.title;
    document.getElementById('memoryDate').value = memory.date;
    document.getElementById('memoryText').value = memory.text;
    document.getElementById('memoryMood').value = memory.mood;
    window.CarnetSelectMenus?.refresh('memoryMood');
  } else {
    const title = document.getElementById('memoryModalTitle');
    title.dataset.i18n = 'memories.newTitle';
    title.textContent = window.I18n?.t('memories.newTitle') || 'Nouveau souvenir';
    document.getElementById('memoryId').value = '';
    document.getElementById('memoryDate').value = new Date().toISOString().split('T')[0];
  }

  const draft = memoryModalDrafts.get(draftKey);
  if (draft) {
    document.getElementById('memoryId').value = draft.id;
    document.getElementById('memoryTitle').value = draft.title;
    document.getElementById('memoryDate').value = draft.date;
    document.getElementById('memoryText').value = draft.text;
    document.getElementById('memoryMood').value = draft.mood;
    window.CarnetSelectMenus?.refresh('memoryMood');
  }
  activeMemoryModalDraftKey = draftKey;
  modal.hidden = false;
}

function closeMemoryModal() {
  if (activeMemoryModalDraftKey !== null) {
    memoryModalDrafts.set(activeMemoryModalDraftKey, {
      id: document.getElementById('memoryId').value,
      title: document.getElementById('memoryTitle').value,
      date: document.getElementById('memoryDate').value,
      text: document.getElementById('memoryText').value,
      mood: document.getElementById('memoryMood').value
    });
  }
  activeMemoryModalDraftKey = null;
  document.getElementById('memoryModal').hidden = true;
}

function deleteMemory(id) {
  if (!confirm(window.I18n?.t('memories.deleteConfirm') || 'Supprimer ce souvenir ?')) return;
  memoryModalDrafts.delete(`edit:${id}`);
  const memories = getMemories().filter(m => m.id !== id);
  saveMemories(memories);
  renderMemories();
  showToast(window.I18n?.t('memories.deleted') || 'Souvenir supprimé');
}

function initMemories() {
  document.getElementById('addMemoryBtn').addEventListener('click', () => openMemoryModal());
  document.getElementById('closeMemoryModal').addEventListener('click', closeMemoryModal);
  document.getElementById('cancelMemoryBtn').addEventListener('click', closeMemoryModal);

  const memoryForm = document.getElementById('memoryForm');
  bindEnterToFormSubmit(memoryForm);
  memoryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('memoryId').value;
    const memory = {
      id: id || generateId(),
      title: document.getElementById('memoryTitle').value.trim(),
      date: document.getElementById('memoryDate').value,
      text: document.getElementById('memoryText').value.trim(),
      mood: document.getElementById('memoryMood').value
    };

    let memories = getMemories();
    if (id) {
      memories = memories.map(m => m.id === id ? memory : m);
      showToast(window.I18n?.t('memories.updated') || 'Souvenir modifié ✏️');
    } else {
      memories.push(memory);
      showToast(window.I18n?.t('memories.added') || 'Souvenir ajouté 💕');
    }

    saveMemories(memories);
    renderMemories();
    memoryModalDrafts.delete(activeMemoryModalDraftKey);
    activeMemoryModalDraftKey = null;
    document.getElementById('memoryModal').hidden = true;
  });

  document.getElementById('memorySearch').addEventListener('input', (e) => {
    renderMemories(e.target.value);
  });

  renderMemories();
}

/* ===== Gallery ===== */

const GALLERY_IMPORT_SAVE_BATCH_SIZE = 1;
let galleryImportInProgress = false;
let galleryPhotosCache = null;
let galleryDatabasePromise = null;
let galleryDatabaseScopeKey = null;
let galleryDatabaseHandle = null;
let galleryReadyPromise = Promise.resolve();

function openGalleryDatabase() {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) return Promise.reject(new Error('La Galerie locale est verrouillée.'));
  const scopeKey = `${scope.kind}:${scope.userId}`;
  if (galleryDatabasePromise && galleryDatabaseScopeKey === scopeKey) return galleryDatabasePromise;
  galleryDatabasePromise = null;
  galleryDatabaseScopeKey = scopeKey;
  galleryDatabasePromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB non pris en charge par ce navigateur.'));
    const request = indexedDB.open(`carnet-gallery-db-v1-${encodeURIComponent(scope.userId)}`, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('photos')) request.result.createObjectStore('photos', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      if (!window.LocalDataScope.isCurrent(scope)) {
        request.result.close();
        reject(new Error('Le compte a changé pendant l’ouverture de la Galerie.'));
        return;
      }
      const opened = request.result;
      galleryDatabaseHandle = opened;
      opened.onversionchange = () => {
        opened.close();
        if (galleryDatabaseHandle === opened) {
          galleryDatabaseHandle = null;
          galleryDatabasePromise = null;
        }
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error || new Error('Impossible d’ouvrir IndexedDB.'));
    request.onblocked = () => reject(new Error('La base de données de la Galerie est bloquée par un autre onglet.'));
  }).catch(error => {
    if (galleryDatabaseScopeKey === scopeKey) galleryDatabasePromise = null;
    throw error;
  });
  return galleryDatabasePromise;
}

function dataUrlToBlob(dataUrl) {
  const match = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(dataUrl || '');
  if (!match) throw new Error('Format d’image enregistré non reconnu.');
  const mime = match[1] || 'application/octet-stream';
  const bytes = match[2] ? Uint8Array.from(atob(match[3]), char => char.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(match[3]));
  return new Blob([bytes], { type: mime });
}

function galleryRecordToPhoto(record) {
  return { id: record.id, name: record.name, added: record.added, favorite: record.favorite === true,
    size: record.blob?.size || record.size || 0, type: record.blob?.type || record.type || '',
    legacySourceId: record.legacySourceId, legacyImportMarker: record.legacyImportMarker,
    blob: record.blob instanceof Blob ? record.blob : null,
    src: record.blob instanceof Blob ? URL.createObjectURL(record.blob) : record.src };
}

async function loadGalleryFromStorage() {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) return [];
  const db = await openGalleryDatabase();
  const records = await new Promise((resolve, reject) => {
    const tx = db.transaction('photos', 'readonly');
    trackLocalDataTransaction(tx, scope);
    const request = tx.objectStore('photos').getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
  if (!window.LocalDataScope.isCurrent(scope)) return [];

  // Copy only account-scoped data into IndexedDB; the LocalStorage source is retained.
  const legacy = load(STORAGE_KEYS.gallery, []);
  if (!Array.isArray(legacy) || !legacy.length) return records.sort((a, b) => (a.added || 0) - (b.added || 0)).map(galleryRecordToPhoto);
  const migrated = [];
  const existingIds = new Set(records.map(record => String(record.id)));
  const existingLegacyMarkers = new Set(records.map(record => record.legacyImportMarker).filter(Boolean));
  for (let index = 0; index < legacy.length; index += 1) {
    if (!window.LocalDataScope.isCurrent(scope)) return [];
    const photo = legacy[index];
    const markerBytes = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${index}\n${photo.src || ''}`));
    const marker = `local-gallery:${index}:${[...new Uint8Array(markerBytes)].map(value => value.toString(16).padStart(2, '0')).join('')}`;
    if (existingLegacyMarkers.has(marker)) continue;
    const blob = dataUrlToBlob(photo.src);
    const originalId = String(photo.id || generateId());
    let id = originalId;
    if (existingIds.has(id)) id = `legacy-import:${encodeURIComponent(originalId)}:${index}`;
    let suffix = 1;
    while (existingIds.has(id)) { id = `legacy-import:${encodeURIComponent(originalId)}:${suffix}`; suffix += 1; }
    existingIds.add(id);
    existingLegacyMarkers.add(marker);
    migrated.push({ id, legacySourceId: originalId, legacyImportMarker: marker, name: photo.name || '', added: photo.added || Date.now(), favorite: photo.favorite === true, size: blob.size, type: blob.type, blob });
  }
  if (!migrated.length) return records.sort((a, b) => (a.added || 0) - (b.added || 0)).map(galleryRecordToPhoto);
  await new Promise((resolve, reject) => {
    if (!window.LocalDataScope.isCurrent(scope)) { reject(new Error('Le compte a changé avant la copie de la Galerie.')); return; }
    const tx = db.transaction('photos', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    const store = tx.objectStore('photos');
    migrated.forEach(record => store.put(record));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Migration interrompue.'));
  });
  return [...records, ...migrated].sort((a, b) => (a.added || 0) - (b.added || 0)).map(galleryRecordToPhoto);
}

async function persistGalleryPhoto(photo, blob) {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) throw new Error('La Galerie locale est verrouillée.');
  const db = await openGalleryDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant l’enregistrement de la photo.');
  await new Promise((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    tx.objectStore('photos').put({ id: photo.id, name: photo.name, added: photo.added, favorite: photo.favorite === true, size: blob.size, type: blob.type, blob, legacySourceId: photo.legacySourceId, legacyImportMarker: photo.legacyImportMarker });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Enregistrement interrompu.'));
  });
}

function getGallery() {
  return galleryPhotosCache || [];
}

async function saveGallery(photos) {
  const scope = window.LocalDataScope?.getContext?.();
  if (!scope) throw new Error('La Galerie locale est verrouillée.');
  const db = await openGalleryDatabase();
  if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant l’enregistrement de la Galerie.');
  await new Promise((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    trackLocalDataTransaction(tx, scope);
    const store = tx.objectStore('photos');
    store.clear();
    for (const photo of photos) {
      const blob = photo.blob instanceof Blob ? photo.blob : dataUrlToBlob(photo.src);
      store.put({ id: photo.id, name: photo.name, added: photo.added, favorite: photo.favorite === true, size: blob.size, type: blob.type, blob, legacySourceId: photo.legacySourceId, legacyImportMarker: photo.legacyImportMarker });
    }
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Enregistrement interrompu.'));
  });
  galleryPhotosCache = photos;
  document.getElementById('statPhotos').textContent = photos.length;
}

function blobToGalleryDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Export de photo impossible.'));
    reader.onerror = () => reject(reader.error || new Error('Export de photo impossible.'));
    reader.readAsDataURL(blob);
  });
}

function renderGallery() {
  const hiddenPrivateIds = new Set(window.LocalDataScope?.read?.('mediaFeatures', {})?.privatePhotoIds || []);
  const photos = getGallery().filter(photo => !hiddenPrivateIds.has(String(photo.id)));
  const grid = document.getElementById('galleryGrid');
  const empty = document.getElementById('galleryEmpty');

  grid.innerHTML = '';
  renderFavoriteGallery(photos);

  if (photos.length === 0) {
    empty.hidden = false;
    updateMediaSelectionUI('photos');
    return;
  }

  empty.hidden = true;

  photos.forEach(photo => grid.appendChild(createGalleryItem(photo)));
  updateMediaSelectionUI('photos');
}

window.PersonalMediaGallery = Object.freeze({
  list: () => getGallery().map(photo => ({ ...photo })),
  getPrivateVaultSelection: () => getGallery().filter(photo => mediaSelectionIds.photos.has(String(photo.id)) && photo.blob instanceof Blob).map(photo => ({ id: String(photo.id), name: photo.name || 'Photo', blob: photo.blob })),
  findPhoto: photoId => {
    const scope = window.LocalDataScope?.getContext?.();
    if (!scope || galleryDatabaseScopeKey !== `${scope.kind}:${scope.userId}`) return null;
    return getGallery().find(photo => String(photo.id) === String(photoId)) || null;
  },
  importFiles: async (files, input) => {
    const scope = window.LocalDataScope?.getContext?.();
    if (!scope || !window.LocalDataScope.isCurrent(scope)) throw new Error('La Galerie est verrouillée.');
    const previousIds = new Set(getGallery().map(photo => String(photo.id)));
    const selectedFiles = Array.from(files || []);
    const fingerprint = async blob => {
      if (!window.crypto?.subtle || !(blob instanceof Blob)) return null;
      const digest = new Uint8Array(await window.crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
      return [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('');
    };
    const existing = getGallery().filter(photo => photo.blob instanceof Blob);
    const existingByHash = new Map();
    const candidateCache = new Map();
    const uniqueFiles = [];
    const pendingHashes = new Set();
    const selectedHashes = [];
    for (const file of selectedFiles) {
      const hash = await fingerprint(file);
      if (!hash) { uniqueFiles.push(file); selectedHashes.push(null); continue; }
      if (!existingByHash.has(hash)) {
        const candidates = existing.filter(photo => photo.blob.size === file.size && photo.blob.type === file.type);
        for (const photo of candidates) {
          let photoHash = candidateCache.get(String(photo.id));
          if (!photoHash) { photoHash = await fingerprint(photo.blob); candidateCache.set(String(photo.id), photoHash); }
          if (photoHash) existingByHash.set(photoHash, photo);
        }
      }
      selectedHashes.push(hash);
      if (!existingByHash.has(hash) && !pendingHashes.has(hash)) { uniqueFiles.push(file); pendingHashes.add(hash); }
    }
    await importGalleryFiles(uniqueFiles, input, null);
    if (input) input.value = '';
    if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé pendant l’import des photos.');
    const imported = getGallery().filter(photo => !previousIds.has(String(photo.id)));
    const importedByHash = new Map();
    for (const photo of imported) { const hash = await fingerprint(photo.blob); if (hash) importedByHash.set(hash, photo); }
    const result = new Map();
    for (const hash of selectedHashes) {
      const photo = hash ? existingByHash.get(hash) || importedByHash.get(hash) : imported.shift();
      if (photo) result.set(String(photo.id), photo);
    }
    return [...result.values()];
  },
  delete: deleteGalleryRecord,
  refresh: refreshGalleryForLocalScope,
  restore: async (photo, blob) => { await persistGalleryPhoto(photo, blob); return refreshGalleryForLocalScope(); }
});

window.PersonalMediaLibrary = Object.freeze({
  listPhotos: () => getGallery().map(photo => ({ id: String(photo.id), name: photo.name || '', favorite: photo.favorite === true })),
  listAudioTracks: async () => {
    const scope = window.LocalDataScope?.getContext?.();
    if (!scope) throw new Error('La bibliothèque Médias est verrouillée.');
    const tracks = await getStoredAudios();
    if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé pendant la lecture de la bibliothèque audio.');
    return tracks.map(track => ({ id: String(track.id), name: track.name || 'Fichier audio', type: track.type || 'Audio' }));
  },
  playAudioTrack: async trackId => {
    const scope = window.LocalDataScope?.getContext?.();
    if (!scope) throw new Error('La bibliothèque musicale est verrouillée.');
    if (await renderPlaylist() !== true) throw new Error('La bibliothèque musicale n’a pas pu être chargée.');
    if (!window.LocalDataScope.isCurrent(scope)) throw new Error('Le compte a changé avant la lecture.');
    const index = playlistTracks.findIndex(track => String(track.id) === String(trackId));
    if (index < 0) throw new Error('Cette piste n’est plus disponible dans la bibliothèque musicale.');
    await playTrack(index);
  },
  pauseAudioTrack: async trackId => {
    const current = playlistTracks[currentTrackIndex];
    if (!currentAudio || (trackId != null && String(current?.id) !== String(trackId))) return;
    currentAudio.pause();
    try { currentAudio.currentTime = 0; } catch {}
    updatePlayerUI();
  },
  isAudioTrackPlaying: trackId => !!currentAudio && !currentAudio.paused && String(playlistTracks[currentTrackIndex]?.id) === String(trackId),
  setAudioVolume: volume => { getAudioPlayer().volume = Math.max(0, Math.min(1, Number(volume) || 0)); },
  getAudioVolume: () => currentAudio?.volume ?? 1
});

function createGalleryItem(photo) {
  const item = document.createElement('article');
  item.className = 'gallery-item';
  item.dataset.id = photo.id;
  item.tabIndex = 0;
  item.setAttribute('role', 'button');
  item.setAttribute('aria-label', galleryText('openImage'));
  item.setAttribute('aria-pressed', String(mediaSelectionIds.photos.has(String(photo.id))));

  const selectionCheck = document.createElement('span');
  selectionCheck.className = 'media-selection-check';
  selectionCheck.setAttribute('aria-hidden', 'true');
  selectionCheck.textContent = mediaSelectionIds.photos.has(String(photo.id)) ? '✓' : '';
  item.appendChild(selectionCheck);

  const image = document.createElement('img');
  image.src = photo.src;
  image.alt = galleryText('openImage');
  image.loading = 'lazy';
  item.appendChild(image);

  const openPhoto = () => {
    if (Date.now() < suppressGalleryClickUntil || Date.now() < mediaSelectionSuppressClickUntil.photos) return;
    if (mediaSelectionMode.photos) {
      toggleMediaSelection('photos', photo.id);
      return;
    }
    openLightbox(photo.id);
  };
  item.addEventListener('click', openPhoto);
  item.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openPhoto();
  });
  item.addEventListener('contextmenu', event => {
    event.preventDefault();
    if (mediaSelectionMode.photos) return;
    openGalleryActionMenu(photo.id, { x: event.clientX, y: event.clientY });
  });
  item.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button')) return;
    const startX = event.clientX;
    const startY = event.clientY;
    galleryLongPressStart = { x: startX, y: startY };
    clearTimeout(galleryLongPressTimer);
    galleryLongPressTimer = setTimeout(() => {
      suppressGalleryClickUntil = Date.now() + 700;
      mediaSelectionSuppressClickUntil.photos = Date.now() + 700;
      activateMediaSelection('photos', photo.id);
    }, 560);
  });
  item.addEventListener('pointermove', event => {
    if (galleryLongPressStart && (Math.abs(event.clientX - galleryLongPressStart.x) > 10 || Math.abs(event.clientY - galleryLongPressStart.y) > 10)) {
      clearTimeout(galleryLongPressTimer);
    }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => {
    item.addEventListener(type, () => {
      clearTimeout(galleryLongPressTimer);
      galleryLongPressStart = null;
    });
  });
  return item;
}

function galleryText(key) {
  return window.I18n?.t(`gallery.${key}`) || key;
}

function renderFavoriteGallery(photos = getGallery()) {
  const favorites = photos.filter(photo => photo.favorite === true);
  const grid = document.getElementById('favoriteGalleryGrid');
  const empty = document.getElementById('favoriteGalleryEmpty');
  const count = document.getElementById('favoritePhotoCount');

  grid.innerHTML = '';
  count.textContent = galleryText('favoriteCount').replace('{count}', window.I18n?.formatNumber(favorites.length) ?? String(favorites.length));
  empty.hidden = favorites.length > 0;
  favorites.forEach(photo => grid.appendChild(createGalleryItem(photo)));
}

async function togglePhotoFavorite(id) {
  const photos = getGallery();
  const photo = photos.find(item => item.id === id);
  if (!photo) return;

  photo.favorite = photo.favorite !== true;
  try {
    await saveGallery(photos);
  } catch (error) {
    photo.favorite = !photo.favorite;
    console.error('Impossible d’enregistrer le favori de la photo :', error);
    showToast(window.I18n?.t('gallery.importStorageError', { count: 0 }) || 'Impossible d’enregistrer la Galerie.');
  }
  renderGallery();
  if (currentLightboxId === id) renderLightboxPhoto();
}

function openLightbox(id) {
  const photos = getGallery();
  const photo = photos.find(p => p.id === id);
  if (!photo) return;

  clearTimeout(lightboxCloseTimer);
  stopGallerySlideshow();
  currentLightboxId = id;
  lightboxReturnFocus = document.activeElement;
  lightboxZoom = 1;
  lightboxRotation = 0;
  lightboxSlideshowPaused = false;
  document.getElementById('lightbox').classList.remove('is-closing');
  renderLightboxPhoto();
  const lightbox = document.getElementById('lightbox');
  lightbox.hidden = false;
  lightbox.classList.remove('is-opening');
  void lightbox.offsetWidth;
  lightbox.classList.add('is-opening');
  updateGallerySlideshowButton();
  startGallerySlideshow();
  document.getElementById('lightboxClose').focus();
}

function renderLightboxPhoto() {
  const photos = getGallery();
  const index = photos.findIndex(photo => photo.id === currentLightboxId);
  if (index < 0) return;

  const photo = photos[index];
  const image = document.getElementById('lightboxImg');
  image.classList.remove('media-photo-transition');
  image.src = photo.src;
  image.alt = photo.name || galleryText('openImage');
  updateLightboxTransform();
  if (getMediaPreferences().photoEffect !== 'none') {
    void image.offsetWidth;
    image.classList.add('media-photo-transition');
  }
  document.getElementById('lightboxCounter').textContent = `${index + 1} / ${photos.length}`;
  updateGalleryActionLabels(photo);
  updateGallerySlideshowButton();
}

function navigateLightbox(direction) {
  const photos = getGallery();
  const index = photos.findIndex(photo => photo.id === currentLightboxId);
  if (index < 0 || photos.length < 2) return;
  const nextIndex = (index + direction + photos.length) % photos.length;
  currentLightboxId = photos[nextIndex].id;
  lightboxZoom = 1;
  lightboxRotation = 0;
  renderLightboxPhoto();
  startGallerySlideshow();
}

function closeLightbox() {
  const lightbox = document.getElementById('lightbox');
  if (lightbox.hidden) return;
  stopGallerySlideshow();
  closeGalleryActionMenu();
  document.getElementById('galleryInfoDialog').close();
  lightbox.classList.remove('is-opening');
  lightbox.classList.add('is-closing');
  currentLightboxId = null;
  lightboxZoom = 1;
  lightboxRotation = 0;
  lightboxCloseTimer = setTimeout(() => {
    lightbox.hidden = true;
    lightbox.classList.remove('is-closing');
    lightboxReturnFocus?.focus?.();
    lightboxReturnFocus = null;
  }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
  document.getElementById('galleryViewerMenuTrigger').setAttribute('aria-expanded', 'false');
}

async function deletePhoto(id) {
  const originalIndex = getGallery().findIndex(photo => photo.id === id);
  const photos = getGallery().filter(p => p.id !== id);
  try {
    await saveGallery(photos);
  } catch (error) {
    console.error('Impossible de supprimer la photo de la Galerie :', error);
    showToast(window.I18n?.t('gallery.importStorageError', { count: getGallery().length }) || 'Impossible d’enregistrer la Galerie.');
    return false;
  }
  renderGallery();
  if (currentLightboxId === id) {
    if (photos.length) {
      currentLightboxId = photos[Math.min(Math.max(originalIndex, 0), photos.length - 1)].id;
      renderLightboxPhoto();
      startGallerySlideshow();
    } else {
      closeLightbox();
    }
  }
  showToast(`✅ ${galleryText('deleted')}`);
  return true;
}

function openGalleryActionMenu(photoId, position, inViewer = false) {
  const photo = getGallery().find(item => item.id === photoId);
  const menu = document.getElementById('galleryActionMenu');
  if (!photo || !menu) return;
  galleryContextPhotoId = photoId;
  menu.querySelectorAll('[data-gallery-action^="zoom"], [data-gallery-action="rotate"], [data-gallery-action="reset"]')
    .forEach(button => { button.hidden = !inViewer; });
  updateGalleryActionLabels(photo);
  menu.hidden = false;

  const trigger = document.getElementById('galleryViewerMenuTrigger');
  if (inViewer) {
    trigger.setAttribute('aria-expanded', 'true');
    const bounds = trigger.getBoundingClientRect();
    menu.style.left = `${Math.max(8, bounds.right - menu.offsetWidth)}px`;
    menu.style.top = `${bounds.bottom + 8}px`;
  } else {
    menu.style.left = `${position.x}px`;
    menu.style.top = `${position.y}px`;
  }
  const bounds = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(bounds.left, innerWidth - bounds.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(bounds.top, innerHeight - bounds.height - 8))}px`;
  menu.querySelector('[role="menuitem"]:not([hidden])')?.focus();
}

function updateGalleryActionLabels(photo = getGallery().find(item => item.id === galleryContextPhotoId)) {
  if (!photo) return;
  const favoriteAction = document.querySelector('[data-gallery-action="favorite"]');
  if (favoriteAction) favoriteAction.textContent = galleryText(photo.favorite ? 'removeFavorite' : 'addFavorite');
}

function closeGalleryActionMenu(returnFocus = false) {
  const menu = document.getElementById('galleryActionMenu');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  document.getElementById('galleryViewerMenuTrigger').setAttribute('aria-expanded', 'false');
  if (returnFocus) {
    if (!document.getElementById('lightbox').hidden) document.getElementById('galleryViewerMenuTrigger').focus();
    else Array.from(document.querySelectorAll('.gallery-item')).find(item => item.dataset.id === galleryContextPhotoId)?.focus();
  }
}

function updateLightboxTransform() {
  const image = document.getElementById('lightboxImg');
  image.style.transform = `scale(${lightboxZoom}) rotate(${lightboxRotation}deg)`;
  image.classList.toggle('is-zoomed', lightboxZoom !== 1);
}

function gallerySlideshowDelay() {
  const preferences = getMediaPreferences();
  const selected = preferences.slideshowInterval === 'custom'
    ? preferences.customSlideshowSeconds
    : Number(preferences.slideshowInterval);
  return Math.max(1, Math.min(3600, Number(selected) || 3)) * 1000;
}

function stopGallerySlideshow(resetPause = true) {
  clearTimeout(lightboxSlideshowTimer);
  lightboxSlideshowTimer = null;
  if (resetPause) lightboxSlideshowPaused = false;
}

function startGallerySlideshow() {
  stopGallerySlideshow(false);
  const photos = getGallery();
  if (!currentLightboxId || !getMediaPreferences().slideshowEnabled || lightboxSlideshowPaused || photos.length < 2) return;
  lightboxSlideshowTimer = setTimeout(() => navigateLightbox(1), gallerySlideshowDelay());
}

function updateGallerySlideshowButton() {
  const button = document.getElementById('gallerySlideshowToggle');
  if (!button) return;
  const enabled = getMediaPreferences().slideshowEnabled;
  button.hidden = !enabled || !currentLightboxId;
  const action = lightboxSlideshowPaused ? 'resume' : 'pause';
  const icon = lightboxSlideshowPaused ? '▶' : 'Ⅱ';
  button.innerHTML = `${icon} <span>${galleryText(action)}</span>`;
  button.setAttribute('aria-label', galleryText(action));
}

function showGalleryInfo(photoId) {
  const photo = getGallery().find(item => item.id === photoId);
  if (!photo) return;
  const dialog = document.getElementById('galleryInfoDialog');
  const details = document.getElementById('galleryInfoDetails');
  details.replaceChildren();
  const rawSize = photo.src?.split(',')[1] || '';
  const approxBytes = photo.src?.includes(';base64,')
    ? Math.max(0, Math.floor(rawSize.length * 3 / 4) - (rawSize.endsWith('==') ? 2 : rawSize.endsWith('=') ? 1 : 0))
    : new TextEncoder().encode(rawSize).length;
  const date = photo.added ? new Date(photo.added) : null;
  const rows = [
    ['imageName', photo.name || `${galleryText('openImage')} ${photo.id}`],
    ['imageDate', date && !Number.isNaN(date.valueOf()) ? new Intl.DateTimeFormat(window.I18n?.getLocale() || undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) : galleryText('no')],
    ['imageSize', approxBytes ? `${(approxBytes / 1024).toFixed(1)} KB` : galleryText('no')],
    ['imageFavorite', galleryText(photo.favorite ? 'yes' : 'no')]
  ];
  rows.forEach(([key, value]) => {
    const term = document.createElement('dt');
    term.textContent = galleryText(key);
    const description = document.createElement('dd');
    description.textContent = value;
    details.append(term, description);
  });
  dialog.showModal();
}

function readGalleryFile(file) {
  if (!(file instanceof Blob) || (file.type && !file.type.startsWith('image/'))) {
    return Promise.reject(new Error(`Le fichier ${file.name} n’est pas une image lisible.`));
  }
  return Promise.resolve(file);
}

function updateGalleryImportProgress(current, total) {
  const progress = document.getElementById('galleryImportProgress');
  const bar = document.getElementById('galleryImportProgressBar');
  const text = document.getElementById('galleryImportProgressText');
  if (!progress || !bar || !text) return;

  progress.hidden = false;
  bar.max = total;
  bar.value = current;
  text.textContent = window.I18n?.t('gallery.importProgress', { current, total })
    || `Importation des images : ${current} / ${total}`;
}

async function importGalleryFiles(files, input, addPhotoButton) {
  if (!files.length || galleryImportInProgress) return;
  const importScope = window.LocalDataScope?.getContext?.();
  if (!importScope) throw new Error('La Galerie est verrouillée.');
  galleryImportInProgress = true;
  input.value = '';
  if (addPhotoButton) addPhotoButton.disabled = true;
  await galleryReadyPromise;
  if (!window.LocalDataScope?.isCurrent?.(importScope)) {
    galleryImportInProgress = false;
    if (addPhotoButton) addPhotoButton.disabled = false;
    throw new Error('Le compte a changé avant l’import des photos.');
  }
  updateGalleryImportProgress(0, files.length);

  const photos = getGallery().slice();
  let savedPhotoCount = 0;
  let failedCount = 0;
  const failedFiles = [];

  try {
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      try {
        const blob = await readGalleryFile(file);
        if (!window.LocalDataScope?.isCurrent?.(importScope)) throw new Error('Le compte a changé pendant l’import des photos.');
        const photo = { id: generateId(), blob, size: blob.size, type: blob.type, src: URL.createObjectURL(blob), name: file.name, added: Date.now() };
        await persistGalleryPhoto(photo, blob);
        if (!window.LocalDataScope?.isCurrent?.(importScope)) { URL.revokeObjectURL(photo.src); throw new Error('Le compte a changé pendant l’import des photos.'); }
        photos.push(photo);
        galleryPhotosCache = photos;
        savedPhotoCount += 1;
        document.getElementById('statPhotos').textContent = photos.length;
      } catch (error) {
        failedCount += 1;
        failedFiles.push(file.name || `image ${index + 1}`);
        console.error(`Erreur lors de la lecture de l’image ${file.name} :`, error);
      }

      updateGalleryImportProgress(index + 1, files.length);
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    if (window.LocalDataScope?.isCurrent?.(importScope)) renderGallery();
    if (failedCount) {
      showToast(`${window.I18n?.t('gallery.importSummary', { count: savedPhotoCount, failed: failedCount }) || `${savedPhotoCount} image(s) enregistrée(s), ${failedCount} échec(s).`} ${failedFiles.join(', ')}`);
    } else if (savedPhotoCount) {
      showToast(window.I18n?.t('gallery.photosAdded', { count: savedPhotoCount })
        || `${savedPhotoCount} photo${savedPhotoCount > 1 ? 's' : ''} ajoutée${savedPhotoCount > 1 ? 's' : ''} 🖼️`);
    }
  } finally {
    galleryImportInProgress = false;
    if (addPhotoButton) addPhotoButton.disabled = false;
    const progress = document.getElementById('galleryImportProgress');
    if (progress) progress.hidden = true;
  }
}

async function shareGalleryPhoto(photoId) {
  const photo = getGallery().find(item => item.id === photoId);
  if (!photo) return;
  try {
    const blob = photo.blob instanceof Blob ? photo.blob : dataUrlToBlob(photo.src);
    const mimeType = blob.type || 'image/png';
    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif' })[mimeType] || 'img';
    const file = new File([blob], `${photo.name || `souvenir-${photo.id}`}.${extension}`, { type: blob.type || 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: galleryText('shareTitle') });
      showToast(galleryText('shareSuccess'));
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    showToast(galleryText('shareUnsupported'));
  } catch (error) {
    if (error.name === 'AbortError') return;
    console.error('Erreur lors du partage de l’image :', error);
    showToast(galleryText('shareError'));
  }
}

function performGalleryAction(action) {
  const photoId = galleryContextPhotoId || currentLightboxId;
  if (!photoId) return;
  closeGalleryActionMenu();
  if (action === 'favorite') {
    togglePhotoFavorite(photoId);
  } else if (action === 'delete') {
    if (confirm(galleryText('confirmDelete'))) deletePhoto(photoId);
  } else if (action === 'select') {
    closeLightbox();
    setMediaSelectionMode('photos', true, photoId);
  } else if (action === 'share') {
    shareGalleryPhoto(photoId);
  } else if (action === 'info') {
    showGalleryInfo(photoId);
  } else if (action === 'zoomIn') {
    lightboxZoom = Math.min(3, lightboxZoom + 0.25);
    updateLightboxTransform();
  } else if (action === 'zoomOut') {
    lightboxZoom = Math.max(1, lightboxZoom - 0.25);
    updateLightboxTransform();
  } else if (action === 'rotate') {
    lightboxRotation = (lightboxRotation + 90) % 360;
    updateLightboxTransform();
  } else if (action === 'reset') {
    lightboxZoom = 1;
    lightboxRotation = 0;
    updateLightboxTransform();
  }
}

function initGallery() {
  const input = document.getElementById('galleryInput');
  const addPhotoButton = document.getElementById('addPhotoBtn');

  galleryReadyPromise = loadGalleryFromStorage().then(photos => {
    if (!window.LocalDataScope.getContext()) return;
    galleryPhotosCache = photos;
    renderGallery();
    updateStats();
  }).catch(error => {
    console.error('Impossible de charger la Galerie depuis IndexedDB :', error);
    galleryPhotosCache = [];
    if (window.LocalDataScope?.getContext?.()) showToast(window.I18n?.t('gallery.importStorageError', { count: 0 }) || 'Impossible d’ouvrir le stockage de la Galerie.');
  });

  input.addEventListener('change', () => {
    const files = Array.from(input.files || []);
    if (files.length) void importGalleryFiles(files, input, addPhotoButton);
  });

  document.getElementById('gallerySelectModeBtn').addEventListener('click', () => setMediaSelectionMode('photos', true));
  document.getElementById('gallerySelectionExit').addEventListener('click', () => exitMediaSelection('photos'));
  document.getElementById('gallerySelectAll').addEventListener('click', () => selectAllMedia('photos'));
  document.getElementById('galleryDeselectAll').addEventListener('click', () => deselectAllMedia('photos'));

  document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
  document.getElementById('galleryViewerMenuTrigger').addEventListener('click', event => {
    if (document.getElementById('galleryActionMenu').hidden) {
      openGalleryActionMenu(currentLightboxId, null, true);
    } else {
      closeGalleryActionMenu();
    }
    event.stopPropagation();
  });
  document.getElementById('gallerySlideshowToggle').addEventListener('click', () => {
    lightboxSlideshowPaused = !lightboxSlideshowPaused;
    updateGallerySlideshowButton();
    startGallerySlideshow();
  });
  document.getElementById('lightboxPrev').addEventListener('click', () => navigateLightbox(-1));
  document.getElementById('lightboxNext').addEventListener('click', () => navigateLightbox(1));
  document.getElementById('galleryActionMenu').addEventListener('click', event => {
    const action = event.target.closest('[data-gallery-action]')?.dataset.galleryAction;
    if (action) performGalleryAction(action);
  });
  document.getElementById('galleryInfoClose').addEventListener('click', () => {
    document.getElementById('galleryInfoDialog').close();
  });
  const galleryInfoDialog = document.getElementById('galleryInfoDialog');
  galleryInfoDialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    galleryInfoDialog.close();
  });
  galleryInfoDialog.addEventListener('click', event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });
  document.addEventListener('pointerdown', event => {
    const menu = document.getElementById('galleryActionMenu');
    const trigger = document.getElementById('galleryViewerMenuTrigger');
    if (!menu.hidden && !menu.contains(event.target) && event.target !== trigger) closeGalleryActionMenu();
  });

  document.getElementById('lightbox').addEventListener('click', (e) => {
    if (e.target.id === 'lightbox') closeLightbox();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.getElementById('galleryActionMenu').hidden) {
      event.preventDefault();
      event.stopPropagation();
      closeGalleryActionMenu(true);
      return;
    }
    if (document.getElementById('lightbox').hidden || document.getElementById('galleryInfoDialog').open) return;
    if (event.key === 'Escape') closeLightbox();
    if (event.key === 'ArrowLeft') navigateLightbox(-1);
    if (event.key === 'ArrowRight') navigateLightbox(1);
  });

  document.getElementById('galleryActionMenu').addEventListener('keydown', event => {
    const items = Array.from(event.currentTarget.querySelectorAll('[role="menuitem"]:not([hidden])'));
    const index = items.indexOf(document.activeElement);
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  });

  window.addEventListener('carnet:languagechange', () => {
    renderGallery();
    if (currentLightboxId) renderLightboxPhoto();
    updateGalleryActionLabels();
    updateGallerySlideshowButton();
  });

  renderGallery();
}

function getMediaPreferencesStorageKey() {
  const profileCode = getPairingState().myCode.trim().toUpperCase();
  return `${MEDIA_SETTINGS_STORAGE_KEY}:${profileCode}`;
}

function getMediaPreferences() {
  const stored = load(getMediaPreferencesStorageKey(), {});
  const preferences = {
    ...MEDIA_SETTINGS_DEFAULTS,
    ...(stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {})
  };
  const booleanPreferences = ['animations', 'glass', 'showFavorites', 'autoNext', 'shuffle', 'recordAnimation', 'lockScreen', 'visualizer', 'slideshowEnabled'];
  const validOptions = {
    density: ['comfortable', 'compact'],
    photoLayout: ['grid', 'mosaic'],
    photoSize: ['small', 'medium', 'large'],
    photoEffect: ['zoom', 'fade', 'none'],
    repeat: ['off', 'one', 'all'],
    playerStyle: ['signature', 'compact'],
    playlistOrder: ['added', 'title', 'recent'],
    slideshowInterval: ['3', '5', '10', 'custom']
  };

  booleanPreferences.forEach(name => {
    if (typeof preferences[name] !== 'boolean') preferences[name] = MEDIA_SETTINGS_DEFAULTS[name];
  });
  Object.entries(validOptions).forEach(([name, options]) => {
    if (!options.includes(preferences[name])) preferences[name] = MEDIA_SETTINGS_DEFAULTS[name];
  });
  preferences.favoriteTrackIds = Array.isArray(preferences.favoriteTrackIds)
    ? [...new Set(preferences.favoriteTrackIds.filter(id => typeof id === 'string' && id.length > 0))]
    : [];
  const customSeconds = Number(preferences.customSlideshowSeconds);
  preferences.customSlideshowSeconds = Number.isFinite(customSeconds)
    ? Math.max(1, Math.min(3600, Math.round(customSeconds)))
    : MEDIA_SETTINGS_DEFAULTS.customSlideshowSeconds;
  return preferences;
}

function applyMediaPreferences(preferences = getMediaPreferences()) {
  const media = document.getElementById('multimedia');
  if (!media) return;

  media.dataset.mediaAnimations = String(preferences.animations);
  media.dataset.mediaGlass = String(preferences.glass);
  media.dataset.mediaDensity = preferences.density;
  media.dataset.mediaPhotoLayout = preferences.photoLayout;
  media.dataset.mediaPhotoSize = preferences.photoSize;
  media.dataset.mediaShowFavorites = String(preferences.showFavorites);
  media.dataset.mediaPlayerStyle = preferences.playerStyle;
  media.dataset.mediaRecordAnimation = String(preferences.recordAnimation);
  media.dataset.mediaLockScreen = String(preferences.lockScreen);
  media.dataset.mediaVisualizer = String(preferences.visualizer);
  document.documentElement.dataset.mediaPhotoEffect = preferences.photoEffect;
  document.documentElement.dataset.mediaAnimations = String(preferences.animations);
  document.documentElement.dataset.mediaGlass = String(preferences.glass);
  updateVinylRotation(Boolean(playlistTracks[currentTrackIndex] && currentAudio && !currentAudio.paused));
  configureMediaSessionActions(preferences.lockScreen);
  updateMediaSessionMetadata();
  updatePlayerPlaybackState();
  const customIntervalRow = document.getElementById('galleryCustomIntervalRow');
  if (customIntervalRow) customIntervalRow.hidden = preferences.slideshowInterval !== 'custom';

  document.querySelectorAll('[data-media-setting]').forEach(control => {
    const value = preferences[control.dataset.mediaSetting];
    if (control.type === 'checkbox') control.checked = value;
    else {
      control.value = value;
      window.CarnetSelectMenus?.refresh(control);
    }
  });
  updateCurrentTrackFavoriteSetting();
  updateGallerySlideshowButton();
  startGallerySlideshow();
}

function updateCurrentTrackFavoriteSetting() {
  const button = document.getElementById('mediaCurrentTrackFavorite');
  const trackName = document.getElementById('mediaCurrentTrackName');
  if (!button || !trackName) return;

  const track = playlistTracks[currentTrackIndex];
  const isFavorite = Boolean(track && getMediaPreferences().favoriteTrackIds.includes(track.id));
  const labelKey = isFavorite ? 'media.removeFavoriteTrack' : 'media.favoriteTrack';
  const label = window.I18n?.t(labelKey) || (isFavorite ? 'Retirer des favoris' : 'Ajouter la piste aux favoris');
  button.disabled = !track;
  button.classList.toggle('is-favorite', isFavorite);
  button.setAttribute('aria-pressed', String(isFavorite));
  button.setAttribute('aria-label', label);
  button.title = label;
  button.textContent = isFavorite ? `⭐ ${label}` : `☆ ${label}`;
  trackName.textContent = track
    ? getTrackMetadata(track).title
    : window.I18n?.t('media.emptyTrack') || 'Aucune musique sélectionnée';
}

function toggleCurrentTrackFavorite() {
  const track = playlistTracks[currentTrackIndex];
  if (!track) {
    showToast(window.I18n?.t('media.addTrackHelp') || 'Ajoutez une piste pour commencer');
    return;
  }

  const preferences = getMediaPreferences();
  const favoriteTrackIds = new Set(preferences.favoriteTrackIds);
  const wasFavorite = favoriteTrackIds.has(track.id);
  if (wasFavorite) favoriteTrackIds.delete(track.id);
  else favoriteTrackIds.add(track.id);

  try {
    save(getMediaPreferencesStorageKey(), { ...preferences, favoriteTrackIds: [...favoriteTrackIds] });
  } catch (error) {
    console.error('Erreur lors de l’enregistrement du favori musical :', error);
    showToast(window.I18n?.t('media.favoriteError') || 'Impossible d’enregistrer ce favori.');
    return;
  }

  updateCurrentTrackFavoriteSetting();
  showToast(window.I18n?.t(wasFavorite ? 'media.favoriteRemoved' : 'media.favoriteAdded'));
}

function getEffectivePlayerArtworkBlob() {
  return customPlayerArtworkBlob || customVinylCenterArtworkBlob || null;
}

function updatePlayerArtworkViews() {
  const blob = getEffectivePlayerArtworkBlob();
  if (blob && customPlayerArtworkObjectUrlBlob !== blob) {
    if (customPlayerArtworkObjectUrl) URL.revokeObjectURL(customPlayerArtworkObjectUrl);
    customPlayerArtworkObjectUrl = URL.createObjectURL(blob);
    customPlayerArtworkObjectUrlBlob = blob;
  } else if (!blob && customPlayerArtworkObjectUrl) {
    URL.revokeObjectURL(customPlayerArtworkObjectUrl);
    customPlayerArtworkObjectUrl = null;
    customPlayerArtworkObjectUrlBlob = null;
  }

  const source = blob ? customPlayerArtworkObjectUrl : DEFAULT_PLAYER_ARTWORK_URL;
  const applySource = image => {
    if (!image) return;
    image.onerror = blob
      ? () => {
        image.onerror = null;
        image.src = DEFAULT_PLAYER_ARTWORK_URL;
      }
      : null;
    image.src = source;
    image.hidden = false;
  };
  applySource(document.getElementById('trackArtwork'));
  applySource(document.getElementById('immersiveArtwork'));
  applySource(document.getElementById('immersiveBackdropArtwork'));

  const vinylImage = document.getElementById('vinylCenterArtwork');
  if (vinylImage) {
    vinylImage.hidden = true;
    vinylImage.removeAttribute('src');
  }
  const label = document.getElementById('trackLabel');
  if (label) label.hidden = true;
  const cover = document.getElementById('trackCover');
  if (cover) {
    cover.setAttribute('aria-label', window.I18n?.t('mediaSettings.playerPhoto') || 'Illustration du lecteur musical');
  }
}

function resetPlayerArtworkForScope() {
  customPlayerArtworkBlob = null;
  customVinylCenterArtworkBlob = null;
  if (customPlayerArtworkObjectUrl) URL.revokeObjectURL(customPlayerArtworkObjectUrl);
  customPlayerArtworkObjectUrl = null;
  customPlayerArtworkObjectUrlBlob = null;
  if (customVinylCenterArtworkObjectUrl) URL.revokeObjectURL(customVinylCenterArtworkObjectUrl);
  customVinylCenterArtworkObjectUrl = null;
  customVinylCenterArtworkObjectUrlBlob = null;
  updatePlayerArtworkViews();
  updatePlayerArtworkPreview(null);
  updateVinylCenterArtworkPreview(null);
}

async function validatePlayerArtworkFile(file) {
  if (!file || !file.type?.startsWith('image/') || !file.size) {
    throw new Error('Choisissez un fichier image valide.');
  }
  const imageUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => image.naturalWidth > 0 && image.naturalHeight > 0
        ? resolve()
        : reject(new Error('Le fichier image ne peut pas être affiché.'));
      image.onerror = () => reject(new Error('Le fichier image ne peut pas être affiché.'));
      image.src = imageUrl;
    });
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
  return file.slice(0, file.size, file.type);
}

function updatePlayerArtworkWelcomePreview(blob) {
  const image = document.getElementById('playerArtworkWelcomePreview');
  if (!image) return;
  if (playerArtworkWelcomePreviewUrl) URL.revokeObjectURL(playerArtworkWelcomePreviewUrl);
  playerArtworkWelcomePreviewUrl = blob ? URL.createObjectURL(blob) : null;
  image.src = playerArtworkWelcomePreviewUrl || DEFAULT_PLAYER_ARTWORK_URL;
}

function showPendingPlayerArtworkWelcome() {
  const candidate = playerArtworkWelcomeCandidate;
  const dialog = document.getElementById('playerArtworkWelcomeDialog');
  if (!candidate || !dialog || !window.LocalDataScope?.isCurrent?.(candidate.scope)) return;
  const profileDialog = document.getElementById('onboardingModal');
  if (profileDialog && !profileDialog.hidden) {
    if (!playerArtworkWelcomeObserver) {
      playerArtworkWelcomeObserver = new MutationObserver(() => {
        if (profileDialog.hidden) {
          playerArtworkWelcomeObserver?.disconnect();
          playerArtworkWelcomeObserver = null;
          showPendingPlayerArtworkWelcome();
        }
      });
      playerArtworkWelcomeObserver.observe(profileDialog, { attributes: true, attributeFilter: ['hidden'] });
    }
    return;
  }
  if (!dialog.open) dialog.showModal();
}

async function preparePlayerArtworkWelcome(context, user) {
  if (!context || !window.LocalDataScope?.isCurrent?.(context)) return;
  try {
    if (await getPlayerArtworkWelcomeSeen(context)) return;
    if (!window.LocalDataScope?.isCurrent?.(context)) return;
    if (customPlayerArtworkBlob || customVinylCenterArtworkBlob) {
      await markPlayerArtworkWelcomeSeen(context);
      return;
    }
    const accountCreatedAt = Date.parse(user?.created_at || '');
    const isNewAccount = context.kind === 'account'
      && Number.isFinite(accountCreatedAt)
      && accountCreatedAt >= PLAYER_ARTWORK_ONBOARDING_CUTOFF;
    const savedSettings = load(STORAGE_KEYS.settings, {});
    const isNewGuest = context.kind === 'guest'
      && (!savedSettings.firstName1?.trim() || !savedSettings.firstName2?.trim());
    if (!isNewAccount && !isNewGuest) return;

    playerArtworkWelcomeCandidate = { scope: context };
    const appStartup = document.documentElement;
    if (appStartup?.dataset.appStartup === 'ready') showPendingPlayerArtworkWelcome();
    else window.addEventListener('carnet:app-ready', showPendingPlayerArtworkWelcome, { once: true });
  } catch (error) {
    console.error('Impossible de préparer la personnalisation initiale du lecteur :', error);
    showToast(window.I18n?.t('media.playerPhotoError') || 'Impossible de charger la personnalisation du lecteur.');
  }
}

async function refreshPlayerArtworkForScope(context, user) {
  resetPlayerArtworkForScope();
  try {
    const [playerArtwork, vinylArtwork] = await Promise.all([
      getPlayerArtwork(),
      getVinylCenterArtwork()
    ]);
    if (!window.LocalDataScope?.isCurrent?.(context)) return;
    customPlayerArtworkBlob = playerArtwork;
    customVinylCenterArtworkBlob = vinylArtwork;
    updatePlayerArtworkViews();
    updatePlayerArtworkPreview(getEffectivePlayerArtworkBlob());
    updateVinylCenterArtworkPreview(vinylArtwork);
    await preparePlayerArtworkWelcome(context, user);
  } catch (error) {
    if (!window.LocalDataScope?.isCurrent?.(context)) return;
    console.error('Impossible de charger la personnalisation du lecteur :', error);
    showToast(window.I18n?.t('media.playerPhotoError') || 'Impossible de charger la personnalisation du lecteur.');
  }
}

function updatePlayerArtworkPreview(blob) {
  const image = document.getElementById('mediaPlayerPhotoPreview');
  const placeholder = document.getElementById('mediaPlayerPhotoPlaceholder');
  const removeButton = document.getElementById('mediaPlayerPhotoRemove');
  const chooseButton = document.getElementById('mediaPlayerPhotoChoose');
  if (!image || !placeholder || !removeButton || !chooseButton) return;

  if (playerArtworkPreviewObjectUrl) URL.revokeObjectURL(playerArtworkPreviewObjectUrl);
  const previewBlob = blob ?? getEffectivePlayerArtworkBlob();
  playerArtworkPreviewObjectUrl = previewBlob ? URL.createObjectURL(previewBlob) : null;
  image.src = playerArtworkPreviewObjectUrl || DEFAULT_PLAYER_ARTWORK_URL;
  image.onerror = playerArtworkPreviewObjectUrl
    ? () => {
      image.onerror = null;
      image.src = DEFAULT_PLAYER_ARTWORK_URL;
    }
    : null;
  image.hidden = false;
  placeholder.hidden = true;
  removeButton.disabled = !customPlayerArtworkBlob && !customVinylCenterArtworkBlob;
  const chooseLabelKey = customPlayerArtworkBlob
    ? 'mediaSettings.replacePlayerPhoto'
    : 'mediaSettings.choosePlayerPhoto';
  chooseButton.dataset.i18n = chooseLabelKey;
  chooseButton.textContent = window.I18n?.t(chooseLabelKey) || 'Choisir une photo';
}

function setPlayerArtworkDraftState(isDraft) {
  document.getElementById('mediaPlayerPhotoSave').hidden = !isDraft;
  document.getElementById('mediaPlayerPhotoCancel').hidden = !isDraft;
  document.getElementById('mediaPlayerPhotoChoose').disabled = isDraft;
}

function updateVinylCenterArtworkPreview(blob) {
  const image = document.getElementById('mediaVinylPhotoPreview');
  const placeholder = document.getElementById('mediaVinylPhotoPlaceholder');
  const removeButton = document.getElementById('mediaVinylPhotoRemove');
  const chooseButton = document.getElementById('mediaVinylPhotoChoose');
  if (!image || !placeholder || !removeButton || !chooseButton) return;

  if (vinylCenterArtworkPreviewObjectUrl) URL.revokeObjectURL(vinylCenterArtworkPreviewObjectUrl);
  vinylCenterArtworkPreviewObjectUrl = blob ? URL.createObjectURL(blob) : null;
  image.hidden = !vinylCenterArtworkPreviewObjectUrl;
  placeholder.hidden = Boolean(vinylCenterArtworkPreviewObjectUrl);
  removeButton.disabled = !customVinylCenterArtworkBlob;
  const chooseLabelKey = customVinylCenterArtworkBlob
    ? 'mediaSettings.replacePlayerPhoto'
    : 'mediaSettings.choosePlayerPhoto';
  chooseButton.dataset.i18n = chooseLabelKey;
  chooseButton.textContent = window.I18n?.t(chooseLabelKey) || 'Choisir une photo';
  if (vinylCenterArtworkPreviewObjectUrl) image.src = vinylCenterArtworkPreviewObjectUrl;
  else image.removeAttribute('src');
}

function setVinylCenterArtworkDraftState(isDraft) {
  document.getElementById('mediaVinylPhotoSave').hidden = !isDraft;
  document.getElementById('mediaVinylPhotoCancel').hidden = !isDraft;
  document.getElementById('mediaVinylPhotoChoose').disabled = isDraft;
}

function updateVinylCenterArtwork() {
  const image = document.getElementById('vinylCenterArtwork');
  if (!image) return;

  if (!customVinylCenterArtworkBlob) {
    image.hidden = true;
    image.removeAttribute('src');
    if (customVinylCenterArtworkObjectUrl) URL.revokeObjectURL(customVinylCenterArtworkObjectUrl);
    customVinylCenterArtworkObjectUrl = null;
    customVinylCenterArtworkObjectUrlBlob = null;
    return;
  }

  if (customVinylCenterArtworkObjectUrlBlob !== customVinylCenterArtworkBlob) {
    if (customVinylCenterArtworkObjectUrl) URL.revokeObjectURL(customVinylCenterArtworkObjectUrl);
    customVinylCenterArtworkObjectUrl = URL.createObjectURL(customVinylCenterArtworkBlob);
    customVinylCenterArtworkObjectUrlBlob = customVinylCenterArtworkBlob;
  }
  image.src = customVinylCenterArtworkObjectUrl;
  image.hidden = false;
}

function initVinylCenterArtworkSetting() {
  const input = document.getElementById('mediaVinylPhotoInput');
  const chooseButton = document.getElementById('mediaVinylPhotoChoose');
  const saveButton = document.getElementById('mediaVinylPhotoSave');
  const cancelButton = document.getElementById('mediaVinylPhotoCancel');
  const removeButton = document.getElementById('mediaVinylPhotoRemove');
  if (!input || !chooseButton || !saveButton || !cancelButton || !removeButton) return;

  let pendingArtwork = null;
  const cancelDraft = () => {
    pendingArtwork = null;
    input.value = '';
    updateVinylCenterArtworkPreview(customVinylCenterArtworkBlob);
    setVinylCenterArtworkDraftState(false);
  };

  chooseButton.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      pendingArtwork = await validatePlayerArtworkFile(file);
    } catch (error) {
      input.value = '';
      showToast(window.I18n?.t('media.vinylPhotoInvalid') || 'Choisissez un fichier image valide.');
      return;
    }

    updateVinylCenterArtworkPreview(pendingArtwork);
    setVinylCenterArtworkDraftState(true);
  });

  saveButton.addEventListener('click', async () => {
    if (!pendingArtwork) return;
    try {
      await saveVinylCenterArtwork(pendingArtwork);
      customVinylCenterArtworkBlob = pendingArtwork;
      cancelDraft();
      updatePlayerArtworkViews();
      updatePlayerArtworkPreview(getEffectivePlayerArtworkBlob());
      showToast(window.I18n?.t('media.vinylPhotoSaved') || 'Photo du disque enregistrée.');
    } catch (error) {
      console.error('Erreur lors de l’enregistrement de la photo du disque :', error);
      showToast(window.I18n?.t('media.vinylPhotoError') || 'Impossible d’enregistrer la photo du disque.');
    }
  });

  cancelButton.addEventListener('click', cancelDraft);
  removeButton.addEventListener('click', async () => {
    try {
      await deleteVinylCenterArtwork();
      customVinylCenterArtworkBlob = null;
      cancelDraft();
      updatePlayerArtworkViews();
      updatePlayerArtworkPreview(getEffectivePlayerArtworkBlob());
      showToast(window.I18n?.t('media.vinylPhotoRemoved') || 'Photo du disque supprimée.');
    } catch (error) {
      console.error('Erreur lors de la suppression de la photo du disque :', error);
      showToast(window.I18n?.t('media.vinylPhotoError') || 'Impossible de supprimer la photo du disque.');
    }
  });

}

function initPlayerArtworkSetting() {
  const input = document.getElementById('mediaPlayerPhotoInput');
  const chooseButton = document.getElementById('mediaPlayerPhotoChoose');
  const saveButton = document.getElementById('mediaPlayerPhotoSave');
  const cancelButton = document.getElementById('mediaPlayerPhotoCancel');
  const removeButton = document.getElementById('mediaPlayerPhotoRemove');
  const welcomeDialog = document.getElementById('playerArtworkWelcomeDialog');
  const welcomeInput = document.getElementById('playerArtworkWelcomeInput');
  const welcomeChooseButton = document.getElementById('playerArtworkWelcomeChoose');
  const welcomeSaveButton = document.getElementById('playerArtworkWelcomeSave');
  const welcomeSkipButton = document.getElementById('playerArtworkWelcomeSkip');
  if (!input || !chooseButton || !saveButton || !cancelButton || !removeButton
    || !welcomeDialog || !welcomeInput || !welcomeChooseButton || !welcomeSaveButton || !welcomeSkipButton) return;

  let pendingArtwork = null;
  const cancelDraft = () => {
    pendingArtwork = null;
    input.value = '';
    updatePlayerArtworkPreview(getEffectivePlayerArtworkBlob());
    setPlayerArtworkDraftState(false);
  };

  chooseButton.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      pendingArtwork = await validatePlayerArtworkFile(file);
    } catch (error) {
      input.value = '';
      showToast(window.I18n?.t('media.playerPhotoInvalid') || 'Choisissez un fichier image valide.');
      return;
    }

    updatePlayerArtworkPreview(pendingArtwork);
    setPlayerArtworkDraftState(true);
  });

  saveButton.addEventListener('click', async () => {
    if (!pendingArtwork) return;
    try {
      await savePlayerArtwork(pendingArtwork, { markWelcomeSeen: true });
      customPlayerArtworkBlob = pendingArtwork;
      cancelDraft();
      updatePlayerArtworkViews();
      updatePlayerArtworkPreview(getEffectivePlayerArtworkBlob());
      showToast(window.I18n?.t('media.playerPhotoSaved') || 'Photo du lecteur enregistrée.');
    } catch (error) {
      console.error('Erreur lors de l’enregistrement de la photo du lecteur :', error);
      showToast(window.I18n?.t('media.playerPhotoError') || 'Impossible d’enregistrer la photo du lecteur.');
    }
  });

  cancelButton.addEventListener('click', cancelDraft);
  removeButton.addEventListener('click', async () => {
    try {
      await deleteAllPlayerArtworks();
      customPlayerArtworkBlob = null;
      customVinylCenterArtworkBlob = null;
      cancelDraft();
      updateVinylCenterArtworkPreview(null);
      updatePlayerArtworkViews();
      updatePlayerArtworkPreview(null);
      showToast(window.I18n?.t('media.playerPhotoRemoved') || 'Photo du lecteur supprimée.');
    } catch (error) {
      console.error('Erreur lors de la suppression de la photo du lecteur :', error);
      showToast(window.I18n?.t('media.playerPhotoError') || 'Impossible de supprimer la photo du lecteur.');
    }
  });

  let welcomePendingArtwork = null;
  const resetWelcomeDraft = () => {
    welcomePendingArtwork = null;
    welcomeInput.value = '';
    welcomeSaveButton.hidden = true;
    updatePlayerArtworkWelcomePreview(null);
  };
  const skipWelcome = async () => {
    const candidate = playerArtworkWelcomeCandidate;
    if (!candidate || !window.LocalDataScope?.isCurrent?.(candidate.scope)) return;
    try {
      await markPlayerArtworkWelcomeSeen(candidate.scope);
      playerArtworkWelcomeCandidate = null;
      playerArtworkWelcomeObserver?.disconnect();
      playerArtworkWelcomeObserver = null;
      resetWelcomeDraft();
      welcomeDialog.close();
    } catch (error) {
      console.error('Impossible d’enregistrer le choix de reporter la personnalisation :', error);
      showToast(window.I18n?.t('media.playerPhotoError') || 'Impossible d’enregistrer cette préférence.');
    }
  };

  welcomeChooseButton.addEventListener('click', () => welcomeInput.click());
  welcomeInput.addEventListener('change', async () => {
    const file = welcomeInput.files?.[0];
    if (!file) return;
    try {
      welcomePendingArtwork = await validatePlayerArtworkFile(file);
      updatePlayerArtworkWelcomePreview(welcomePendingArtwork);
      welcomeSaveButton.hidden = false;
    } catch (error) {
      welcomeInput.value = '';
      showToast(window.I18n?.t('media.playerPhotoInvalid') || 'Choisissez un fichier image valide.');
    }
  });
  welcomeSaveButton.addEventListener('click', async () => {
    const candidate = playerArtworkWelcomeCandidate;
    if (!welcomePendingArtwork || !candidate || !window.LocalDataScope?.isCurrent?.(candidate.scope)) return;
    try {
      await savePlayerArtwork(welcomePendingArtwork, { markWelcomeSeen: true });
      customPlayerArtworkBlob = welcomePendingArtwork;
      playerArtworkWelcomeCandidate = null;
      resetWelcomeDraft();
      updatePlayerArtworkViews();
      updatePlayerArtworkPreview(getEffectivePlayerArtworkBlob());
      welcomeDialog.close();
      showToast(window.I18n?.t('media.playerPhotoSaved') || 'Photo du lecteur enregistrée.');
    } catch (error) {
      console.error('Erreur lors de l’enregistrement de la personnalisation initiale :', error);
      showToast(window.I18n?.t('media.playerPhotoError') || 'Impossible d’enregistrer la photo du lecteur.');
    }
  });
  welcomeSkipButton.addEventListener('click', () => { void skipWelcome(); });
  welcomeDialog.addEventListener('cancel', event => {
    event.preventDefault();
    void skipWelcome();
  });
  welcomeDialog.addEventListener('click', event => {
    if (event.target === welcomeDialog) void skipWelcome();
  });
  welcomeDialog.addEventListener('close', resetWelcomeDraft);
  updatePlayerArtworkViews();
  updatePlayerArtworkPreview(null);
  updatePlayerArtworkWelcomePreview(null);
}

function initMediaSettings() {
  const dialog = document.getElementById('mediaSettingsDialog');
  const openButton = document.getElementById('mediaSettingsOpen');
  const closeButton = document.getElementById('mediaSettingsClose');
  const doneButton = document.getElementById('mediaSettingsDone');
  const playerArtworkSettingsButton = document.getElementById('settingsPlayerArtworkOpen');
  const tabs = Array.from(document.querySelectorAll('[data-media-settings-tab]'));
  if (!dialog || !openButton || !tabs.length) return;

  if (dialog.parentElement?.id === 'multimedia') document.body.append(dialog);
  initPlayerArtworkSetting();
  initVinylCenterArtworkSetting();
  let activeCategory = 'general';
  let returnFocusTarget = openButton;
  const selectCategory = (category, focus = false) => {
    activeCategory = category;
    tabs.forEach(tab => {
      const selected = tab.dataset.mediaSettingsTab === category;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });
    document.querySelectorAll('[data-media-settings-panel]').forEach(panel => {
      const selected = panel.dataset.mediaSettingsPanel === category;
      panel.hidden = !selected;
      panel.classList.toggle('is-active', selected);
    });
  };

  tabs.forEach(tab => tab.addEventListener('click', () => selectCategory(tab.dataset.mediaSettingsTab)));
  dialog.querySelector('.media-settings-tabs')?.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextCategory = event.key === 'Home' ? 'general'
      : event.key === 'End' ? 'music'
        : event.key === 'ArrowRight' ? 'photos' : 'general';
    const currentIndex = tabs.findIndex(tab => tab.dataset.mediaSettingsTab === activeCategory);
    const orderedCategories = tabs.map(tab => tab.dataset.mediaSettingsTab);
    const nextIndex = event.key === 'ArrowRight'
      ? (currentIndex + 1) % tabs.length
      : event.key === 'ArrowLeft'
        ? (currentIndex - 1 + tabs.length) % tabs.length
        : orderedCategories.indexOf(nextCategory);
    selectCategory(orderedCategories[nextIndex], true);
  });

  openButton.addEventListener('click', () => {
    returnFocusTarget = openButton;
    applyMediaPreferences();
    dialog.showModal();
    tabs.find(tab => tab.dataset.mediaSettingsTab === activeCategory)?.focus();
  });
  playerArtworkSettingsButton?.addEventListener('click', () => {
    returnFocusTarget = playerArtworkSettingsButton;
    selectCategory('music');
    applyMediaPreferences();
    dialog.showModal();
    tabs.find(tab => tab.dataset.mediaSettingsTab === 'music')?.focus();
  });
  closeButton?.addEventListener('click', () => dialog.close());
  doneButton?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => returnFocusTarget?.focus());

  dialog.querySelectorAll('[data-media-setting]').forEach(control => {
    control.addEventListener('change', () => {
      const name = control.dataset.mediaSetting;
      const value = control.type === 'checkbox'
        ? control.checked
        : control.type === 'number'
          ? Math.max(1, Math.min(3600, Math.round(Number(control.value) || MEDIA_SETTINGS_DEFAULTS[name])))
          : control.value;
      const preferences = { ...getMediaPreferences(), [name]: value };
      save(getMediaPreferencesStorageKey(), preferences);
      applyMediaPreferences(preferences);

      if (name === 'photoEffect' && !document.getElementById('lightbox').hidden) {
        renderLightboxPhoto();
      }
      if (name === 'playlistOrder') {
        renderPlaylist();
      }
    });
  });

  window.addEventListener('storage', event => {
    if (event.key === getMediaPreferencesStorageKey()) applyMediaPreferences();
  });

  selectCategory(activeCategory);
  applyMediaPreferences();
}

function sortPlaylistTracks(tracks, order = getMediaPreferences().playlistOrder) {
  const sortedTracks = [...tracks];
  if (order === 'title') {
    sortedTracks.sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }));
  } else if (order === 'recent') {
    sortedTracks.sort((left, right) => (right.added || 0) - (left.added || 0));
  } else {
    sortedTracks.sort((left, right) => (left.added || 0) - (right.added || 0));
  }
  return sortedTracks;
}

async function renderPlaylist() {
  try {
    const currentTrackId = playlistTracks[currentTrackIndex]?.id;
    playlistTracks = sortPlaylistTracks(await getStoredAudios());
    if (currentTrackId) {
      currentTrackIndex = playlistTracks.findIndex(track => track.id === currentTrackId);
    }
    const tracks = playlistTracks;
    const list = document.getElementById('playlistList');

    if (!tracks.length) {
      list.innerHTML = `<div class="empty-state"><span class="empty-icon">🎵</span><p>${window.I18n?.t('media.noTracks') || 'Aucune musique pour l\'instant'}</p><p class="empty-sub">${window.I18n?.t('media.addTrackHelp') || 'Ajoutez vos pistes préférées !'}</p></div>`;
      updatePlayerPlaybackState();
      updateMediaSelectionUI('music');
      return true;
    }

    list.innerHTML = '';
    tracks.forEach((track, index) => {
      const item = document.createElement('div');
      item.className = 'playlist-item';
      item.classList.toggle('is-current', index === currentTrackIndex);
      item.classList.toggle('is-playing', index === currentTrackIndex && Boolean(currentAudio && !currentAudio.paused));
      item.dataset.id = track.id;
      item.dataset.mediaSelectable = 'true';
      item.tabIndex = -1;
      item.innerHTML = `
        <span class="media-selection-check">${mediaSelectionIds.music.has(String(track.id)) ? '✓' : ''}</span>
        <div class="playlist-info">
          <span class="playlist-icon">🎶</span>
          <div>
            <div class="playlist-title">${escapeHtml(track.name)}</div>
            <div class="playlist-meta">${escapeHtml(track.type || window.I18n?.t('media.audioFile') || 'Fichier audio')}</div>
          </div>
        </div>
        <div class="playlist-actions">
          <button class="btn-secondary btn-sm" data-play-index="${index}">${window.I18n?.t('media.listen') || 'Écouter'}</button>
          <button class="playlist-delete-btn" type="button" data-delete-track-id="${track.id}" aria-label="${window.I18n?.t('media.deleteTrack') || 'Supprimer la musique'}">🗑️</button>
        </div>
      `;
      list.appendChild(item);

      const selectionCheckbox = item.querySelector('.media-selection-check');
      selectionCheckbox.addEventListener('click', event => {
        event.stopPropagation();
        if (Date.now() < mediaSelectionSuppressClickUntil.music) return;
        if (mediaSelectionMode.music) toggleMediaSelection('music', track.id);
      });
      selectionCheckbox.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        if (mediaSelectionMode.music) toggleMediaSelection('music', track.id);
      });

      item.addEventListener('click', event => {
        if (event.target.closest('button') || Date.now() < mediaSelectionSuppressClickUntil.music) return;
        if (mediaSelectionMode.music) toggleMediaSelection('music', track.id);
      });
      item.addEventListener('contextmenu', event => event.preventDefault());
      let pressTimer = null;
      let pressOrigin = null;
      item.addEventListener('pointerdown', event => {
        if (event.button !== 0 || event.target.closest('button')) return;
        pressOrigin = { x: event.clientX, y: event.clientY };
        pressTimer = setTimeout(() => {
          mediaSelectionSuppressClickUntil.music = Date.now() + 700;
          activateMediaSelection('music', track.id);
        }, 560);
      });
      item.addEventListener('pointermove', event => {
        if (pressOrigin && (Math.abs(event.clientX - pressOrigin.x) > 10 || Math.abs(event.clientY - pressOrigin.y) > 10)) clearTimeout(pressTimer);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => item.addEventListener(type, () => {
        clearTimeout(pressTimer);
        pressOrigin = null;
      }));
    });

    list.querySelectorAll('[data-play-index]').forEach(btn => {
      btn.addEventListener('click', () => playTrack(Number(btn.dataset.playIndex)));
    });

    list.querySelectorAll('[data-delete-track-id]').forEach(btn => {
      btn.addEventListener('click', (event) => {
        if (!confirm(window.I18n?.t('media.confirmDeleteTrack') || 'Voulez-vous vraiment supprimer cette musique ?')) return;
        const trackId = event.currentTarget.dataset.deleteTrackId;
        const deleteItem = event.currentTarget.closest('.playlist-item');
        deleteItem?.classList.add('is-removing');
        setTimeout(() => {
          if (deleteItem?.isConnected) {
            deleteTrack(trackId);
          }
        }, 180);
      });
    });
    updateMediaSelectionUI('music');
    return true;
  } catch (error) {
    console.error('Erreur lors du chargement de la playlist :', error);
    return false;
  }
}

async function deleteTrack(id) {
  const trackIndex = playlistTracks.findIndex(track => track.id === id);
  if (trackIndex === -1) return;

  const wasCurrentTrack = currentTrackIndex === trackIndex;
  const audio = currentAudio;

  try {
    await deleteAudioRecord(id);
  } catch (error) {
    console.error('Erreur lors de la suppression de la musique :', error);
    showToast(window.I18n?.t('media.deleteTrackError') || 'Impossible de supprimer cette piste.');
    return;
  }

  const preferences = getMediaPreferences();
  if (preferences.favoriteTrackIds.includes(id)) {
    try {
      save(getMediaPreferencesStorageKey(), {
        ...preferences,
        favoriteTrackIds: preferences.favoriteTrackIds.filter(trackId => trackId !== id)
      });
    } catch (error) {
      console.error('Erreur lors du nettoyage du favori musical :', error);
      showToast(window.I18n?.t('media.favoriteError') || 'Impossible d’enregistrer ce favori.');
    }
  }

  const refreshedTracks = sortPlaylistTracks(await getStoredAudios());
  playlistTracks = refreshedTracks;

  if (wasCurrentTrack) {
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.src = '';
      audio.load();
    }

    if (playlistTracks.length === 0) {
      currentTrackIndex = -1;
      if (currentAudioObjectUrl) URL.revokeObjectURL(currentAudioObjectUrl);
      currentAudioObjectUrl = null;
      updatePlayerUI();
    } else {
      const nextIndex = trackIndex < playlistTracks.length ? trackIndex : playlistTracks.length - 1;
      currentTrackIndex = nextIndex;
      await playTrack(nextIndex);
    }
  } else {
    if (currentTrackIndex > trackIndex) {
      currentTrackIndex -= 1;
    }
    updatePlayerUI();
  }

  await renderPlaylist();
  showToast(`✅ ${window.I18n?.t('media.deleted') || 'Musique supprimée avec succès.'}`);
}

function updatePlayerUI() {
  const track = playlistTracks[currentTrackIndex];
  const titleEl = document.getElementById('trackTitle');
  const artistEl = document.getElementById('trackArtist');
  const albumEl = document.getElementById('trackAlbum');
  const progressEl = document.getElementById('trackProgress');
  const timeEl = document.getElementById('trackTime');
  updatePlayerPlaybackState();

  if (!track) {
    toggleVinylFullscreen(false);
    titleEl.textContent = window.I18n?.t('media.emptyTrack') || 'Aucune musique sélectionnée';
    artistEl.textContent = window.I18n?.t('media.addTrackHelp') || 'Ajoutez une piste pour commencer';
    albumEl.textContent = window.I18n?.t('media.albumDefault') || 'Notre Carnet';
    progressEl.value = 0;
    timeEl.textContent = '00:00 / 00:00';
    updatePlayerProgressDisplays();
    updateTrackArtwork(null);
    updateCurrentTrackFavoriteSetting();
    updateImmersiveArtwork(null);
    updateMediaSessionMetadata();
    return;
  }

  const metadata = getTrackMetadata(track);
  titleEl.textContent = metadata.title;
  artistEl.textContent = metadata.artist;
  albumEl.textContent = metadata.album;
  updateCurrentTrackFavoriteSetting();
  progressEl.value = 0;
  timeEl.textContent = '00:00 / 00:00';
  updatePlayerProgressDisplays();
  updateTrackArtwork(track);
  updateImmersiveArtwork(track);
  updatePlayerVolumeDisplay();
  updateMediaSessionMetadata();
  toggleVinylFullscreen(document.getElementById('playlistPlayer').classList.contains('is-vinyl-fullscreen'));
}

function updatePlayerPlaybackState() {
  const isPlaying = Boolean(playlistTracks[currentTrackIndex] && currentAudio && !currentAudio.paused);
  document.getElementById('playlistPlayer').classList.toggle('is-playing', isPlaying);
  updateVinylRotation(isPlaying);
  syncImmersiveProgressAnimation();
  document.querySelectorAll('#playlistList .playlist-item').forEach((item, index) => {
    const isCurrent = index === currentTrackIndex;
    item.classList.toggle('is-current', isCurrent);
    item.classList.toggle('is-playing', isCurrent && isPlaying);
  });
  const button = document.getElementById('playPauseBtn');
  button.classList.toggle('is-playing', isPlaying);
  const actionLabel = window.I18n?.t(isPlaying ? 'media.pauseTrack' : 'media.playTrack')
    || (isPlaying ? 'Mettre la piste en pause' : 'Lire la piste');
  button.setAttribute('aria-label', actionLabel);
  button.title = actionLabel;
  const session = navigator.mediaSession;
  if (session) {
    session.playbackState = !getMediaPreferences().lockScreen
      ? 'none'
      : isPlaying ? 'playing' : playlistTracks[currentTrackIndex] ? 'paused' : 'none';
    if (getMediaPreferences().lockScreen) updateMediaSessionPosition();
  }
}

function stopImmersiveProgressAnimation() {
  if (immersiveProgressFrame !== null) cancelAnimationFrame(immersiveProgressFrame);
  immersiveProgressFrame = null;
}

function updateImmersiveProgress() {
  const ring = document.getElementById('immersiveProgressRing');
  if (!ring) return;
  const remainingDisplay = document.getElementById('immersiveRemainingTime');
  const trail = document.getElementById('immersiveProgressTrail');
  const dot = document.getElementById('immersiveProgressDot');

  const duration = Number(currentAudio?.duration);
  const rawTime = Number(currentAudio?.currentTime);
  const validDuration = Number.isFinite(duration) && duration > 0;
  const currentTime = !validDuration
    ? 0
    : currentAudio?.ended
      ? duration
      : Math.max(0, Math.min(Number.isFinite(rawTime) ? rawTime : 0, duration));
  const progress = validDuration ? currentTime / duration : 0;
  const remaining = validDuration ? Math.max(0, duration - currentTime) : 0;
  ring.style.strokeDashoffset = String(100 * (1 - progress));
  if (remainingDisplay) remainingDisplay.textContent = formatMediaTime(remaining);

  const angle = (progress * Math.PI * 2) - (Math.PI / 2);
  const pointX = 50 + (47 * Math.cos(angle));
  const pointY = 50 + (47 * Math.sin(angle));
  if (dot) {
    dot.setAttribute('cx', String(pointX));
    dot.setAttribute('cy', String(pointY));
  }

  if (trail) {
    if (progress <= 0) {
      trail.setAttribute('d', '');
    } else {
      const trailStart = Math.max(0, progress - 0.022);
      const trailAngle = (trailStart * Math.PI * 2) - (Math.PI / 2);
      const startX = 50 + (47 * Math.cos(trailAngle));
      const startY = 50 + (47 * Math.sin(trailAngle));
      trail.setAttribute('d', `M ${startX} ${startY} A 47 47 0 0 1 ${pointX} ${pointY}`);
    }
  }
}

function syncImmersiveProgressAnimation() {
  const player = document.getElementById('playlistPlayer');
  const audio = currentAudio;
  if (!player?.classList.contains('is-vinyl-fullscreen')
    || player.classList.contains('is-vinyl-immersive-exiting')
    || !audio || audio.paused || audio.ended) {
    stopImmersiveProgressAnimation();
    updateImmersiveProgress();
    return;
  }
  if (immersiveProgressFrame !== null) return;

  const updateFrame = () => {
    immersiveProgressFrame = null;
    if (currentAudio !== audio || audio.paused || audio.ended
      || !player.classList.contains('is-vinyl-fullscreen')
      || player.classList.contains('is-vinyl-immersive-exiting')) {
      updateImmersiveProgress();
      return;
    }
    updateImmersiveProgress();
    immersiveProgressFrame = requestAnimationFrame(updateFrame);
  };
  immersiveProgressFrame = requestAnimationFrame(updateFrame);
}

function getTrackMetadata(track) {
  const filename = (track?.name || '').replace(/\.[^.]+$/, '');
  const artistTitle = filename.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  return {
    title: artistTitle ? artistTitle[2] : filename,
    artist: artistTitle ? artistTitle[1] : (window.I18n?.t('media.unknownArtist') || 'Artiste inconnu'),
    album: track?.album || window.I18n?.t('media.albumDefault') || 'Notre Carnet'
  };
}

function updatePlayerProgressDisplays() {
  const trackProgress = document.getElementById('trackProgress');
  const trackTime = document.getElementById('trackTime');
  const elapsedDisplay = document.getElementById('trackElapsed');
  const remainingDisplay = document.getElementById('trackRemaining');
  if (!trackTime || !elapsedDisplay || !remainingDisplay) return;
  const isImmersive = document.getElementById('playlistPlayer')?.classList.contains('is-vinyl-fullscreen');

  const duration = currentAudio?.duration;
  if (!Number.isFinite(duration) || duration <= 0) {
    elapsedDisplay.textContent = '00:00';
    remainingDisplay.textContent = isImmersive ? '00:00' : '−00:00';
    trackTime.textContent = '00:00 / 00:00';
    if (trackProgress && !currentAudio) trackProgress.value = 0;
    updateImmersiveProgress();
    return;
  }

  const currentTime = currentAudio.ended
    ? duration
    : Math.max(0, Math.min(Number.isFinite(currentAudio.currentTime) ? currentAudio.currentTime : 0, duration));
  const remainingTime = currentAudio.ended ? 0 : duration - currentTime;
  if (trackProgress) trackProgress.value = String((currentTime / duration) * 100);
  elapsedDisplay.textContent = formatMediaTime(currentTime);
  remainingDisplay.textContent = `${isImmersive ? '' : '−'}${formatMediaTime(remainingTime)}`;
  trackTime.textContent = `${formatMediaTime(currentTime)} / ${formatMediaTime(duration)}`;
  updateImmersiveProgress();
}

function updatePlayerVolumeDisplay() {
  const volumeControl = document.getElementById('trackVolume');
  if (volumeControl) volumeControl.value = String(currentAudio?.volume ?? 1);
}

function getTrackArtworkDataUrl(track) {
  if (!track?.artwork || !(track.artwork instanceof Blob)) return Promise.resolve(null);
  if (artworkCacheTrackId === track.id && artworkCacheBlob === track.artwork) return artworkCachePromise;

  artworkCacheTrackId = track.id;
  artworkCacheBlob = track.artwork;
  artworkCachePromise = new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => reject(reader.error || new Error('Impossible de lire la pochette.'));
    reader.readAsDataURL(track.artwork);
  });
  return artworkCachePromise;
}

function updateImmersiveArtwork() {
  updatePlayerArtworkViews();
}

function updateTrackArtwork() {
  updatePlayerArtworkViews();
}

function updateMediaSessionMetadata() {
  const session = navigator.mediaSession;
  if (!session) return;

  const track = playlistTracks[currentTrackIndex];
  if (!getMediaPreferences().lockScreen || !track || typeof window.MediaMetadata !== 'function') {
    session.metadata = null;
    return;
  }

  const details = getTrackMetadata(track);
  const metadata = { title: details.title, artist: details.artist, album: details.album };
  session.metadata = new window.MediaMetadata(metadata);

  getTrackArtworkDataUrl(track).then(artwork => {
    if (!artwork || playlistTracks[currentTrackIndex] !== track || !getMediaPreferences().lockScreen) return;
    session.metadata = new window.MediaMetadata({
      ...metadata,
      artwork: [{ src: artwork, sizes: '512x512', type: track.artwork.type || 'image/jpeg' }]
    });
  }).catch(error => {
    console.error('Erreur lors de la préparation de la pochette Media Session :', error);
  });
}

function configureMediaSessionActions(enabled) {
  const session = navigator.mediaSession;
  if (!session || typeof session.setActionHandler !== 'function') return;

  const handlers = enabled ? {
    play: playMediaSessionTrack,
    pause: () => {
      musicWantsPlayback = false;
      if (currentTrackIndex >= 0) getAudioPlayer().pause();
    },
    previoustrack: playPreviousTrack,
    nexttrack: playNextTrack,
    seekto: details => {
      const audio = getAudioPlayer();
      if (Number.isFinite(details.seekTime) && Number.isFinite(audio.duration)) {
        audio.currentTime = Math.max(0, Math.min(audio.duration, details.seekTime));
      }
    }
  } : {};

  ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto'].forEach(action => {
    try {
      session.setActionHandler(action, handlers[action] || null);
    } catch (error) {
      if (error.name !== 'NotSupportedError') {
        console.error(`Impossible d’enregistrer la commande Media Session "${action}" :`, error);
      }
    }
  });
}

function playMediaSessionTrack() {
  if (currentTrackIndex < 0) {
    playTrack(0);
    return;
  }
  const audio = getAudioPlayer();
  musicWantsPlayback = true;
  if (audio.paused && !audioInterruptions.size) {
    audio.play().catch(() => {
      musicWantsPlayback = false;
      showToast(window.I18n?.t('media.playbackError') || 'Lecture impossible pour cette piste.');
    });
  }
}

function updateMediaSessionPosition() {
  const session = navigator.mediaSession;
  const audio = currentAudio;
  if (!session || typeof session.setPositionState !== 'function' || !audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
  try {
    session.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(audio.currentTime, audio.duration)
    });
  } catch (error) {
    if (error.name !== 'TypeError') console.error('Impossible de synchroniser la position Media Session :', error);
  }
}

function pushVinylFullscreenHistoryEntry() {
  if (!window.history?.pushState) return;
  ensureAppBackSentinel();
  vinylImmersivePreviousHistoryState = history.state;
  vinylImmersivePreviousUrl = location.href;
  history.pushState(
    { ...(history.state && typeof history.state === 'object' ? history.state : {}), [VINYL_FULLSCREEN_HISTORY_KEY]: true },
    '',
    location.href
  );
}

function lockVinylImmersiveScroll() {
  const body = document.body;
  const root = document.documentElement;
  vinylImmersiveScrollPosition = { x: window.scrollX, y: window.scrollY };
  vinylImmersivePreviousScrollOffsets = {
    top: body.style.getPropertyValue('--vinyl-immersive-scroll-top'),
    topPriority: body.style.getPropertyPriority('--vinyl-immersive-scroll-top'),
    left: body.style.getPropertyValue('--vinyl-immersive-scroll-left'),
    leftPriority: body.style.getPropertyPriority('--vinyl-immersive-scroll-left')
  };
  body.style.setProperty('--vinyl-immersive-scroll-top', `${-vinylImmersiveScrollPosition.y}px`);
  body.style.setProperty('--vinyl-immersive-scroll-left', `${-vinylImmersiveScrollPosition.x}px`);
  root.classList.add('is-vinyl-immersive');
  body.classList.add('is-vinyl-immersive');
}

function restoreVinylImmersiveScroll() {
  const position = vinylImmersiveScrollPosition;
  const previousOffsets = vinylImmersivePreviousScrollOffsets;
  const body = document.body;
  body.classList.remove('is-vinyl-immersive');
  document.documentElement.classList.remove('is-vinyl-immersive');
  if (previousOffsets) {
    if (previousOffsets.top) {
      body.style.setProperty('--vinyl-immersive-scroll-top', previousOffsets.top, previousOffsets.topPriority);
    } else {
      body.style.removeProperty('--vinyl-immersive-scroll-top');
    }
    if (previousOffsets.left) {
      body.style.setProperty('--vinyl-immersive-scroll-left', previousOffsets.left, previousOffsets.leftPriority);
    } else {
      body.style.removeProperty('--vinyl-immersive-scroll-left');
    }
  }
  vinylImmersiveScrollPosition = null;
  vinylImmersivePreviousScrollOffsets = null;
  if (position) {
    const root = document.documentElement;
    const previousBehavior = root.style.getPropertyValue('scroll-behavior');
    const previousBehaviorPriority = root.style.getPropertyPriority('scroll-behavior');
    root.style.setProperty('scroll-behavior', 'auto', 'important');
    window.scrollTo(position.x, position.y);
    if (previousBehavior) {
      root.style.setProperty('scroll-behavior', previousBehavior, previousBehaviorPriority);
    } else {
      root.style.removeProperty('scroll-behavior');
    }
  }
}

function toggleVinylFullscreen(forceState, options = {}) {
  const player = document.getElementById('playlistPlayer');
  if (!player) return;

  const isFullscreen = forceState ?? !player.classList.contains('is-vinyl-fullscreen');
  const wasFullscreen = player.classList.contains('is-vinyl-fullscreen');
  const body = document.body;

  if (isFullscreen && !wasFullscreen) {
    if (vinylImmersiveExitTimer !== null) {
      window.clearTimeout(vinylImmersiveExitTimer);
      vinylImmersiveExitTimer = null;
    }
    player.classList.remove('is-vinyl-immersive-exiting');
    body.classList.remove('is-vinyl-immersive-exiting');
    vinylImmersivePreviousFocus = document.activeElement;
    pushVinylFullscreenHistoryEntry();
    vinylImmersiveLastTap = null;
    lockVinylImmersiveScroll();
    player.classList.add('is-vinyl-fullscreen');
    updatePlayerProgressDisplays();
    syncImmersiveProgressAnimation();
  } else if (!isFullscreen && wasFullscreen) {
    if (player.classList.contains('is-vinyl-immersive-exiting')) return;

    stopImmersiveProgressAnimation();
    if (history.state?.[VINYL_FULLSCREEN_HISTORY_KEY]) {
      history.replaceState(vinylImmersivePreviousHistoryState, '', vinylImmersivePreviousUrl || location.href);
      vinylImmersivePreviousHistoryState = null;
      vinylImmersivePreviousUrl = '';
    }

    const finishExit = () => {
      vinylImmersiveExitTimer = null;
      stopImmersiveProgressAnimation();
      player.classList.remove('is-vinyl-fullscreen', 'is-vinyl-immersive-exiting');
      body.classList.remove('is-vinyl-immersive-exiting');
      restoreVinylImmersiveScroll();
      if (vinylImmersivePreviousFocus instanceof HTMLElement && vinylImmersivePreviousFocus.isConnected) {
        vinylImmersivePreviousFocus.focus({ preventScroll: true });
      }
      vinylImmersivePreviousFocus = null;
    };

    player.classList.add('is-vinyl-immersive-exiting');
    body.classList.add('is-vinyl-immersive-exiting');
    const media = document.getElementById('multimedia');
    const motionReduced = media?.dataset.mediaAnimations === 'false'
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (options.instant || motionReduced) {
      finishExit();
    } else {
      vinylImmersiveExitTimer = window.setTimeout(finishExit, 220);
    }
    return;
  } else if (isFullscreen && wasFullscreen && player.classList.contains('is-vinyl-immersive-exiting')) {
    if (vinylImmersiveExitTimer !== null) {
      window.clearTimeout(vinylImmersiveExitTimer);
      vinylImmersiveExitTimer = null;
    }
    player.classList.remove('is-vinyl-immersive-exiting');
    body.classList.remove('is-vinyl-immersive-exiting');
    if (!history.state?.[VINYL_FULLSCREEN_HISTORY_KEY]) pushVinylFullscreenHistoryEntry();
    updatePlayerProgressDisplays();
    syncImmersiveProgressAnimation();
  } else {
    return;
  }
}

function initVinylExpandGesture() {
  const player = document.getElementById('playlistPlayer');
  const handle = document.getElementById('vinylExpandHandle');
  if (!player || !handle) return;

  const maxDragDistance = 120;
  let activePointerId = null;
  let startY = 0;
  let dragDistance = 0;
  const canExpand = () => playlistTracks[currentTrackIndex]
    && !player.classList.contains('is-vinyl-fullscreen')
    && !player.classList.contains('is-vinyl-immersive-exiting');
  const resetDrag = () => {
    activePointerId = null;
    dragDistance = 0;
    player.classList.remove('is-vinyl-dragging');
    handle.classList.remove('is-vinyl-dragging');
    player.style.removeProperty('--vinyl-drag-scale');
    handle.style.removeProperty('--vinyl-drag-offset');
  };
  const finishDrag = (event, cancelled = false) => {
    if (event.pointerId !== activePointerId) return;
    const shouldExpand = !cancelled && dragDistance >= maxDragDistance && canExpand();
    resetDrag();
    if (shouldExpand) toggleVinylFullscreen(true);
  };

  handle.addEventListener('pointerdown', event => {
    if (!canExpand() || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    activePointerId = event.pointerId;
    startY = event.clientY;
    dragDistance = 0;
    player.classList.add('is-vinyl-dragging');
    handle.classList.add('is-vinyl-dragging');
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (event.pointerId !== activePointerId) return;
    dragDistance = Math.min(maxDragDistance, Math.max(0, startY - event.clientY));
    player.style.setProperty('--vinyl-drag-scale', String(1 + (dragDistance / maxDragDistance) * 0.75));
    handle.style.setProperty('--vinyl-drag-offset', `${-dragDistance}px`);
  });
  handle.addEventListener('pointerup', event => finishDrag(event));
  handle.addEventListener('pointercancel', event => finishDrag(event, true));
  handle.addEventListener('lostpointercapture', event => finishDrag(event, true));
  handle.addEventListener('click', event => {
    if (event.detail === 0 && canExpand()) toggleVinylFullscreen(true);
  });
}

function handleVinylImmersivePointerDown(event) {
  const player = document.getElementById('playlistPlayer');
  if (!player || event.button !== 0 || !event.isPrimary) return;
  if (player.classList.contains('is-vinyl-immersive-exiting')) {
    vinylImmersiveLastTap = null;
    return;
  }

  const isFullscreen = player.classList.contains('is-vinyl-fullscreen');
  const targetSelector = isFullscreen ? '.immersive-artwork-frame' : '#trackCover';
  const toggleTarget = event.target instanceof Element ? event.target.closest(targetSelector) : null;
  if (!toggleTarget || (!isFullscreen && !playlistTracks[currentTrackIndex])) {
    vinylImmersiveLastTap = null;
    return;
  }

  const mode = isFullscreen ? 'fullscreen' : 'normal';
  const now = performance.now();
  if (vinylImmersiveLastTap?.mode === mode && now - vinylImmersiveLastTap.time <= 450) {
    vinylImmersiveLastTap = null;
    event.preventDefault();
    event.stopImmediatePropagation();
    toggleVinylFullscreen(!isFullscreen);
    return;
  }
  vinylImmersiveLastTap = { mode, time: now };
}

function updateVinylRotation(isPlaying) {
  const cover = document.getElementById('trackCover');
  const media = document.getElementById('multimedia');
  if (!cover || !media) return;

  const motionAllowed = media.dataset.mediaAnimations !== 'false'
    && media.dataset.mediaRecordAnimation !== 'false'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!motionAllowed) {
    vinylDecelerationToken += 1;
    if (vinylDecelerationFrame !== null) cancelAnimationFrame(vinylDecelerationFrame);
    vinylDecelerationFrame = null;
    vinylRotationAnimation?.cancel();
    vinylRotationAnimation = null;
    cover.classList.remove('is-rotating');
    return;
  }

  if (typeof cover.animate !== 'function') {
    cover.classList.toggle('is-rotating', isPlaying);
    return;
  }

  if (isPlaying) {
    vinylDecelerationToken += 1;
    if (vinylDecelerationFrame !== null) cancelAnimationFrame(vinylDecelerationFrame);
    vinylDecelerationFrame = null;
    if (!vinylRotationAnimation || vinylRotationAnimation.playState === 'idle') {
      vinylRotationAnimation = cover.animate(
        [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
        { duration: 18000, iterations: Infinity, easing: 'linear' }
      );
      vinylRotationAnimation.pause();
    }
    vinylRotationAnimation.playbackRate = 1;
    vinylRotationAnimation.play();
    return;
  }

  if (!vinylRotationAnimation || vinylRotationAnimation.playState !== 'running' || vinylDecelerationFrame !== null) return;

  const animation = vinylRotationAnimation;
  const initialRate = animation.playbackRate;
  const startTime = performance.now();
  const token = ++vinylDecelerationToken;
  const decelerate = now => {
    if (token !== vinylDecelerationToken) return;
    const progress = Math.min((now - startTime) / 750, 1);
    animation.playbackRate = initialRate * (1 - progress) ** 2;
    if (progress < 1) {
      vinylDecelerationFrame = requestAnimationFrame(decelerate);
    } else {
      animation.pause();
      animation.playbackRate = 1;
      vinylDecelerationFrame = null;
    }
  };
  vinylDecelerationFrame = requestAnimationFrame(decelerate);
}

function getAudioPlayer() {
  if (!currentAudio) {
    currentAudio = new Audio();
    currentAudio.addEventListener('ended', () => {
      updatePlayerProgressDisplays();
      playNextTrack(true);
    });
    currentAudio.addEventListener('play', updatePlayerPlaybackState);
    currentAudio.addEventListener('pause', updatePlayerPlaybackState);
    currentAudio.addEventListener('volumechange', updatePlayerVolumeDisplay);
    currentAudio.addEventListener('timeupdate', () => {
      updatePlayerProgressDisplays();
      updateMediaSessionPosition();
    });
    currentAudio.addEventListener('loadedmetadata', () => {
      updatePlayerProgressDisplays();
      const currentTrack = playlistTracks[currentTrackIndex];
      if (currentTrack) {
        const metadata = getTrackMetadata(currentTrack);
        document.getElementById('trackArtist').textContent = metadata.artist;
        document.getElementById('trackAlbum').textContent = metadata.album;
      }
      updateMediaSessionPosition();
    });
    ['durationchange', 'seeking', 'seeked'].forEach(eventName => {
      currentAudio.addEventListener(eventName, updatePlayerProgressDisplays);
    });
  }
  return currentAudio;
}

async function playTrack(index) {
  if (!playlistTracks.length) return;
  if (index < 0 || index >= playlistTracks.length) return;

  stopVoicePlaybackForMusicCommand();
  musicWantsPlayback = true;
  currentTrackIndex = index;
  const track = playlistTracks[index];
  const audio = getAudioPlayer();
  const objectUrl = URL.createObjectURL(track.file);
  audio.src = objectUrl;
  audio.load();
  if (currentAudioObjectUrl) URL.revokeObjectURL(currentAudioObjectUrl);
  currentAudioObjectUrl = objectUrl;
  updatePlayerUI();
  if (audioInterruptions.size) return;
  await audio.play().catch(() => {
    musicWantsPlayback = false;
    showToast(window.I18n?.t('media.playbackError') || 'Lecture impossible pour cette piste.');
  });
}

function playPauseTrack() {
  stopVoicePlaybackForMusicCommand();
  if (!playlistTracks.length) return;
  if (currentTrackIndex === -1) {
    playTrack(0);
    return;
  }

  const audio = getAudioPlayer();
  if (audio.paused && audioInterruptions.size) {
    musicWantsPlayback = true;
  } else if (!musicWantsPlayback) {
    musicWantsPlayback = true;
    if (!audioInterruptions.size) audio.play().catch(() => {
      musicWantsPlayback = false;
      showToast(window.I18n?.t('media.playbackError') || 'Lecture impossible pour cette piste.');
    });
  } else {
    musicWantsPlayback = false;
    audio.pause();
  }
  updatePlayerUI();
}

function playNextTrack(automatic = false) {
  if (!playlistTracks.length) return;
  const preferences = getMediaPreferences();
  if (automatic && preferences.repeat === 'one') {
    const audio = getAudioPlayer();
    audio.currentTime = 0;
    if (!audioInterruptions.size && musicWantsPlayback) audio.play().catch(() => {
      musicWantsPlayback = false;
      showToast(window.I18n?.t('media.playbackError') || 'Lecture impossible pour cette piste.');
    });
    return;
  }
  if (automatic && !preferences.autoNext) {
    updatePlayerPlaybackState();
    return;
  }
  if (automatic && currentTrackIndex >= playlistTracks.length - 1 && preferences.repeat !== 'all') {
    updatePlayerPlaybackState();
    return;
  }

  let nextIndex;
  if (preferences.shuffle && playlistTracks.length > 1) {
    const offset = Math.floor(Math.random() * (playlistTracks.length - 1)) + 1;
    nextIndex = currentTrackIndex < 0 ? Math.floor(Math.random() * playlistTracks.length) : (currentTrackIndex + offset) % playlistTracks.length;
  } else {
    nextIndex = currentTrackIndex >= playlistTracks.length - 1 ? 0 : currentTrackIndex + 1;
  }
  playTrack(nextIndex);
}

function playPreviousTrack() {
  if (!playlistTracks.length) return;
  const previousIndex = currentTrackIndex <= 0 ? playlistTracks.length - 1 : currentTrackIndex - 1;
  playTrack(previousIndex);
}

function initMediaSelection() {
  window.addEventListener('carnet:languagechange', updateAllMediaSelectionUI);
  document.getElementById('musicSelectModeBtn').addEventListener('click', () => setMediaSelectionMode('music', true));
  document.getElementById('musicSelectionExit').addEventListener('click', () => exitMediaSelection('music'));
  document.getElementById('musicSelectAll').addEventListener('click', () => selectAllMedia('music'));
  document.getElementById('musicDeselectAll').addEventListener('click', () => deselectAllMedia('music'));
  document.querySelectorAll('[data-bulk-share]').forEach(button => button.addEventListener('click', () => shareSelectedMedia(button.dataset.bulkShare)));
  document.querySelectorAll('[data-bulk-delete]').forEach(button => button.addEventListener('click', () => requestBulkDelete(button.dataset.bulkDelete)));

  const dialog = document.getElementById('mediaBulkDeleteDialog');
  document.getElementById('mediaBulkDeleteCancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { pendingBulkDeleteKind = null; });
  document.getElementById('mediaBulkDeleteConfirm').addEventListener('click', async () => {
    const kind = pendingBulkDeleteKind;
    if (!kind) return;
    const button = document.getElementById('mediaBulkDeleteConfirm');
    button.disabled = true;
    dialog.close();
    pendingBulkDeleteKind = null;
    try {
      if (kind === 'photos') await deleteSelectedPhotos();
      else await deleteSelectedMusic();
    } catch (error) {
      console.error('La suppression multiple a échoué :', error);
      showToast(mediaSelectionText('deleteFailed'));
    } finally {
      button.disabled = false;
    }
  });
  updateAllMediaSelectionUI();
}

async function initMedia() {
  const photoInput = document.getElementById('galleryInput');
  const audioInput = document.getElementById('audioInput');
  const addPhotoBtn = document.getElementById('addPhotoBtn');
  const addTrackBtn = document.getElementById('addTrackBtn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const prevTrackBtn = document.getElementById('prevTrackBtn');
  const nextTrackBtn = document.getElementById('nextTrackBtn');
  const trackProgress = document.getElementById('trackProgress');
  const trackVolume = document.getElementById('trackVolume');
  const trackFavoriteButton = document.getElementById('mediaCurrentTrackFavorite');

  initMediaSelection();

  if (addPhotoBtn && photoInput) {
    addPhotoBtn.onclick = () => photoInput.click();
  }

  if (addTrackBtn && audioInput) {
    addTrackBtn.onclick = () => audioInput.click();
    audioInput.addEventListener('change', async () => {
      const files = Array.from(audioInput.files || []);
      if (!files.length) return;

      const validFiles = files.filter(file => {
        if (!getSupportedAudioFile(file)) {
          showToast(window.I18n?.t('media.unsupportedFormat', { name: file.name }) || `Format non pris en charge : ${file.name}`);
          return false;
        }
        return true;
      });
      if (!validFiles.length) return;

      try {
        for (const file of validFiles) {
          const record = { id: generateId(), name: file.name, type: file.type || 'audio/mpeg', file, added: Date.now() };
          await saveAudioRecord(record);
        }
        await renderPlaylist();
        showToast(window.I18n?.t('media.trackAdded', {
          count: window.I18n?.formatNumber(validFiles.length) || validFiles.length
        }) || `${validFiles.length} piste${validFiles.length > 1 ? 's' : ''} ajoutée${validFiles.length > 1 ? 's' : ''} 🎵`);
      } catch (error) {
        console.error('Erreur lors de l’ajout de la musique :', error);
        showToast(window.I18n?.t('media.addTrackError') || 'Impossible d’ajouter cette piste.');
      } finally {
        audioInput.value = '';
      }
    });
  }

  if (playPauseBtn) {
    playPauseBtn.addEventListener('click', playPauseTrack);
  }

  if (prevTrackBtn) {
    prevTrackBtn.addEventListener('click', playPreviousTrack);
  }

  if (nextTrackBtn) {
    nextTrackBtn.addEventListener('click', playNextTrack);
  }

  trackFavoriteButton?.addEventListener('click', toggleCurrentTrackFavorite);
  window.addEventListener('carnet:languagechange', updateCurrentTrackFavoriteSetting);
  document.addEventListener('pointerdown', handleVinylImmersivePointerDown, true);
  initVinylExpandGesture();
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') toggleVinylFullscreen(false);
  });

  if (trackProgress) {
    trackProgress.addEventListener('input', () => {
      const audio = getAudioPlayer();
      if (!audio.duration) return;
      const nextTime = (Number(trackProgress.value) / 100) * audio.duration;
      audio.currentTime = nextTime;
    });
  }

  if (trackVolume) {
    trackVolume.addEventListener('input', () => {
      getAudioPlayer().volume = Number(trackVolume.value);
    });
    updatePlayerVolumeDisplay();
  }

  await renderPlaylist();
  updatePlayerUI();
}

window.initMedia = initMedia;
window.deletePhoto = deletePhoto;

/* ===== Daily Challenge ===== */

function getTodayKey() {
  return new Date().toISOString().split('T')[0];
}

function getDailyChallenge() {
  const stored = load(STORAGE_KEYS.challenge, null);
  const today = getTodayKey();

  if (stored && stored.date === today) {
    return stored;
  }

  const index = hashDate(today) % CHALLENGES.length;
  const challenge = { ...CHALLENGES[index], date: today, completed: false };
  save(STORAGE_KEYS.challenge, challenge);
  return challenge;
}

function hashDate(dateStr) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) - hash) + dateStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function renderChallenge() {
  const challenge = getDailyChallenge();
  document.getElementById('challengeIcon').textContent = challenge.icon;
  document.getElementById('challengeText').textContent = getLocalizedChallengeText(challenge.text);
  document.getElementById('challengeDate').textContent = formatDate(challenge.date);

  const doneEl = document.getElementById('challengeDone');
  const completeBtn = document.getElementById('completeChallengeBtn');

  if (challenge.completed) {
    doneEl.hidden = false;
    completeBtn.disabled = true;
    completeBtn.style.opacity = '0.5';
  } else {
    doneEl.hidden = true;
    completeBtn.disabled = false;
    completeBtn.style.opacity = '1';
  }

  renderChallengeHistory();
}

function getLocalizedChallengeText(text) {
  const index = CHALLENGES.findIndex(challenge => challenge.text === text);
  return index < 0
    ? text
    : window.I18n?.t(`challenge.${index + 1}`) || text;
}

function renderChallengeHistory() {
  const history = load(STORAGE_KEYS.challengeHistory, []);
  const list = document.getElementById('challengeHistory');
  list.innerHTML = '';

  history.slice(0, 7).forEach(entry => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="history-icon">${entry.icon}</span>
      <span>${escapeHtml(getLocalizedChallengeText(entry.text))}</span>
      <span class="history-date">${formatDate(entry.date)}</span>
    `;
    list.appendChild(li);
  });
}

function newRandomChallenge() {
  const today = getTodayKey();
  const currentChallengeText = getDailyChallenge().text;
  let index;
  do {
    index = Math.floor(Math.random() * CHALLENGES.length);
  } while (CHALLENGES[index].text === currentChallengeText && CHALLENGES.length > 1);

  const challenge = { ...CHALLENGES[index], date: today, completed: false };
  save(STORAGE_KEYS.challenge, challenge);
  renderChallenge();
  showToast(window.I18n?.t('challenge.newToast') || 'Nouveau défi ! 💌');
}

function completeChallenge() {
  const challenge = getDailyChallenge();
  challenge.completed = true;
  save(STORAGE_KEYS.challenge, challenge);

  let history = load(STORAGE_KEYS.challengeHistory, []);
  history.unshift({ icon: challenge.icon, text: challenge.text, date: challenge.date });
  history = history.slice(0, 30);
  save(STORAGE_KEYS.challengeHistory, history);

  renderChallenge();
  showToast(window.I18n?.t('challenge.doneToast') || 'Bravo ! Défi accompli ✨');
}

function initChallenge() {
  document.getElementById('newChallengeBtn').addEventListener('click', newRandomChallenge);
  document.getElementById('completeChallengeBtn').addEventListener('click', completeChallenge);
  renderChallenge();
}

/* ===== PWA Install ===== */

function initPWA() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    document.getElementById('installBtn').hidden = false;
  });

  document.getElementById('installBtn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      showToast(window.I18n?.t('app.installed') || 'Carnet installé sur votre appareil ! 🎉');
    }
    deferredPrompt = null;
    document.getElementById('installBtn').hidden = true;
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js', { scope: '/' })
      .then(() => console.log('Service Worker enregistré'))
      .catch(err => console.warn('SW error:', err));
  }
}

/* ===== Accessible custom select menus ===== */

function initSelectMenus() {
  const portal = document.createElement('div');
  portal.className = 'select-menu-portal';
  portal.setAttribute('popover', 'manual');
  const supportsPopover = typeof portal.showPopover === 'function';
  portal.hidden = !supportsPopover;
  portal.innerHTML = '<div class="select-menu-panel" role="listbox" tabindex="-1"></div>';
  document.body.append(portal);

  const panel = portal.querySelector('.select-menu-panel');
  let activeSelect = null;
  let activeTrigger = null;
  let activeIndex = -1;
  let typeahead = '';
  let typeaheadTimer = 0;
  let closeTimer = 0;

  function optionNodes(select) {
    return Array.from(select.options).filter(option => !option.hidden);
  }

  function labelFor(select) {
    const labels = Array.from(select.labels || []);
    const ids = labels.map(label => {
      if (!label.id) label.id = `select-label-${Math.random().toString(36).slice(2, 10)}`;
      return label.id;
    });
    return ids.length ? ids.join(' ') : null;
  }

  function sync(select) {
    const trigger = select._selectMenuTrigger;
    if (!trigger) return;
    const options = optionNodes(select);
    const selected = options.find(option => option.selected);
    trigger.textContent = '';
    const value = document.createElement('span');
    value.className = 'select-menu-value';
    value.textContent = selected?.textContent?.trim() || '';
    const chevron = document.createElement('span');
    chevron.className = 'select-menu-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '⌄';
    trigger.append(value, chevron);
    trigger.disabled = select.matches(':disabled') || options.length === 0;
    trigger.hidden = select.hidden || select.closest('[hidden]') !== null;
    const labelledBy = labelFor(select);
    if (labelledBy) {
      trigger.removeAttribute('aria-label');
      trigger.setAttribute('aria-labelledby', labelledBy);
    } else {
      trigger.setAttribute('aria-label', select.getAttribute('aria-label') || value.textContent || 'Choisir une option');
      trigger.removeAttribute('aria-labelledby');
    }
    trigger.setAttribute('aria-required', String(select.required));
    trigger.setAttribute('aria-invalid', String(!select.validity.valid));
    trigger.id = select.id ? `${select.id}CustomTrigger` : `customSelect-${Math.random().toString(36).slice(2, 10)}`;
    if (activeSelect === select) renderOptions();
  }

  function renderOptions() {
    if (!activeSelect) return;
    const options = optionNodes(activeSelect);
    panel.replaceChildren();
    panel.setAttribute('aria-label', activeTrigger.querySelector('.select-menu-value')?.textContent || 'Choisir une option');
    options.forEach((option, index) => {
      const item = document.createElement('div');
      item.className = 'select-menu-option';
      item.id = `select-option-${index}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(option.selected));
      item.setAttribute('aria-disabled', String(option.disabled));
      item.textContent = option.textContent.trim();
      if (option.disabled) item.classList.add('is-disabled');
      if (option.selected) item.classList.add('is-selected');
      item.addEventListener('click', () => {
        if (option.disabled) return;
        activeSelect.selectedIndex = Array.from(activeSelect.options).indexOf(option);
        activeSelect.dispatchEvent(new Event('input', { bubbles: true }));
        activeSelect.dispatchEvent(new Event('change', { bubbles: true }));
        sync(activeSelect);
        close(true);
      });
      panel.append(item);
    });
    activeIndex = Math.max(0, options.findIndex(option => option.selected));
    setActive(activeIndex, false);
  }

  function setActive(index, scroll = true) {
    const items = Array.from(panel.children);
    if (!items.length) return;
    activeIndex = (index + items.length) % items.length;
    panel.setAttribute('aria-activedescendant', items[activeIndex].id);
    items.forEach((item, i) => item.classList.toggle('is-active', i === activeIndex));
    if (scroll) items[activeIndex].scrollIntoView({ block: 'nearest' });
  }

  function position() {
    if (!activeTrigger) return;
    const rect = activeTrigger.getBoundingClientRect();
    const gap = 8;
    const margin = 12;
    const maxHeight = Math.min(320, window.innerHeight - margin * 2);
    panel.style.maxHeight = `${maxHeight}px`;
    const panelHeight = Math.min(panel.scrollHeight || 48, maxHeight);
    const below = window.innerHeight - rect.bottom - margin;
    const above = rect.top - margin;
    const openAbove = below < Math.min(panelHeight, 180) && above > below;
    const top = openAbove ? Math.max(margin, rect.top - panelHeight - gap) : Math.min(window.innerHeight - panelHeight - margin, rect.bottom + gap);
    const width = Math.max(rect.width, Math.min(280, window.innerWidth - margin * 2));
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
    panel.style.top = `${top}px`;
    panel.style.left = `${left}px`;
    panel.style.width = `${Math.min(width, window.innerWidth - margin * 2)}px`;
    panel.dataset.placement = openAbove ? 'top' : 'bottom';
  }

  function open(select, trigger) {
    if (select.disabled || trigger.hidden) return;
    if (activeSelect && activeSelect !== select) close(false);
    clearTimeout(closeTimer);
    activeSelect = select;
    activeTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    renderOptions();
    if (supportsPopover && !portal.matches(':popover-open')) portal.showPopover();
    else portal.hidden = false;
    requestAnimationFrame(() => {
      position();
      panel.classList.add('is-open');
      panel.focus({ preventScroll: true });
    });
  }

  function close(returnFocus = false) {
    if (!activeSelect) return;
    const trigger = activeTrigger;
    trigger?.setAttribute('aria-expanded', 'false');
    panel.classList.remove('is-open');
    panel.setAttribute('aria-activedescendant', '');
    activeSelect = null;
    activeTrigger = null;
    closeTimer = setTimeout(() => {
      if (supportsPopover && portal.matches(':popover-open')) portal.hidePopover();
      else portal.hidden = true;
    }, 160);
    if (returnFocus) trigger?.focus({ preventScroll: true });
  }

  function enhance(select) {
    if (!(select instanceof HTMLSelectElement) || select.multiple || select.size > 1 || select._selectMenuTrigger) return;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'select-menu-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'selectMenuListbox');
    trigger.dataset.selectMenuFor = select.id || '';
    select._selectMenuTrigger = trigger;
    select.classList.add('select-menu-source');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    if (select.nextSibling) select.parentNode.insertBefore(trigger, select.nextSibling);
    else select.parentNode.append(trigger);
    trigger.addEventListener('click', event => {
      event.preventDefault();
      activeSelect === select ? close(false) : open(select, trigger);
    });
    trigger.addEventListener('keydown', event => {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        open(select, trigger);
        if (event.key === 'ArrowUp') setActive(optionNodes(select).length - 1);
      }
    });
    select.addEventListener('change', () => sync(select));
    select.addEventListener('input', () => sync(select));
    select.form?.addEventListener('reset', () => setTimeout(() => sync(select), 0));
    sync(select);
  }

  panel.id = 'selectMenuListbox';
  panel.addEventListener('keydown', event => {
    const options = optionNodes(activeSelect);
    if (!options.length) return;
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); close(true); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(activeIndex + 1); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(activeIndex - 1); return; }
    if (event.key === 'Home') { event.preventDefault(); setActive(0); return; }
    if (event.key === 'End') { event.preventDefault(); setActive(options.length - 1); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      panel.children[activeIndex]?.click();
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeahead += event.key.toLocaleLowerCase();
      clearTimeout(typeaheadTimer);
      typeaheadTimer = setTimeout(() => { typeahead = ''; }, 700);
      const start = Math.max(0, activeIndex + 1);
      const ordered = options.slice(start).concat(options.slice(0, start));
      const match = ordered.find(option => !option.disabled && option.textContent.trim().toLocaleLowerCase().startsWith(typeahead));
      if (match) setActive(options.indexOf(match));
    }
  });
  document.addEventListener('pointerdown', event => {
    if (activeSelect && !portal.contains(event.target) && event.target !== activeTrigger) close(false);
  });
  window.addEventListener('resize', position, { passive: true });
  window.addEventListener('scroll', position, true);
  document.querySelectorAll('select').forEach(enhance);
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') {
        const ownerSelect = record.target instanceof HTMLSelectElement ? record.target : record.target.closest?.('select');
        if (ownerSelect) sync(ownerSelect);
        record.addedNodes.forEach(node => {
          if (node instanceof HTMLSelectElement) enhance(node);
          node.querySelectorAll?.('select').forEach(enhance);
        });
      }
      if (record.type === 'attributes') {
        const target = record.target;
        const select = target instanceof HTMLSelectElement ? target : target.closest?.('select');
        if (select) sync(select);
        if (record.attributeName === 'hidden') target.querySelectorAll?.('select').forEach(sync);
        if (record.attributeName === 'disabled') target.querySelectorAll?.('select').forEach(sync);
      }
      if (record.type === 'characterData') {
        const select = record.target.parentElement?.closest('select');
        if (select) sync(select);
      }
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'selected', 'label', 'aria-label'] });
  window.CarnetSelectMenus = Object.freeze({
    close: (returnFocus = false) => close(returnFocus),
    refresh(selectOrId) {
      const select = typeof selectOrId === 'string' ? document.getElementById(selectOrId) : selectOrId;
      if (select instanceof HTMLSelectElement) sync(select);
    },
    refreshAll() { document.querySelectorAll('select').forEach(sync); }
  });
}

document.addEventListener('DOMContentLoaded', initSelectMenus, { once: true });

function initApplicationStatus() {
  const networkStatus = document.getElementById('appNetworkStatus');
  const serviceWorkerStatus = document.getElementById('appServiceWorkerStatus');
  if (!networkStatus || !serviceWorkerStatus) return;

  const translate = key => window.I18n?.t(key) || key;
  const updateNetworkStatus = () => {
    const online = navigator.onLine;
    networkStatus.textContent = translate(online ? 'settingsHub.networkOnline' : 'settingsHub.networkOffline');
    networkStatus.dataset.state = online ? 'online' : 'offline';
  };
  const updateServiceWorkerStatus = async () => {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) {
      serviceWorkerStatus.textContent = translate('settingsHub.workerUnavailable');
      serviceWorkerStatus.dataset.state = 'unavailable';
      return;
    }

    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const ready = registration?.active?.state === 'activated';
      const starting = !!(registration?.installing || registration?.waiting);
      serviceWorkerStatus.textContent = translate(
        ready ? 'settingsHub.workerReady' : starting ? 'settingsHub.workerStarting' : 'settingsHub.workerUnavailable'
      );
      serviceWorkerStatus.dataset.state = ready ? 'ready' : starting ? 'starting' : 'unavailable';
    } catch (error) {
      console.warn('Could not read the offline resource status.', error);
      serviceWorkerStatus.textContent = translate('settingsHub.workerUnavailable');
      serviceWorkerStatus.dataset.state = 'unavailable';
    }
  };
  const updateAllStatuses = () => {
    updateNetworkStatus();
    updateServiceWorkerStatus();
  };

  updateAllStatuses();
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  window.addEventListener('carnet:languagechange', updateAllStatuses);
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.addEventListener('controllerchange', updateServiceWorkerStatus);
    navigator.serviceWorker.ready.then(updateServiceWorkerStatus).catch(error => {
      console.warn('Could not confirm offline resource readiness.', error);
      serviceWorkerStatus.textContent = translate('settingsHub.workerUnavailable');
      serviceWorkerStatus.dataset.state = 'unavailable';
    });
  }
}

/* ===== Utilities ===== */

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatDate(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString(window.I18n?.getLocale() || 'fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

/* ===== Init ===== */

document.addEventListener('DOMContentLoaded', async () => {
  let startupFinished = false;
  let startupAuthResolved = false;
  let startupGeneration = 0;
  const startupRoot = document.documentElement;
  const startupScreen = document.getElementById('appStartupScreen');
  const appRoot = document.getElementById('app');
  const holdStartup = (state = 'pending') => {
    startupGeneration += 1;
    startupFinished = false;
    startupAuthResolved = false;
    if (state === 'pending') {
      const onboardingModal = document.getElementById('onboardingModal');
      if (onboardingModal) onboardingModal.hidden = true;
    }
    appRoot?.setAttribute('inert', '');
    startupRoot.dataset.appStartup = state;
    startupScreen?.setAttribute('aria-busy', 'true');
    if (state === 'pending') armStartupTimeout();
  };
  const finishStartup = (reason = 'ready') => {
    if (startupFinished || !appStartupModulesReady || !startupAuthResolved) return;
    startupFinished = true;
    window.clearTimeout(startupTimeout);
    appRoot?.removeAttribute('inert');
    startupRoot.dataset.appStartup = 'ready';
    startupScreen?.setAttribute('aria-busy', 'false');
    if (reason !== 'ready') console.warn(`Application became ready after ${reason}.`);
    window.dispatchEvent(new CustomEvent('carnet:app-ready', { detail: { reason } }));
  };
  const maybeFinishStartup = () => {
    if (appStartupModulesReady && startupAuthResolved) finishStartup();
  };
  let startupTimeout = null;
  const armStartupTimeout = () => {
    window.clearTimeout(startupTimeout);
    startupTimeout = window.setTimeout(() => {
    if (startupFinished || startupAuthResolved) return;
    const startupMessage = document.getElementById('appStartupMessage');
    if (startupMessage) startupMessage.textContent = 'La session ou les données locales sont encore en cours de vérification. Réessayez la connexion si nécessaire.';
    startupRoot.dataset.appStartup = 'auth-required';
    }, 15000);
  };
  armStartupTimeout();
  const authInitialization = window.CarnetAuth?.initialize?.()
    || Promise.resolve({ status: 'error', error: new Error('Authentication module is unavailable.') });

  window.addEventListener('carnet:supabase-authenticated', async (event) => {
    const session = event.detail?.session;
    if (!session?.user?.id || !appStartupModulesReady) return;
    holdStartup('pending');
    const currentGeneration = startupGeneration;
    try {
      const messageState = window.MessageModule?.getState?.();
      if (messageState?.userId !== session.user.id || !messageState.ready || messageState.offlineReadOnly) {
        await window.MessageModule?.initialize?.();
      }
      if (currentGeneration !== startupGeneration) return;
      const prepared = prepareLocalDataScope({ status: 'valid', session });
      const dataReady = prepared && await handleLocalScopeTransition(session.user);
      if (currentGeneration !== startupGeneration) return;
      if (!dataReady || window.MessageModule?.getState?.().userId !== session.user.id) {
        window.LocalDataScope?.lock('account-local-data-not-ready');
        abortStaleLocalDataTransactions();
        holdStartup('auth-required');
        return;
      }
      ensureOnboardingProfileConfigured();
      startupAuthResolved = true;
      maybeFinishStartup();
      await verifyCoupleForSession(session);
      updateMessagesPairingUI();
    } catch (error) {
      if (currentGeneration !== startupGeneration) return;
      console.error('Account data could not be prepared; the application remains locked.', error);
      window.LocalDataScope?.lock('account-local-data-load-failed');
      abortStaleLocalDataTransactions();
      holdStartup('auth-required');
    }
  });

  window.supabaseClient?.auth?.onAuthStateChange?.((event, session) => {
    const currentScope = window.LocalDataScope?.getContext?.();
    const incomingUserId = session?.user?.id || null;
    if (event === 'SIGNED_OUT' || (incomingUserId && currentScope?.kind === 'account' && incomingUserId !== currentScope.userId)
      || (event === 'INITIAL_SESSION' && currentScope?.kind === 'account' && incomingUserId !== currentScope.userId)) {
      holdStartup(event === 'SIGNED_OUT' ? 'auth-required' : 'pending');
      window.LocalDataScope?.lock(event === 'SIGNED_OUT' ? 'signed-out' : 'account-transition');
      abortStaleLocalDataTransactions();
      void handleLocalScopeTransition();
    }
  });

  document.getElementById('phoneAuthOffline')?.addEventListener('click', () => {
    window.setTimeout(() => {
      if (window.CarnetAuth?.isGuestMode?.()) {
        window.LocalDataScope?.activateGuest();
        abortStaleLocalDataTransactions();
        void handleLocalScopeTransition().then(ready => {
          if (!ready) return;
          ensureOnboardingProfileConfigured();
          startupAuthResolved = true;
          maybeFinishStartup();
        });
      }
    }, 0);
  });

  try {
    void Promise.resolve(window.I18n?.init()).catch(error => {
      console.warn('Language preferences will finish loading in the background:', error);
    });
    window.addEventListener('carnet:languagechange', () => {
      updateCounter(getSettings().startDate);
      updateMessageHeader();
      updateMessagesPairingUI();
      renderMessages();
      renderChallenge();
      renderDates();
      renderGoals();
      renderPlaces();
      renderTimeline();
      renderGallery();
      updatePlayerUI();
      renderPlaylist();
      const themeMode = getThemeModePreference();
      updateThemeControls(themeMode);
      updateThemeToggleButton(themeMode);
      updateMessageBackgroundControls();
      updateMessageSettingsSummary();
    });
    initTheme();
    window.VisualCustomizer?.initialize();
    initSettings();
    initSettingsNavigation();
    initEditableFields();
    initCouplePhoto();
    initDateModal();
    initNavigation();
    initMediaSettings();
    initMediaPageNavigation();
    initPrivateVaultGallerySelection();
    initSettingsForm();
    initOnboarding();
    initMemories();
    initGallery();
    await initMessages();
    window.NotificationCenter?.initialize(window.MessageModule);
    void window.CarnetAppSounds?.initialize();
    refreshSettingsCategoryIndicators();
    initDates();
    initGoals();
    initPlaces();
    initBackup();
    initMedia();
    window.StorageManager?.initialize();
    initChallenge();
    initGame();
    initPWA();
    initApplicationStatus();
    updateStats();

    const initialGeneration = startupGeneration;
    const authResult = await authInitialization;
    if (initialGeneration !== startupGeneration) return;
    appStartupModulesReady = true;
    if (['valid', 'offline'].includes(authResult?.status) && authResult.session?.user?.id) {
      await window.MessageModule?.initialize?.();
      if (initialGeneration !== startupGeneration) return;
      const prepared = prepareLocalDataScope(authResult);
      const dataReady = prepared && await handleLocalScopeTransition(authResult.session.user);
      if (initialGeneration !== startupGeneration) return;
      if (dataReady && window.MessageModule?.getState?.().userId === authResult.session.user.id) {
        ensureOnboardingProfileConfigured();
        startupAuthResolved = true;
        maybeFinishStartup();
        if (authResult.status === 'valid') await verifyCoupleForSession(authResult.session);
      } else {
        window.LocalDataScope?.lock('account-identity-or-local-data-unconfirmed');
        holdStartup('auth-required');
      }
    } else if (authResult?.status === 'guest') {
      const prepared = prepareLocalDataScope(authResult);
      if (prepared && await handleLocalScopeTransition()) {
        ensureOnboardingProfileConfigured();
        startupAuthResolved = true;
        maybeFinishStartup();
      } else {
        window.LocalDataScope?.lock('guest-local-data-unavailable');
        holdStartup('auth-required');
      }
    } else if (authResult?.status === 'absent') {
      window.LocalDataScope?.lock('session-absent');
      holdStartup('auth-required');
    } else {
      window.LocalDataScope?.lock('session-or-local-data-unavailable');
      holdStartup('auth-required');
    }
  } catch (error) {
    console.error('Application startup initialization failed.', error);
  }
});
