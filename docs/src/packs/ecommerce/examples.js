// Example phrasings per intent. The first phrase of each language is a complete, self-contained
// request: Pilot shows it as a button when it is unsure ("Did you mean ...?").
// Add more here, or let Pilot learn them from your corrections.
export const ecommerceExamples = {
  'ecom.help': {
    en: ['What can you do?', 'help me', 'how do I use this', 'what features do you have', 'what are your capabilities', 'show me what you can help with'],
    fr: ['Que peux-tu faire ?', 'aide-moi', 'comment ça marche', 'quelles sont tes fonctions', 'à quoi tu sers', 'comment t\'utiliser'],
  },
  'ecom.summary': {
    en: ['Give me a summary of the shop', 'how is the business doing', 'overview of my store', 'how are we doing overall', 'show me the key numbers', 'morning report', 'what is the state of things', 'total stock value'],
    fr: ['Fais-moi un résumé de la boutique', 'comment va l\'activité', 'vue d\'ensemble du magasin', 'donne-moi les chiffres clés', 'où en est-on globalement', 'valeur totale du stock', 'point du jour'],
  },
  'ecom.low_stock': {
    en: ['What is low on stock?', 'which products are almost out of stock', 'what is running out', 'items below their reorder point', 'products we are short of', 'anything about to run out', 'what is nearly gone', 'list the out of stock items'],
    fr: ['Qu\'est-ce qui est bas en stock ?', 'quels produits sont presque en rupture', 'qu\'est-ce qui va manquer', 'articles sous le seuil', 'produits épuisés ou presque', 'ce qui est en rupture de stock', 'il reste très peu de quoi', 'stock critique'],
  },
  'ecom.reorder': {
    en: ['What should I reorder?', 'what do I need to buy from my suppliers', 'restocking suggestions', 'which products need restocking', 'what should I order from suppliers this week', 'replenishment list', 'tell me what to restock'],
    fr: ['Que dois-je réapprovisionner ?', 'quoi commander auprès des fournisseurs', 'suggestions de réapprovisionnement', 'quels produits faut-il racheter', 'liste des achats à faire', 'ce qu\'il faut recommander aux fournisseurs'],
  },
  'ecom.create_po': {
    en: ['Create the purchase orders', 'place the supplier orders for me', 'generate purchase orders for the critical items', 'send out the orders to suppliers', 'go ahead and order what is missing', 'make the POs'],
    fr: ['Crée les bons de commande', 'passe les commandes aux fournisseurs', 'génère les bons de commande pour les produits critiques', 'lance les achats fournisseurs', 'fais les commandes fournisseurs'],
  },
  'ecom.forecast': {
    en: ['Forecast demand for the wireless mouse', 'how many will we sell next month', 'predict sales of a product', 'what is the expected demand for the next two weeks', 'how much of this will I sell in 30 days', 'sales projection for an item', 'will I run out of it soon'],
    fr: ['Prévision de la demande pour la souris sans fil', 'combien va-t-on en vendre le mois prochain', 'prédis les ventes d\'un produit', 'quelle demande attendue pour les deux prochaines semaines', 'je vais en vendre combien dans 30 jours', 'projection des ventes d\'un article', 'vais-je en manquer bientôt'],
  },
  'ecom.top': {
    en: ['Best sellers this month', 'which products sell the most', 'top selling items', 'what are my most popular products', 'what sells best', 'which items are doing great', 'show me the bestsellers', 'leaderboard of products'],
    fr: ['Meilleures ventes ce mois', 'quels produits se vendent le plus', 'produits les plus populaires', 'ce qui marche le mieux', 'les articles les plus vendus', 'classement des produits', 'les best-sellers'],
  },
  'ecom.revenue': {
    en: ['Revenue this week', 'how much did we earn', 'what are my sales this month', 'total sales today', 'how much money came in', 'show me the turnover', 'earnings for the last 30 days', 'how profitable was this week'],
    fr: ['Chiffre d\'affaires cette semaine', 'combien avons-nous gagné', 'quelles sont mes ventes ce mois', 'total des ventes aujourd\'hui', 'combien d\'argent est rentré', 'montre-moi le CA', 'les revenus des 30 derniers jours', 'les rentrées d\'argent'],
  },
  'ecom.dead': {
    en: ['Show dead stock', 'which products are not selling', 'items that never sell', 'products with no sales lately', 'what is gathering dust', 'slow moving inventory', 'things I cannot get rid of', 'unsold products'],
    fr: ['Montre le stock dormant', 'quels produits ne se vendent pas', 'articles qui ne se vendent jamais', 'produits sans vente récemment', 'ce qui dort en stock', 'stock à rotation lente', 'invendus'],
  },
  'ecom.abc': {
    en: ['ABC analysis of my products', 'pareto analysis of the catalog', 'which products make 80% of revenue', 'classify products by importance A B C'],
    fr: ['Analyse ABC de mes produits', 'analyse pareto du catalogue', 'quels produits font 80% du chiffre d\'affaires', 'classe les produits par importance A B C'],
  },
  'ecom.recommend': {
    en: ['What goes well with the mechanical keyboard?', 'suggest complementary products', 'cross-sell ideas for an item', 'what do customers buy together with it', 'what could I bundle with this product', 'recommend something to add on', 'products similar to this one'],
    fr: ['Qu\'est-ce qui va bien avec le clavier mécanique ?', 'suggère des produits complémentaires', 'idées de vente croisée pour un article', 'que prennent les clients avec ce produit', 'quoi mettre dans un pack avec ça', 'recommande un accessoire à ajouter', 'produits similaires à celui-ci'],
  },
  'ecom.order_status': {
    en: ['Status of order 1042', 'where is order number 1042', 'what happened to my order 1042', 'track order 1042', 'has order 1042 been shipped', 'details of order 1042'],
    fr: ['Statut de la commande 1042', 'où est la commande numéro 1042', 'qu\'en est-il de la commande 1042', 'suivi de la commande 1042', 'la commande 1042 est-elle partie', 'détails de la commande 1042'],
  },
  'ecom.set_status': {
    en: ['Mark order 1042 as shipped', 'set order 1042 to paid', 'cancel order 1042', 'change the status of order 1042 to delivered'],
    fr: ['Marque la commande 1042 comme expédiée', 'passe la commande 1042 en payée', 'annule la commande 1042', 'change le statut de la commande 1042 en livrée'],
  },
  'ecom.list_orders': {
    en: ['Show the latest orders', 'recent orders', 'which orders are still pending', 'orders waiting to ship', 'list orders from today', 'what came in lately', 'unshipped orders'],
    fr: ['Montre les dernières commandes', 'commandes récentes', 'quelles commandes sont en attente', 'commandes à expédier', 'liste des commandes du jour', 'ce qui est arrivé récemment', 'commandes pas encore parties'],
  },
  'ecom.adjust': {
    en: ['Add 50 units of yoga mat', 'we received 20 wireless mouse', 'remove 3 from the stock of webcam', 'I got 100 pieces of mugs in', 'take 2 notebooks out of stock', 'increase stock of candles by 12'],
    fr: ['Ajoute 50 unités de tapis de yoga', 'nous avons reçu 20 souris sans fil', 'retire 3 du stock de webcam', 'j\'ai reçu 100 tasses', 'enlève 2 cahiers du stock', 'augmente le stock de bougies de 12'],
  },
  'ecom.price': {
    en: ['How much does the wireless mouse cost?', 'what is the price of this item', 'price of the keyboard', 'what do I sell the webcam for', 'what is my margin on this product', 'how much is it'],
    fr: ['Combien coûte la souris sans fil ?', 'quel est le prix de cet article', 'prix du clavier', 'à combien je vends la webcam', 'quelle est ma marge sur ce produit', 'ça fait combien'],
  },
  'ecom.stock': {
    en: ['How many wireless mice do we have in stock?', 'do we still have this product', 'stock level of the keyboard', 'is it available', 'how many are left', 'quantity on hand for the webcam', 'any yoga mats left'],
    fr: ['Combien de souris sans fil avons-nous en stock ?', 'avons-nous encore ce produit', 'niveau de stock du clavier', 'est-il disponible', 'il en reste combien', 'quantité disponible pour la webcam', 'reste-t-il des tapis de yoga'],
  },
  'ecom.search': {
    en: ['Show me electronics', 'find products under 100', 'list the cheap products', 'search the catalog for a lamp', 'what do you have in the home category', 'products between 50 and 200', 'browse items'],
    fr: ['Montre-moi l\'électronique', 'trouve des produits à moins de 100', 'liste les produits pas chers', 'cherche une lampe dans le catalogue', 'qu\'as-tu dans la catégorie maison', 'produits entre 50 et 200', 'parcourir les articles'],
  },
};

export const supportExamples = {
  'support.human': {
    en: ['I want to talk to a human', 'connect me with a real person', 'let me speak to an agent', 'can someone call me', 'I need a person not a bot'],
    fr: ['Je veux parler à un humain', 'passez-moi une vraie personne', 'je voudrais un conseiller', 'quelqu\'un peut me rappeler', 'je veux une personne pas un robot'],
  },
  'support.new_ticket': {
    en: ['Open a ticket: my package is damaged', 'I want to file a complaint', 'create a support request', 'report a problem with my order', 'submit an issue'],
    fr: ['Ouvrir un ticket : colis abîmé', 'je veux faire une réclamation', 'crée une demande de support', 'signaler un problème avec ma commande', 'déposer un incident'],
  },
  'support.ticket_status': {
    en: ['Status of ticket 3', 'show my open tickets', 'what happened with my ticket', 'any update on ticket 3', 'my support requests'],
    fr: ['Statut du ticket 3', 'montre mes tickets ouverts', 'où en est mon ticket', 'du nouveau sur le ticket 3', 'mes demandes de support'],
  },
  'support.greet': {
    en: ['Hello', 'hi there', 'hey', 'good morning', 'good evening', 'howdy', 'yo', 'sup'],
    fr: ['Bonjour', 'salut', 'coucou', 'bonsoir', 'hello tout le monde', 'salam', 'wesh'],
  },
  'support.thanks': {
    en: ['Thanks', 'thank you very much', 'thx', 'cheers', 'great thanks a lot', 'appreciate it'],
    fr: ['Merci', 'merci beaucoup', 'merci bien', 'super merci', 'je vous remercie', 'shukran'],
  },
};

export const appointmentExamples = {
  'appt.availability': {
    en: ['What slots are available?', 'do you have any free time this week', 'when can I come in', 'any openings tomorrow', 'are you free on Thursday', 'what times do you have'],
    fr: ['Quels créneaux sont disponibles ?', 'avez-vous de la disponibilité cette semaine', 'quand puis-je venir', 'des places demain', 'êtes-vous libre jeudi', 'quelles heures avez-vous'],
  },
  'appt.book': {
    en: ['Book an appointment tomorrow at 10', 'I need to see the doctor', 'I would like a consultation', 'schedule me a visit for Monday', 'make a booking for next week', 'reserve a slot'],
    fr: ['Prendre rendez-vous demain à 10h', 'je dois voir le médecin', 'je voudrais une consultation', 'planifie-moi une visite lundi', 'réserve-moi un créneau', 'je veux un rdv la semaine prochaine'],
  },
  'appt.mine': {
    en: ['Show my appointments', 'when is my next appointment', 'what visits do I have booked', 'my upcoming bookings', 'when do I come in again'],
    fr: ['Montre mes rendez-vous', 'quand est mon prochain rendez-vous', 'quelles visites ai-je de prévues', 'mes réservations à venir', 'quand dois-je revenir'],
  },
  'appt.cancel': {
    en: ['Cancel my appointment', 'I cannot come anymore please cancel', 'remove my booking', 'I need to cancel my visit', 'delete my reservation'],
    fr: ['Annule mon rendez-vous', 'je ne peux plus venir merci d\'annuler', 'supprime ma réservation', 'je dois annuler ma visite', 'enlève mon rdv'],
  },
};

export const schoolExamples = {
  'school.timetable': {
    en: ['What is my timetable today?', 'which classes do I have tomorrow', 'show my schedule for the week', 'what lectures are coming up', 'what is on my agenda today'],
    fr: ['Quel est mon emploi du temps aujourd\'hui ?', 'quels cours ai-je demain', 'montre mon planning de la semaine', 'quels cours arrivent', 'qu\'est-ce que j\'ai aujourd\'hui'],
  },
  'school.deadlines': {
    en: ['What are my deadlines?', 'what homework is due', 'any assignments to hand in', 'what do I need to submit this week', 'upcoming due dates'],
    fr: ['Quelles sont mes échéances ?', 'quels devoirs sont à rendre', 'des travaux à remettre', 'qu\'est-ce que je dois rendre cette semaine', 'prochaines dates limites'],
  },
  'school.course_info': {
    en: ['Who teaches databases?', 'which room is the math class in', 'where is my next class held', 'who is the professor of networks', 'when is the web course'],
    fr: ['Qui enseigne les bases de données ?', 'dans quelle salle est le cours de maths', 'où a lieu mon prochain cours', 'qui est le professeur de réseaux', 'quand est le cours de web'],
  },
};
