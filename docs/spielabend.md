# Coop RPG Arena für den Spieleabend

## Einen Rechner als Host starten

Auf dem eingerichteten Mac im Projektordner genügt ein Terminal. Die anderen brauchen nur einen Browser mit WebGL. Der Host muss während der Runde wach bleiben.

```sh
python3 scripts/play.py --lan
```

Der Starter baut das Spiel und öffnet Port 8088. Verwendet die LAN-Adresse des Rechners im gemeinsamen WLAN. Falls das Terminal mehrere Adressen ausgibt, nehmt die IP der WLAN-Verbindung. Auf den anderen Geräten würde 127.0.0.1 auf das jeweilige Gerät selbst zeigen.

| Modus | Beispiel mit fiktiver Host-IP |
| --- | --- |
| Koop für 1–6 | `http://192.168.1.23:8088/` |
| Arena oder Schlachtfeld | `http://192.168.1.23:8088/pvp` |

Jeder Server hat eine Koop-Gruppe und eine unabhängige PvP-Lobby. Der LAN-Start lauscht auf allen Netzwerkschnittstellen, nutzt unverschlüsseltes HTTP und hat kein Raumkennwort. Nutzt ihn in einem vertrauten Netzwerk. Für eine Runde übers Internet braucht ihr einen privaten Zugang oder einen abgesicherten HTTPS-Proxy mit WebSocket-Unterstützung.

Ist Port 8088 schon belegt, könnt ihr eine zweite Instanz mit `python3 scripts/play.py --lan --port 8089` starten. Alle müssen dieselbe Adresse samt Port öffnen. Beendet den Host nach der Runde mit Strg+C. Ein Neustart beendet laufende Kämpfe. Gespeicherte Profile bleiben in `server/var/profiles.sqlite3`.

Für den Zugriff über eine einzelne WLAN-Adresse und localhost könnt ihr auf dem Mac im Projektordner auch `python3 scripts/play.py --lan-ip "$(ipconfig getifaddr en0)"` verwenden, sofern das WLAN über `en0` läuft.

## Die erste Runde

Zieht in der Koop-Lobby mit einem Finger über eure Figur, um sie zu drehen. Im Kampf könnt ihr euch mit gedrückter linker Maustaste umschauen, während eure Figur geradeaus weiterläuft. Haltet die rechte Maustaste gedrückt und bewegt die Maus zum Lenken. Mit **W** folgt ihr der Blickrichtung, mit **A** oder **D** lauft ihr seitlich und könnt weiter nach vorn zielen. Haltet beide Maustasten gedrückt, um vorwärts zu laufen und zu lenken. Auch die Pfeiltasten und das Ziehen mit einem Finger drehen die Kamera. Zoomt mit zwei Fingern oder dem Mausrad. Der Kompass oder **Pos1** stellt die Startansicht wieder her.

Wenn ihr automatisch laufen wollt, aktiviert über das Zahnrad **Auto-walk**. Die Funktion ist zunächst ausgeschaltet. Mit **J** oder **Walk** startet ihr den Lauf. Mit **J**, **Stop**, **W**, **S** oder dem Stick übernehmt ihr wieder selbst.

Lasst beim Angreifen den Daumen auf dem Stick. Mit dem zweiten Finger könnt ihr gleichzeitig einen Angriff antippen, springen oder einen Bodenzauber platzieren. Für Zauber mit Wirkzeit und Kanalisierungen müsst ihr stehen bleiben. Bewegung oder Springen bricht den Zauber ab. Sofortangriffe funktionieren auch im Lauf.

1. **Class** · Gebt eure Namen ein und wählt eure Klassen. Zu dritt ist **Warrior, Priest und Hunter** eine gute Kombination. Der Warrior bindet die Gegner, der Priest hält die Gruppe am Leben und der Hunter nimmt gefährliche Fernkämpfer ins Visier. Ein Mage bringt Kontrolle mit, ein Rogue kann einzelne Ziele schnell erledigen.
2. **Blessings** · Wählt genau drei Boni. Derselbe Bonus darf mehrfach vorkommen. **Use suggested 3** übernimmt die Empfehlungen eurer Klasse. **All blessings** öffnet die vollständige Auswahl. Mit **×** entfernt ihr einen einzelnen Bonus.
3. **Ready** · Prüft eure Auswahl und klickt auf **Ready for battle**. Die Runde beginnt, sobald alle bereit sind. Ein Klassenwechsel setzt die drei Boni zurück.

In **Endless Waves** öffnet ihr die Bot-Auswahl über **+ Ally bots** neben **Ready for battle** oder oben über **+ Bots**. Wählt zuerst die Rolle (**Balanced**, **Tank**, **Damage** oder **Healer**) und dann eine passende Klasse. Tippt mehrmals auf eine Klasse, um mehrere davon mitzunehmen. Mit **Random** wird für jede Partie eine zur Rolle passende Klasse ausgelost. Die Zufallsauswahl bleibt beim Neustart erhalten.

Mit **×** entfernt ihr einen einzelnen Bot. **Done** bringt euch zurück zur Lobby. Die Anzahl der Bots seht ihr oben und neben **Ready for battle**. Die Bots sind automatisch bereit und wählen beim Aufstieg selbst Fähigkeiten und Verbesserungen. Sie belegen keinen Platz für menschliche Spieler, erhöhen aber wie Mitspieler die Gegnerstärke.

## In der Arena

Über das Zahnrad könnt ihr **ArcHUD** einschalten. Zwei schmale Bögen zeigen links neben eurer Figur eure Lebenspunkte und rechts die Klassenressource. Die Zahlen und der Zauberbalken bleiben an ihrer gewohnten Stelle. ArcHUD ist anfangs ausgeschaltet. Euer Browser speichert die Einstellung gemeinsam für Koop und PvP.

Während ihr zaubert oder kanalisiert, pausieren eure automatischen Angriffe. Weiße Zahlen zeigen eigene automatische Treffer, gelbe eure Fähigkeiten, rote erlittenen Schaden und grüne Heilung. Euer Ziel hat ein eigenes Porträt. Darunter zeigen grün und rot umrandete Symbole die verbleibende Zeit von Stärkungen und Schwächungen. Der graue Teil des Symbols verschwindet im Uhrzeigersinn.

In Endless Waves könnt ihr pro Runde bis Stufe 60 aufsteigen. Ab Stufe 10 könnt ihr die beiden zuletzt hinzugefügten Fähigkeiten eurer Klasse wählen. Pro Attribut könnt ihr beim Aufstieg acht Punkte investieren. PvP und Raids haben eine gemeinsame Auswahl an Fähigkeiten.

Ab Welle 5 begegnet ihr dem **Bellwing**. Die türkisfarbene Motte heilt mit **Mending Chime** einen verwundeten Gegner um bis zu 110 Lebenspunkte. Ihr habt 2,4 Sekunden zum Unterbrechen. Frühestens 5,5 Sekunden nach Zauberbeginn kann die Motte erneut heilen. Das **Hollow Oracle** heilt mit **Dark Mend** alle 5,2 Sekunden bis zu 32 % der maximalen Lebenspunkte eines Verbündeten. Unterbrecht es innerhalb von 1,65 Sekunden oder trennt es durch Deckung von seinem Ziel.

Im Koop kündigt der Sprecher unter anderem Wellen, Bosse, gefallene Helden und Wiederbelebungen an. Im PvP ruft er beim Öffnen der Käfige „FIGHT!“. Unter **Zahnrad → Arena announcer** stellt jeder die Lautstärke für sich ein. Den Ton bei jeder Zahl des PvP-Countdowns regelt ihr unter **Sound effects**.

Fällt ein Held im Kampf unter 10 % Leben, ruft der Sprecher beispielsweise „Warrior needs healing!“. Bleibt derselbe Held nach dem Hilferuf mindestens 0,65 Sekunden über 30 %, folgt „Warrior saved!“. Bei mehreren Helden in Gefahr hört ihr einen gemeinsamen Ruf. Zwischen Hilferufen liegen mindestens 8 Sekunden, für dieselbe Klasse mindestens 20 Sekunden. Ein Wiederbeleben zählt als eigener Moment. Ansagen zu vier schnellen Abschüssen oder zum letzten Stück des Bosskampfs kommen nur in Sprechpausen.

Achtet auf die Blickrichtung der Gegner. In Wellen entdecken sie euch auf bis zu 11 Meter, in Raids auf bis zu 12,5 Meter. Hinter Bäumen könnt ihr euch verstecken. Über Steine sehen Gegner hinweg. Gestreifte Flächen warnen vor Flächenangriffen. Dazwischen greifen Gegner auch direkt an.

Bis zu sechs Meter Höhenunterschied übersteht ihr unbeschadet. Jeder weitere Meter kostet 4,5 % eurer maximalen Lebenspunkte. Die Höhe des Sprungs selbst zählt dabei nicht mit. In Suncrest federt tiefes Wasser den Sturz ab.

1. Ohne gewähltes Gegnerziel trifft eine gezielte Angriffsfähigkeit den nächsten erreichbaren Gegner mit freier Sicht. Ein bewusst gewähltes lebendes Ziel bleibt ausgewählt. Im Koop könnt ihr über Steine hinweg zaubern und schießen. Springt mit der Leertaste oder **Jump** auf einen Stein und lauft auf der anderen Seite herunter. Bäume versperren weiterhin Weg und Sicht.
2. Bewegt euch mit WASD. **Tab** wechselt zwischen Gegnern, **Umschalt+Tab** zwischen Verbündeten. Ihr könnt auch eine Figur oder einen Gruppenrahmen anklicken. Haltet **Strg+Y** oder **L** gedrückt, um die laufende Statistik zu sehen. Das Kürzel oben links am Zauber zeigt seine Taste. Die ersten zwölf Plätze nutzen **1–7**, **Q**, **E**, **F**, **R** und `<`. In Endless Waves folgen **G, C, X, T, B, H, N, K**. Mit **V** blendet ihr Lebens- und Ressourcenbalken über Verbündeten ein oder aus. Beim Start sind sie ausgeblendet. Mit der Maus könnt ihr Fähigkeiten umsortieren. Am Handy nutzt ihr den Stick und tippt auf Ziel und Fähigkeit.
3. **Bodenzauber** wie Arrow Barrage zeigen alle erreichbaren Stellen in Grün. Der Leuchtring zeigt, was ihr trefft. Klickt oder lasst den Finger auf einer gültigen Stelle los. Bei Rot seht ihr oben den Grund und könnt das Ziel korrigieren. Mit Esc, Rechtsklick oder erneutem Tippen auf die Fähigkeit brecht ihr ab.
4. Achtet auf die Füße eurer Figur. Verlasst rot gestreifte Flächen, bevor der Countdown endet. Beim ersten Boss in Welle 5 weicht ihr dem Kreuz am besten diagonal aus. Unter dem Bossnamen steht, wie ihr den nächsten Spezialangriff übersteht.
5. In Endless Waves gibt es nach einem Stufenaufstieg eine neue Fähigkeit oder bessere Werte. Über **Spend upgrade** holt ihr die Auswahl zurück. Verteilt die Punkte vor der Reliktwahl. Ein neues Relikt ersetzt das bisherige für diese Runde.
6. In der Pause könnt ihr euch 20 Sekunden Zeit lassen. Mit **Next wave** geht es weiter, sobald alle zugestimmt haben. Wer während des Kampfes dazukommt, kann zuschauen und in der nächsten Lobby über **Join party** einen freien Platz belegen.

Wählt für den Raid in der Lobby sechs Fähigkeiten und verteilt vier Attributpunkte. **Quick build** wählt für euch. Unter **My builds** findet ihr eure gespeicherten PvP- und Raid-Builds. Im Raid bleibt der Build fest.

Im Raid erscheint rechts **Pull**, wenn mindestens ein Tank-Bot lebt und die Gegner noch nicht im Kampf sind. Wählt ein Ziel und klickt auf **Pull**, um die Tanks vorzuschicken. Ohne Auswahl gehen sie auf den Boss oder den nächsten Gegner der Gruppe.

## Klassenfähigkeiten

In Endless Waves lernt ihr diese Fähigkeiten beim Stufenaufstieg. Für PvP und Raids könnt ihr sie vor der Runde einzeln auswählen.

Bei der Auswahl und auf der Aktionsleiste seht ihr den Schaden (**DMG**) in Orange und die Ressourcenkosten in Blau. Beide Werte berücksichtigen eure aktuellen Attribute. Im PvP ist der Schadensfaktor von 0,64 bereits eingerechnet. Die Abwehr des Ziels und kritische Treffer können den tatsächlichen Schaden verändern.

Die Leiste rundet auf ganze Zahlen. Bei `34+6` trifft der Zauber für 34 Schaden und verursacht danach 6 Schaden pro Tick. `6↻` bedeutet 6 Schaden pro Tick ohne direkten Treffer. Für die genauen Werte und den Bonus durch eure Attribute fahrt mit der Maus über das Symbol oder öffnet im Kampf **Game settings → Ability details**.

| Klasse | Erste Fähigkeit | Zweite Fähigkeit |
| --- | --- | --- |
| Warrior | **Spell Reflection** wirft den nächsten direkten Zauber zurück. | **Intervene** bringt euch zu einem Verbündeten und fängt den nächsten direkten Treffer ab. |
| Hunter | **Call Wolf** ruft einen Begleiter, der markierte Gegner bevorzugt. | **Hunter's Mark** deckt euer Ziel auch in Verstohlenheit auf. Beim Zurückweichen seid ihr schneller. |
| Priest | **Mind Flay** verlangsamt und verlängert euer Shadow Word: Pain. | **Vampiric Embrace** heilt euch und verwundete Verbündete in der Nähe durch euren Schattenschaden. |
| Mage | **Polymorph** verwandelt ein Ziel in ein Schaf, bis es Schaden nimmt. Dabei regeneriert es Leben. | **Mirror Image** erschafft zwei angreifende Doppelgänger für sieben Sekunden. |
| Rogue | **Blind** endet bei jedem Schaden, auch durch laufende Gifte. | **Dismantle** blockiert Waffenangriffe. Über dem Ziel erscheinen gekreuzte Waffen. |
| Druid | **Cyclone** macht das Ziel handlungsunfähig und schützt es vor Schaden und Heilung. | **Wild Charge** springt als Katze hinter das Ziel, hält es als Bär fest und bringt euch in normaler Gestalt zu einem Verbündeten oder Bodenpunkt. |
| Shaman | **Grounding Totem** fängt einen direkten Zauber im Umkreis von sieben Metern ab. | **Spirit Wolves** verlangsamen beim Ansprung und heilen euch mit ihren Bissen. |
| Paladin | **Hand of Freedom** löst Verlangsamungen und Wurzeln und gibt vier Sekunden lang 15 % mehr Tempo. | **Blessing of Kings** stärkt Attribute für zwei Minuten um 10 %. Ihr könnt mehrere Gruppenmitglieder nacheinander segnen. |
| Death Knight | **Death Pact** gibt sofort 25 % des maximalen Lebens zurück. Über acht Sekunden verliert ihr wieder 15 %. | **Army of the Dead** ruft alle 0,5 Sekunden einen Ghul für je zehn Sekunden. Jeder Treffer beim Kanalisieren kostet euch einen Ghul. |
| Warlock | **Demonic Circle** setzt einen Rückkehrpunkt. Erneutes Wirken bringt euch aus bis zu 20 Metern zurück. | **Summon Succubus** ersetzt euren Dämon. Sie kämpft im Nahkampf und versucht alle fünf Sekunden, einen Gegner zwei Sekunden in Furcht zu versetzen. |

Im PvP wirken wiederholte Kontrollzauber kürzer. Im Koop widerstehen Bosse unter anderem Blind, Polymorph und Cyclone.

Als Druide seht ihr auf der Aktionsleiste die Fähigkeiten eurer aktuellen Gestalt. Eure Tastenbelegung bleibt erhalten. Dieselbe Taste, mit der ihr euch verwandelt habt, bringt euch über **Druid Form** ohne Manakosten zurück. Als Katze lauft ihr 30 % schneller als in normaler Gestalt.

Mit **Bear Bash** betäubt ihr in Bärengestalt Gegner im Umkreis von 3 m für 1,5 Sekunden. In Katzengestalt betäubt **Maim** ein Nahkampfziel für 2 Sekunden. Beide Fähigkeiten erscheinen automatisch auf der Taste von **Moonfire** oder auf dem ersten freien Platz.

Als Magier unterbrecht ihr mit **Silence** den aktuellen Zauber und sperrt weitere Zauber für eine Sekunde, auch wenn euer Ziel gerade nicht zaubert. Als Schurke müsst ihr mit **Kick** im Nahkampf einen laufenden Zauber treffen, damit dieselbe Sperre greift. Beide Fähigkeiten unterbrechen auch kanalisierte Zauber und verursachen keinen Schaden.

**Barrier** schützt euch oder einen Verbündeten sechs Sekunden lang vor 52 Schaden plus 90 % eurer Zaubermacht. **Frost Shield** schützt nur den Magier, absorbiert sechs Sekunden lang 35 Schaden plus 60 % der Zaubermacht und verlangsamt Nahkampfangreifer für 2,5 Sekunden um 25 %. Die Zahl am Lebensbalken zeigt die verbleibende Absorption. **Ice Block** könnt ihr nach der globalen Abklingzeit mit derselben Taste vorzeitig beenden.

Als Krieger könnt ihr **Execute** erst einsetzen, wenn das Ziel weniger als 35 % seiner maximalen Lebenspunkte hat. Die Taste leuchtet auf, sobald ihr genug Wut habt, das Ziel in Sicht und Nahkampfreichweite ist und ihr zuschlagen könnt.

## Die späteren Wellen

In Welle 4, 14, 24 und dann alle zehn Wellen kündigt der Sprecher **Hold the line** an. Haltet zwei Minuten durch. Alle zehn Sekunden können neue Gegner erscheinen, auch wenn gerade keiner mehr lebt. Sobald die Anzeige 0:00 erreicht, besiegt ihr den Rest der Gruppe. Die nächste Welle ist ein Bosskampf.

Jede fünfte Welle ist ein Bosskampf. Die Zahl der verbundenen Mitspieler zu Wellenbeginn bestimmt die Größe und das Leben der Gegnergruppen. Bosse haben zu zweit doppelt so viel Leben wie allein, zu dritt dreimal so viel und so weiter. Achtet besonders auf die Warnflächen der Karte und die Spezialangriffe der Bosse. Ein Treffer kann die Hälfte eures maximalen Lebens kosten.

Auch Gegner und Bosse nehmen Schaden durch die Gefahren der Karte. Sie versuchen, den Warnflächen auszuweichen. **Frost Nova** hält sie drei Sekunden lang an Ort und Stelle. Sie können weiterhin angreifen und zaubern. Friert sie in einer Lavabahn fest und bringt euch selbst in Sicherheit. Bei einer Flutwelle zählt der Moment, in dem der Wellenkamm die Figur erreicht.

| Welle | Boss | So weicht ihr aus |
| --- | --- | --- |
| 10 | Arena Overlord | Verteilt euch für die Meteore und geht beim Ansturm zur Seite. |
| 20 | The Thorn King | Lauft in die Lücken zwischen den Hecken und achtet auf die Blüten. |
| 30 | Aurea | Die Mitte kann ebenfalls markiert sein. Stellt euch ins freie Band zwischen den Kreisen. |
| 40 | Nyx | Weicht allen drei Strahlen aus. Verlasst das Auge des Abgrunds, sobald die Hydra zubeißt. |
| 50 | Orin | Das Kreuz kehrt um 45 Grad gedreht an dieselbe Stelle zurück. Weicht zweimal aus. |

Ab Welle 51 kehren die Formationen aus Welle 16 bis 50 in fester Reihenfolge wieder. Weitere Spezialisten stoßen dazu, und jeder Boss übernimmt einen Angriff eines anderen Bosses. Die Wellen laufen weiter, bis die Gruppe fällt oder ihr die Runde beendet.

## Wiederkommen

**Verbindung weg oder versehentlich zurückgegangen?** Öffnet dieselbe Spieladresse im selben Tab erneut. Der Browser verbindet euch automatisch. Habt ihr den Tab geschlossen, könnt ihr im selben Browserprofil über **Rejoin as …** eure Figur übernehmen. Wählt dafür wieder denselben Spielmodus.

Solange andere Spieler in der laufenden Runde sind, bleibt euer Platz reserviert. Wenn der letzte Spieler die Verbindung verliert, bleiben 30 Sekunden zur Rückkehr. Zuschauer und Trainingsbots zählen dabei nicht mit. Im PvP bleibt eure Figur angreifbar, während die anderen weiterspielen.

Wählt am Handy oder PC **Settings → End game**, um die Partie vorzeitig zu beenden. Wenn alle verbundenen Spieler zugestimmt haben, kehrt ihr gemeinsam in die Lobby zurück. Bots und Zuschauer stimmen nicht mit.

Euer Anzeigename bleibt per Cookie im Browser. Öffnet auf dem Gerät mit euren gespeicherten Builds **Settings → Token → Create profile & get token**. Das geht in jedem Modus, auch während einer Partie. Kopiert den Token über **Copy** und verwahrt ihn privat. Wer ihn kennt, kann das Profil nutzen.

Für den Gerätewechsel schließt ihr die alte Lobby. Öffnet am anderen Gerät denselben Server und gebt den Token unter **Settings → Token → Restore** ein. Vorhandene Wiederherstellungsschlüssel aus dem Journal bleiben gültig. Das Profil enthält Name, Koop-Fortschritt, PvP-Siege, gespeicherte Builds mit Tastenbelegung und Einstellungen. Pro Profil ist eine Sitzung gleichzeitig möglich.

Nach insgesamt 1, 5 und 15 geschafften Wellen bekommt ihr je einen Talentpunkt. Ihr könnt die drei Punkte in der Lobby neu verteilen. Talente und Relikte gelten ausschließlich in **Endless Waves**.

## PvP und schnelle Hilfe

Wählt **Battleground** und öffnet die Kartenauswahl über den Kartennamen. Wählt **Team Blue** oder **Team Red** und danach eine Klasse. Mit **Quick build** verteilt ihr eure Punkte automatisch. **5 vs 5**, **10 vs 10** und in Suncrest Basin auch **15 vs 15** ergänzen beide Teams um Bots. Über **Custom** stellt ihr auch ungleich große Teams zusammen. Klickt auf **Ready for battle**.

Mit **M** öffnet und schließt ihr die Karte. Für die Live-Statistik haltet ihr **Strg+Y** oder **L** gedrückt. Auf dem Handy tippt ihr dafür auf die Karte oder den Punktestand. Im Battleground wechselt **Tab** zwischen Gegnern und **Umschalt+Tab** zwischen Verbündeten.

In **Suncrest Basin** gewinnt das erste Team mit 2.000 Ressourcen. Steht am Banner still und drückt **T** oder tippt auf die Aktion. Die Eroberung dauert zehn Sekunden. Bewegung und direkte Treffer unterbrechen sie. Haltet die Stellung anschließend eine Minute, damit der Stützpunkt Ressourcen liefert und ihr dort wiederbelebt werden könnt. Greift der Gegner einen eurer Stützpunkte an, könnt ihr ihn während dieser Minute in zehn Sekunden zurückholen.

In **Emberfall Vale** führt der gepunktete Weg auf der vergrößerbaren Karte durch beide Tunnel. Nehmt die gegnerische Flagge per Klick oder **T** und lauft zum eigenen Flaggenstand. Die eigene Flagge muss dort stehen. Drei Punkte gewinnen die Partie.

Drückt **B** oder tippt auf **Mount** und bleibt zwei Sekunden stehen. Auf dem Schlachtross seid ihr doppelt so schnell. Der Balken an der Taste zeigt, wie viel Schaden ihr noch einstecken könnt. Bei insgesamt 20 % eurer maximalen Lebenspunkte an Schaden werdet ihr abgeworfen. Schilde zählen nur mit dem Schaden, den sie durchlassen. Angriffe und Flaggenaufnahme lassen euch absteigen. Bringt die Flagge zu Fuß zurück.

Per Rechtsklick auf das Flaggensymbol am eigenen Porträt legt ihr sie ab. Ein Mitspieler kann sie sofort übernehmen, ein Gegner kann sie zurückschicken. Ihr könnt auch andere eigene Buffs per Rechtsklick beenden. Nach dem Tod kehrt ihr mit der nächsten Wiederbelebungswelle am Friedhof zurück.

- Unter **Random arena** könnt ihr euch vor dem Bereitmachen auf eine Karte einigen. Sonst zieht der Server vor jeder Runde eine zufällige Karte. **Skyreach Highlands** bietet in beiden Modi vier Säulen als Deckung. Bei **Teams** bis 3 gegen 3 gibt es außerdem die Brücke von Blade Gorge, bei **Free-for-all** für zwei bis sechs Spieler die Insel Tidevault.
- In **Duskveil Abbey** könnt ihr in beiden Modi hinter der Gruft und den vier Feuersäulen Deckung suchen.
- Verteilt zehn Punkte auf bis zu sechs Zauber und eure Attribute oder nutzt **Quick build**. Zieht die Zauber in der Lobby auf die gewünschten Plätze oder tippt zum Tauschen zwei Plätze an. Im Käfig habt ihr acht Sekunden für Schutzzauber, Fallen und Beschwörungen. Erst danach könnt ihr euch bewegen und Gegner treffen.
- **Silence** unterbricht einen laufenden Zauber und sperrt auch ein gerade untätiges Ziel für eine Sekunde. **Kick** wirkt im Nahkampf und sperrt das Ziel nur nach erfolgreicher Unterbrechung für eine Sekunde. Beide verursachen keinen Schaden.
- In **+ Bots** wählt ihr unter **Allies** eure Mitstreiter und unter **Opponents** die Gegner aus allen zehn Klassen. **Random** würfelt für jeden ausgewählten Bot bei jeder Partie neu, auch bei **Rematch**. Im Einzelkampf sind alle anderen Gegner. Für eine Revanche stimmen alle mit **Rematch** ab.
- **Gegner sichtbar, Zauber blockiert?** Die Kamera kann über Hindernisse hinwegsehen. Für Angriffe zählt die Sichtlinie eurer Figur. Rampen und Säulen bleiben undurchsichtig.
- **Es ruckelt?** Im Zahnrad-Menü die automatische Auflösung aktivieren. Für einfachere Grafik hängt `?q=low` an die Spieladresse. Musik und Effekte haben getrennte Regler.
- **Neuer Host?** Die [Installationsanleitung](../DEVELOPMENT.md#host-a-game-night) beschreibt die Voraussetzungen und die Ersteinrichtung.
