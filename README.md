# Taller de voz – TTS con tus propias sílabas
Sin IA, sin servidores: todo se queda en tu navegador (IndexedDB).

## Ejecutar en Windows
El micrófono exige `http://localhost` o `https`, no `file://`.
1. Descomprime el ZIP (p. ej. `C:\voz`).
2. Abre una terminal en esa carpeta (Shift + clic derecho → «Abrir en Terminal»).
3. Ejecuta `python -m http.server 8000` (o `py -m http.server 8000`). Sin Python: `npx serve`.
4. Abre `http://localhost:8000` en Chrome o Edge y acepta el permiso del micrófono.

## Uso
Grabaciones → escribe el texto y graba → Editor: arrastra los bordes verdes, zoom con +/− o Ctrl+rueda → Guardar recorte.
Generador: escribe «hola mundo»; verde = fragmento disponible (clic para oírlo), rojo = falta grabar.

## GitHub Pages
Sube los 3 archivos a un repositorio y activa Pages (Settings → Pages → rama main). Funciona por HTTPS.

## Fusión de vocales
Si escribes «tontín» y tienes `ton`, `ti` e `in`, el programa detecta que `ti` y `in` comparten la «i» y las solapa con un fundido (control «Fusión de vocales»). Para que suene bien, recorta `ti` terminando en la vocal e `in` empezando justo en ella, sin silencio. Las piezas fusionadas se marcan con una franja dorada.

## Estudio de canciones (`cancion.html`)
Abre `http://localhost:8000/cancion.html` (o el enlace «Estudio de canciones» del Taller). Usa **la misma dirección** que el Taller y tus voces aparecen solas; si no, pulsa «Importar voces (.json)» con la copia exportada de la Biblioteca.
- «Cargar audio» sube un instrumental u otro WAV/MP3 (también frases descargadas del Generador).
- Pulsa **+** en un sonido: se coloca en la pista seleccionada, en el cursor. Arrastra bloques para moverlos (con rejilla por BPM).
- Cada bloque: tono en semitonos, volumen e inicio. Cada pista: volumen, pan (izquierda/derecha) y silenciar.
- «Exportar mezcla WAV» renderiza el estéreo final (con «Nivelar» para evitar saturación). El proyecto no se guarda al cerrar: exporta antes de salir.
