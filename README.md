# AMP — Local Multiplayer Game Hub

AMP is a Persian, responsive multiplayer game hub. Phones and laptops join the **same Wi-Fi network or mobile hotspot** and play in separate rooms. During a local match, game traffic stays on the local network; an internet connection is not required after the first dependency installation.

## Important network design

AMP uses a small authoritative Node.js server running on one laptop. Every phone and laptop is a client of that server. The server relays game events and validates moves, scores, dice, turns, and results.

This is intentional: devices do not need to discover or connect directly to every other device. They only need to reach the AMP laptop over the shared local network.

- Server listens on `0.0.0.0:3000`.
- Open AMP from another device using the laptop's actual LAN IPv4 address, for example `http://192.168.1.25:3000`.
- Do **not** enter `0.0.0.0` on a phone. It is the server's listen address, not a client URL.
- GitHub Pages cannot host the live local WebSocket server. GitHub stores this source code; the laptop runs the local game server.

## Requirements

- Windows 10/11 laptop (recommended as the host)
- Node.js 18.17 or newer
- Wi-Fi adapter / mobile hotspot
- Modern browser on each phone or laptop

## First-time setup

1. Download or clone this repository to the laptop.
2. Install Node.js 18.17 or newer.
3. Connect the laptop to the Wi-Fi network that all players will use.
4. Run `start-amp.bat`.
5. On the first run, the script executes `npm install`. That installation downloads Socket.IO and QR-code dependencies. It may need internet access **once**.
6. When the server starts, it prints one or more local URLs. Open the URL belonging to the active Wi-Fi / hotspot network.

After dependencies are installed, starting and playing AMP does not require internet access.

Manual commands:

```bash
npm install
npm start
```

## Scenario A — The laptop creates the hotspot

1. Turn on Mobile hotspot in Windows.
2. Connect all phones and any other laptops to that hotspot.
3. Run `start-amp.bat` on the laptop.
4. Find the LAN URL printed in the terminal (Windows hotspot commonly has a private address such as `192.168.137.1`, but use the actual address shown on your machine).
5. Open that URL on every device.

## Scenario B — A phone creates the hotspot

1. Turn on the phone's mobile hotspot.
2. Connect the AMP laptop and every player device to that same hotspot.
3. Run `start-amp.bat` on the laptop.
4. Use the laptop's hotspot-network IPv4 URL printed in the terminal.
5. Open that URL on all phones and laptops, then join the same room code.

The phone that creates the hotspot does not need to run the AMP server. The laptop runs it.

## Joining a match

1. Open AMP on the host laptop and enter a player name.
2. Choose one of the four games and create a room.
3. Share the six-digit room code with the other players.
4. Other players open the same local AMP URL, enter their names and the code, then join.
5. The host starts the match when the required players have joined.

The room screen also displays a QR code for the server URL.

## Games

- **Quiz Battle:** 2–8 players, shared questions, simultaneous answers, server-controlled timer, answer reveal, speed bonus and leaderboard.
- **Penalty Shootout:** 2 players, three goal zones, hidden simultaneous shooter / goalkeeper choices, five shots per player and sudden death.
- **Backgammon:** 2 players, 24 points, dice, bar, hitting, legal movement, bearing off and server-side move validation.
- **Tic Tac Toe:** 2 players, synchronized turns, winner / draw detection and rematch.



If you switch between a phone hotspot and a Wi-Fi router, the laptop can receive a different IP address. Restart AMP or refresh the home page's network-address list, then share the new LAN URL.

## Hotspot connectivity troubleshooting

All devices must be on the **same local network**, not merely connected to the internet through different networks.

If a phone cannot open the LAN URL:

1. Check that the laptop and phone show the same hotspot / Wi-Fi name.
2. On Windows, allow Node.js through Windows Defender Firewall for **Private networks**. Do not expose it to Public networks unnecessarily.
3. Confirm the URL uses the laptop's active Wi-Fi / hotspot IPv4 address and port `3000`.
4. Check that the hotspot/router does not enable AP isolation, client isolation, or a guest network that blocks device-to-device traffic.
5. Temporarily test from another browser on the same laptop using the LAN URL, not only `localhost`.
6. If the phone hotspot blocks local traffic between clients, try a Windows laptop hotspot or a regular Wi-Fi router that allows local-device communication.

Some phone hotspot implementations or network settings isolate connected clients. AMP cannot override network-level isolation; the shared network must permit local client-to-host traffic.

## Development checks

```bash
npm run check
npm test
```

The automated checks validate JavaScript syntax and core board / win-condition logic. A real multi-device hotspot test still requires physical devices on the target network.

## Project structure

```
Amp/
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── test/
│   └── logic.test.js
├── package.json
├── server.js
├── start-amp.bat
└── README.md
```
