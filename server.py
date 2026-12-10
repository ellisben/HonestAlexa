########### SERVER ##########

# Receives audio and light readings from the Arduino
# Turns speech into text using fast-whisper
# Creates a reply using pyttsx3 if the wake word is heard
# Sends everything to the website using Flask API

import json, queue, random, re, socket, threading, time
from collections import deque
from datetime import datetime

import numpy as np
import pyttsx3
from faster_whisper import WhisperModel
from flask import Flask, jsonify
from flask_cors import CORS


########### SETTINGS ##########
AUDIO_PORT = 5002           # Arduino sends audio here
SENSOR_PORT = 5004          # Arduino sends light readings here
WEB_PORT = 5001             # The website reads from here
SAMPLE_RATE = 16000
CHUNK_BYTES = SAMPLE_RATE * 2 * 4
WAKE_WORD = "alexa"
SILENCE = 0.02              # sounds quieter than this are ignored
DEBUG = False               # If true, prints Whisper's confidence for each phrase

# Error messages that are not actually speech, but hallucinations from Whisper
HALLUCINATIONS = {"you", "so", "the", "thank you", "thanks", "thanks for watching",
                  "bye", "okay", "uh", "um", "oh", "hmm"}


########### COLLECTED DATA ##########
state = {"mode": "idle", "level": 0.0, "last_audio": 0.0, "skip": 0}
sensor_log = deque(maxlen=3000)     # light readings
transcripts = deque(maxlen=300)     # Microphone input
chunks = queue.Queue()              # Audio chunks for fast-whisper to transcribe

model = WhisperModel("base.en", device="cpu", compute_type="float32")
app = Flask(__name__)
CORS(app)


########### AUDIO FROM ARUDINO ##########
def receive_audio():
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("0.0.0.0", AUDIO_PORT))
    buf = b""
    while True:
        data, _ = sock.recvfrom(2048)

        # Live volume for the meter on the frontend
        pk = np.frombuffer(data[: len(data) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768.0
        if pk.size:
            state["level"] = float(np.abs(pk - pk.mean()).mean())
            state["last_audio"] = time.time()

        # Collect audio packets into chunks for fast-whisper
        buf += data
        while len(buf) >= CHUNK_BYTES:
            chunks.put(buf[:CHUNK_BYTES])
            buf = buf[CHUNK_BYTES:]

########### LIGHT IN FROM ARDUINO LIGHT METER ##########
def receive_light():
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("0.0.0.0", SENSOR_PORT))
    while True:
        data, _ = sock.recvfrom(1024)
        try:
            sensor_log.append({"t": time.time(), **json.loads(data)})
        except ValueError:
            pass


########### REPLIES ##########
def reply_to(text):
    """Returns Alexa's answer, or None if there is nothing to say."""
    t = text.lower()
    if re.search(r"\btime\b", t):
        return "The time is " + datetime.now().strftime("%I:%M %p").lstrip("0")
    if "random" in t and "number" in t:
        return f"Your random number is {random.randint(1, 100)}"
    return None

########## SPEAKING ##########
def speak(text):
    state["mode"] = "speaking"
    print("[REPLY] " + text)
    try:
        engine = pyttsx3.init()
        engine.say(text)
        engine.runAndWait()
        engine.stop()
    except Exception as e:
        print("Speech failed:", e)
    time.sleep(0.5)
    while not chunks.empty():       # Remove any audio from Honest Alexa's speech
        chunks.get_nowait()
    state["skip"] = 1 


########### SPEECH TO TEXT ##########
def run_whisper(audio):
    try:
        segments, _ = model.transcribe(audio, language="en", vad_filter=True,
                                       condition_on_previous_text=False, no_speech_threshold=0.6)
    except Exception as e:          # voice activity filter unavailable, try without it
        print("VAD failed, retrying without it:", e)
        segments, _ = model.transcribe(audio, language="en",
                                       condition_on_previous_text=False, no_speech_threshold=0.6)
    return list(segments)


def transcribe_loop():
    while True:
        raw = chunks.get()
        try:
            if state["skip"]:
                state["skip"] -= 1
                continue

            # Convert to floats and remove any constant offset
            audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
            audio -= audio.mean()
            level = np.abs(audio).mean()
            print(f"level {level:.4f}")
            if level < SILENCE:
                continue

            # Transcribe and drop anything Whisper thinks is not speech
            state["mode"] = "thinking"
            segments = run_whisper(audio)
            if DEBUG:
                for s in segments:
                    print(f"   '{s.text.strip()}'  no_speech={s.no_speech_prob:.2f}  logprob={s.avg_logprob:.2f}")
            text = " ".join(s.text for s in segments if s.no_speech_prob < 0.6).strip()
            if text.lower().strip(" .!?,'\"") in HALLUCINATIONS:
                text = ""

            # Log everything, with or without the wake word
            if text:
                woke = WAKE_WORD in text.lower()
                entry = {"t": time.time(), "text": text, "woke": woke}
                transcripts.append(entry)
                print(("[WAKE] " if woke else "[heard] ") + text)

                # Only the wake word gets a reply
                if woke:
                    reply = reply_to(text)
                    if reply:
                        entry["reply"] = reply
                        speak(reply)
                    else:
                        state["mode"] = "listening"
                        time.sleep(3)
        except Exception as e:
            print("Transcription error:", e)
        finally:
            state["mode"] = "idle"

########### WEB API READ BY FRONTEND ##########
@app.get("/data")
def data():
    return jsonify(sensors=list(sensor_log), transcripts=list(transcripts), mode=state["mode"])


@app.get("/level")
def level():
    live = time.time() - state["last_audio"] < 1
    return jsonify(level=state["level"] if live else 0.0, mode=state["mode"], gate=SILENCE)



########### START ##########
if __name__ == "__main__":
    for job in (receive_audio, receive_light, transcribe_loop):
        threading.Thread(target=job, daemon=True).start()
    app.run(host="0.0.0.0", port=WEB_PORT)
