export interface AudioChunk {
  index: number;
  startSec: number;
  endSec: number;
  blob: Blob;
  mimeType: string;
}

export interface PreparedAudio {
  peaks: number[] | null;
  durationSec: number;
  chunks: AudioChunk[];
}

const DIRECT_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/flac',
  'audio/aac',
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
]);

function inferMimeType(file: File): string {
  if (file.type && DIRECT_MIMES.has(file.type.toLowerCase())) {
    return file.type.toLowerCase() === 'audio/mp3' ? 'audio/mpeg' : file.type.toLowerCase();
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/ogg',
    flac: 'audio/flac',
    aac: 'audio/aac',
    webm: 'audio/webm',
    m4a: 'audio/mp4',
    mp4: 'audio/mp4',
  };
  return map[ext] || file.type || 'audio/wav';
}

function encodeWavMono16k(channelData: Float32Array, sampleRate: number): Blob {
  const numSamples = channelData.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, channelData[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function downsampleBuffer16k(decoded: AudioBuffer): Promise<Float32Array> {
  const targetRate = 16000;
  const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const offline = new OfflineAudioContext(1, length, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

/**
 * Finds natural silence/pause boundaries around ~50s intervals so words are never cut mid-utterance.
 */
function buildSilenceAwareChunks(pcm: Float32Array, sampleRate = 16000): AudioChunk[] {
  const totalSamples = pcm.length;
  const totalSec = totalSamples / sampleRate;

  // Short audio (< 65s): single fast chunk
  if (totalSec <= 65) {
    return [
      {
        index: 0,
        startSec: 0,
        endSec: Number(totalSec.toFixed(2)),
        blob: encodeWavMono16k(pcm, sampleRate),
        mimeType: 'audio/wav',
      },
    ];
  }

  const targetStepSec = 50;
  const searchRadiusSec = 10;
  const windowSamples = Math.floor(0.15 * sampleRate); // 150ms RMS window
  const splitSamples: number[] = [0];

  let nextTargetSec = targetStepSec;
  while (nextTargetSec < totalSec - 18) {
    const minSample = Math.max(
      splitSamples[splitSamples.length - 1] + 25 * sampleRate,
      Math.floor((nextTargetSec - searchRadiusSec) * sampleRate)
    );
    const maxSample = Math.min(
      totalSamples - 15 * sampleRate,
      Math.floor((nextTargetSec + searchRadiusSec) * sampleRate)
    );

    let bestSplit = Math.floor(nextTargetSec * sampleRate);
    let lowestRms = Infinity;

    for (let pos = minSample; pos <= maxSample; pos += Math.floor(0.05 * sampleRate)) {
      let sumSq = 0;
      const end = Math.min(totalSamples, pos + windowSamples);
      for (let j = pos; j < end; j += 4) {
        const v = pcm[j];
        sumSq += v * v;
      }
      const rms = sumSq / Math.max(1, (end - pos) / 4);
      if (rms < lowestRms) {
        lowestRms = rms;
        bestSplit = pos + Math.floor(windowSamples / 2);
      }
    }

    splitSamples.push(bestSplit);
    nextTargetSec = bestSplit / sampleRate + targetStepSec;
  }

  splitSamples.push(totalSamples);

  const chunks: AudioChunk[] = [];
  for (let i = 0; i < splitSamples.length - 1; i++) {
    const startSample = splitSamples[i];
    const endSample = splitSamples[i + 1];
    const slice = pcm.subarray(startSample, endSample);
    chunks.push({
      index: i,
      startSec: Number((startSample / sampleRate).toFixed(2)),
      endSec: Number((endSample / sampleRate).toFixed(2)),
      blob: encodeWavMono16k(slice, sampleRate),
      mimeType: 'audio/wav',
    });
  }

  return chunks;
}

export async function prepareAudioFile(file: File): Promise<PreparedAudio> {
  const inferredMime = inferMimeType(file);
  const canDecode = file.size <= 160 * 1024 * 1024;
  let peaks: number[] | null = null;
  let durationSec = 0;
  let decodedBuffer: AudioBuffer | null = null;

  if (canDecode) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const arrayBuf = await file.arrayBuffer();
      decodedBuffer = await ctx.decodeAudioData(arrayBuf);
      await ctx.close();

      durationSec = decodedBuffer.duration || 0;
      const data = decodedBuffer.getChannelData(0);
      const bars = 420;
      const step = Math.max(1, Math.floor(data.length / bars));
      const stride = Math.max(1, step >> 6);
      const rawPeaks: number[] = [];

      for (let i = 0; i < bars; i++) {
        let max = 0;
        const start = i * step;
        const end = Math.min(data.length, (i + 1) * step);
        for (let j = start; j < end; j += stride) {
          const val = Math.abs(data[j]);
          if (val > max) max = val;
        }
        rawPeaks.push(max);
      }
      const peakMax = Math.max(...rawPeaks) || 1;
      peaks = rawPeaks.map((v) => v / peakMax);
    } catch {
      peaks = null;
      decodedBuffer = null;
    }
  }

  if (decodedBuffer) {
    const pcm16k = await downsampleBuffer16k(decodedBuffer);
    const chunks = buildSilenceAwareChunks(pcm16k, 16000);
    return {
      peaks,
      durationSec,
      chunks,
    };
  }

  // Fallback if browser could not decode container
  return {
    peaks: null,
    durationSec: 0,
    chunks: [
      {
        index: 0,
        startSec: 0,
        endSec: 0,
        blob: file,
        mimeType: inferredMime.startsWith('audio/') ? inferredMime : 'audio/mpeg',
      },
    ],
  };
}
