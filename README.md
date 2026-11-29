# Mathe Hub (Zockerhöhle)

Statisches Frontend.

## Live

**https://mathe-hub-nu.vercel.app** → **Startseite** (Registrieren / Anmelden / Admin)

- Login: `/login` · Register: `/register`
- Spiele-SPA: `/spiele`
- Rechtstexte: `/impressum` usw.

(Alternativ: https://mathe-hub-coral.vercel.app)

> Nicht `mathe-hub.vercel.app` öffnen – das ist ein anderes Projekt.

> Login/Register brauchen das Node-Backend (`mathe-hub/`). Auf Vercel liegen die Seiten als Einstieg; die API läuft lokal mit `npm start` im Ordner `mathe-hub`.

## Deploy

```powershell
.\deploy.ps1
```

oder:

```powershell
vercel --prod --force
```

## Vercel-Einstellungen

- Framework: Other  
- Root Directory: `.`  
- Build Command: `npm run build`  
- Output Directory: `public`  
- Install Command: `npm install`
