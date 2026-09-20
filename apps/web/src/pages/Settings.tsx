import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { findTrack } from '../audio/musicCatalog';
import { bgm } from '../audio/bgmController';
import {
  loadSettings,
  saveSettings,
  type GameSettings,
} from '../audio/settingsStore';
import { navForward } from '../motion/pageTransitions';
import { LegalModal, type LegalKind } from '../ui/LegalModal';
import { MusicSelectModal } from '../ui/MusicSelectModal';
import './meta.css';

type TabId = 'sound' | 'display' | 'notify' | 'about';
type MusicModalKind = 'home' | 'battle' | null;

const TABS: { id: TabId; icon: string; label: string }[] = [
  { id: 'sound', icon: '🔊', label: '声音与音效' },
  { id: 'display', icon: '🎮', label: '画面与显示' },
  { id: 'notify', icon: '🔔', label: '系统通知' },
  { id: 'about', icon: 'ℹ️', label: '语言与关于' },
];

export function Settings() {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<TabId>('sound');
  const [s, setS] = useState<GameSettings>(loadSettings);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const [musicModal, setMusicModal] = useState<MusicModalKind>(null);

  function patch(next: Partial<GameSettings>) {
    setS(saveSettings(next));
    if (next.bgm !== undefined || next.volume !== undefined || next.homeTrackId || next.battleTrackId) {
      bgm.unlock();
    }
  }

  const homeTrack = findTrack('home', s.homeTrackId);
  const battleTrack = findTrack('battle', s.battleTrackId);

  const title = useMemo(() => {
    switch (tab) {
      case 'sound':
        return '声音与设置';
      case 'display':
        return '画面与显示';
      case 'notify':
        return '系统通知';
      default:
        return '语言与关于';
    }
  }, [tab]);

  return (
    <motion.div
      className="settings-page"
      data-name="settings-page"
      variants={reduced ? undefined : navForward}
      initial="initial"
      animate="animate"
    >
      <div className="settings-page__bg" aria-hidden>
        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/hall-background.png" alt="" />
      </div>

      <header className="settings-top">
        <Link className="meta-back" to="/">
          <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-arrow-left.svg" alt="" width={16} height={16} />
          返回大厅
        </Link>
        <h1>
          <span aria-hidden>🐾</span> 猫猫来了 <span aria-hidden>🐾</span>
        </h1>
        <span className="meta-spacer-wide" aria-hidden />
      </header>

      <div className="settings-workspace">
        <div className="settings-card">
          <aside className="settings-side">
            <div className="settings-side__head">游戏设置</div>
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`settings-tab${tab === t.id ? ' is-active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                <span aria-hidden>{t.icon}</span>
                <span>{t.label}</span>
                {tab === t.id ? (
                  <span className="settings-tab__paw" aria-hidden>
                    🐾
                  </span>
                ) : null}
              </button>
            ))}
            <div className="settings-side__stamp">
              <span aria-hidden>🏠</span> Cozy Cat Club
            </div>
          </aside>

          <section className="settings-content">
            <div className="settings-content__head">
              <h2>{title}</h2>
              <span aria-hidden>⚙️</span>
            </div>

            <div className="settings-scroll">
              {tab === 'sound' && (
                <div className="settings-group">
                  <p className="settings-group__title">音效设置 / SOUNDS</p>
                  <SettingRow
                    label="背景音乐"
                    desc="开启或关闭大厅和赛道中的背景音乐"
                    control={
                      <button
                        type="button"
                        className={`ui-toggle${s.bgm ? ' is-on' : ''}`}
                        aria-pressed={s.bgm}
                        onClick={() => patch({ bgm: !s.bgm })}
                      />
                    }
                  />
                  <SettingRow
                    label="选择背景音乐"
                    desc={`当前: 🎵 ${homeTrack?.title ?? '未选择'}`}
                    control={
                      <button
                        type="button"
                        className="settings-music-btn"
                        data-name="music-select-btn"
                        aria-label="选择背景音乐"
                        onClick={() => setMusicModal('home')}
                      >
                        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-chevron-right.svg" alt="" width={12} height={12} />
                      </button>
                    }
                  />
                  <SettingRow
                    label="选择对战音乐"
                    desc={`当前: 🎵 ${battleTrack?.title ?? '未选择'}`}
                    control={
                      <button
                        type="button"
                        className="settings-music-btn"
                        data-name="battle-music-select-btn"
                        aria-label="选择对战音乐"
                        onClick={() => setMusicModal('battle')}
                      >
                        <img src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-chevron-right.svg" alt="" width={12} height={12} />
                      </button>
                    }
                  />
                  <SettingRow
                    label="游戏音效"
                    desc="漂移、道具使用、以及猫猫叫声的音效"
                    control={
                      <button
                        type="button"
                        className={`ui-toggle${s.sfx ? ' is-on' : ''}`}
                        aria-pressed={s.sfx}
                        onClick={() => patch({ sfx: !s.sfx })}
                      />
                    }
                  />
                  <SettingRow
                    label="主音量大小"
                    desc="调整全局声音大小"
                    control={
                      <div className="settings-slider">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={s.volume}
                          onChange={(e) => patch({ volume: Number(e.target.value) })}
                          aria-label="主音量"
                        />
                        <span>{s.volume}%</span>
                      </div>
                    }
                  />
                </div>
              )}

              {tab === 'display' && (
                <div className="settings-group">
                  <p className="settings-group__title">画面设置 / DISPLAY</p>
                  <SettingRow
                    label="动画效果"
                    desc="开启赛道中的落叶、气泡等动态环境细节"
                    control={
                      <button
                        type="button"
                        className={`ui-toggle${s.anim ? ' is-on' : ''}`}
                        aria-pressed={s.anim}
                        onClick={() => patch({ anim: !s.anim })}
                      />
                    }
                  />
                  <SettingRow
                    label="画面渲染质量"
                    desc="选择适合您设备的画质"
                    control={
                      <div className="settings-seg" role="group" aria-label="画质">
                        {(
                          [
                            ['low', '低'],
                            ['mid', '中'],
                            ['high', '高'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            className={s.quality === id ? 'is-active' : ''}
                            onClick={() => patch({ quality: id })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    }
                  />
                </div>
              )}

              {tab === 'notify' && (
                <div className="settings-group">
                  <p className="settings-group__title">通知设置 / NOTIFICATIONS</p>
                  <SettingRow
                    label="游戏邀请通知"
                    desc="接收好友发来的房间对局邀请"
                    control={
                      <button
                        type="button"
                        className={`ui-toggle${s.inviteNotify ? ' is-on' : ''}`}
                        aria-pressed={s.inviteNotify}
                        onClick={() => patch({ inviteNotify: !s.inviteNotify })}
                      />
                    }
                  />
                  <SettingRow
                    label="活动通知"
                    desc="接收限时猫咪活动和福利预告消息"
                    control={
                      <button
                        type="button"
                        className={`ui-toggle${s.eventNotify ? ' is-on' : ''}`}
                        aria-pressed={s.eventNotify}
                        onClick={() => patch({ eventNotify: !s.eventNotify })}
                      />
                    }
                  />
                </div>
              )}

              {tab === 'about' && (
                <>
                  <div className="settings-group">
                    <p className="settings-group__title">通用选项 / SYSTEM</p>
                    <SettingRow
                      label="语言设置 (Language)"
                      desc="选择游戏界面的显示语言"
                      control={
                        <button type="button" className="settings-select">
                          简体中文
                          <img
                            src="https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-chevron-right.svg"
                            alt=""
                            width={12}
                            height={12}
                          />
                        </button>
                      }
                    />
                  </div>
                  <div className="settings-group">
                    <p className="settings-group__title">关于游戏 / ABOUT</p>
                    <SettingRow
                      label="游戏版本"
                      desc="当前最新运行版本"
                      control={<span className="settings-version">版本 1.0.0</span>}
                    />
                    <SettingRow
                      label="法律协议"
                      desc="阅读和查阅用户使用政策"
                      control={
                        <span className="settings-links">
                          <button type="button" onClick={() => setLegal('agreement')}>
                            用户协议
                          </button>
                          <span>|</span>
                          <button type="button" onClick={() => setLegal('privacy')}>
                            隐私政策
                          </button>
                        </span>
                      }
                    />
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      <footer className="settings-footer">
        猫猫来了 © 2026 Cozy Cat Racing Party. All rights reserved.
      </footer>

      <LegalModal open={legal !== null} kind={legal ?? 'agreement'} onClose={() => setLegal(null)} />
      <MusicSelectModal
        open={musicModal === 'home'}
        channel="home"
        selectedId={s.homeTrackId}
        onClose={() => setMusicModal(null)}
        onConfirm={(trackId) => patch({ homeTrackId: trackId })}
      />
      <MusicSelectModal
        open={musicModal === 'battle'}
        channel="battle"
        selectedId={s.battleTrackId}
        onClose={() => setMusicModal(null)}
        onConfirm={(trackId) => patch({ battleTrackId: trackId })}
      />
    </motion.div>
  );
}

function SettingRow({
  label,
  desc,
  control,
}: {
  label: string;
  desc: string;
  control: React.ReactNode;
}) {
  return (
    <div className="settings-row">
      <div className="settings-row__label">
        <strong>{label}</strong>
        <span>{desc}</span>
      </div>
      <div className="settings-row__control">{control}</div>
    </div>
  );
}
