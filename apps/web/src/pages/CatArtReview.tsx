import { useEffect, useMemo, useRef, useState } from 'react';
import { EngineStore } from '@babylonjs/core/Engines/engineStore';
import { DEFAULT_MAP_CONFIG, type CatState, type CatStatus, type RoomState } from '@catcatcat/shared';
import { CharacterSprite } from '../core/CharacterSprite';
import { CatActionEffects } from '../core/CatActionEffects';
import { CAT_ACTIONS, DIRECTIONS, sampleCharacter, validateCharacter, type CatAction, type Direction } from '../core/characterAnimation';
import { CAT_HERO_IDS, preloadCatAssets, setCatQualityPreference, useCatCharacter, type CatHeroId, type CatQuality } from '../core/catAssets';
import { useAnimationClock, useReducedMotion } from '../core/animationClock';
import { CorePlayCanvas } from '../game/CorePlayCanvas';
import { HeroPortrait } from './HeroPortrait';
import './CatArtReview.css';

type ReviewTab = 'roster' | 'actions' | 'directions' | 'stress';
type Failure = 'none' | 'atlas' | 'silhouette';
const HERO_NAMES: Record<CatHeroId, string> = { orange: '橘猫', black: '黑猫', siamese: '暹罗', white: '白猫', gray: '俄罗斯蓝猫', calico: '三花' };
const initial = new URLSearchParams(window.location.search);
const colors = ['#e9a051', '#84b7ce', '#b2a3d8', '#de9bae', '#87b99c', '#dcb96b'];

type SampleProps = { heroId: CatHeroId; action: CatAction; direction: Direction; quality: CatQuality; playing: boolean; at: number; reduced: boolean; failure: Failure; debug: boolean; compact?: boolean };
function SpriteSample({ heroId, action, direction, quality, playing, at, reduced, failure, debug, compact = false }: SampleProps) {
  const { character, loading, failed, retry, quality: actualQuality } = useCatCharacter(heroId, 'game', quality);
  const clock = useAnimationClock();
  const playbackKey = `${heroId}:${action}:${direction}:${actualQuality}`;
  const started = useRef({ key: playbackKey, time: clock });
  if (started.current.key !== playbackKey) started.current = { key: playbackKey, time: clock };
  const elapsed = playing ? clock - started.current.time : at;
  const candidate = useMemo(() => failure === 'none' ? character : {
    ...character,
    textures: character.textures.map((texture, index) => ({ ...texture, src: `/__cat-art-review-missing__/${heroId}/atlas-${index}.webp` })),
    fallbackSrc: failure === 'silhouette' ? `/__cat-art-review-missing__/${heroId}/fallback.webp` : character.fallbackSrc,
  }, [character, failure, heroId]);
  const sample = sampleCharacter(candidate, action, direction, reduced ? 0 : elapsed);
  const artScale = (compact ? 134 : 172) / candidate.displayWidth;
  return <div className={`cat-review__sample${compact ? ' is-compact' : ''}`} data-review-hero={heroId} data-review-action={action} data-review-direction={direction}>
    <svg viewBox="0 0 240 230" role="img" aria-label={`${HERO_NAMES[heroId]} ${action} ${direction}`}>
      <path d="M24 196H216" stroke="#6b6d6255" strokeDasharray="3 5" />
      <g transform={`translate(120 196) scale(${artScale})`}>
        <CharacterSprite key={`${heroId}:${failure}:${actualQuality}`} character={candidate} action={action} direction={direction} time={elapsed} reducedMotion={reduced} debug={debug}/>
        <CatActionEffects action={action} time={elapsed} width={candidate.displayWidth} reducedMotion={reduced}/>
      </g>
    </svg>
    <div className="cat-review__sample-meta"><b>{compact ? action : `${HERO_NAMES[heroId]} · ${direction}`}</b><span>{actualQuality} · 帧 {sample.index + 1}{sample.done ? ' · 完成' : ''}</span></div>
    {sample.missing && <p className="cat-review__warning">{direction} → {sample.resolved} · 当前使用缺方向/动作回退</p>}
    {loading && <p>正在读取角色清单</p>}
    {failed && <button onClick={retry}>清单加载失败 · 重试</button>}
  </div>;
}

function ManifestNotes({ heroId }: { heroId: CatHeroId }) {
  const { manifest } = useCatCharacter(heroId);
  if (!manifest) return <p className="cat-review__note">等待清单加载。</p>;
  const validation = validateCharacter(manifest.game);
  return <details className="cat-review__manifest"><summary>{HERO_NAMES[heroId]} · {manifest.reviewStatus ?? '未登记状态'} · {manifest.game.textures.length} 张 1× 图集 · {validation.warnings.length} 项覆盖提醒</summary>
    <p>运行版本 {manifest.version}；逻辑画布 {manifest.game.logicalSize.width}²；脚底 {manifest.game.pivot.x}, {manifest.game.pivot.y}；2× {manifest.game2x ? '已登记' : '无资源'}。</p>
    {validation.warnings.length > 0 && <ul>{validation.warnings.slice(0, 24).map(warning => <li key={warning}>{warning}</li>)}</ul>}
    <a href={`/assets/cats/${heroId}/storybook-v1/manifest.json`} target="_blank" rel="noreferrer">查看完整 manifest、动作来源与覆盖记录</a>
  </details>;
}

function statusForAction(action: CatAction): CatStatus {
  if (action === 'Collect') return 'collecting';
  if (action === 'Play') return 'playing';
  if (action === 'Rob' || action === 'Hit') return 'fighting';
  if (action === 'Finish' || action === 'Victory' || action === 'Defeat') return 'finished';
  return 'moving';
}
function fixture(count: number, action: CatAction): RoomState {
  const spawns = Array.from({ length: count }, (_, i) => ({ id: `review-spawn-${i}`, x: 300 + i % 10 * 40, y: 225 + Math.floor(i / 10) * 40 }));
  const players = spawns.map((spawn, i) => ({ id: `review-cat-${i}`, nickname: `${HERO_NAMES[CAT_HERO_IDS[i % 6]]} ${i + 1}`, heroId: CAT_HERO_IDS[i % 6], color: colors[i % 6], spawnId: spawn.id, prepReady: true, ready: true, hasRoute: true, routeLength: 1000, fish: 100, finished: false, finishTime: null, rankSeed: i, avatarUrl: `/assets/cats/${CAT_HERO_IDS[i % 6]}/storybook-v1/portrait.webp`, heroName: HERO_NAMES[CAT_HERO_IDS[i % 6]], title: '', loadProgress: 100 }));
  const cats = players.map((player, i): CatState => ({ playerId: player.id, x: spawns[i].x, y: spawns[i].y, fish: 100, status: statusForAction(action), supplyId: null, playZoneId: null, pathProgress: 0, speedBoostPercent: 0, finished: false, finishTime: null }));
  return { roomId: 'local-cat-art-review', mapId: 'local-cat-art-review', mapName: '猫咪资产验收', width: 960, height: 640, maxPlayers: count, matchStartAt: count, phase: 'running', players, cats, config: DEFAULT_MAP_CONFIG, elements: { spawns, supplies: [], finish: { x: 480, y: 320 }, decors: [] } };
}
function StressWorld({ count, action, moving, mapEnabled }: { count: number; action: CatAction; moving: boolean; mapEnabled: boolean }) {
  const state = useMemo(() => {
    const result = fixture(count, action);
    if (!mapEnabled) result.elements.layout = { sprites: [], rivers: [] };
    return result;
  }, [count, action, mapEnabled]);
  const catsLiveRef = useRef<CatState[] | undefined>(state.cats);
  useEffect(() => {
    let frame = 0, started: number | undefined;
    const tick = (now: number) => {
      started ??= now;
      const t = moving ? (now - started) / 1000 : 0;
      catsLiveRef.current = state.cats!.map((cat, index) => {
        const phase = index * 2.39996 + t * (index % 2 ? .25 : -.21);
        const radius = 48 + index % 7 * 20;
        return { ...cat, x: 480 + Math.cos(phase) * radius, y: 320 + Math.sin(phase) * radius * .72, speedBoostPercent: action === 'Boost' ? Math.floor(t / 2) : 0, fish: action === 'Hit' ? 100 - Math.floor(t * 2) : cat.fish };
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state, moving, action]);
  return <div className="cat-review__world" data-review-stress-count={count}><CorePlayCanvas state={state} cats={state.cats} catsLiveRef={catsLiveRef} draftEnabled={false} mySpawnId="review-spawn-0" followPlayerId="review-cat-0" followEnabled={false}/></div>;
}

type PerformanceSample = { measuredAt: string; seconds: number; frameCount: number; rafFps: number; frameP95Ms: number; over33ms: number; engineFps: number | null; actors: number; visibleActors: number; textures: number; meshes: number; heapMiB: number | null; width: number; height: number; dpr: number };
function PerformancePanel({ runKey }: { runKey: string }) {
  const [sample, setSample] = useState<PerformanceSample>();
  const history = useRef<PerformanceSample[]>([]);
  useEffect(() => {
    history.current = []; setSample(undefined);
    let frame = 0, first = 0, previous = 0, lastReport = 0, frameCount = 0, slowFrames = 0;
    const intervals: number[] = [];
    const resetOnVisibility = () => { first = previous = lastReport = frameCount = slowFrames = 0; intervals.length = 0; setSample(undefined); };
    const tick = (now: number) => {
      if (document.hidden) { first = previous = lastReport = frameCount = slowFrames = 0; intervals.length = 0; frame = requestAnimationFrame(tick); return; }
      if (!first) first = previous = lastReport = now;
      else { const interval = now - previous; intervals.push(interval); if (intervals.length > 1800) intervals.shift(); if (interval > 33.4) slowFrames++; frameCount++; previous = now; }
      if (now - lastReport >= 1000 && intervals.length) {
        const sorted = [...intervals].sort((a, b) => a - b), elapsed = now - first;
        const engine = EngineStore.Instances.find(item => item.getRenderingCanvas()?.closest('.cat-review__world'));
        const actors = [...document.querySelectorAll<SVGGElement>('.cat-review__world [data-cat-id]')];
        const rect = document.querySelector('.cat-review__world')?.getBoundingClientRect();
        const visibleActors = actors.filter(actor => {
          const box = actor.getBoundingClientRect();
          return actor.style.opacity !== '0' && actor.style.visibility !== 'hidden' && (!rect || box.right >= rect.left && box.left <= rect.right && box.bottom >= rect.top && box.top <= rect.bottom);
        }).length;
        const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
        const measured = { measuredAt: new Date().toISOString(), seconds: Math.round(elapsed / 1000), frameCount, rafFps: intervals.length * 1000 / intervals.reduce((sum, value) => sum + value, 0), frameP95Ms: sorted[Math.floor((sorted.length - 1) * .95)], over33ms: slowFrames, engineFps: engine?.getFps() ?? null, actors: actors.length, visibleActors, textures: engine?.scenes.reduce((n, scene) => n + scene.textures.length, 0) ?? 0, meshes: engine?.scenes.reduce((n, scene) => n + scene.meshes.length, 0) ?? 0, heapMiB: memory ? memory.usedJSHeapSize / 1048576 : null, width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio };
        history.current.push(measured); setSample(measured); lastReport = now;
      }
      frame = requestAnimationFrame(tick);
    };
    document.addEventListener('visibilitychange', resetOnVisibility);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', resetOnVisibility); };
  }, [runKey]);
  function download() {
    const blob = new Blob([JSON.stringify({ scenario: runKey, userAgent: navigator.userAgent, samples: history.current }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = `cat-art-performance-${Date.now()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <aside className="cat-review__performance" aria-live="polite" data-review-performance={sample ? JSON.stringify(sample) : undefined}>
    <div><small>Babylon 实际渲染</small><b>{sample?.engineFps != null ? sample.engineFps.toFixed(1) : '—'} <em>FPS</em></b></div>
    <div><small>浏览器帧回调均值</small><b>{sample?.rafFps.toFixed(1) ?? '—'} <em>FPS</em></b></div>
    <div><small>95% 帧间隔</small><b>{sample?.frameP95Ms.toFixed(1) ?? '—'} <em>ms</em></b></div>
    <div><small>角色 / 可见角色</small><b>{sample?.actors ?? 0} / {sample?.visibleActors ?? 0}</b></div>
    <div><small>采样时长 / 慢帧</small><b>{sample?.seconds ?? 0}s / {sample?.over33ms ?? 0}</b></div>
    <button onClick={download} disabled={!sample}>下载实测 JSON</button>
    <p>这些数值读取浏览器真实帧时序与 Babylon 引擎计数；不是预设成绩。切换场景后重新采样，切到后台时重置采样。纹理 {sample?.textures ?? 0} · 网格 {sample?.meshes ?? 0} · JS堆 {sample?.heapMiB?.toFixed(1) ?? '不可读取'} MiB。SVG 图集由浏览器缓存，不计入 Babylon 纹理数。</p>
  </aside>;
}

export default function CatArtReview() {
  const [tab, setTab] = useState<ReviewTab>((['roster', 'actions', 'directions', 'stress'].includes(initial.get('tab') ?? '') ? initial.get('tab') : 'roster') as ReviewTab);
  const [heroId, setHeroId] = useState<CatHeroId>(CAT_HERO_IDS.includes(initial.get('hero') as CatHeroId) ? initial.get('hero') as CatHeroId : 'orange');
  const [action, setAction] = useState<CatAction>(CAT_ACTIONS.includes(initial.get('action') as CatAction) ? initial.get('action') as CatAction : 'Run');
  const [direction, setDirection] = useState<Direction>(DIRECTIONS.includes(initial.get('direction') as Direction) ? initial.get('direction') as Direction : 'SE');
  const [quality, setQuality] = useState<CatQuality>((['auto', '1x', '2x'].includes(initial.get('quality') ?? '') ? initial.get('quality') : 'auto') as CatQuality);
  const [playing, setPlaying] = useState(true), [at, setAt] = useState(0), [reduced, setReduced] = useState(initial.get('motion') === 'off');
  const [failure, setFailure] = useState<Failure>((['none', 'atlas', 'silhouette'].includes(initial.get('failure') ?? '') ? initial.get('failure') : 'none') as Failure);
  const [debug, setDebug] = useState(false), [count, setCount] = useState(Math.min(50, Math.max(1, Number(initial.get('count')) || 50)));
  const [mapEnabled, setMapEnabled] = useState(true), [loadStatus, setLoadStatus] = useState('开始预载六猫'), [revision, setRevision] = useState(0);
  const systemReduced = useReducedMotion();
  useEffect(() => { setCatQualityPreference(quality); return () => setCatQualityPreference('auto'); }, [quality]);
  useEffect(() => {
    let cancelled = false;
    void preloadCatAssets(CAT_HERO_IDS, 'game', (loaded, total) => { if (!cancelled) setLoadStatus(`对局图集 ${loaded}/${total}`); }).then(result => { if (!cancelled) setLoadStatus(result.failed.length ? `${result.failed.length} 个资源失败，可重试` : '六猫对局图集已解码'); });
    void preloadCatAssets(CAT_HERO_IDS, 'hero');
    return () => { cancelled = true; };
  }, [revision]);
  const common = { heroId, action, direction, quality, playing, at, reduced: reduced || systemReduced, failure, debug };
  const runKey = `${tab}:${count}:${action}:${quality}:${playing}:${mapEnabled}:${revision}`;
  return <main className="cat-review" data-cat-art-review="true">
    <header className="cat-review__header"><div><span>DEVELOPMENT ONLY · 2.5D CHARACTER REVIEW</span><h1>猫咪资产验收场</h1><p>使用正式 CharacterSprite、HeroPortrait 与 CorePlayCanvas。候选素材的方向回退与缺口保持可见。</p></div><a href="/hero-select">打开正式选猫页</a></header>
    <nav className="cat-review__tabs" aria-label="验收视图">{([['roster', '六猫总览'], ['actions', '16 个动作'], ['directions', '8 个方向'], ['stress', '50 猫实机场景']] as const).map(([key, text]) => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{text}</button>)}</nav>
    <section className="cat-review__controls" aria-label="验收控制">
      <label>角色<select value={heroId} onChange={event => setHeroId(event.target.value as CatHeroId)}>{CAT_HERO_IDS.map(id => <option key={id} value={id}>{HERO_NAMES[id]}</option>)}</select></label>
      <label>动作<select value={action} onChange={event => setAction(event.target.value as CatAction)}>{CAT_ACTIONS.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>方向<select value={direction} onChange={event => setDirection(event.target.value as Direction)}>{DIRECTIONS.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>图集规格<select value={quality} onChange={event => setQuality(event.target.value as CatQuality)}><option value="auto">自动 DPR</option><option value="1x">强制 1×</option><option value="2x">强制 2×</option></select></label>
      {tab !== 'stress' && <label>资源故障<select value={failure} onChange={event => setFailure(event.target.value as Failure)}><option value="none">正常</option><option value="atlas">图集 404 → 正式静态</option><option value="silhouette">图集+静态 404 → 剪影</option></select></label>}
      <button aria-pressed={playing} onClick={() => setPlaying(value => !value)}>{playing ? tab === 'stress' ? '暂停轨迹位移' : '暂停实机帧采样' : '继续播放'}</button>
      {tab !== 'stress' && <><label className="cat-review__check"><input type="checkbox" checked={reduced} onChange={event => setReduced(event.target.checked)}/>静态采样</label><label className="cat-review__check"><input type="checkbox" checked={debug} onChange={event => setDebug(event.target.checked)}/>脚底/裁切框</label></>}
      {tab === 'stress' && <><label>同屏数量<select value={count} onChange={event => setCount(Number(event.target.value))}>{[10, 25, 50].map(value => <option key={value}>{value}</option>)}</select></label><label className="cat-review__check"><input type="checkbox" checked={mapEnabled} onChange={event => setMapEnabled(event.target.checked)}/>实际地图物件</label></>}
      {!playing && tab !== 'stress' && <label className="cat-review__scrub">时间 {at} ms<input aria-label="动作时间" type="range" min="0" max="6000" step="40" value={at} onChange={event => setAt(Number(event.target.value))}/></label>}
    </section>
    <div className="cat-review__status"><span>{loadStatus} · DPR {window.devicePixelRatio.toFixed(2)} · 系统减少动态 {systemReduced ? '开启' : '关闭'}</span><button onClick={() => setRevision(value => value + 1)}>重新预载 / 重测</button></div>
    {tab === 'roster' && <section className="cat-review__roster">{CAT_HERO_IDS.map(id => <article key={id}><div className="cat-review__portrait"><HeroPortrait heroId={id} action={action} reducedMotion={reduced || systemReduced} label={`${HERO_NAMES[id]}选人立绘`}/></div><SpriteSample {...common} heroId={id}/><ManifestNotes heroId={id}/></article>)}</section>}
    {tab === 'actions' && <section className="cat-review__matrix">{CAT_ACTIONS.map(item => <SpriteSample {...common} key={`${heroId}:${item}`} action={item} compact/>)}</section>}
    {tab === 'directions' && <section className="cat-review__directions">{DIRECTIONS.map(item => <SpriteSample {...common} key={`${heroId}:${item}`} direction={item}/>)}</section>}
    {tab === 'stress' && <><PerformancePanel runKey={runKey}/><StressWorld key={`${count}:${mapEnabled}`} count={count} action={action} moving={playing} mapEnabled={mapEnabled}/><p className="cat-review__note">这是本地确定性测试轨迹，渲染使用正式地图与角色组件。Rob/Hit 等映射服务端状态，单帧和全部动作请在动作视图检查。地图右上/左上的「动态」开关以及系统减少动态偏好使用正式逻辑；控制栏静态采样只作用于资产视图。关闭「实际地图物件」用于定位角色开销，不代表完整地图性能。</p></>}
    {tab !== 'roster' && <ManifestNotes heroId={heroId}/>}<footer>验收页仅在 Vite 开发模式注册；生产构建不包含这个入口。必须按清单记录真实观感与帧率，不能把方向近邻回退算作完成八方向。</footer>
  </main>;
}
