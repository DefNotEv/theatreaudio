import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Music, Pause, Play, Repeat, Square, Upload, Volume2} from 'lucide-react';

type Cue = {
  id: string;
  label: string;
  objectUrl: string;
  fileName: string;
};

function createId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [cues, setCues] = useState<Cue[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loopById, setLoopById] = useState<Record<string, boolean>>({});
  const [volumeById, setVolumeById] = useState<Record<string, number>>({});
  const audioRefs = useRef<Map<string, HTMLAudioElement>>(new Map());

  const revokeObjectUrls = useCallback((list: Cue[]) => {
    for (const c of list) {
      URL.revokeObjectURL(c.objectUrl);
    }
  }, []);

  const cuesRef = useRef(cues);
  cuesRef.current = cues;
  useEffect(() => {
    return () => revokeObjectUrls(cuesRef.current);
  }, [revokeObjectUrls]);

  const registerAudio = useCallback((id: string, el: HTMLAudioElement | null) => {
    const m = audioRefs.current;
    if (el) m.set(id, el);
    else m.delete(id);
  }, []);

  const stopAll = useCallback(() => {
    for (const el of audioRefs.current.values()) {
      el.pause();
      el.currentTime = 0;
    }
    setPlayingId(null);
  }, []);

  const onFiles = useCallback(
    (files: FileList | null) => {
      if (!files?.length) return;
      const next: Cue[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/')) continue;
        const id = createId();
        next.push({
          id,
          label: file.name.replace(/\.[^/.]+$/, ''),
          objectUrl: URL.createObjectURL(file),
          fileName: file.name,
        });
      }
      if (!next.length) return;
      setCues((prev) => {
        revokeObjectUrls(prev);
        const initialVol: Record<string, number> = {};
        for (const c of next) initialVol[c.id] = 1;
        setVolumeById(initialVol);
        setLoopById({});
        return next;
      });
      setPlayingId(null);
    },
    [revokeObjectUrls],
  );

  const togglePlay = useCallback(
    (id: string) => {
      const el = audioRefs.current.get(id);
      if (!el) return;
      if (playingId === id && !el.paused) {
        el.pause();
        setPlayingId(null);
        return;
      }
      for (const [otherId, other] of audioRefs.current) {
        if (otherId !== id) {
          other.pause();
          other.currentTime = 0;
        }
      }
      el.loop = !!loopById[id];
      el.volume = volumeById[id] ?? 1;
      void el.play().then(() => setPlayingId(id)).catch(() => setPlayingId(null));
    },
    [loopById, playingId, volumeById],
  );

  const toggleLoop = useCallback((id: string) => {
    setLoopById((prev) => {
      const next = !prev[id];
      const el = audioRefs.current.get(id);
      if (el) el.loop = next;
      return {...prev, [id]: next};
    });
  }, []);

  const onVolume = useCallback((id: string, v: number) => {
    setVolumeById((prev) => ({...prev, [id]: v}));
    const el = audioRefs.current.get(id);
    if (el) el.volume = v;
  }, []);

  const endedHandler = useCallback((id: string) => {
    setPlayingId((p) => (p === id ? null : p));
  }, []);

  const empty = cues.length === 0;

  const headerSubtitle = useMemo(
    () =>
      empty
        ? 'Load audio files for your production. Playback is exclusive: one cue at a time.'
        : `${cues.length} cue${cues.length === 1 ? '' : 's'} loaded`,
    [cues.length, empty],
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-1 px-4 py-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Music className="h-7 w-7" aria-hidden />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">StageCue Audio Board</h1>
              <p className="text-sm text-zinc-400">{headerSubtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2 sm:pt-0">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-zinc-950 shadow hover:bg-amber-400">
              <Upload className="h-4 w-4" />
              Load cues
              <input
                type="file"
                accept="audio/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  onFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={stopAll}
              disabled={empty}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Square className="h-4 w-4" />
              All stop
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {empty ? (
          <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/40 px-6 py-16 text-center">
            <Volume2 className="mx-auto mb-4 h-10 w-10 text-zinc-600" />
            <p className="text-lg text-zinc-300">No cues yet</p>
            <p className="mt-2 max-w-md mx-auto text-sm text-zinc-500">
              Use <span className="text-zinc-300">Load cues</span> to add one or more audio files. Supported formats depend on your browser (typically MP3, WAV, Ogg).
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {cues.map((cue) => {
              const isPlaying = playingId === cue.id;
              const loop = !!loopById[cue.id];
              const vol = volumeById[cue.id] ?? 1;
              return (
                <li
                  key={cue.id}
                  className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-lg shadow-black/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-100">{cue.label}</p>
                      <p className="truncate text-xs text-zinc-500">{cue.fileName}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePlay(cue.id)}
                      className={`shrink-0 rounded-lg p-2.5 ${
                        isPlaying
                          ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                          : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                      }`}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                    </button>
                  </div>
                  <audio
                    ref={(el) => registerAudio(cue.id, el)}
                    src={cue.objectUrl}
                    preload="metadata"
                    onEnded={() => endedHandler(cue.id)}
                    loop={loop}
                  />
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex min-w-[140px] flex-1 items-center gap-2 text-sm text-zinc-400">
                      <Volume2 className="h-4 w-4 shrink-0" />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={vol}
                        onChange={(e) => onVolume(cue.id, Number(e.target.value))}
                        className="h-2 flex-1 accent-amber-500"
                      />
                      <span className="w-10 tabular-nums text-zinc-500">{Math.round(vol * 100)}%</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => toggleLoop(cue.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${
                        loop ? 'bg-amber-500/20 text-amber-300' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                      }`}
                    >
                      <Repeat className="h-4 w-4" />
                      Loop
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
