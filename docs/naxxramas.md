# Naxxramas

Wählt im Menü **Raid → Naxxramas** oder öffnet [die lokale Lobby](http://localhost:5173/raid?raid=naxx). Ein bis sechs Spieler und Bots ziehen durch 15 Begegnungen. **Raid guide** zeigt die Aufstellung der Gruppen, den Boss und seine Helfer. Klickt auf ein Porträt und dreht die Figur mit Maus, Touch oder den Pfeiltasten. Unter **Map** wechselt ihr zwischen der Übersicht der Nekropole und den fünf einzelnen Bereichen.

![Naxxramas im Raidguide](spielbilder/naxx-guide.jpg)

Die vier Viertel folgen in fester Reihenfolge aufeinander. Auf der Karte verteilte Patrouillen sind für kleine Gruppen zu 26 Kämpfen zusammengefasst. Ihr startet auf Stufe 4 und erreicht bei vollständigem Abschluss Stufe 45. Nach Maexxna, Loatheb, den vier Reitern und Thaddius muss ein Spieler zwei Sekunden lang das Siegel brechen. In der Frostwyrmhöhle warten die letzten zwei Bosse direkt auf euch.

## Vor dem nächsten Kampf

- Lebenspunkte und Schaden neuer Gegner steigen mit der Durchschnittsstufe eurer Gruppe. Wiederkehrende Verstärkungen wie die Kryptawachen gewinnen weniger Leben pro Stufe. Nutzt die Zeit zwischen den Schwärmen für Angriffe auf den Boss.
- Die rote Linie zeigt die Trefferfläche. Ihr könnt den Boden im Ring anklicken und am Rand kämpfen. Mausrad oder zwei Finger ändern den Zoom. Er bleibt beim Erscheinen eines Bosses erhalten.
- Der Tod eines Bosses und der Übergang ins nächste Viertel heilen eure Gruppe nicht automatisch voll. Nutzt die Zeit am Tor für Heilung und Relikte. Nach einem Wipe beginnt die Kammer mit vollem Leben.
- Achtet auf die situationsabhängige Aktion im Kampf. Sie ermöglicht zum Beispiel **Dispel**, **Widow’s Embrace** oder **Shield Wall**. Ein klappernder Totenkopf zeigt Furcht an.

## Begegnungen

| Raum | Gegner | Aufgabe |
| --- | --- | --- |
| 1 | Anub’Rekhan | Besiegt die Kryptawachen, weicht Impale seitlich aus und zieht den Heuschreckenschwarm entlang der Wand. |
| 2 | Großwitwe Faerlina | Hebt die vier Anbeter für Widow’s Embrace auf. So beendet ihr die Raserei. |
| 3 | Maexxna | Zerstört die Kokons an der Wand und entfernt das Gift vor dem Netzspray. |
| 4 | Noth | Entfernt den Fluch rechtzeitig und beseitigt die Welle vom Balkon. |
| 5 | Heigan | Folgt dem sicheren Streifen von West nach Ost und wieder zurück. Auf der Plattform wird der Tanz schneller. |
| 6 | Loatheb | Wechselt euch mit direkten Heilungen ab. Kämpft in der Nähe sterbender Sporen für den Schadensbonus. |
| 7 | Instrukteur Razuvious | Wechselt die Schüler für Shield Wall und sucht vor dem Schrei Deckung. |
| 8 | Gothik | Gefallene Feinde aus dem Westen kehren im Osten als Geister zurück. Erledigt die Reiter zuerst. |
| 9 | Vier Reiter | Wechselt vor dem dritten Mal die Ecke. Teilt Meteorschaden und verteilt euch bei Holy Wrath. |
| 10 | Flickwerk | Haltet den zweiten Nahkämpfer gesund. Spart Defensivfähigkeiten für die letzten 5 % auf. |
| 11 | Grobbulus | Tragt die Injektion zum Rand und verlasst die Giftwolke. Nur der Tank steht vor dem Boss. |
| 12 | Gluth | Haltet Zombies vom Boss fern und heilt den Tank unmittelbar nach Decimate. |
| 13 | Thaddius | Besiegt Stalagg und Feugen innerhalb von fünf Sekunden. Positive Ladungen gehen nach Westen, negative nach Osten. Haltet 7 m Abstand zur Gegenseite. |
| 14 | Sapphiron | Weicht dem Schneesturm aus. Bringt vor dem Frosthauch eine Eissäule zwischen euch und den Drachen. |
| 15 | Kel’Thuzad | Verteidigt die Mitte. Unterbrecht Frostblitze, tragt die Manabombe hinaus und bindet die Wächter. |

![Sapphiron in der Frostwyrmhöhle](spielbilder/naxx-sapphiron.jpg)

## Technische Hinweise

Die Verbindung läuft über `/ws/raid?raid=naxx`. Lobby, Wiedereinstieg und Speicherstand des Durchlaufs sind von den anderen Raids getrennt. Der lokale Testserver unterstützt `/debug/raid/state?raid=naxx` und `/debug/raid/action?raid=naxx`.

Die sechs Kartenausschnitte und die Zuordnung der Begegnungen beruhen auf der bereitgestellten Naxxramas-Datei. Die [Figuren](../client/src/naxx-foes.ts) verwenden eigene Formen, Gelenke und Farben. Die 106 Porträts lassen sich im Ordner `client` mit `node scripts/render-raid-portraits.mjs naxx` aus dem Spiel rendern.
