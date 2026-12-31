# Rigid Launcher

Приложение-лаунчер (Electron) для Windows, Linux и macOS.

## Запуск для проверки
1. Установите Node.js (nodejs.org, версия LTS).
2. В папке лаунчера: `npm install`, затем `npm start`.

## Сборка установщика (на той системе, для которой собираете)
`npm run dist` -> папка `dist`: Windows (.exe), Linux (.AppImage), macOS (.dmg).
macOS-версию можно собрать только на Mac.

## Что нужно в GitHub Releases игры
В последнем релизе репозитория (LexLyyy/retroxia) должны лежать архивы экспорта из Godot:
- RigidBuild-windows.zip (внутри в корне Rigid.exe, .pck, .dll)
- RigidBuild-linux.zip   (в корне Rigid.x86_64 и .pck)
- RigidBuild-macos.zip   (в корне Rigid.app)
Новый релиз с новым тегом = автообновление у всех игроков.

## Как это работает
- Нажатие Play: лаунчер скачивает/обновляет игру, затем создаёт токен входа и запускает игру.
- Ссылки rigid://join?token=... с сайта тоже принимаются (протокол регистрируется в собранной версии).
- Токен живёт 2 минуты, поэтому в первый раз запускайте игру кнопкой Play в лаунчере.
- Если в таблице worlds есть колонки server_ip и server_port, они передаются игре.
