import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { bgm } from '../audio/bgmController';
import { findTrack, tracksFor, type MusicChannel, type MusicTrack } from '../audio/musicCatalog';
import '../pages/figma-screens.css';

type Props = {
  open: boolean;
  channel: MusicChannel;
  selectedId: string;
  onClose: () => void;
  onConfirm: (trackId: string) => void;
};

export function MusicSelectModal({ open, channel, selectedId, onClose, onConfirm }: Props) {
  const reduced = useReducedMotion();
  const tracks = tracksFor(channel);
  const [pick, setPick] = useState(selectedId);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [durations, setDurations] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setPick(selectedId);
    setPreviewId(null);
  }, [open, selectedId, channel]);

  useEffect(() => {
    if (!open) {
      bgm.stopPreview();
      setPreviewId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const list = tracksFor(channel);
    list.forEach((t) => {
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.src = t.src;
      audio.onloadedmetadata = () => {
        if (cancelled || !Number.isFinite(audio.duration)) return;
        setDurations((prev) => ({ ...prev, [t.id]: formatDuration(audio.duration) }));
      };
    });
    return () => {
      cancelled = true;
    };
  }, [open, channel]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      setPreviewId(bgm.getPreviewingId());
    }, 300);
    return () => window.clearInterval(id);
  }, [open]);

  const title = channel === 'home' ? '选择背景音乐' : '选择对战音乐';
  const tip =
    channel === 'home' ? '已启用的音乐将在大厅循环播放' : '已选择的音乐将在对战时循环播放';

  async function togglePreview(track: MusicTrack, e: React.MouseEvent) {
    e.stopPropagation();
    await bgm.previewTrack(channel, track.id);
    setPreviewId(bgm.getPreviewingId());
  }

  function confirm() {
    bgm.stopPreview();
    onConfirm(pick);
    onClose();
  }

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="music-modal"
          data-name={channel === 'home' ? 'music-select-modal' : 'battle-music-select-modal'}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.button
            type="button"
            className="music-modal__scrim"
            aria-label="关闭"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="music-modal__card"
            initial={reduced ? false : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          >
            <header className="music-modal__head">
              <div className="music-modal__title">
                <span aria-hidden>🐾</span>
                <h2>{title}</h2>
              </div>
              <button type="button" className="music-modal__close" aria-label="关闭" onClick={onClose}>
                <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg" alt="" width={12} height={12} />
              </button>
            </header>

            <div className="music-modal__list">
              {tracks.map((track) => {
                const selected = pick === track.id;
                const playing = previewId === track.id;
                return (
                  <div
                    key={track.id}
                    className={`music-track${selected ? ' is-selected' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setPick(track.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPick(track.id);
                      }
                    }}
                  >
                    <button
                      type="button"
                      className={`music-track__play${playing ? ' is-playing' : ''}`}
                      aria-label={playing ? '暂停试听' : '试听'}
                      onClick={(e) => void togglePreview(track, e)}
                    >
                      <img
                        src={playing ? 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-pause.svg' : 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-play.svg'}
                        alt=""
                        width={14}
                        height={14}
                      />
                    </button>
                    <span className="music-track__info">
                      <strong>🎵 {track.title}</strong>
                      <span>{track.desc}</span>
                    </span>
                    <span className="music-track__dur">
                      {durations[track.id] ?? findTrack(channel, track.id)?.duration ?? '—'}
                    </span>
                    <span className={`music-track__radio${selected ? ' is-on' : ''}`} aria-hidden>
                      {selected ? (
                        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-check.svg" alt="" width={10} height={10} />
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>

            <footer className="music-modal__foot">
              <button type="button" className="music-modal__submit" onClick={confirm}>
                确认选择
              </button>
              <p>{tip}</p>
            </footer>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

function formatDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
