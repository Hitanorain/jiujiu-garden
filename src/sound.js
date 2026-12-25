// WebAudio 温暖木琴音效 + 绘本姐姐 Studio 语音播放（带 Web Speech 自动兜底）
import { getAudioKey, getChant } from './data.js';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.voiceEnabled = true;
    this.currentAudio = null;
    this.audioCache = new Map();
    this.voicePlaybackToken = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setOptions({ sfxEnabled, voiceEnabled }) {
    if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
    if (typeof voiceEnabled === 'boolean') {
      this.voiceEnabled = voiceEnabled;
      if (!voiceEnabled) this.stopVoice();
    }
  }

  // 温暖圆润的木琴单音
  playTone(freq, duration = 0.18, type = 'triangle', gainPeak = 0.16, delay = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // 点击格子：按行号映射到五声音阶
  playPop(index = 0) {
    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const freq = pentatonic[Math.abs(index) % pentatonic.length];
    this.playTone(freq, 0.15, 'triangle', 0.13);
  }

  playCorrect(streak = 1) {
    const boost = Math.min(streak - 1, 5) * 24;
    this.playTone(523.25 + boost, 0.16, 'triangle', 0.15, 0);
    this.playTone(659.25 + boost, 0.22, 'sine', 0.16, 0.075);
    if (streak >= 3) {
      this.playTone(783.99 + boost, 0.28, 'sine', 0.15, 0.15);
    }
  }

  playWrong() {
    this.playTone(230, 0.16, 'sine', 0.13, 0);
    this.playTone(195, 0.22, 'sine', 0.11, 0.09);
  }

  playFlip() {
    this.playTone(392, 0.09, 'sine', 0.09, 0);
    this.playTone(523.25, 0.12, 'triangle', 0.11, 0.05);
  }

  playCelebrate() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.3, 'triangle', 0.14, idx * 0.09);
    });
  }

  playTick() {
    this.playTone(660, 0.05, 'sine', 0.07, 0);
  }

  stopVoice() {
    this.voicePlaybackToken += 1;
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  hasStudioClip(clipKey) {
    return window.AUDIO_MANIFEST instanceof Set && window.AUDIO_MANIFEST.has(clipKey);
  }

  // 播放指定 clipKey（优先 studio mp3，失败时退回浏览器中文 TTS）
  playVoiceClip(clipKey, fallbackText, rate = 1.0) {
    if (!this.voiceEnabled) return Promise.resolve();
    this.stopVoice();
    const token = this.voicePlaybackToken;

    if (this.hasStudioClip(clipKey)) {
      return new Promise((resolve) => {
        const src = `audio/${clipKey}.mp3`;
        let audio = this.audioCache.get(clipKey);
        if (!audio) {
          audio = new Audio(src);
          audio.preload = 'auto';
          this.audioCache.set(clipKey, audio);
        } else {
          audio.currentTime = 0;
        }
        audio.playbackRate = Math.max(0.75, Math.min(1.4, rate));
        this.currentAudio = audio;

        const finish = () => {
          audio.onended = null;
          audio.onerror = null;
          if (this.currentAudio === audio) this.currentAudio = null;
          resolve();
        };

        audio.onended = finish;
        audio.onerror = () => {
          finish();
          if (token === this.voicePlaybackToken && fallbackText) {
            this.speakFallback(fallbackText, rate);
          }
        };

        audio.play().catch(() => {
          finish();
          if (token === this.voicePlaybackToken && fallbackText) {
            this.speakFallback(fallbackText, rate);
          }
        });
      });
    }

    if (fallbackText) {
      return this.speakFallback(fallbackText, rate);
    }
    return Promise.resolve();
  }

  speakFallback(text, rate = 1.0) {
    if (!this.voiceEnabled || !('speechSynthesis' in window)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-CN';
        utter.rate = Math.max(0.75, Math.min(1.3, rate * 0.95));
        utter.pitch = 1.08;
        const voices = window.speechSynthesis.getVoices();
        const zhVoice =
          voices.find((v) => /zh[-_]CN/i.test(v.lang) && /Xiaoxiao|Tingting|Mei-Jia|Google|Natural/i.test(v.name)) ||
          voices.find((v) => /zh/i.test(v.lang));
        if (zhVoice) utter.voice = zhVoice;
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  playChant(a, b, rate = 1.0) {
    const clipKey = getAudioKey(a, b);
    const text = getChant(a, b);
    return this.playVoiceClip(clipKey, text, rate);
  }

  playPraise() {
    const keys = ['fb_great_1', 'fb_great_2', 'fb_great_3'];
    const texts = ['太棒啦！答对了！', '真聪明，继续加油！', '完全正确，你好厉害！'];
    const idx = Math.floor(Math.random() * keys.length);
    return this.playVoiceClip(keys[idx], texts[idx], 1.0);
  }

  playEncourage() {
    const keys = ['fb_try_1', 'fb_try_2'];
    const texts = ['没关系，再想一想哦！', '差一点点，看看提示吧！'];
    const idx = Math.floor(Math.random() * keys.length);
    return this.playVoiceClip(keys[idx], texts[idx], 1.0);
  }
}

export const sound = new SoundEngine();
