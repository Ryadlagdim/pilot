# Before / after

Old engine = commit 92a6594 (round 1). New engine = this repo. `ok` = right intent; "fallback/clarify" = it asked or said it did not understand; "wrong" = answered the wrong thing.

## Dev set (96 phrasings, tuned on)

- old: 38/96 correct, 43 asked/fell back, 15 wrong
- new: 90/96 correct, 3 asked/fell back, 3 wrong

| phrase | expected | old | new |
|---|---|---|---|
| [shop] whats runing low | ecom.low_stock | ecommerce.fallback | OK |
| [shop] anything about to sell out? | ecom.low_stock | fallback | OK |
| [shop] what do I have almost none of | ecom.low_stock | fallback | OK |
| [shop] produits presque epuises | ecom.low_stock | OK | OK |
| [shop] il me reste presque rien de quoi | ecom.low_stock | fallback | ecom.stock |
| [shop] stok faible | ecom.low_stock | fallback | OK |
| [shop] which items need attention stock wise | ecom.low_stock | ecom.stock | ecom.stock |
| [shop] qu'est ce qui manque en rayon | ecom.low_stock | OK | OK |
| [shop] what should i buy from suppliers | ecom.reorder | OK | OK |
| [shop] time to restok? | ecom.reorder | fallback | OK |
| [shop] quoi racheter chez les fournisseurs | ecom.reorder | fallback | OK |
| [shop] do I need to order more stuff | ecom.reorder | fallback | fallback |
| [shop] ce qu il faut recommander | ecom.reorder | ecom.recommend | OK |
| [shop] purchase list pls | ecom.reorder | ecom.search | ecom.search |
| [shop] go ahead and raise the supplier orders | ecom.create_po | fallback | OK |
| [shop] fais les bons de commande fournisseur | ecom.create_po | OK | OK |
| [shop] how many wireless mouses will we move next week | ecom.forecast | OK | OK |
| [shop] previsons les ventes de la souris sans fil | ecom.forecast | ecom.revenue | OK |
| [shop] demand outlook for yoga mat | ecom.forecast | OK | OK |
| [shop] forcast usb-c cable | ecom.forecast | ecommerce.fallback | OK |
| [shop] je vais vendre combien de tapis de yoga ce mois | ecom.forecast | ecom.stock | OK |
| [shop] what is flying off the shelves | ecom.top | fallback | fallback |
| [shop] my most popular items | ecom.top | OK | OK |
| [shop] les articles qui marchent le mieux | ecom.top | fallback | OK |
| [shop] best selers this month | ecom.top | fallback | OK |
| [shop] what sells the most | ecom.top | fallback | OK |
| [shop] produits stars du mois | ecom.top | ecom.search | OK |
| [shop] how much money did we make this week | ecom.revenue | fallback | OK |
| [shop] revnue today | ecom.revenue | fallback | OK |
| [shop] on a gagne combien cette semaine | ecom.revenue | ecom.stock | OK |
| [shop] how are sales doing | ecom.revenue | OK | OK |
| [shop] mes recettes du mois | ecom.revenue | fallback | OK |
| [shop] income last 7 days | ecom.revenue | fallback | OK |
| [shop] what is just sitting on the shelves | ecom.dead | fallback | OK |
| [shop] items nobody buys | ecom.dead | fallback | OK |
| [shop] produits que personne n achete | ecom.dead | ecom.search | OK |
| [shop] whats not moving | ecom.dead | fallback | OK |
| [shop] deadstock list | ecom.dead | ecom.stock | OK |
| [shop] run an ABC analysis | ecom.abc | OK | OK |
| [shop] classification abc des produits | ecom.abc | OK | OK |
| [shop] what pairs well with the mechanical keyboard | ecom.recommend | fallback | OK |
| [shop] que proposer avec le casque bluetooth | ecom.recommend | fallback | OK |
| [shop] upsell ideas for yoga mat | ecom.recommend | ecommerce.fallback | OK |
| [shop] where is my order 1042 | ecom.order_status | OK | OK |
| [shop] ou en est la commande n 1030 | ecom.order_status | OK | OK |
| [shop] order #1050 status please | ecom.order_status | OK | OK |
| [shop] cmd 1020 ? | ecom.order_status | OK | OK |
| [shop] show me the newest orders | ecom.list_orders | ecom.search | OK |
| [shop] commandes a envoyer | ecom.list_orders | fallback | OK |
| [shop] which orders are waiting to be shipped | ecom.list_orders | fallback | OK |
| [shop] how much is the wireless mouse | ecom.price | OK | OK |
| [shop] prix du clavier mecanique | ecom.price | OK | OK |
| [shop] wat does the webcam cost | ecom.price | ecommerce.fallback | OK |
| [shop] ca coute combien le casque bluetooth | ecom.price | ecom.revenue | OK |
| [shop] how many wireless mice are left | ecom.stock | OK | OK |
| [shop] do we still have yoga mats | ecom.stock | fallback | OK |
| [shop] stok de souris sans fil | ecom.stock | ecommerce.fallback | OK |
| [shop] il en reste combien des chargeurs 20W | ecom.stock | OK | OK |
| [shop] is the webcam available | ecom.stock | OK | OK |
| [shop] quantite en stock webcam | ecom.stock | OK | OK |
| [shop] give me the big picture | ecom.summary | fallback | OK |
| [shop] comment se porte la boutique | ecom.summary | faq | OK |
| [shop] how is business going | ecom.summary | fallback | OK |
| [shop] what is the total value of my inventory | ecom.summary | ecom.stock | OK |
| [shop] daily briefing | ecom.summary | fallback | clarify |
| [shop] anything cheap for under 60 | ecom.search | OK | OK |
| [shop] produits pas chers moins de 50 | ecom.search | OK | OK |
| [shop] show me electronics | ecom.search | OK | OK |
| [shop] what are you able to do | ecom.help | fallback | OK |
| [shop] ca sert a quoi ce bot | ecom.help | ecom.revenue | OK |
| [shop] heyyy | support.greet | fallback | OK |
| [shop] bonsoir tout le monde | support.greet | OK | OK |
| [shop] thx a lot | support.thanks | OK | OK |
| [shop] merci beaucoup | support.thanks | OK | OK |
| [shop] i want to speak with a real person | support.human | OK | OK |
| [shop] je veux parler a quelqu un | support.human | OK | OK |
| [shop] can i send an item back | faq | OK | OK |
| [shop] when do you close on saturday | faq | fallback | OK |
| [shop] do you take visa | faq | OK | OK |
| [shop] how long until my parcel arrives | faq | fallback | OK |
| [shop] peut on payer a la livraison | faq | fallback | OK |
| [shop] comment vous joindre par telephone | faq | OK | OK |
| [shop] quel est le delai de livraison | faq | OK | OK |
| [clinic] i need to see the doctor tomorrow | appt.book | fallback | OK |
| [clinic] je voudrais consulter demain matin | appt.book | fallback | OK |
| [clinic] any openings this week | appt.availability | fallback | OK |
| [clinic] avez vous de la place jeudi | appt.availability | fallback | OK |
| [clinic] when is my next visit | appt.mine | fallback | OK |
| [clinic] je veux annuler ma visite | appt.cancel | fallback | OK |
| [clinic] do you accept cnss | faq | OK | OK |
| [school] what classes do i have tomorrow | school.timetable | OK | OK |
| [school] mon planning de demain | school.timetable | OK | OK |
| [school] what is due this week | school.deadlines | OK | OK |
| [school] quels devoirs a rendre | school.deadlines | OK | OK |
| [school] who is the teacher of databases | school.course_info | OK | OK |
| [school] dans quelle salle est le cours de maths | school.course_info | school.timetable | OK |

## Held-out set (48 phrasings, written after tuning, never tuned on)

- old: 20/48 correct, 20 asked/fell back, 8 wrong
- new: 30/48 correct, 10 asked/fell back, 8 wrong

| phrase | expected | old | new |
|---|---|---|---|
| [shop] any products close to finishing? | ecom.low_stock | ecom.search | ecom.search |
| [shop] je suis bientot a court de quoi | ecom.low_stock | OK | OK |
| [shop] which things are out right now | ecom.low_stock | fallback | ecom.summary |
| [shop] stock alrt | ecom.low_stock | ecom.stock | ecom.stock |
| [shop] what do I have to purchase again | ecom.reorder | fallback | ecom.create_po |
| [shop] faut il racheter des choses | ecom.reorder | fallback | OK |
| [shop] resupply plan | ecom.reorder | fallback | OK |
| [shop] estimate how many yoga mats I will sell in a month | ecom.forecast | OK | OK |
| [shop] quelle demande pour la webcam la semaine prochaine | ecom.forecast | OK | OK |
| [shop] which goods are the most wanted | ecom.top | fallback | OK |
| [shop] mes produits phares | ecom.top | ecom.search | ecom.search |
| [shop] bestsellrs | ecom.top | OK | OK |
| [shop] how much cash did we bring in yesterday | ecom.revenue | fallback | fallback |
| [shop] montre moi le chifre daffaires | ecom.revenue | ecom.search | OK |
| [shop] sales numbers for the last month | ecom.revenue | OK | OK |
| [shop] which stuff never leaves the warehouse | ecom.dead | fallback | fallback |
| [shop] produits qui ne bougent pas | ecom.dead | ecom.search | OK |
| [shop] what would go with the headphones | ecom.recommend | OK | OK |
| [shop] des idees de produits a associer au tapis de yoga | ecom.recommend | OK | OK |
| [shop] status for order 1033 | ecom.order_status | OK | OK |
| [shop] ma commande 1044 est ou | ecom.order_status | OK | OK |
| [shop] orders that still need packing | ecom.list_orders | fallback | fallback |
| [shop] dernieres ventes | ecom.list_orders | ecom.revenue | ecom.revenue |
| [shop] whats the price of a desk lamp | ecom.price | OK | OK |
| [shop] combien pour le tapis de yoga | ecom.price | ecom.stock | ecom.stock |
| [shop] how many candles do I still hold | ecom.stock | OK | OK |
| [shop] combien de tasses reste t il | ecom.stock | OK | OK |
| [shop] are there any wireless mouses on hand | ecom.stock | fallback | fallback |
| [shop] how is the shop performing | ecom.summary | fallback | OK |
| [shop] resume de ma boutique | ecom.summary | OK | OK |
| [shop] whats your purpose | ecom.help | fallback | fallback |
| [shop] good evening | support.greet | OK | OK |
| [shop] slm | support.greet | OK | OK |
| [shop] many thanks | support.thanks | fallback | OK |
| [shop] ok merci bcp | support.thanks | OK | OK |
| [shop] put me through to a person | support.human | fallback | fallback |
| [shop] is there an email address I can write to | faq | fallback | fallback |
| [shop] delai de livraison svp | faq | OK | OK |
| [shop] can I get my money back | faq | OK | OK |
| [shop] what time do you shut | faq | fallback | fallback |
| [shop] moyens de paiement | faq | OK | OK |
| [clinic] i would like to see someone on wednesday | appt.book | fallback | OK |
| [clinic] quand puis je venir cette semaine | appt.availability | fallback | OK |
| [clinic] which visits do I have coming up | appt.mine | fallback | clarify |
| [clinic] je ne pourrai pas venir annulez svp | appt.cancel | fallback | fallback |
| [school] when do my lessons start tomorrow | school.timetable | faq | faq |
| [school] what work do i have to hand in | school.deadlines | fallback | OK |
| [school] qui est le prof de reseaux | school.course_info | OK | OK |
