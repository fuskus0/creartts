# Taller de voz + Twitch

Crea **tu propia voz** hablando un minuto al micro y úsala para **leer en directo el chat de Twitch**. Todo en una sola web, sin servidores, sin cuentas y sin instalar nada: cada persona usa su micrófono y su voz se queda en su navegador.

## Pestañas
- **Inicio · Grabación rápida**: creas tu voz (ver abajo).
- **Generador**: escribes un texto y lo oyes (o lo descargas en WAV).
- **Twitch**: escribes el canal y cada mensaje del chat se lee con tu voz. Filtros, cola, saltar/pausar y enlace para OBS.
- **Biblioteca**: tus fragmentos; exportar/importar copia (JSON), borrar seleccionados o todo.
- **Uno a uno / Grabar / Recortar**: modo avanzado para afinar un sonido a mano.

## Twitch
1. Crea tu voz en Inicio (o importa una copia en la Biblioteca).
2. Pestaña **Twitch** → nombre del canal → **Conectar**. Entra en modo anónimo, solo lectura: no pide token.
3. Filtros: quién puede hablar (todos / suscriptores+VIP+mods / solo mods), ignorar `!comandos`, usuarios ignorados (Nightbot, StreamElements… por defecto), palabras bloqueadas, límite de caracteres/cola y espera por usuario. Se omiten enlaces, emotes y emojis; los números se leen en palabras.
4. **OBS**: en «Usarlo en OBS» se genera un enlace `?canal=TUCANAL&obs=1` que abre la web ya conectada y solo con el chat. Úsalo como fuente *Navegador* (la primera vez, «Interactuar» para crear/importar la voz; el audio necesita un clic previo). Cualquier enlace con `?canal=` se conecta solo.

## Cómo funciona (grabación rápida)
Sin 100 grabaciones ni vocales larguísimas. En **Inicio › Grabación rápida**:
1. Eliges el paquete **Básico** (24 cosas, ≈1 minuto): las 5 vocales y una sílaba por consonante (pa, ta, ka, ba, da, ga, cha, lla, ya, fa, sa, za, ja, ma, na, ña, la, rra, ara).
2. Pulsas **Grabar** y lees lo que sale en pantalla, **una vez cada cosa, corta y plana** (como una lista). El siguiente aparece solo (o con Espacio si prefieres ir tú).
3. La app **corta la toma por silencios**, pone nombre a cada trozo y **saca sola las consonantes sueltas** (la K de «ka», la S de «sa»…). Revisas en una pantalla con la onda y ▶ en cada trozo, y guardas.
4. Pruebas tu voz allí mismo. Con solo el Básico ya se puede decir cualquier palabra (consonante + vocal unidas con fundido).

Los demás paquetes son opcionales y solo mejoran la naturalidad: **Sílabas más comunes** (de, que, co, to, no, se…) y **Completar** (el resto de combinaciones). Si en una toma alguna sílaba falta o sale dudosa, «Guardar y repetir las que faltan» solo te pide esas.

Los modos «Uno a uno», «Grabar» y «Recortar» siguen ahí para afinar un sonido concreto a mano.

### Ejemplo: la K
Di «kaaa». En el editor verás un pico corto (la K, ~30–80 ms) y después ondas regulares y grandes (la A). Borde izquierdo justo antes del pico, borde derecho justo antes de que empiecen las ondas regulares. Guárdalo con el nombre `k`. Consonantes sostenibles (s, f, m, n, l…): se sostienen ~1 s y se deja el centro estable (150–250 ms). Vocales: igual, centro estable.

### Para que suene fluido
- Graba todos los sonidos con **el mismo tono, volumen y distancia al micro**.
- «Suavizado entre sonidos» (12 ms) mezcla cada unión; sube si notas clics, baja si suena borroso.
- «Igualar volumen» compensa que las consonantes se graban más flojas que las vocales.
- Con sílabas grabadas (ma, me, mi…) el resultado mejora mucho: las consonantes dependen de la vocal vecina.
- «Seseo» pronuncia z y c(e,i) como s.

## Publicarla para que la use cualquiera
Es una web estática (solo archivos): no necesita servidor propio ni base de datos.
- **GitHub Pages**: sube todos los archivos a un repositorio y activa Pages (Settings → Pages → rama main).
- **Netlify / Cloudflare Pages / Vercel**: arrastra la carpeta.
- **En local**: `python -m http.server 8000` y abre `http://localhost:8000`.

Necesita **HTTPS** (o localhost) para que el navegador permita el micrófono. La voz de cada persona se guarda solo en su navegador (IndexedDB): nadie ve la de nadie. Para pasar la voz a otro navegador u OBS: Biblioteca → Exportar copia → Importar copia. Licencia MIT (`LICENSE`); cámbiala si prefieres otra.

## Fusión de vocales
Si escribes «tontín» y tienes `ton`, `ti` e `in`, el programa detecta que `ti` y `in` comparten la «i» y las solapa con un fundido (control «Fusión de vocales»). Para que suene bien, recorta `ti` terminando en la vocal e `in` empezando justo en ella, sin silencio. Las piezas fusionadas se marcan con una franja dorada.

