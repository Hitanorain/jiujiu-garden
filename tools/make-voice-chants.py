#!/usr/bin/env python3
"""
Batched Google Gemini 3.8 Flash TTS generator + precision RMS silence splitter
for 九九乘法花园 (all 45 standard Chinese multiplication chants).

Uses user's preferred children's voice `voice_z9z7f74wfxnd` (风格 C · 温柔治愈绘本姐姐).
"""
import argparse
import array
import base64
import io
import json
import math
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(ROOT, "audio")
BATCH_CACHE_DIR = os.path.join(ROOT, "tools", "_tts_batches")

API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
DEFAULT_MODEL = "gemini-3.8-flash-tts"
VOICE_ZH = "voice_z9z7f74wfxnd"

STYLE_CHANT = (
    "温柔耐心、咬字清晰圆润的绘本姐姐，像小学低年级数学启蒙老师一样，"
    "用轻快自然、略带韵律感的标准普通话逐句朗读九九乘法口诀。"
    "每句口诀内部连贯不停顿，两句之间留出清晰、安静的长停顿。"
)

BATCHES = [
    (
        "chants_1_3",
        [
            ("m_1_1", "一一得一。"),
            ("m_1_2", "一二得二。"),
            ("m_2_2", "二二得四。"),
            ("m_1_3", "一三得三。"),
            ("m_2_3", "二三得六。"),
            ("m_3_3", "三三得九。"),
        ],
    ),
    (
        "chants_4_5a",
        [
            ("m_1_4", "一四得四。"),
            ("m_2_4", "二四得八。"),
            ("m_3_4", "三四十二。"),
            ("m_4_4", "四四十六。"),
            ("m_1_5", "一五得五。"),
            ("m_2_5", "二五一十。"),
            ("m_3_5", "三五十五。"),
        ],
    ),
    (
        "chants_5b_6",
        [
            ("m_4_5", "四五二十。"),
            ("m_5_5", "五五二十五。"),
            ("m_1_6", "一六得六。"),
            ("m_2_6", "二六十二。"),
            ("m_3_6", "三六十八。"),
            ("m_4_6", "四六二十四。"),
            ("m_5_6", "五六三十。"),
            ("m_6_6", "六六三十六。"),
        ],
    ),
    (
        "chants_7",
        [
            ("m_1_7", "一七得七。"),
            ("m_2_7", "二七十四。"),
            ("m_3_7", "三七二十一。"),
            ("m_4_7", "四七二十八。"),
            ("m_5_7", "五七三十五。"),
            ("m_6_7", "六七四十二。"),
            ("m_7_7", "七七四十九。"),
        ],
    ),
    (
        "chants_8",
        [
            ("m_1_8", "一八得八。"),
            ("m_2_8", "二八十六。"),
            ("m_3_8", "三八二十四。"),
            ("m_4_8", "四八三十二。"),
            ("m_5_8", "五八四十。"),
            ("m_6_8", "六八四十八。"),
            ("m_7_8", "七八五十六。"),
            ("m_8_8", "八八六十四。"),
        ],
    ),
    (
        "chants_9",
        [
            ("m_1_9", "一九得九。"),
            ("m_2_9", "二九十八。"),
            ("m_3_9", "三九二十七。"),
            ("m_4_9", "四九三十六。"),
            ("m_5_9", "五九四十五。"),
            ("m_6_9", "六九五十四。"),
            ("m_7_9", "七九六十三。"),
            ("m_8_9", "八九七十二。"),
            ("m_9_9", "九九八十一。"),
        ],
    ),
]


def load_api_key(key_file: str) -> str:
    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_key:
        return env_key
    with open(key_file, "r", encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if s:
                return s
    raise RuntimeError(f"Empty key file: {key_file}")


def synthesize_batch_wav(api_key: str, model: str, voice: str, items: list, style: str) -> bytes:
    transcript = "\n\n<long pause> <long pause>\n\n".join(text for _, text in items)
    payload = {
        "model": model,
        "input": [{
            "type": "user_input",
            "content": [{
                "type": "text",
                "text": transcript,
                "annotations": [{
                    "type": "speech_metadata",
                    "style": style,
                }],
            }],
        }],
        "response_format": {"type": "audio"},
        "generation_config": {
            "speech_config": [{"voice": voice}],
        },
    }
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    for step in data.get("steps", []):
        for part in step.get("content", []):
            if part.get("type") == "audio" and part.get("data"):
                return base64.b64decode(part["data"])
    if data.get("output_audio", {}).get("data"):
        return base64.b64decode(data["output_audio"]["data"])
    raise RuntimeError(f"No audio data in Gemini TTS response: {list(data.keys())}")


def split_wav_into_n_segments(wav_bytes: bytes, n_items: int, min_seg_s: float = 0.45):
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = wf.getframerate()
        nch = wf.getnchannels()
        sw = wf.getsampwidth()
        raw = wf.readframes(wf.getnframes())

    if sw != 2:
        raise RuntimeError(f"Expected 16-bit PCM WAV, got sampwidth={sw}")

    samples = array.array("h")
    samples.frombytes(raw)
    if nch > 1:
        samples = samples[::nch]

    total_samples = len(samples)
    total_dur = total_samples / sr
    if n_items == 1:
        return [(0.0, total_dur)], total_dur, []

    frame_ms = 10
    frame_len = int(sr * frame_ms / 1000)
    n_frames = total_samples // frame_len

    rms = []
    peak_rms = 1.0
    for i in range(n_frames):
        chunk = samples[i * frame_len : (i + 1) * frame_len]
        s2 = 0.0
        for v in chunk:
            s2 += v * v
        val = math.sqrt(s2 / frame_len)
        rms.append(val)
        if val > peak_rms:
            peak_rms = val

    thresh = max(180.0, peak_rms * 0.025)
    is_silent = [r < thresh for r in rms]

    speech_frames = [i for i, sil in enumerate(is_silent) if not sil]
    if not speech_frames:
        raise RuntimeError("Audio is completely silent!")
    first_speech = speech_frames[0]
    last_speech = speech_frames[-1]

    gaps = []
    i = first_speech
    while i <= last_speech:
        if is_silent[i]:
            j = i
            while j <= last_speech and is_silent[j]:
                j += 1
            dur_s = (j - i) * frame_ms / 1000.0
            gaps.append((dur_s, i, j))
            i = j
        else:
            i += 1

    gaps_sorted = sorted(gaps, key=lambda g: g[0], reverse=True)
    chosen = []
    for g in gaps_sorted:
        if len(chosen) == n_items - 1:
            break
        if g[0] < 0.25:
            break
        trial = sorted(chosen + [g], key=lambda x: x[1])
        ok = True
        prev_start = first_speech
        for _, gs, ge in trial:
            if (gs - prev_start) * frame_ms / 1000.0 < min_seg_s:
                ok = False
                break
            prev_start = ge
        if ok and (last_speech - prev_start) * frame_ms / 1000.0 < min_seg_s:
            ok = False
        if ok:
            chosen.append(g)

    if len(chosen) != n_items - 1:
        top_info = [(round(g[0], 2), round(g[1] * 0.01, 2)) for g in gaps_sorted[:15]]
        raise RuntimeError(
            f"Expected {n_items - 1} silence gaps, found {len(chosen)}. Top gaps: {top_info}"
        )

    chosen.sort(key=lambda g: g[1])
    pad_s = 0.08
    segments = []
    seg_start_f = first_speech
    for _, gs, ge in chosen:
        s0 = max(0.0, seg_start_f * frame_ms / 1000.0 - pad_s)
        s1 = min(total_dur, gs * frame_ms / 1000.0 + pad_s)
        segments.append((s0, s1))
        seg_start_f = ge
    s0 = max(0.0, seg_start_f * frame_ms / 1000.0 - pad_s)
    s1 = min(total_dur, (last_speech + 1) * frame_ms / 1000.0 + pad_s)
    segments.append((s0, s1))

    gap_durs = [round(g[0], 2) for g in chosen]
    return segments, total_dur, gap_durs


def extract_segment_mp3(wav_path: str, start_s: float, end_s: float, out_mp3: str) -> None:
    dur = max(0.2, end_s - start_s)
    fade_out_start = max(0.0, dur - 0.025)
    af = f"afade=t=in:st=0:d=0.015,afade=t=out:st={fade_out_start:.3f}:d=0.025"
    tmp_path = out_mp3 + ".tmp.mp3"
    proc = subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{start_s:.3f}", "-t", f"{dur:.3f}",
            "-i", wav_path,
            "-af", af,
            "-codec:a", "libmp3lame", "-b:a", "64k", "-ar", "24000", "-ac", "1",
            tmp_path,
        ],
        capture_output=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg slice failed: {proc.stderr.decode('utf-8', errors='replace')}")
    os.replace(tmp_path, out_mp3)


def write_manifest() -> int:
    keys = sorted(
        os.path.splitext(f)[0]
        for f in os.listdir(AUDIO_DIR)
        if f.endswith(".mp3")
    )
    manifest_path = os.path.join(AUDIO_DIR, "manifest.js")
    with open(manifest_path, "w", encoding="utf-8") as f:
        f.write("window.AUDIO_MANIFEST = new Set(")
        json.dump(keys, f, ensure_ascii=False)
        f.write(");\n")
    return len(keys)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--key-file", default=os.path.join(os.path.expanduser("~"), ".secrets", "gemini-key.txt"))
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--delay", type=float, default=6.6)
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    os.makedirs(AUDIO_DIR, exist_ok=True)
    os.makedirs(BATCH_CACHE_DIR, exist_ok=True)
    api_key = load_api_key(args.key_file)

    api_calls = 0
    total_clips = 0
    failed = []

    for batch_id, items in BATCHES:
        all_exist = all(os.path.exists(os.path.join(AUDIO_DIR, f"{k}.mp3")) for k, _ in items)
        if all_exist and not args.force:
            print(f"[skip] {batch_id}: all {len(items)} clips already exist", flush=True)
            total_clips += len(items)
            continue

        wav_path = os.path.join(BATCH_CACHE_DIR, f"{batch_id}.wav")
        wav_bytes = None
        if os.path.exists(wav_path) and not args.force:
            with open(wav_path, "rb") as f:
                wav_bytes = f.read()
            print(f"[cache] {batch_id}: loaded cached WAV", flush=True)
        else:
            if api_calls > 0:
                time.sleep(args.delay)
            for attempt in range(1, 4):
                try:
                    print(f"[api #{api_calls + 1}] {batch_id} ({len(items)} chants)...", flush=True)
                    wav_bytes = synthesize_batch_wav(api_key, args.model, VOICE_ZH, items, STYLE_CHANT)
                    api_calls += 1
                    with open(wav_path, "wb") as f:
                        f.write(wav_bytes)
                    break
                except urllib.error.HTTPError as e:
                    body = e.read().decode("utf-8", errors="replace")[:300]
                    if e.code == 429:
                        wait_s = min(65, 18 * attempt)
                        print(f"  [429] rate limit, sleeping {wait_s}s...", flush=True)
                        time.sleep(wait_s)
                        continue
                    print(f"  [http {e.code}] {batch_id}: {body}", flush=True)
                    break
                except Exception as e:
                    print(f"  [err] {batch_id} attempt {attempt}: {e}", flush=True)
                    time.sleep(4 * attempt)

        if not wav_bytes:
            failed.append(batch_id)
            continue

        try:
            segments, total_dur, gap_durs = split_wav_into_n_segments(wav_bytes, len(items))
            print(f"  [split] {batch_id}: total={total_dur:.2f}s, {len(items)} clips, gaps={gap_durs}", flush=True)
            for (clip_key, text), (s0, s1) in zip(items, segments):
                out_mp3 = os.path.join(AUDIO_DIR, f"{clip_key}.mp3")
                extract_segment_mp3(wav_path, s0, s1, out_mp3)
                print(f"    -> {clip_key}.mp3  [{s0:.2f}s-{s1:.2f}s = {s1-s0:.2f}s]  {text}", flush=True)
                total_clips += 1
        except Exception as e:
            print(f"  [split-err] {batch_id}: {e}", flush=True)
            failed.append(batch_id)

    n_manifest = write_manifest()
    print(f"\nDone! API calls={api_calls}, clips={total_clips}, manifest={n_manifest}, failed={failed}", flush=True)
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
