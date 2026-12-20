# Roulette-Kugelphysik

Die Animation ändert das Server-Ergebnis nicht. Die Kugel endet immer im kalibrierten Fach der Gewinnzahl. Es gibt keinen Audio-Code. Die goldenen Diamanten auf der Bahn sind reine Dekoration und haben keine Kollision.

Messbasis der Radgröße: 475 px Durchmesser, wie in der Videoanalyse. `npm run spin:report` rechnet dieselbe Auswertung für alle 37 Fächer.

## Vorher / Nachher

| Befund | Vorher | Nachher |
| --- | --- | --- |
| Start | Kugel im Fach, Radius ca. 86 px, springt in ca. 3 Bildern auf die Außenbahn, Radius ca. 205 px | Beim ersten Öffnen ohne letzte Runde liegt keine Kugel auf dem Rad. Danach Start im Fach, Radius 84 px, erster Schritt 3,7 px |
| Starttempo | ca. 560 Grad/s, 1,56 U/s | 2,72 U/s, Preset Realistisch |
| Inneres Rad | nach dem Start nur langsam | startet mit ca. 430 Grad/s, bleibt zuerst schnell und rollt zum Ende deutlich langsamer aus |
| Tempoverlust | in 2,6 s ca. 14 bis 19 %, danach Einbruch von ca. 480 auf ca. 0 Grad/s | Luftwiderstand mit v² plus Rollreibung, ohne Knick in der Bahnphase |
| Umläufe | ca. 6 | 7,8 im Mittel |
| Abfall | Radius gleitet ohne Sprünge, Abweichung ca. 2 px | Die Kugel trifft den schnellen, gegenläufigen Rotor. Gleitreibung bremst sie stark ab, der Rotor reißt sie mit, Stegtreffer nehmen weiteren Schlupf |
| Darstellung | kleiner Punkt, kein Schatten, keine Unschärfe | ca. 30 % größer, Glanz, Schatten, Bewegungsunschärfe, Mindesthöhe auf schmalen Rädern |
| Landung | Kugel im inneren grünen Streifen, Radius ca. 95 px | Kugel gleitet mit dem Radtempo ins Fach der Gewinnzahl, Fach und Zahl leuchten ca. 1,5 s |
| Bildrate | ca. 21 verschiedene Lagen pro Sekunde, weil die Pose nur alle 20 ms sprang | Pose wird aus dem Zeitstempel gelesen und zwischen den festen Schritten interpoliert |
| Dauer | 9,6 s | 8,6 s |
| Ausrollen | letzte Fächer kaum lesbar | die letzten 5 Fächer hüpfen sichtbar und langsamer vorbei |

## Preset

Die Werte stehen in `spa/spiele/js/games/roulette/spinConfig.js`.

- `realistisch`: Standard
- `legacy`: bisherige Animation als Fallback
- `prefers-reduced-motion`: kurze Fassung ohne Zeitlupe

## Nachweis

```bash
npm run spin:report
npm run spin:report -- --legacy
```

Der Bericht gibt für jedes Fach Startsprung, Starttempo, Umläufe, Ruck, Aufpralle, Sprunghöhe, Dauer, Endfach und die Zahl verschiedener Pfade aus.
