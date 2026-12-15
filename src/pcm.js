// Mix down and resample in the audio thread without changing playback quality.
class CaptionPCM extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.rate = options?.processorOptions?.doubleSpeed ? 32000 : 16000;
    this.frame = new Int16Array(1600);
    this.index = this.phase = this.sum = this.count = 0;
  }

  process([channels]) {
    if (!channels.length) return true;
    for (let i=0; i<channels[0].length; i++) {
      for (const channel of channels) this.sum += channel[i];
      this.count += channels.length;
      this.phase += this.rate;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      const sample = Math.max(-1, Math.min(1, this.sum / this.count));
      this.sum = this.count = 0;
      this.frame[this.index++] = Math.round(sample * 32767);
      if (this.index === this.frame.length) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
        this.frame = new Int16Array(1600);
        this.index = 0;
      }
    }
    return true;
  }
}
registerProcessor('caption-pcm', CaptionPCM);
