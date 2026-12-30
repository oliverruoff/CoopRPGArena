# Hollow Spire spielen

Öffne [Hollow Spire](http://127.0.0.1:8088/raid?raid=spire) oder tippe in der Raid-Lobby auf **Raid ▾**. Jede Kampagne hat eine eigene Gruppe. Wähle den Raid, bevor du mit **+ Bots** Mitspieler ergänzt. Dein Team hat Platz für bis zu sechs Helden.

Alle starten auf Stufe 4. Vergib deine ersten drei Fertigkeitspunkte vor dem ersten Angriff. Jede zum ersten Mal besiegte Gegnergruppe und jeder besiegte Boss gewähren einen Stufenaufstieg. Mit der Durchschnittsstufe deiner Gruppe steigen auch die Lebenspunkte und der Schaden neu erscheinender Gegner. Nach einem Boss kannst du ein Relikt wählen. Ein Wipe wirft die Gruppe an den Anfang des aktuellen Raums zurück. Die Gruppe behält ihre bisherigen Belohnungen.

Die vier Siegel öffnen sich nach den Räumen **3, 6, 10 und 13**. Ein lebender Spieler muss dafür zwei Sekunden stillstehen. Sobald das Tor offen ist, führt ein Spieler die ganze Gruppe durch das Portal oder drückt auf den nächsten Raumnamen. Bots lösen den Wechsel nie selbst aus.

## Ein erster Durchlauf

Starte beispielsweise als Jäger. Ergänze einen Krieger als **Tank**, einen Priester als **Healer** und einen Magier als **Damage**. Nähere dich der ersten Gruppe und lass den Tank nach dem ersten Kontakt die Gegner binden. Unterbrich die Laternen, bevor sie ein verwundetes Ziel heilen. Falls du Heiler spielst, halte Abstand und gehe mit, damit keine Säule die Sicht auf den Tank versperrt.

Der **Raid guide** öffnet sich auch mitten im Kampf durch Antippen des Raumnamens. Die Kampfanzeige zeigt den Namen der Fähigkeit und die verbleibende Zeit. Tipps zur Mechanik stehen im Guide. Rot gestreifte Flächen sind tödlich. Die erste Explosion kommt nach vier Sekunden. Ein gewöhnlicher Schild reicht dafür nicht aus. Ein grüner Timer bedeutet, dass du gerade sicher stehst. Warte den Einschlag ab, bevor du wieder hineinläufst. Die Bosse sind immun gegen Betäubung. Unterbrechen funktioniert mit den dafür vorgesehenen Fähigkeiten weiterhin.

| Raum | Boss | Tipp |
| --- | --- | --- |
| 1 · Jade Landing | Irix, First Sickle | Dreh den Kegel von der Gruppe weg. In der zweiten Phase schließt sich ein zweites Scherenpaar. |
| 2 · Ferry of Bones | The Pale Ferryman | Weiche seitlich aus. Halte den Rücken frei für den Rückstoß. |
| 3 · Silk Belfry | Veyra of the Veil | Trage die violette Markierung mindestens vier Meter von der Gruppe weg. |
| 4 · Rotting Choir | The Thorn Eye | Verlasse das Zentrum, dann weiche den versetzten Blüten aus. |
| 5 · Atrium of Mists | Doctor Corva | Die Bodenstreifen lösen nacheinander aus. Laufe in eine bereits ausgelöste Bahn. Später kehrt sich die Reihenfolge um. |
| 6 · Root Cathedral | Old Gallows | Zerstöre beide Geisterlichter und verlasse den gestreiften Kreis. |
| 7 · Engine Hall | The Bellows | Die Eisenfaust wählt das sichtbare Ziel mit den meisten aktuellen Lebenspunkten. |
| 8 · Brass Eyrie | Cyr, the Gilded | Weiche aus der Flugbahn. Bei halber Gesundheit muss der Tank die Aufmerksamkeit zurückholen. |
| 9 · Cobalt Spiral | Ormund the Patient | Hinter der Schale fällt der Angriff leichter. Lass die Perlen nacheinander vorbeiziehen. |
| 10 · Gilded Zenith | Twofold Sun | Diagonal aus beiden Lichtbahnen laufen. Ab der zweiten Phase treffen beide gleichzeitig. |
| 11 · Oath Gallery | Marshal Rhen | Lass die Lanze von der Gruppe wegzeigen. Die gerufene Wache kann dich wegstoßen. |
| 12 · Shrine of Loss | The Red Witness | Bringe die Markierung an den Rand. Halte beim Glockenschlag Abstand und töte das Geisterlicht. |
| 13 · Blade Court | The Iron Vow | Warte auf die gedrehte zweite Klinge und verlasse den Hinrichtungskreis. |
| 14 · Winter Roost | Iska, the Snow Queen | Beim Schneesturm ist das Auge sicher. Beachte die danach kreuzenden Eisbahnen. |
| 15 · Moonless Throne | Vael, the Last Moon | Bei 50 % das Geisterlicht besiegen. Ab 25 % bricht die Krone und das Geweih trifft zweimal. |

## Für lokale Tests

`/ws/raid?raid=spire` nutzt eine eigene Spielinstanz. Auf dem Testserver liefern `GET /debug/raid/state?raid=spire` und `POST /debug/raid/action?raid=spire` denselben Testzugriff wie bei [Molten Core](embervault.md). Ohne den Zusatz `raid=spire` bleibt die erste Kampagne ausgewählt. Die lokale Vorschau über `scripts/play.py` hat den Testzugriff deaktiviert.
