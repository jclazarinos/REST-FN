---
name: verificar-front
description: Comprueba que el frontend está sano (formato, tipos, lint con las fronteras de features, tests, build, audit y revisión visual con captura) antes de dar una tarea por terminada o antes de un commit. Úsala al final de cada cambio del frontend o cuando el usuario pregunte si todo funciona.
---

# Verificación completa del frontend

Ejecuta en orden y **detente en el primer fallo**: diagnostica la causa raíz, corrígela y vuelve a empezar desde ese paso.
No marques nada como OK sin haber visto la salida.

1. **Formato:** `npx prettier --check .` (si falla: `npx prettier --write <archivos>` y revisa el diff).
2. **Tipos:** `npx tsc -b`. Cero errores.
3. **Lint:** `npm run lint`. Cero errores y cero avisos. Un error de `no-restricted-imports` es una frontera de la
   arquitectura rota: no se silencia, se mueve el código (a `compartido/`, a la puerta `index.ts`, o se inyecta desde `app/`).
4. **Tests:** `npm test`. Todos en verde. Si uno falla, no lo borres ni lo debilites: arregla el código o, si el test
   estaba mal, explica por qué. Un test nuevo de seguridad o de una regla: hazlo fallar una vez a propósito (mutación) para
   comprobar que detecta lo que promete.
5. **Build:** `npm run build`. Anota el tamaño del bundle si cambió mucho.
6. **Dependencias:** `npm audit` con 0 vulnerabilidades.
7. **Revisión visual** (si cambió alguna pantalla): `npm run dev` en segundo plano y captura con Edge sin interfaz
   (Windows; no requiere Playwright):
   ```powershell
   $edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
   Start-Process $edge -ArgumentList @('--headless','--disable-gpu','--no-first-run',"--user-data-dir=$env:TEMP\edge-captura",
     '--window-size=1024,768','--virtual-time-budget=6000',"--screenshot=$env:TEMP\captura.png",'http://localhost:5173/<ruta>') -Wait
   ```
   Mira la imagen con los criterios de `/diseno-ui` (sección 7). Repite a 768 px de ancho si la pantalla es de salón o cocina.
   Al terminar, **detén solo el proceso de Vite que iniciaste** (por el PID que escucha en el 5173).
8. **Informe final**, breve:
   ```
   Formato ✅ | Tipos ✅ | Lint ✅ | Tests ✅ 20/20 | Build ✅ | Audit ✅ | Visual ✅ (o "sin cambios de pantalla")
   ```
   más cualquier riesgo o pendiente que hayas visto.
