import { createStore, useStore } from '../../api/store';

const name = 'sound';
const onStore = createStore(localStorage.getItem(name) !== 'off');
export const useSound = () => useStore(onStore);

let audio: AudioContext | undefined;

// Browsers allow sounds only after a tap, and may stop them when the page stays in the background.
window.addEventListener('click', () => {
  if (!onStore.get()) return;
  audio ??= new AudioContext();
  if (audio.state !== 'running') void audio.resume().catch(() => {});
}, true);

const pause = 5000;
let last = -pause;

/** Two short notes. When many pieces arrive in a row, once every 5 seconds at most. */
export function playChime(now = false) {
  if (!onStore.get() || audio?.state !== 'running') return;
  if (!now && performance.now() - last < pause) return;
  last = performance.now();
  [660, 880].forEach((note, i) => {
    const at = audio!.currentTime + i * 0.16;
    const oscillator = audio!.createOscillator();
    const volume = audio!.createGain();
    oscillator.frequency.value = note;
    volume.gain.setValueAtTime(0.25, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
    oscillator.connect(volume).connect(audio!.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.4);
  });
}

/** For this device. Turning it on plays it, to know what to listen for. */
export function setSound(on: boolean) {
  localStorage.setItem(name, on ? 'on' : 'off');
  onStore.set(on);
  if (!on) return;
  audio ??= new AudioContext();
  void audio.resume().then(() => playChime(true), () => {});
}
