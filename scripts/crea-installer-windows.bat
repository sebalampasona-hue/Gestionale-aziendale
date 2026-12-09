@echo off
rem Crea un installer .exe con Java incluso (l'utente non deve installare nulla).
rem Richiede: JDK 17+ con jpackage nel PATH e WiX Toolset 3.x. Esegui DOPO "mvn package", dalla cartella del progetto.
if exist target\jpackage-input rmdir /s /q target\jpackage-input
mkdir target\jpackage-input
copy target\repository.jar target\jpackage-input\ >nul
jpackage --type exe --name Repository --app-version 1.19.0 ^
  --input target\jpackage-input --main-jar repository.jar ^
  --main-class org.springframework.boot.loader.launch.JarLauncher ^
  --win-menu --win-shortcut --win-dir-chooser ^
  --dest target\installer
rem Senza --win-console l'applicazione parte senza finestra: si chiude da Home > Chiudi l'applicazione; il log e' in .repository\repository.log
echo Installer in target\installer
