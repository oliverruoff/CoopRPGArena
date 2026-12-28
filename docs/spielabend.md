# Coop RPG Arena für den Spieleabend

## Einen Rechner als Host starten

Auf dem eingerichteten Mac im Projektordner genügt ein Terminal. Die anderen brauchen nur einen Browser mit WebGL. Der Host muss während der Runde wach bleiben.

```sh
python3 scripts/play.py --lan
```

Der Starter baut das Spiel und öffnet Port 8088. Verwendet die LAN-Adresse des Rechners im gemeinsamen WLAN. Falls das Terminal mehrere Adressen ausgibt, nehmt die IP der WLAN-Verbindung. Auf den anderen Geräten würde 127.0.0.1 auf das jeweilige Gerät selbst zeigen.

| Modus | Beispiel mit fiktiver Host-IP |
| --- | --- |
| Koop für 1–5 | `http://192.168.1.23:8088/` |
| Teams oder jeder gegen jeden | `http://192.168.1.23:8088/pvp` |

Jeder Server hat eine Koop-Gruppe und eine unabhängige PvP-Lobby. Der LAN-Start lauscht auf allen Netzwerkschnittstellen, nutzt unverschlüsseltes HTTP und hat kein Raumkennwort. Nutzt ihn in einem vertrauten Netzwerk. Für eine Runde übers Internet braucht ihr einen privaten Zugang oder einen abgesicherten HTTPS-Proxy mit WebSocket-Unterstützung.

Ist Port 8088 schon belegt, könnt ihr eine zweite Instanz mit `python3 scripts/play.py --lan --port 8089` starten. Alle müssen dieselbe Adresse samt Port öffnen. Beendet den Host nach der Runde mit Strg+C. Ein Neustart beendet laufende Kämpfe. Gespeicherte Profile bleiben in `server/var/profiles.sqlite3`.

Für den Zugriff über eine einzelne WLAN-Adresse und localhost könnt ihr auf dem Mac im Projektordner auch `python3 scripts/play.py --lan-ip "$(ipconfig getifaddr en0)"` verwenden, sofern das WLAN über `en0` läuft.

## Die erste Runde

Zieht in der Koop-Lobby mit einem Finger über eure Figur, um sie zu drehen. Im Koop und im PvP könnt ihr die Kamera mit einem Finger, durch Ziehen mit der Maus oder mit den Pfeiltasten drehen und neigen. Zoomt mit zwei Fingern oder dem Mausrad. Der kleine Kompass oder die Taste **Pos1** stellt die Startansicht wieder her. Stick und WASD bewegen euch immer in Bildschirmrichtung.

Lasst beim Angreifen den Daumen auf dem Stick. Mit dem zweiten Finger könnt ihr gleichzeitig einen Angriff antippen, springen oder einen Bodenzauber platzieren. Bei Zaubern mit Wirkzeit und Kanalisierungen, die im Lauf beginnen, lauft ihr mit 60 % Tempo weiter. Sofortangriffe bremsen euch nicht. Habt ihr im Stand zu zaubern begonnen, bricht Loslaufen den Zauber ab.

1. **Class** · Gebt eure Namen ein und wählt eure Klassen. Zu dritt ist **Warrior, Priest und Hunter** eine gute Kombination. Der Warrior bindet die Gegner, der Priest hält die Gruppe am Leben und der Hunter nimmt gefährliche Fernkämpfer ins Visier. Ein Mage bringt Kontrolle mit, ein Rogue kann einzelne Ziele schnell erledigen.
2. **Blessings** · Wählt genau drei Boni. Derselbe Bonus darf mehrfach vorkommen. **Use suggested 3** übernimmt die Empfehlungen eurer Klasse. **All blessings** öffnet die vollständige Auswahl. Mit **×** entfernt ihr einen einzelnen Bonus.
3. **Ready** · Prüft eure Auswahl und klickt auf **Ready for battle**. Die Runde beginnt, sobald alle bereit sind. Ein Klassenwechsel setzt die drei Boni zurück.

## In der Arena

Im Koop kündigt der Sprecher unter anderem Wellen, Bosse, gefallene Helden und Wiederbelebungen an. Unter **Zahnrad → Arena announcer** stellt jeder die Lautstärke für sich ein. Bei 0 % bleiben nur Musik und Spieleffekte. Im PvP gibt es keine Ansagen.

Fällt ein Held im Kampf unter 10 % Leben, ruft der Sprecher beispielsweise „Warrior needs healing!“. Bleibt derselbe Held nach dem Hilferuf mindestens 0,65 Sekunden über 30 %, folgt „Warrior saved!“. Bei mehreren Helden in Gefahr hört ihr einen gemeinsamen Ruf. Zwischen Hilferufen liegen mindestens 8 Sekunden, für dieselbe Klasse mindestens 20 Sekunden. Ein Wiederbeleben zählt als eigener Moment. Ansagen zu vier schnellen Abschüssen oder zum letzten Stück des Bosskampfs kommen nur in Sprechpausen.

Ein gelber Kegel zeigt, wohin ein Gegner gerade schaut. Bäume, Ruinen und Felsen bieten Deckung. Sieht der Gegner jemanden oder wird er getroffen, wird der Kegel rot. Gestreifte Flächen markieren, wo der nächste Angriff einschlägt.

1. Ohne gewähltes Gegnerziel trifft eine gezielte Angriffsfähigkeit den nächsten erreichbaren Gegner mit freier Sicht. Ein bewusst gewähltes lebendes Ziel bleibt ausgewählt. Heilung und Bodenzauber behalten ihre eigene Zielwahl.
2. Bewegt euch mit WASD. Tab wechselt das gegnerische Ziel, Umschalt+Tab das verbündete. Ihr könnt auch eine Figur oder einen Gruppenrahmen anklicken. Das Kürzel oben links am Zauber zeigt seine Taste. Nutzt **1–9**, **0** und **V**. Statt 5 bis 0 gehen auch **Q, E, R, F, G, C**. Mit der Maus könnt ihr Fähigkeiten umsortieren. Am Handy nutzt ihr den Stick und tippt auf Ziel und Fähigkeit.
3. **Bodenzauber** wie Arrow Barrage zeigen alle erreichbaren Stellen in Grün. Der Leuchtring zeigt, was ihr trefft. Klickt oder lasst den Finger auf einer gültigen Stelle los. Bei Rot seht ihr oben den Grund und könnt das Ziel korrigieren. Mit Esc, Rechtsklick oder erneutem Tippen auf die Fähigkeit brecht ihr ab.
4. Achtet auf die Füße eurer Figur. Verlasst rot gestreifte Flächen, bevor der Countdown endet. Beim ersten Boss in Welle 5 weicht ihr dem Kreuz am besten diagonal aus. Unter dem Bossnamen steht, wie ihr den nächsten Spezialangriff übersteht.
5. Nach einem Stufenaufstieg gibt es eine neue Fähigkeit oder bessere Werte. Über **Spend upgrade** holt ihr die Auswahl zurück. Verteilt die Punkte vor der Reliktwahl. Ein neues Relikt ersetzt das bisherige für diese Runde.
6. In der Pause könnt ihr euch 20 Sekunden Zeit lassen. Mit **Next wave** geht es weiter, sobald alle zugestimmt haben. Wer während des Kampfes dazukommt, kann zuschauen und in der nächsten Lobby über **Join party** einen freien Platz belegen.

## Die späteren Wellen

Jede fünfte Welle ist ein Bosskampf. Bei gleicher Gruppengröße kommen die Gegner in derselben Zusammenstellung wieder. Erst nach dem letzten besiegten Gegner beginnt die Pause. Ihr könnt euch also auch für einen schwierigen Kampf Zeit nehmen.

| Welle | Boss | So weicht ihr aus |
| --- | --- | --- |
| 10 | Arena Overlord | Verteilt euch für die Meteore und geht beim Ansturm zur Seite. |
| 20 | The Thorn King | Lauft in die Lücken zwischen den Hecken und achtet auf die Blüten. |
| 30 | Aurea | Die Mitte kann ebenfalls markiert sein. Stellt euch ins freie Band zwischen den Kreisen. |
| 40 | Nyx | Weicht allen drei Strahlen aus. Verlasst das Auge des Abgrunds, sobald die Hydra zubeißt. |
| 50 | Orin | Das Kreuz kehrt um 45 Grad gedreht an dieselbe Stelle zurück. Weicht zweimal aus. |

Ab Welle 51 kehren die Formationen aus Welle 16 bis 50 in fester Reihenfolge wieder. Weitere Spezialisten stoßen dazu, und jeder Boss übernimmt einen Angriff eines anderen Bosses. Die Wellen laufen weiter, bis die Gruppe fällt oder ihr die Runde beendet.

## Wiederkommen

Vor dem Schließen des Tabs in der Lobby **Journal → Profile → Create profile** wählen. Das geht auch nach eurer ersten Niederlage. Kopiert den Wiederherstellungsschlüssel über **Show key** oder **Copy** und verwahrt ihn privat. Wer den Schlüssel kennt, kann das Profil nutzen. Mit **Restore** könnt ihr es auf demselben Server wiederherstellen. Der Anzeigename allein reicht dafür nicht.

Nach insgesamt 1, 5 und 15 geschafften Wellen bekommt ihr je einen Talentpunkt. Ihr könnt die drei Punkte in der Lobby neu verteilen. Im PvP haben Talente und Relikte keine Wirkung.

## PvP und schnelle Hilfe

- **Teams** bietet Kämpfe bis 3 gegen 3 auf der Brücke von Blade Gorge. **Free-for-all** führt euch zu zweit bis sechst nach Tidevault. **Quick build** verteilt alle zehn Punkte, **+ Training Bot** füllt die Arena zum Üben. Sobald der Ring schrumpft, haltet euch innerhalb der Markierung. Für eine Revanche stimmen alle mit **Rematch** ab.
- **Verbindung weg?** Öffnet dieselbe Adresse im selben Tab erneut. Im Koop ist der Platz für 30 Sekunden reserviert, im PvP für 10 Sekunden.
- **Es ruckelt?** Im Zahnrad-Menü die automatische Auflösung aktivieren. Für einfachere Grafik hängt `?q=low` an die Spieladresse. Musik und Effekte haben getrennte Regler.
- **Neuer Host?** Die [Installationsanleitung](../README.md#host-a-game-night) beschreibt die Voraussetzungen und die Ersteinrichtung.
