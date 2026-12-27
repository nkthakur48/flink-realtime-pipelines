# Building Real-Time Data Pipelines with Apache Flink

Slides and a runnable demo from the Apache Flink Meetup, Ofis Square, Noida, 26 December 2026.

**[Start here](https://nkthakur48.github.io/flink-realtime-pipelines/)** · [Play the game](https://nkthakur48.github.io/flink-realtime-pipelines/game/) · [Open the slides](https://nkthakur48.github.io/flink-realtime-pipelines/slides/)

Speaker: [Nishant Kumar Thakur](https://www.linkedin.com/in/nishantkthakur) · [github.com/nkthakur48](https://github.com/nkthakur48)

The whole talk follows one story. **Riya orders a biryani at 7:00 pm**, and her order raises six questions. Each question is one Flink idea:

| # | Question | Idea |
|---|---|---|
| 1 | How does the app react within seconds? | Streams and pipelines |
| 2 | How does the restaurant know it is busy? | Operators and state |
| 3 | "Busy" over what period? | Windows |
| 4 | Her rider is in a tunnel. Which minute counts? | Event time and watermarks |
| 5 | A server dies mid-rush. Is her order lost? | Checkpoints |
| 6 | Her card is used three times in ten seconds. Fraud? | The live demo |

## What is in this repo

```
docker-compose.yml   Flink cluster (1 JobManager, 1 TaskManager) and a SQL client
init.sql             Creates the fake order stream and the alert sink
queries.sql          The four demo queries, paste them one at a time
slides/              The deck (reveal.js, works offline)
game/                Dinner Rush, the 3D game
index.html, landing/ The landing page
```

## Run the demo

You need Docker with Compose. No Kafka, no cloud account, no Java install.

```bash
git clone https://github.com/nkthakur48/flink-realtime-pipelines.git
cd flink-realtime-pipelines

docker compose --profile client down --remove-orphans                  # Closes any existing containers
docker compose up -d                 # starts Flink, Web UI at http://localhost:8081
docker compose run --rm sql-client   # opens the Flink SQL prompt
```

The first run downloads the Flink image (about 1.4 GB), so do it before you need it.

Then paste the queries from [`queries.sql`](queries.sql) into the SQL prompt, one at a time:

1. **The raw stream.** `SELECT * FROM orders;` Fake orders arrive at 20 per second and never stop. Press `Ctrl+C` to leave.
2. **Windows.** Orders and revenue per restaurant, every 10 seconds. The numbers update live.
3. **A real pipeline.** An `INSERT INTO` that flags any card with 3 or more orders in 10 seconds. It runs in the background; see the job in the Web UI.
4. **See the alerts.** In a second terminal:
   ```bash
   docker compose logs -f taskmanager
   ```
   Lines starting with `+I[` are alerts: window end, card id, order count, total.

### Crash the worker

With the pipeline running, in a second terminal:

```bash
docker compose restart taskmanager
```

Watch the job in the Web UI (http://localhost:8081). It goes **RESTARTING**, then **RUNNING**, and alerts resume. Flink saves its state every 5 seconds (a checkpoint) and restores from the last one after the crash.

### Clean up

```bash
docker compose --profile client down --remove-orphans
```

## Try it yourself

1. Change the window from 10 seconds to 1 minute. What happens to the counts?
2. Change the fraud rule from 3 orders to 2. What happens to the number of alerts?
3. Restart the worker and watch the job recover in the Web UI.
4. In `init.sql`, change the `WATERMARK` delay from 2 seconds to 30 seconds. The data here is never late, so what changes?

## Where each idea shows up in the demo

| Idea | Where to look |
|---|---|
| Source, process, sink | `orders` table, the `INSERT INTO`, `fraud_alerts` table |
| State | The running counts per restaurant and per card |
| Windows | `TUMBLE(...)` in queries 2 and 3 |
| Event time and watermarks | `WATERMARK FOR ts AS ts - INTERVAL '2' SECOND` in `init.sql` |
| Checkpoints | `execution.checkpointing.interval: 5s` in `docker-compose.yml` |

## View the slides

Open `slides/index.html` in a browser. No install and no internet needed.

| Key | Does |
|---|---|
| `→` / `←` | Next or previous step. Animations advance one step per press. |
| `S` | Speaker notes window |
| `F` | Full screen |
| `Esc` | Slide overview |

If the speaker notes window does not open from a `file://` page, serve the folder instead:

```bash
cd slides && python3 -m http.server 8000   # then open http://localhost:8000
```

## Play the game

Open `game/index.html` in a laptop browser. No install and no internet needed.

**Dinner Rush: Stream City** has five missions, in the order of the talk. The Flink rules they use are in `game/logic.js`; check them with `node game/logic.js`.

| Key | Mission | Teaches |
|---|---|---|
| `1` | Head Count | Filter, keyBy and state |
| `2` | Rush Hour | Tumbling, sliding and session windows |
| `3` | Tunnel Run | Event time and watermarks |
| `4` | Blackout | Checkpoints and exactly-once state |
| `5` | The Swiper | The whole fraud pipeline, and why the demo query needs a sliding window |

`N` changes the radio station and `M` turns the sound off. Both are also on the title screen and in the pause menu.

In Blackout, `C` crashes the city on demand, for a countdown with the room.

## Troubleshooting

- **Port 8081 is already in use.** Stop whatever uses it, or change `"8081:8081"` in `docker-compose.yml`.
- **The job keeps restarting.** Give Docker at least 4 GB of memory (the demo runs two Flink processes plus the SQL client).
- **`sql-client` is not started by `docker compose up`.** That is on purpose; it only runs with `docker compose run`.
- **Query 2 shows nothing for the first 10 seconds.** A window only emits when it closes. Wait one window.

## Learn more

- [Flink SQL documentation](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/table/sql/overview/)
- [Flink Operations Playground](https://nightlies.apache.org/flink/flink-docs-stable/docs/try-flink/flink-operations-playground/)
- [Apache Flink](https://flink.apache.org/)

## Licence

MIT for the code, queries and slides, see [LICENSE](LICENSE). The game bundles [three.js](https://threejs.org/) (MIT). The slides bundle [reveal.js](https://revealjs.com/) (MIT) and IBM Plex fonts (SIL Open Font License).
