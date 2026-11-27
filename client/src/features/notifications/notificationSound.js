export function playNotificationSound() {
  if (typeof window === 'undefined') return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    const ctx = new Audio();
    const play = () => {
      [523.25, 659.25].forEach((hz, i) => {
        const tone = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + i * 0.13;
        tone.type = 'sine';
        tone.frequency.value = hz;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.065, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
        tone.connect(gain);
        gain.connect(ctx.destination);
        tone.start(start);
        tone.stop(start + 0.4);
      });
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 600);
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  } catch {
    /* sound must never interrupt application execution */
  }
}
