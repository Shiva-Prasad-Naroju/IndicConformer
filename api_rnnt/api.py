import requests
import sys

sys.stdout.reconfigure(encoding="utf-8")

url = "http://172.18.69.14/transcribe"

# DEFAULT DECODER CHANGED TO RNNT
params = {
    "language": "te",
    "decoder": "rnnt"
}

with open("audio_te.mp3", "rb") as audio_file:
    files = {
        "audio": audio_file
    }
    response = requests.post(url, params=params, files=files)

print(response.status_code)
print(response.text)
