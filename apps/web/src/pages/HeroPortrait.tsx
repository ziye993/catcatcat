import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'motion/react';
import { getCatAsset, getLoadedCatImage, loadCatImage, useCatCharacter } from '../core/catAssets';
import { sampleCharacter } from '../core/characterAnimation';
import './hero-portrait.css';

type Props = {
  heroId?: string | null;
  action?: string;
  entrance?: boolean;
  className?: string;
  label?: string;
  stage?: boolean;
  reducedMotion?: boolean;
  onReady?: () => void;
  onComplete?: (action: string) => void;
};

/** The selection and results share the same authored character and foot pivot. */
export function HeroPortrait({
  heroId,
  action = 'Idle',
  entrance = false,
  className = '',
  label = '猫咪伙伴',
  stage = true,
  reducedMotion = false,
  onReady,
  onComplete,
}: Props) {
  const systemReduced = useReducedMotion();
  const reduced = reducedMotion || !!systemReduced;
  const { character, manifest, retry } = useCatCharacter(heroId ?? 'orange', 'hero');
  const asset = getCatAsset(heroId ?? 'orange');
  const canvas = useRef<HTMLCanvasElement>(null);
  const shadow = useRef<HTMLSpanElement>(null);
  const onReadyRef = useRef(onReady);
  const onCompleteRef = useRef(onComplete);
  const [loaded, setLoaded] = useState<{ key: string; images: Map<string, HTMLImageElement> } | null>(null);
  const [paintedKey, setPaintedKey] = useState('');
  const [failedFallbackHero, setFailedFallbackHero] = useState('');
  onReadyRef.current = onReady;
  onCompleteRef.current = onComplete;

  const initialAction = !reduced && entrance && action === 'Idle' && character.clips.Entrance ? 'Entrance' : action;
  const textureSources = useMemo(() => {
    const indices = new Set<number>();
    for (const name of initialAction === 'Entrance' ? ['Entrance', 'Idle'] : [initialAction]) {
      const clip = character.clips[name] ?? character.clips.Idle ?? character.clips.idle;
      for (const direction of Object.values(clip?.directions ?? {})) {
        direction?.frames?.forEach((frame) => indices.add(frame.texture));
      }
    }
    return [...indices].map((index) => character.textures[index].src);
  }, [character, initialAction]);
  const resourceKey = `${asset.heroId}:${character.version}:${textureSources.join('|')}`;
  const renderKey = `${resourceKey}:${initialAction}:${reduced}`;
  const ready = paintedKey === renderKey;
  const images = useMemo(() => {
    if (loaded?.key === resourceKey) return loaded.images;
    const cached = textureSources.map((src) => [src, getLoadedCatImage(src)] as const);
    return cached.every(([, img]) => !!img) ? new Map(cached as [string, HTMLImageElement][]) : null;
  }, [loaded, resourceKey, textureSources]);

  useEffect(() => {
    const reconnect = () => {
      setLoaded(null);
      setFailedFallbackHero('');
      retry();
    };
    window.addEventListener('online', reconnect);
    return () => window.removeEventListener('online', reconnect);
  }, [retry]);

  useEffect(() => {
    let cancelled = false;
    if (textureSources.every((src) => !!getLoadedCatImage(src))) return;
    Promise.allSettled(textureSources.map((src) => loadCatImage(src)))
      .then((results) => {
        if (cancelled) return;
        const decoded = new Map<string, HTMLImageElement>();
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') decoded.set(textureSources[index], result.value);
        });
        setLoaded({ key: resourceKey, images: decoded });
      });
    return () => { cancelled = true; };
  }, [resourceKey, textureSources]);

  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el || !character || !images) return;
    const context = el.getContext('2d');
    if (!context) return;
    let raf = 0;
    let elapsed = 0;
    let lastTime: number | null = null;
    let currentAction = initialAction;
    let firstDraw = true;
    let lastFrameKey = '';
    const completed = new Set<string>();

    const complete = (name: string) => {
      if (completed.has(name)) return;
      completed.add(name);
      onCompleteRef.current?.(name);
    };

    const paint = () => {
      let sample = sampleCharacter(character, currentAction, 'S', elapsed);
      if (sample.done) complete(currentAction);
      if (currentAction === 'Entrance' && sample.done) {
        currentAction = 'Idle';
        elapsed = 0;
        sample = sampleCharacter(character, currentAction, 'S', elapsed);
      }
      const { frame, mirror } = sample;
      const lift = reduced ? 0 : Math.max(0, frame.lift ?? 0);
      const img = images.get(character.textures[frame.texture].src);
      if (!img) {
        setPaintedKey('');
        return true;
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(el.clientWidth * ratio));
      const height = Math.max(1, Math.round(width * character.logicalSize.height / character.logicalSize.width));
      const frameKey = `${currentAction}:${frame.texture}:${sample.index}:${mirror}:${width}:${height}`;
      if (frameKey === lastFrameKey) return sample.done;
      lastFrameKey = frameKey;
      if (el.width !== width || el.height !== height) {
        el.width = width;
        el.height = height;
      }
      context.clearRect(0, 0, width, height);
      context.save();
      context.scale(width / character.logicalSize.width, height / character.logicalSize.height);
      if (mirror) {
        context.translate(character.pivot.x * 2, 0);
        context.scale(-1, 1);
      }
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(img, frame.rect.x, frame.rect.y, frame.rect.w, frame.rect.h,
        frame.trimOffset.x, frame.trimOffset.y - lift, frame.rect.w, frame.rect.h);
      context.restore();
      if (shadow.current) {
        const heightRatio = lift / character.logicalSize.height;
        shadow.current.style.transform = `scale(${1 - Math.min(.3, heightRatio * 3)})`;
        shadow.current.style.opacity = String(1 - Math.min(.45, heightRatio * 4));
      }
      el.dataset.action = currentAction;
      el.dataset.frame = String(sample.index);
      if (firstDraw) {
        firstDraw = false;
        setPaintedKey(renderKey);
        onReadyRef.current?.();
        if (reduced && action !== 'Idle') complete(action);
      }
      return sample.done;
    };

    const tick = (now: number) => {
      if (lastTime != null) elapsed += Math.min(now - lastTime, 80);
      lastTime = now;
      const done = paint();
      if (!reduced && !done && !document.hidden) raf = window.requestAnimationFrame(tick);
    };
    const visibility = () => {
      window.cancelAnimationFrame(raf);
      lastTime = null;
      if (!document.hidden && !reduced) raf = window.requestAnimationFrame(tick);
    };
    const observer = new ResizeObserver(paint);
    observer.observe(el);
    document.addEventListener('visibilitychange', visibility);
    paint();
    if (!reduced && !document.hidden) raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [action, character, images, initialAction, reduced, renderKey]);

  const style = character ? {
    '--hero-ground': `${100 * (1 - character.pivot.y / character.logicalSize.height)}%`,
    aspectRatio: `${character.logicalSize.width} / ${character.logicalSize.height}`,
  } as CSSProperties : undefined;
  const fallback = failedFallbackHero === asset.heroId ? (manifest?.silhouette || asset.silhouette) : (manifest?.fallback || asset.fallback);

  return (
    <div className={`hero-portrait${stage ? ' hero-portrait--stage' : ''}${ready ? ' is-ready' : ''}${reduced ? ' is-still' : ''} ${className}`}
      role="img" aria-label={label} data-hero-id={asset.heroId} data-action={action} style={style}>
      {stage && <><span className="hero-portrait__stage" /><span ref={shadow} className="hero-portrait__shadow" /></>}
      {!ready && <img key={asset.heroId} className="hero-portrait__fallback" src={fallback} alt="" onError={() => setFailedFallbackHero(asset.heroId)} />}
      <canvas ref={canvas} className="hero-portrait__canvas" aria-hidden />
      {stage && !reduced && <span className="hero-portrait__motes" aria-hidden><i /><i /><i /><i /></span>}
    </div>
  );
}
