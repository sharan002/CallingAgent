# AI Calling Agent – How it works & Setup

## How it works

```
Caller phone <-> Exotel (ExoPhone number) <-> Flow with "Voicebot" applet
                                                   |  secure WebSocket (wss://.../media)
                                                   v
                                   This server (Node.js, server.js)
   caller audio (8kHz PCM) -> VAD -> Sarvam STT -> LLM (Sarvam/OpenAI) -> Cartesia TTS -> audio back to caller
```

* **Inbound**: someone dials your ExoPhone -> Exotel runs your Flow -> Voicebot applet opens a WebSocket to this server -> the AI greets and talks.
* **Outbound**: you call `POST /call {"to":"+91..."}` (or `npm run call -- +91...`) -> Exotel dials that person -> when they answer it runs the **same Flow** -> same WebSocket -> the AI talks.
* So **one Flow serves both directions**.
* Barge-in: if the caller speaks while the AI is talking, the AI stops (`clear` event) and listens.

## Plivo setup (current provider; `TELEPHONY_PROVIDER=plivo`)

```
Caller phone <-> Plivo number <-> Plivo Application (Answer URL = https://<host>/answer)
                                      |  returns XML: <Stream bidirectional="true">wss://<host>/media</Stream>
                                      v
                           this server: WebSocket /media  (same STT -> LLM -> TTS pipeline)
```

* **Inbound**: caller dials your Plivo number -> Plivo requests `POST /answer` -> we reply with `<Stream>` XML -> Plivo opens `wss://<host>/media` -> AI talks.
* **Outbound**: `POST /call {"to":"+91..."}` -> server calls Plivo's Call API with `answer_url=<PUBLIC_URL>/answer` -> Plivo dials the person -> on answer it hits `/answer` -> same stream.
* Audio is requested as `audio/x-l16;rate=8000` (raw 16-bit PCM, 8kHz) so the audio pipeline needs no conversion.

Setup steps:
1. Run `npm start` and `ngrok http 7000`; put the https URL in `.env` as `PUBLIC_URL` (no trailing slash).
2. Plivo console -> *Voice -> Applications -> XML* -> **Add New Application**. Answer URL = `<PUBLIC_URL>/answer`, method **POST**. Save.
3. *Phone Numbers -> Buy Numbers* (India numbers need KYC) -> then *Active Numbers* -> your number -> assign the Application from step 2. (Inbound ready.)
4. `.env`: `PLIVO_AUTH_ID`, `PLIVO_AUTH_TOKEN` (console home page), `PLIVO_CALLER_ID` (your number, digits with country code, e.g. `91XXXXXXXXXX`), `PUBLIC_URL`.
5. Trial accounts can usually only call numbers verified in the console (*Phone Numbers -> Sandbox Numbers*); India outbound also requires DLT/TRAI registration and a Plivo-approved caller ID.
6. Test: `npm run call -- +91XXXXXXXXXX` or call your number. Logs: `[http] POST /answer` -> `[ws] plivo connected` -> `[call] start ...`.
7. ngrok free URLs change on restart: update `PUBLIC_URL` in `.env` **and** the Application's Answer URL.

To go back to Exotel set `TELEPHONY_PROVIDER=exotel` (the Exotel sections below still apply).

---

## Step 1 – Install and run locally

```
cd D:\Etherservices\CallingAgent
npm install
npm start          # listens on PORT (7000), websocket path /media
```

## Step 2 – Expose it publicly with wss://

Exotel needs a public **wss://** URL. For testing use ngrok (or cloudflared):

```
ngrok http 7000
```
Copy the https host, e.g. `abcd.ngrok-free.app` -> your Voicebot URL is
`wss://abcd.ngrok-free.app/media?sample-rate=8000`
 https://nonveracious-conveniently-jacques.ngrok-free.dev
`wss://nonveracious-conveniently-jacques.ngrok-free.dev/media?sample-rate=8000`

(For production deploy on a VPS/Render/Railway with a domain + TLS and use that host.)

## Step 3 – Exotel dashboard setup

1. **Get an ExoPhone** (virtual number) – Exotel dashboard -> *ExoPhones*. Trial accounts usually have one; you may need to buy/enable one. Voicebot streaming may need to be enabled on your account: if you don't see the **Voicebot** applet, email `hello@exotel.com` / your account manager and ask to enable "Voicebot / Stream applet".
2. **Create the flow**: *App Bazaar* (or *Flow Builder*) -> *Create App/Flow*:
   * Drag a **Voicebot** applet (sometimes labelled *Stream* / *Voicebot (Bi-directional)*).
   * URL: `wss://<your-host>/media?sample-rate=8000`
   * Save. Note the **App ID** in the URL of the flow (`.../apps/<APP_ID>`) – that's `EXOTEL_APP_ID`.
3. **Inbound**: *ExoPhones* -> edit your number -> set the *Call Flow/App* to the flow you just made. Now calling that number reaches the AI.
4. **API credentials**: *Settings -> API Settings*: copy **Account SID**, **API Key**, **API Token**, and note your **subdomain** (`api.exotel.com` for Singapore, `api.in.exotel.com` for Mumbai).
5. Fill the Exotel section in `.env`:
   ```
   EXOTEL_ACCOUNT_SID=...
   EXOTEL_API_KEY=...
   EXOTEL_API_TOKEN=...
   EXOTEL_SUBDOMAIN=api.exotel.com
   EXOTEL_CALLER_ID=<your ExoPhone, e.g. 08012345678>
   EXOTEL_APP_ID=<flow id>
   ```
6. **Trial-account rule**: on trial accounts you can only call/receive from numbers you've added as verified in *Settings -> Verified numbers*. Add your own mobile.
7. India outbound calling additionally requires **DLT/TRAI compliance** and (for some use cases) KYC completion on a full account – done for you by Exotel once your account is activated.

## Inbound calls – checklist (what to set in Exotel)

Outbound works because the API call passes your flow's App ID directly. Inbound only works if the **ExoPhone itself is linked to that flow**:

1. Exotel dashboard -> *ExoPhones* (my.exotel.com/<account>/numbers).
2. In the **Installed App** column of the number people will dial, click the edit icon and pick the **same Voicebot flow** you use for outbound (the one whose App ID is `EXOTEL_APP_ID`). In your account `095-138-86363` shows app `minmini`; make sure `minmini` is the flow containing the Voicebot applet with your `wss://.../media?sample-rate=8000` URL, otherwise choose the right flow. The landline `044-476-14357` shows "Install an App" = nothing attached, so calling it does nothing; attach the flow there too if you want to use it.
3. Dial the **ExoPhone you attached the flow to** (not the 044 "Get started" demo number).
4. Trial account: only numbers verified in *Settings -> Verified numbers* can call in. Call from your verified mobile.
5. Keep `npm start` and ngrok running; the ngrok URL changes on restart (free plan), so update the wss URL in the flow each time.
6. Open `http://127.0.0.1:4040` (ngrok inspector) while calling: you should see `GET /media` (101 upgrade). Server console should print `[ws] Exotel connected` then `[call] start ... from=<caller> to=<ExoPhone>`. If nothing appears, Exotel never reached the flow -> step 2/3/4 is the problem.

## Step 4 – Test

* **Inbound**: with `npm start` + ngrok running, call your ExoPhone from your verified mobile.
* **Outbound**: `npm run call -- +919876543210` (or `curl -X POST localhost:7000/call -H "Content-Type: application/json" -d "{\"to\":\"+919876543210\"}"`). Your phone rings; answer, and the AI speaks.

Watch the server console: you'll see `[user] ...` (STT), `[agent] ...` (LLM) with latency per step.

## Tuning (.env)

| Variable | Purpose |
|---|---|
| `LLM_PROVIDER` | `sarvam` (default) or `openai` |
| `TTS_PROVIDER` | `cartesia` (falls back to Sarvam TTS on error) or `sarvam` |
| `AGENT_GREETING` | First sentence the AI says |
| `AGENT_SYSTEM_PROMPT` | Personality / business instructions |
| `VAD_THRESHOLD` | Raise (e.g. 900) if background noise triggers it; lower (400) if it doesn't hear soft speakers |
| `VAD_END_SILENCE_MS` | Pause length before the AI answers (default 800) |
| `CARTESIA_VOICE_ID` | Skip name lookup by setting the voice UUID directly |

## Troubleshooting

* **No audio / call drops immediately**: the wss URL must be reachable and valid TLS; hit it with ngrok's inspector to see whether Exotel connects.
* **Choppy/garbled voice**: make sure the URL has `?sample-rate=8000` (this server assumes 8kHz).
* **Bot answers to noise or never answers**: adjust `VAD_THRESHOLD`.
* **Exotel 4xx on /call**: check SID/key/token, subdomain cluster, and that the `to` number is verified (trial).
* **Cartesia voice not found**: set `CARTESIA_VOICE_ID`.
* Slow replies: STT+LLM+TTS are sequential REST calls (~1.5–3s total). Next upgrades: streaming LLM and Cartesia websocket TTS.
