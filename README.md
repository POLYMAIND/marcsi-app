# Marcsi – életrendező app

Egyfelhasználós webapp: napi kép, havi cél, feladatok és Garmin-adatok egy helyen.

- **Felület:** Vite + React, a `src/` mappában.
- **Belépés és Garmin-adatok:** a „Marcsi" Supabase-projekt. A kódban lévő kulcs nyilvános (publishable); az adatokat sorszintű szabályok védik, csak a tulajdonos fiókja olvashatja.
- **PolyOS-adatok:** a PolyOS-projekt `marcsi-app-adat` nevű, csak olvasó függvénye adja, amely ugyanezt a belépést ellenőrzi.
- **Titkos kulcs nincs a tárolóban**, és ne is kerüljön bele.

## Futtatás

```
npm install
npm run dev
```

## Kitelepítés

Vercel, a `main` ág minden változása után automatikusan.
A Supabase „Marcsi" projektben az Authentication → URL Configuration alatt a Site URL és a Redirect URLs között szerepelnie kell az app címének, különben a belépő link nem ide hoz vissza.
