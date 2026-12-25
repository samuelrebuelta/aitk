# Simuladores iOS y emuladores Android

Comandos de ejemplo; adapta al proyecto (esquemas, bundle id, flavors). Usa primero las herramientas de simulador que ofrezca la plataforma del agente si existen.

## Detección

```bash
ls *.xcworkspace *.xcodeproj Package.swift ios/ android/ capacitor.config.* 2>/dev/null
xcodebuild -list -workspace <App>.xcworkspace 2>/dev/null | head -30   # esquemas
```

En apps híbridas (Capacitor, React Native, Flutter…), el build web previo y la sincronización (`npx cap sync`) suelen ser parte del arranque: sigue el README del proyecto.

## iOS

### Simulador

```bash
xcrun simctl list devices available | grep -E 'iPhone|iPad'
xcrun simctl list devices | grep Booted          # ¿ya hay uno arrancado por el usuario?
```

- Si hay uno arrancado y no lo creaste tú, puedes usarlo pero no lo borres; al final, déjalo como estaba.
- Si necesitas uno propio: `xcrun simctl create review-<sha> "iPhone 16"` y `xcrun simctl boot <udid>`. Al terminar: `xcrun simctl shutdown <udid> && xcrun simctl delete <udid>`.

### Build e instalación

```bash
DD="$TMPDIR/dd-review"   # una sola ruta de DerivedData por tarea; bórrala al final (~2-3 GB)
xcodebuild -scheme <Scheme> -configuration Debug \
  -destination "platform=iOS Simulator,id=<udid>" -derivedDataPath "$DD" build 2>&1 | tail -n 20
APP=$(find "$DD/Build/Products" -name '*.app' -maxdepth 3 | head -1)
xcrun simctl install <udid> "$APP"
xcrun simctl launch --console-pty <udid> <bundle.id>      # o sin --console-pty y leer logs aparte
```

### Interacción y evidencias

```bash
xcrun simctl io <udid> screenshot "$OUT/ios-home.png"
xcrun simctl openurl <udid> "<esquema>://ruta"              # deep links
xcrun simctl ui <udid> appearance dark                      # modo oscuro
xcrun simctl ui <udid> content_size extra-extra-large       # Dynamic Type (ver aitk-ui-review)
xcrun simctl status_bar <udid> override --time 9:41         # capturas comparables
xcrun simctl spawn <udid> log stream --level error --predicate 'process == "<App>"' | head -n 50
```

`simctl` no hace taps. Para interactuar: herramientas de simulador de la plataforma del agente, tests de UI del proyecto (`xcodebuild test -only-testing:<UITests>/<Clase>/<test>`), o flujos de Maestro si el proyecto los tiene. Si nada está disponible, la parte interactiva queda BLOCKED.

### Permisos y estado

```bash
xcrun simctl privacy <udid> grant photos <bundle.id>
xcrun simctl privacy <udid> reset all <bundle.id>
xcrun simctl uninstall <udid> <bundle.id>                    # primer arranque limpio
```

## Android

### Emulador

```bash
emulator -list-avds
adb devices                                                 # ¿ya hay uno conectado?
emulator -avd <nombre> -no-snapshot-save -no-boot-anim &    # guarda el PID si lo arrancas tú
adb wait-for-device && adb shell getprop sys.boot_completed # espera a "1"
```

Si creas un AVD para la tarea: `avdmanager create avd -n review-<sha> -k "<system-image>"`; al terminar `adb -s <serial> emu kill` y `avdmanager delete avd -n review-<sha>`. No borres AVDs que ya existían.

### Build, instalación y arranque

```bash
./gradlew :app:assembleDebug 2>&1 | tail -n 20
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell monkey -p <package> -c android.intent.category.LAUNCHER 1
```

### Interacción y evidencias

```bash
adb exec-out screencap -p > "$OUT/android-home.png"
adb shell input tap <x> <y>; adb shell input text "texto"; adb shell input keyevent KEYCODE_BACK
adb shell am start -a android.intent.action.VIEW -d "<esquema>://ruta"
adb shell uiautomator dump /sdcard/ui.xml && adb pull /sdcard/ui.xml "$OUT/"   # jerarquía para localizar elementos
adb logcat -d -t 200 '*:E' | grep -i <package>
adb shell "cmd uimode night yes"                             # modo oscuro
adb shell settings put system font_scale 1.3                 # tamaño de fuente; restaura a 1.0
```

Restaura cualquier ajuste global del emulador que cambies si el emulador no lo creaste tú.

## Comprobación de la revisión

- Anota SHA, esquema/flavor y ruta del binario instalado.
- Desinstala versiones previas o comprueba la versión/build instalada para no probar un binario antiguo.

## BLOCKED típicos

- Xcode, SDK de Android o imágenes de sistema no instalados.
- Firma o perfiles que exigen cuenta de desarrollador (usa builds de simulador sin firma cuando sea posible).
- Servicios del dispositivo no disponibles en emulador (push, biometría real, cámara, NFC).

## Limpieza

Simuladores y AVDs creados por la tarea: apagar y borrar. Existentes: solo apagar si los arrancaste tú. DerivedData y builds temporales: borrar al final.
