"""Prepare local, annotated public speech fixtures. See DIALOGUE_TESTS.md for sources."""
from pathlib import Path
import json
import wave
import xml.etree.ElementTree as ET


fixtures = Path("node_modules/mp18runtime/real")


def japanese():
    doc = ET.parse(fixtures / "jp.eaf")
    times = {slot.get("TIME_SLOT_ID"): int(slot.get("TIME_VALUE")) / 1000
             for slot in doc.findall(".//TIME_SLOT")}
    for speaker, tier in enumerate(doc.findall("TIER"), 1):
        for item in tier.findall(".//ALIGNABLE_ANNOTATION"):
            yield times[item.get("TIME_SLOT_REF1")], times[item.get("TIME_SLOT_REF2")], speaker


def korean():
    for row in (fixtures / "kr.txt").read_text(encoding="utf8").splitlines():
        fields = row.split("\t")
        if len(fields) >= 4 and fields[2] in ("O1", "O2"):
            yield float(fields[0]), float(fields[1]), int(fields[2][-1])


def prepare(language, source, turns):
    rows = sorted(turns)
    start = max(0, rows[0][0] - 0.4)
    with wave.open(str(fixtures / source)) as audio:
        if audio.getparams()[:3] != (1, 2, 16000):
            raise ValueError("Expected 16 kHz mono PCM16")
        audio.setpos(round(start * 16000))
        pcm = audio.readframes(180 * 16000)
    if len(pcm) != 180 * 32000:
        raise ValueError("Need 180 seconds following the lead-in")
    with wave.open(str(fixtures / (language + "talk.wav")), "wb") as out:
        out.setparams((1, 2, 16000, 0, "NONE", "NONE"))
        out.writeframes(pcm)
    relative = [[round(a-start, 3), round(b-start, 3), speaker]
                for a, b, speaker in rows if b-start < 180]
    (fixtures / (language + "talk.json")).write_text(json.dumps(relative), encoding="utf8")


if __name__ == "__main__":
    prepare("ja", "jp_audio.wav", japanese())
    prepare("ko", "kr.wav", korean())
