# Honest Alexa

An IoT Arduino smart speaker that is honest with what it is doing with your data. Built for a Computational Ethics module.

![Honest Alexa Thumbnail](Honest_Alexa.png)

## How it works

```
  Arduino MKR WiFi 1010                          Device
  Microphone  --- audio --->                   - server/server.py
  Light sensor    --- light --->              - Whisper turns speech into text
                                              - Serves the data on local host
                                                         |
                                                    index.html
```

## What the dashboard shows

- **Mic and light meters:** live levels.
- **Feed log:** everything heard without the wake word.
- **Intended feed log:** phrases that started with "Alexa" and its reply.
- **Day timeline:** when Honest Alexa was activated in that day.
- **Light intensity log:** brightness over time.
- **Profile:** the same logs read by an advertiser, insurer, employer or burglar. Sensitive categories (health, mental health, religion, politics) are flagged.

All profiling messages are inferring from simple keyword matching. They are often wrong, which is also part of the point.

## Hardware

|  | |
|---|---|
| Arduino MKR WiFi 1010 
| I2S microphone 
| Light sensor module (LDR)
| Mini breadboard
| Jumper wires
| Mini breadboard
| Power Bank

## Setup

**1. Arduino**
1. Open `arduino/honest_alexa.ino` in the Arduino IDE.
2. Enter your wifi name and password in `WIFI_SSID` and `WIFI_PASS`
3. Enter your devices IP in `IPAddress serverIP`
4. . Select the MKR WiFi 1010 board, then upload.

**2. Server**
```
pip install -r requirements.txt
python server/server.py
```

**3. Frontend**

Open `localhost:3000` in a browser while the server is running.

## Try it

"Alexa, what's the time?" or "Alexa, give me a random number". 

"I need a job" or "I feel sick"

This will display how voice-activated devices can collect data even without the wake word being said.


## Demo mode

If the server isn't running, the dashboard shows fake data so you can see a demo of the frontend working.

https://youtu.be/rcs6rKxmQH8

## Documentation

Coming soon...


