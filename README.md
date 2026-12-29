# 🎡 Check-In by Andy R

Spielerischer Meeting-Check-in für mehrere Geräte: Jede Person gibt ihren Namen ein, bekommt ein zufälliges Tier, das Glücksrad (Zufall vom Server) bestimmt, wer dran ist, und die Person klickt ihre Energie auf einer 5-stufigen Batterie. Erst wenn jemand dran ist, sehen es alle. Am Ende steht groß „Check-in vorbei“.

Aufbau: statische Seite ohne Build-Schritt + Supabase (Datenbank, anonyme Anmeldung, Realtime).

| Datei | Aufgabe |
|---|---|
| `app.js` | Spielablauf, Anmeldung, Glücksrad, Verbindung zu Supabase |
| `jelly.js` | Weichkörper-Physik: Figuren platten sich beim Berühren ab und wölben sich aus |
| `animals.js` | die 24 gezeichneten Tiere mit Mimik |
| `scene.js` | Hintergrund mit Blättern, Namensschilder, Mini-Batterien, Konfetti |
| `fonts/` | Schrift „Baloo 2“ (freie Lizenz, siehe `OFL.txt`) |
| `sound.js` | Klänge, live im Browser erzeugt |
| `sounds/` | eigene Audiodateien, die erzeugte Klänge ersetzen (siehe `sounds/README.md`) |

Nach Änderungen an diesen Dateien in `index.html` die Versionsnummer hinter `?v=` erhöhen, sonst zeigen Browser noch kurz den alten Stand.
 Die Spiellogik und die Zugriffsregeln liegen als SQL-Funktionen in `supabase/migrations/001_init.sql`.

## Einrichten

1. **Supabase-Projekt** auf supabase.com anlegen (EU-Region).
2. **Authentication → Sign In / Providers → „Allow anonymous sign-ins“** aktivieren.
3. **SQL Editor:** Inhalt von `supabase/migrations/001_init.sql` einfügen und ausführen.
4. **Project Settings → API:** `Project URL` und den `anon`-Schlüssel in `config.js` eintragen (nie den `service_role`-Schlüssel).
5. **Hosting (GitHub Pages):** Repo → Settings → Pages → Source „GitHub Actions“. Der Workflow `pages.yml` veröffentlicht bei jedem Push auf `main` (und auf den Standard-Branch dieses Repos).
6. **Wachhalten:** Repo → Settings → Secrets and variables → Actions: `SUPABASE_URL` und `SUPABASE_ANON_KEY` anlegen (der kostenlose Tarif pausiert sonst nach ca. 7 Tagen Inaktivität; `keepalive.yml` pingt wöchentlich).
7. Optional: Erweiterung `pg_cron` aktivieren und den Befehl am Ende der Migration ausführen, damit alte Räume automatisch gelöscht werden.

Hinweis: Anonyme Anmeldungen sind bei Supabase standardmäßig auf 30 pro Stunde und IP-Adresse begrenzt (Authentication → Rate Limits). Für größere Runden aus einem Büronetz ggf. erhöhen.

## Spielablauf

Raum starten, Link über den Knopf „Raum XXXXX 🔗“ teilen. Wer kein eigenes Gerät hat, wird über „＋ Person“ als Gast hinzugefügt. Der große Knopf wählt zufällig die nächste Person. Ist jemand nicht da: „Nochmal drehen“ oder „Überspringen“.
