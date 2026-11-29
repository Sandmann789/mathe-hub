# Mathe Hub (Zockerhöhle)

Statisches Frontend.

## Live

**https://mathe-hub-coral.vercel.app**

(Alternativ: https://mathe-hub-nu.vercel.app)

> Nicht `mathe-hub.vercel.app` öffnen – das ist ein anderes Projekt.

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
