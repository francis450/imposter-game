# 🕵️ Imposter: a party game for phones

Everyone joins a room from their phone. All players except one get the same secret word, and the **imposter** gets only a vague hint. Players take turns describing the word for two laps, then vote on who they think the imposter is.

## How a round works
1. **Lobby:** the host taps *Create a new room* and gets a 4-letter code and a QR code. Players join and tick the topics they know.
2. **Reveal:** the game picks the category most players know and a random word, then deals one imposter. Every phone vibrates (Android) and beeps and flashes (all phones, including iPhone). Players tap the card to see their secret, then tap *I'm ready*.
3. **Describe:** the app shows whose turn it is (the imposter never goes first). Each player says a clue and taps *I'm done*. This runs for 2 laps.
4. **Vote:** everyone secretly picks a suspect. The game resolves once all votes are in.
5. **Results:** if one player has the most votes and that player is the imposter, the group wins. Otherwise (a wrong pick or a tie) the imposter wins.

The host can also skip waiting at any stage, remove players, and start the next round.

## Scoring (saved to a leaderboard)
| Event | Points |
|---|---|
| You voted for the imposter | +1 |
| You were the imposter and escaped | +3 |
| You won while on a 3+ win streak | +1 bonus |

Stats are kept per player **name**, so use the same name each time. They are stored in `data/stats.json`, or in the folder named by the `DATA_DIR` environment variable.

## Run locally
```bash
npm install
npm start          # http://localhost:3000
npm test           # simulates 5 players through 2 rounds
```
To play over the office Wi-Fi, run it on one laptop and have phones open `http://<laptop-ip>:3000`.

## Deploy (Render, free)
1. Push this folder to a GitHub repo.
2. On render.com choose **New → Blueprint** and pick the repo (`render.yaml` is included). Alternatively, choose **New → Web Service** with build command `npm install` and start command `npm start`.
3. Share the `https://….onrender.com` URL.

⚠️ **Stats persistence:** Render's free tier wipes the disk on each redeploy or restart, and free services sleep after 15 minutes idle (the first load then takes about 30 seconds). To keep the leaderboard permanently, either add a Render persistent disk (paid) mounted at `/data` and set `DATA_DIR=/data`, or host on Railway or Fly.io with a volume.

## Customising topics
Edit `topics.js`. Each entry is `"Word|Hint"`, where the hint is what the imposter sees. Add categories freely.
