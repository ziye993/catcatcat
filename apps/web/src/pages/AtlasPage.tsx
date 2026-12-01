import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ATLAS_CATEGORIES,
  ATLAS_CATEGORY_LABELS,
  FACING_8,
  VEHICLE_TRANSITION_ANIMS,
  VEHICLE_TRANSITION_LABELS,
  canOpenAtlasEntry,
  canonicalizeFixedAnims,
  isAtlasCoverOnly,
  resolveFacingUrl,
  resolveAtlasDisplayArt,
  type AtlasCategory,
  type AtlasCustomAnim,
  type AtlasEntry,
  type AtlasAssetVersions,
  type FacingDeg,
} from '@catcatcat/shared';
import {
  activateAtlasAssetVersion,
  createAtlasEntry,
  deleteAtlasEntry,
  fetchAtlasEntries,
  updateAtlasEntry,
  replaceAtlasAsset,
} from '../api';
import './atlas.css';

const TOKEN_KEY = 'cat_admin_token';
const ADMIN_ICON = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/admin';
const FACING_COMPASS: Record<FacingDeg, string> = {
  0: 'N',
  45: 'NE',
  90: 'E',
  135: 'SE',
  180: 'S',
  225: 'SW',
  270: 'W',
  315: 'NW',
};

type EditorSection = 'cover' | 'idle' | 'facing' | 'facingMove' | 'custom' | 'vehicle' | string;

function isVideoUrl(url: string): boolean {
  return /\.(mp4|webm)(?:$|[?#])/i.test(url);
}

function MediaPreview({ src }: { src?: string }) {
  if (!src) return <span className="atlas-preview-empty">空</span>;
  return isVideoUrl(src) ? <video src={src} muted playsInline loop autoPlay /> : <img src={src} alt="" />;
}

function previewSrc(entry: AtlasEntry): string | undefined {
  return (
    entry.coverUrl ||
    entry.fixedAnims.idle ||
    resolveFacingUrl(entry.facing8, 180, undefined) ||
    entry.customAnims[0]?.url
  );
}

function entryReady(entry: AtlasEntry): boolean {
  return Boolean(previewSrc(entry));
}

function AtlasHeader({
  title,
  backLabel,
  onBack,
}: {
  title: string;
  backLabel: string;
  onBack: () => void;
}) {
  return (
    <div className="atlas-bar">
      <div className="atlas-bar-left">
        <button type="button" className="atlas-back" onClick={onBack}>
          <img src={`${ADMIN_ICON}/icon-arrow-left-atlas.svg`} alt="" />
          {backLabel}
        </button>
        <h1 className="atlas-title">{title}</h1>
      </div>
      <div className="atlas-bar-right">
        <div className="atlas-user-pill">
          <span className="atlas-user-avatar">🐾</span>
          管理员猫喵
        </div>
      </div>
    </div>
  );
}

function useAssetUpload(
  token: string,
  entryId: string,
  slot: string,
  onUploaded: (entry: AtlasEntry) => void,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const res = await replaceAtlasAsset(token, entryId, slot, file);
      onUploaded(res.entry);
      if (res.cleanupFailed) setErr(`资源已更新，但有 ${res.cleanupFailed} 个旧文件清理失败`);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : '上传失败');
    } finally {
      setBusy(false);
    }
  }

  async function restore(url: string) {
    setBusy(true);
    setErr('');
    try {
      const res = await activateAtlasAssetVersion(token, entryId, slot, url);
      onUploaded(res.entry);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : '切换版本失败');
    } finally {
      setBusy(false);
    }
  }

  return { inputRef, busy, err, onFile, restore };
}

function VersionList({
  slot,
  versions,
  busy,
  onRestore,
}: {
  slot: string;
  versions: AtlasAssetVersions;
  busy: boolean;
  onRestore: (url: string) => void;
}) {
  const items = versions[slot] ?? [];
  if (!items.length) return null;
  return (
    <div className="atlas-versions">
      {items.map((item, index) => (
        <div key={item.url} className="atlas-version-row">
          <a href={item.url} target="_blank" rel="noreferrer">
            {index === 0 ? '当前' : `历史 ${index}`} · {new Date(item.uploadedAt).toLocaleString()}
          </a>
          {index > 0 ? (
            <button type="button" disabled={busy} onClick={() => onRestore(item.url)}>
              设为当前
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function DirSlot({
  label,
  value,
  token,
  entryId,
  slot,
  versions,
  onUploaded,
  onChange,
  accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml',
}: {
  label: string;
  value?: string;
  token: string;
  entryId: string;
  slot: string;
  versions: AtlasAssetVersions;
  onUploaded: (entry: AtlasEntry) => void;
  onChange: (url: string | undefined) => void;
  accept?: string;
}) {
  const { inputRef, busy, err, onFile } = useAssetUpload(token, entryId, slot, onUploaded);
  return (
    <div className="atlas-dir">
      <button
        type="button"
        className={value ? 'atlas-dir-box' : 'atlas-dir-box empty'}
        disabled={busy || !token}
        onClick={() => inputRef.current?.click()}
        title={value ? `${label} · 点击替换` : `${label} · 点击上传`}
      >
        {value ? <MediaPreview src={value} /> : <img src={`${ADMIN_ICON}/icon-plus-slot.svg`} alt="" />}
      </button>
      <span>{label}</span>
      {value ? (
        <button type="button" className="atlas-link" onClick={() => onChange(undefined)}>
          清除
        </button>
      ) : null}
      {err ? <div className="atlas-error">{err}</div> : null}
      <input ref={inputRef} type="file" accept={accept} hidden onChange={(ev) => void onFile(ev)} />
    </div>
  );
}

function FacingRow({
  title,
  hint,
  map,
  onChange,
  token,
  entryId,
  slotPrefix,
  versions,
  onUploaded,
}: {
  title: string;
  hint: string;
  map: Partial<Record<FacingDeg, string>>;
  onChange: (next: Partial<Record<FacingDeg, string>>) => void;
  token: string;
  entryId: string;
  slotPrefix: 'facing' | 'facingIdle' | 'facingMove' | 'facingOcean' | 'facingSwim' | 'facingBoat';
  versions: AtlasAssetVersions;
  onUploaded: (entry: AtlasEntry) => void;
}) {
  return (
    <section>
      <div className="atlas-section-head">
        <h3>{title}</h3>
        <p>{hint}</p>
      </div>
      <div className="atlas-facing-grid">
        {FACING_8.map((deg) => (
          <DirSlot
            key={deg}
            label={FACING_COMPASS[deg]}
            value={map[deg]}
            token={token}
            entryId={entryId}
            slot={`${slotPrefix}:${deg}`}
            versions={versions}
            onUploaded={onUploaded}
            onChange={(url) => {
              const next = { ...map };
              if (url) next[deg] = url;
              else delete next[deg];
              onChange(next);
            }}
            accept={
              slotPrefix === 'facing'
                ? 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
                : 'image/gif,image/webp,image/png,image/jpeg,image/svg+xml,video/mp4,video/webm'
            }
          />
        ))}
      </div>
    </section>
  );
}

function AtlasEditor({
  entry,
  token,
  onClose,
  onSaved,
  onDeleted,
}: {
  entry: AtlasEntry;
  token: string;
  onClose: () => void;
  onSaved: (entry: AtlasEntry) => void;
  onDeleted: (id: string) => void;
}) {
  const [draft, setDraft] = useState<AtlasEntry>({
    ...entry,
    facing8: { ...entry.facing8 },
    facing8Idle: { ...(entry.facing8Idle ?? {}) },
    facing8Move: { ...entry.facing8Move },
    facing8Ocean: { ...(entry.facing8Ocean ?? {}) },
    facing8Swim: { ...(entry.facing8Swim ?? {}) },
    facing8Boat: { ...(entry.facing8Boat ?? {}) },
    fixedAnims: canonicalizeFixedAnims({ ...entry.fixedAnims }),
    customAnims: entry.customAnims.map((a) => ({ ...a })),
    assetVersions: Object.fromEntries(
      Object.entries(entry.assetVersions).map(([slot, versions]) => [slot, versions.map((item) => ({ ...item }))]),
    ),
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [section, setSection] = useState<EditorSection>('cover');
  const coverUpload = useAssetUpload(token, entry.id, 'cover', applyUploaded);
  const modelUpload = useAssetUpload(token, entry.id, 'model', applyUploaded);
  const isCharacter = entry.category === 'character';
  const coverOnly = isAtlasCoverOnly(entry.category);
  const title = isCharacter
    ? '🐾 角色图鉴详情与编辑 (Character Codex Edit)'
    : coverOnly
      ? entry.category === 'foundation'
        ? '🐾 地基图鉴详情与编辑'
        : '🐾 线路图鉴详情与编辑'
      : '🐾 建筑图鉴详情与编辑 (Building Codex Edit)';

  function applyUploaded(uploaded: AtlasEntry) {
    setDraft((current) => ({
      ...current,
      coverUrl: uploaded.coverUrl,
      facing8: { ...uploaded.facing8 },
      facing8Idle: { ...(uploaded.facing8Idle ?? {}) },
      facing8Move: { ...uploaded.facing8Move },
      facing8Ocean: { ...(uploaded.facing8Ocean ?? {}) },
      facing8Swim: { ...(uploaded.facing8Swim ?? {}) },
      facing8Boat: { ...(uploaded.facing8Boat ?? {}) },
      fixedAnims: canonicalizeFixedAnims({ ...uploaded.fixedAnims }),
      customAnims: uploaded.customAnims.map((item) => ({ ...item })),
      assetVersions: uploaded.assetVersions,
    }));
    onSaved(uploaded);
  }

  function patchCustom(index: number, patch: Partial<AtlasCustomAnim>) {
    setDraft((d) => ({
      ...d,
      customAnims: d.customAnims.map((a, i) => (i === index ? { ...a, ...patch } : a)),
    }));
  }

  async function save() {
    setError('');
    if (coverOnly) {
      setSaving(true);
      try {
        const saved = await updateAtlasEntry(token, entry.id, { coverUrl: draft.coverUrl });
        onSaved(saved);
        onClose();
      } catch (e) {
        setError(e instanceof Error ? e.message : '保存失败');
      } finally {
        setSaving(false);
      }
      return;
    }
    const code = draft.code.trim();
    const name = draft.name.trim();
    if (!name) {
      setError('请填写名称');
      return;
    }
    if (!/^[a-z][a-z0-9_]*$/i.test(code)) {
      setError('代码需为英文/数字/下划线，且以字母开头');
      return;
    }
    for (const anim of draft.customAnims) {
      if (!/^[a-z][a-z0-9_-]*$/i.test(anim.code.trim())) {
        setError(`自定义动画代码不合法：${anim.code || '(空)'}`);
        return;
      }
    }
    setSaving(true);
    try {
      const saved = await updateAtlasEntry(token, entry.id, {
        name,
        code,
        coverUrl: draft.coverUrl,
        canInteract: draft.canInteract,
        facing8: draft.facing8,
        facing8Idle: draft.facing8Idle,
        facing8Move: draft.facing8Move,
        facing8Ocean: draft.facing8Ocean,
        facing8Swim: draft.facing8Swim,
        facing8Boat: draft.facing8Boat,
        fixedAnims: draft.fixedAnims,
        customAnims: draft.customAnims.map((a) => ({
          code: a.code.trim(),
          name: a.name.trim() || a.code.trim(),
          url: a.url,
        })),
      });
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`删除「${entry.name}」？选人/地图摆放会同步变化。`)) return;
    try {
      await deleteAtlasEntry(token, entry.id);
      onDeleted(entry.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除失败');
    }
  }

  const nameLabel =
    entry.category === 'character'
      ? '角色名称'
      : entry.category === 'foundation'
        ? '地基名称'
        : entry.category === 'route'
          ? '线路名称'
          : '建筑名称';

  const navItems: { id: EditorSection; label: string; warn?: boolean }[] = coverOnly
    ? [{ id: 'cover', label: '🖼️ 封面' }]
    : isCharacter
      ? [
          { id: 'cover', label: '🖼️ 封面' },
          { id: 'select_background', label: '🌅 选人背景' },
          { id: 'select_subject', label: '🐈 选人主体', warn: !draft.fixedAnims.select_subject },
          { id: 'idle', label: '⏳ 待机动画', warn: !draft.fixedAnims.idle },
          { id: 'entrance', label: '🚪 入场动画', warn: !draft.fixedAnims.entrance },
          { id: 'land_move', label: '🏃 奔跑', warn: !Object.values(draft.facing8Move).some(Boolean) },
          { id: 'ocean_move', label: '✈️ 飞机移动', warn: !Object.values(draft.facing8Ocean ?? {}).some(Boolean) },
          { id: 'swim', label: '🏊 游泳', warn: !Object.values(draft.facing8Swim ?? {}).some(Boolean) },
          { id: 'boat_move', label: '🚢 船舶移动', warn: !Object.values(draft.facing8Boat ?? {}).some(Boolean) },
          { id: 'vehicle', label: '🔀 载具更换动画' },
          { id: 'facing', label: '🔄 八面静帧' },
          { id: 'custom', label: '🎬 自定义动画', warn: draft.customAnims.some((a) => !a.url) },
        ]
      : [
          { id: 'cover', label: '🖼️ 封面 (Cover)' },
          { id: 'facing', label: '🔄 八面朝向 (8-Directions)' },
          { id: 'custom', label: '🎬 自定义动画 (Custom)', warn: draft.customAnims.some((a) => !a.url) },
        ];

  if(!coverOnly)navItems.splice(1,0,{id:'model',label:'🧊 模型上传'});
  const characterHeroPreview = section === 'cover' || section === 'select_background' || section === 'select_subject' || section === 'idle' || section === 'entrance';
  const showHeroPreview = section!=='model'&&(!isCharacter || characterHeroPreview);
  const preview =
    section === 'cover'
      ? draft.coverUrl
      : section === 'idle' || section === 'entrance'
        ? draft.fixedAnims[section]
        : section === 'facing'
          ? resolveAtlasDisplayArt(draft, 180).src || draft.coverUrl
          : section === 'custom'
            ? draft.customAnims[0]?.url
            : draft.fixedAnims[section];

  return (
    <div className="atlas atlas-editor">
      <AtlasHeader title={title} backLabel="返回列表" onBack={onClose} />
      <div className="atlas-edit-wrap">
        <aside className="atlas-sidebar">
          <p className="atlas-sidebar-kicker">
            {coverOnly ? '封面资源' : isCharacter ? '角色状态资源' : '资源资产列表'}
          </p>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={section === item.id ? 'atlas-nav atlas-nav-active' : 'atlas-nav'}
              onClick={() => setSection(item.id)}
            >
              {item.label}
              {item.warn ? <span className="atlas-nav-dot" /> : <img src={`${ADMIN_ICON}/icon-chevron-right.svg`} alt="" />}
            </button>
          ))}
        </aside>

        <div className="atlas-main-panel">
          <div className="atlas-edit-top">
            <div className="atlas-title-inputs">
              <div className="atlas-field">
                <label htmlFor="atlas-name">{nameLabel}</label>
                <input
                  id="atlas-name"
                  value={draft.name}
                  readOnly={coverOnly}
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                />
              </div>
              <div className="atlas-field">
                <label htmlFor="atlas-code">{isCharacter ? '全局代码' : '唯一代码'}</label>
                <input
                  id="atlas-code"
                  value={draft.code}
                  readOnly={coverOnly}
                  onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))}
                  spellCheck={false}
                />
              </div>
            </div>
            {entry.category === 'building' ? (
              <label className="atlas-toggle">
                <input
                  type="checkbox"
                  checked={draft.canInteract}
                  onChange={(e) => setDraft((d) => ({ ...d, canInteract: e.target.checked }))}
                />
                能否与角色交互
              </label>
            ) : null}
          </div>
          {coverOnly ? <p className="atlas-hint">地基与线路仅可更换封面，名称和代码不可改。</p> : null}

          {section==='model'&&<section className="atlas-preview-actions">
            <h3>模型上传</h3>
            <p className="atlas-hint">支持 GLB 2.0（内嵌材质与贴图），最大 100MB。上传后立即保存到服务器，不影响封面、八面图或动图。当前仅管理模型资源，暂不在地图中渲染或切换模型。</p>
            <button type="button" className="atlas-btn-primary" disabled={!token||modelUpload.busy} onClick={()=>modelUpload.inputRef.current?.click()}>{modelUpload.busy?'上传中…':'上传 GLB 模型'}</button>
            <input ref={modelUpload.inputRef} type="file" accept=".glb,model/gltf-binary" hidden onChange={ev=>void modelUpload.onFile(ev)}/>
            {!token&&<p>请先登录管理员后上传。</p>}
            {modelUpload.err&&<p className="atlas-error" role="alert">{modelUpload.err}</p>}
            {(draft.assetVersions.model??[]).length===0?<p>尚未上传模型</p>:<ul>{draft.assetVersions.model.map((asset,index)=><li key={asset.url}>
              <a href={asset.url} target="_blank" rel="noreferrer">{asset.filename}</a> · {(asset.size/1024/1024).toFixed(2)} MB · {index===0?'当前模型':'历史版本'}
              {index>0&&<button type="button" disabled={!token||modelUpload.busy} onClick={()=>void modelUpload.restore(asset.url)}>恢复此版本</button>}
            </li>)}</ul>}
          </section>}
          {showHeroPreview ? (
          <div className="atlas-preview-row">
            <div className="atlas-preview-card">
              <MediaPreview src={preview || undefined} />
            </div>
            <div className="atlas-preview-actions">
              {section === 'cover' ? (
                <>
                  <button
                    type="button"
                    className="atlas-btn-primary"
                    disabled={coverUpload.busy || !token}
                    onClick={() => coverUpload.inputRef.current?.click()}
                  >
                    <img src={`${ADMIN_ICON}/icon-cloud-upload.svg`} alt="" />
                    {coverUpload.busy ? '上传中…' : '上传新资源'}
                  </button>
                  {draft.coverUrl ? (
                    <button type="button" className="atlas-btn-ghost" onClick={() => setDraft((d) => ({ ...d, coverUrl: '' }))}>
                      清除封面
                    </button>
                  ) : null}
                  <input
                    ref={coverUpload.inputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                    hidden
                    onChange={(ev) => void coverUpload.onFile(ev)}
                  />
                  {coverUpload.err ? <div className="atlas-error">{coverUpload.err}</div> : null}
                  <VersionList
                    slot="cover"
                    versions={draft.assetVersions}
                    busy={coverUpload.busy}
                    onRestore={(url) => void coverUpload.restore(url)}
                  />
                </>
              ) : null}
              {isCharacter && (section === 'select_background' || section === 'select_subject' || section === 'idle' || section === 'entrance') ? (
                <FixedAnimActions
                  key={section}
                  animKey={section}
                  draft={draft}
                  token={token}
                  onUploaded={applyUploaded}
                  onChange={(url) =>
                    setDraft((d) => {
                      const fixedAnims = { ...d.fixedAnims };
                      if (url) fixedAnims[section] = url;
                      else delete fixedAnims[section];
                      return { ...d, fixedAnims };
                    })
                  }
                />
              ) : null}
            </div>
          </div>
          ) : null}

          {isCharacter && section === 'vehicle' ? (
            <section>
              <div className="atlas-facing-grid">
                {VEHICLE_TRANSITION_ANIMS.map((key) => (
                  <DirSlot
                    key={key}
                    label={VEHICLE_TRANSITION_LABELS[key]}
                    value={draft.fixedAnims[key]}
                    token={token}
                    entryId={entry.id}
                    slot={`fixed:${key}`}
                    versions={draft.assetVersions}
                    onUploaded={applyUploaded}
                    onChange={(url) =>
                      setDraft((d) => {
                        const fixedAnims = { ...d.fixedAnims };
                        if (url) fixedAnims[key] = url;
                        else delete fixedAnims[key];
                        return { ...d, fixedAnims };
                      })
                    }
                    accept="image/gif,image/webp,image/png,image/jpeg,image/svg+xml,video/mp4,video/webm"
                  />
                ))}
              </div>
            </section>
          ) : null}

          {(entry.category === 'building' || entry.category === 'character') && section === 'facing' ? (
            <>
            <FacingRow
              title="🔄 八面静态朝向 (8-Directional Frames)"
              hint="⚠️ 缺角方向会自动选择并使用最近的临近方向代替"
              map={draft.facing8}
              token={token}
              entryId={entry.id}
              slotPrefix="facing"
              versions={draft.assetVersions}
              onUploaded={applyUploaded}
              onChange={(facing8) => setDraft((d) => ({ ...d, facing8 }))}
            />
            <FacingRow
              title="🎬 八面图-动画"
              hint="不同方向的待机动画；缺角会用最近方向代替。支持 gif / webp / mp4"
              map={draft.facing8Idle ?? {}}
              token={token}
              entryId={entry.id}
              slotPrefix="facingIdle"
              versions={draft.assetVersions}
              onUploaded={applyUploaded}
              onChange={(facing8Idle) => setDraft((d) => ({ ...d, facing8Idle }))}
            />
            </>
          ) : null}

          {isCharacter && section === 'land_move' ? (
            <FacingRow
              title="🏃 八面奔跑"
              hint="每个方向各传一个 gif/webp"
              map={draft.facing8Move}
              token={token}
              entryId={entry.id}
              slotPrefix="facingMove"
              versions={draft.assetVersions}
              onUploaded={applyUploaded}
              onChange={(facing8Move) => setDraft((d) => ({ ...d, facing8Move }))}
            />
          ) : null}

          {isCharacter && section === 'ocean_move' ? (
            <FacingRow
              title="✈️ 八面飞机移动"
              hint="每个方向各传一个 gif/webp"
              map={draft.facing8Ocean ?? {}}
              token={token}
              entryId={entry.id}
              slotPrefix="facingOcean"
              versions={draft.assetVersions}
              onUploaded={applyUploaded}
              onChange={(facing8Ocean) => setDraft((d) => ({ ...d, facing8Ocean }))}
            />
          ) : null}

          {isCharacter && section === 'swim' ? (
            <FacingRow
              title="🏊 八面游泳动画"
              hint="每个方向各传一个 gif/webp"
              map={draft.facing8Swim ?? {}}
              token={token}
              entryId={entry.id}
              slotPrefix="facingSwim"
              versions={draft.assetVersions}
              onUploaded={applyUploaded}
              onChange={(facing8Swim) => setDraft((d) => ({ ...d, facing8Swim }))}
            />
          ) : null}

          {isCharacter && section === 'boat_move' ? (
            <FacingRow
              title="🚢 八面船舶移动"
              hint="每个方向各传一个 gif/webp"
              map={draft.facing8Boat ?? {}}
              token={token}
              entryId={entry.id}
              slotPrefix="facingBoat"
              versions={draft.assetVersions}
              onUploaded={applyUploaded}
              onChange={(facing8Boat) => setDraft((d) => ({ ...d, facing8Boat }))}
            />
          ) : null}

          {section === 'custom' ? (
            <section>
              <div className="atlas-section-head">
                <h3>自定义动画</h3>
                <p>命名如 ani-a；建筑与角色同名时可后期同时播放</p>
              </div>
              {draft.customAnims.map((anim, index) => (
                <div key={index} className="atlas-custom-row">
                  <div className="atlas-field">
                    <label>代码</label>
                    <input
                      value={anim.code}
                      spellCheck={false}
                      onChange={(e) => patchCustom(index, { code: e.target.value })}
                      placeholder="ani-a"
                    />
                  </div>
                  <div className="atlas-field">
                    <label>显示名</label>
                    <input
                      value={anim.name}
                      onChange={(e) => patchCustom(index, { name: e.target.value })}
                      placeholder="吃蛋糕"
                    />
                  </div>
                  <DirSlot
                    label="动图"
                    value={anim.url || undefined}
                    token={token}
                    entryId={entry.id}
                    slot={`custom:${index}`}
                    versions={draft.assetVersions}
                    onUploaded={applyUploaded}
                    onChange={(url) => patchCustom(index, { url: url ?? '' })}
                    accept="image/gif,image/webp,image/png,image/jpeg,image/svg+xml,video/mp4,video/webm"
                  />
                  <button
                    type="button"
                    className="atlas-btn-ghost"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        customAnims: d.customAnims.filter((_, i) => i !== index),
                      }))
                    }
                  >
                    删除此动画
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="atlas-btn-ghost"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    customAnims: [...d.customAnims, { code: '', name: '', url: '' }],
                  }))
                }
              >
                + 新增动画
              </button>
            </section>
          ) : null}

          {isCharacter ? (
            <div className="atlas-warn">⚠️ 猫猫角色修改变动会立即同步到大厅玩家角色选择界面与英雄列表，请谨慎保存！</div>
          ) : null}
          {error ? <div className="atlas-error">{error}</div> : null}

          <div className="atlas-footer">
            <button type="button" className={isCharacter ? 'atlas-btn-save coral' : 'atlas-btn-save'} disabled={saving} onClick={() => void save()}>
              {saving
                ? '保存中…'
                : coverOnly
                  ? '保存封面'
                  : isCharacter
                    ? '立即保存更改 (Save)'
                    : '保存修改 (Save)'}
            </button>
            {coverOnly ? null : (
              <button type="button" className="atlas-btn-delete" onClick={() => void remove()}>
                {isCharacter ? '注销此角色 (Remove)' : '删除此建筑 (Delete)'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FixedAnimActions({
  animKey,
  draft,
  token,
  onUploaded,
  onChange,
}: {
  animKey: string;
  draft: AtlasEntry;
  token: string;
  onUploaded: (entry: AtlasEntry) => void;
  onChange: (url: string | undefined) => void;
}) {
  const upload = useAssetUpload(token, draft.id, `fixed:${animKey}`, onUploaded);
  const value = draft.fixedAnims[animKey];
  return (
    <>
      <button
        type="button"
        className="atlas-btn-primary"
        disabled={upload.busy || !token}
        onClick={() => upload.inputRef.current?.click()}
      >
        <img src={`${ADMIN_ICON}/icon-cloud-upload.svg`} alt="" />
        {upload.busy ? '上传中…' : value ? '重新上传' : '上传'}
      </button>
      {value ? (
        <button type="button" className="atlas-btn-ghost" onClick={() => onChange(undefined)}>
          清除
        </button>
      ) : null}
      <input
        ref={upload.inputRef}
        type="file"
        accept="image/gif,image/webp,image/png,image/jpeg,image/svg+xml,video/mp4,video/webm"
        hidden
        onChange={(ev) => void upload.onFile(ev)}
      />
      {upload.err ? <div className="atlas-error">{upload.err}</div> : null}
      <VersionList slot={`fixed:${animKey}`} versions={draft.assetVersions} busy={upload.busy} onRestore={(url) => void upload.restore(url)} />
    </>
  );
}

function CreateDialog({
  category,
  token,
  onClose,
  onCreated,
}: {
  category: 'building' | 'character';
  token: string;
  onClose: () => void;
  onCreated: (entry: AtlasEntry) => void;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError('');
    setBusy(true);
    try {
      const entry = await createAtlasEntry(token, {
        category,
        name: name.trim(),
        code: code.trim(),
        coverUrl: '',
        canInteract: category === 'building',
      });
      onCreated(entry);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '创建失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="atlas-create-backdrop" onClick={onClose} role="presentation">
      <div className="atlas-create" onClick={(e) => e.stopPropagation()} role="dialog">
        <h2>新增{ATLAS_CATEGORY_LABELS[category]}</h2>
        <div className="atlas-field">
          <label>名称</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="蛋糕房" />
        </div>
        <div className="atlas-field">
          <label>代码</label>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={category === 'character' ? 'black' : 'cake_house'}
            spellCheck={false}
          />
        </div>
        {error ? <div className="atlas-error">{error}</div> : null}
        <div className="atlas-create-foot">
          <button type="button" className="atlas-btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="atlas-btn-primary" disabled={busy} onClick={() => void submit()}>
            创建
          </button>
        </div>
      </div>
    </div>
  );
}

export function AtlasPage() {
  const navigate = useNavigate();
  const token = localStorage.getItem(TOKEN_KEY) ?? '';
  const [entries, setEntries] = useState<AtlasEntry[]>([]);
  const [filter, setFilter] = useState<AtlasCategory>('building');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState<'building' | 'character' | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      navigate('/admin');
      return;
    }
    fetchAtlasEntries()
      .then((res) => setEntries(res.entries))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token, navigate]);

  const selected = useMemo(() => entries.find((e) => e.id === selectedId) ?? null, [entries, selectedId]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (entry.category !== filter) return false;
      if (!needle) return true;
      return entry.name.toLowerCase().includes(needle) || entry.code.toLowerCase().includes(needle);
    });
  }, [entries, filter, query]);

  if (selected && token) {
    return (
      <AtlasEditor
        key={selected.id}
        entry={selected}
        token={token}
        onClose={() => setSelectedId(null)}
        onSaved={(saved) => setEntries((list) => list.map((e) => (e.id === saved.id ? saved : e)))}
        onDeleted={(id) => setEntries((list) => list.filter((e) => e.id !== id))}
      />
    );
  }

  const canCreate = filter === 'building' || filter === 'character';

  return (
    <div className="atlas page">
      <AtlasHeader title="🐾 猫猫图鉴 (Cat Codex)" backLabel="返回大厅" onBack={() => navigate('/admin')} />

      <div className="atlas-workspace">
        <div className="atlas-toolbar">
          <div className="atlas-filters">
            {ATLAS_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={filter === cat ? 'atlas-chip active' : 'atlas-chip'}
                onClick={() => setFilter(cat)}
              >
                {cat === 'foundation' ? '地基' : ATLAS_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
          <label className="atlas-search">
            <img src={`${ADMIN_ICON}/icon-search-atlas.svg`} alt="" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索图鉴内容..." />
          </label>
        </div>

        {error ? <div className="atlas-error">{error}</div> : null}
        {loading ? <p className="atlas-status">加载中…</p> : null}
        {!loading && visible.length === 0 ? <p className="atlas-empty">这一类还没有条目</p> : null}

        <div className="atlas-body">
          <div className="atlas-grid">
            {visible.map((entry) => {
              const src = previewSrc(entry);
              const clickable = canOpenAtlasEntry(entry.category);
              const coverOnly = isAtlasCoverOnly(entry.category);
              return (
                <button
                  key={entry.id}
                  type="button"
                  className="atlas-card"
                  disabled={!clickable}
                  onClick={() => {
                    if (clickable) setSelectedId(entry.id);
                  }}
                  title={coverOnly ? '点击设置封面' : '点击编辑'}
                >
                  <div className="atlas-tile">
                    {src ? (
                      isVideoUrl(src) ? (
                        <video src={src} muted playsInline loop autoPlay aria-label={entry.name} />
                      ) : (
                        <img src={src} alt={entry.name} />
                      )
                    ) : (
                      <div className="atlas-thumb-empty">空</div>
                    )}
                  </div>
                  <div className="atlas-caption">
                    <div className="atlas-name-row">
                      <div className="atlas-name">{entry.name}</div>
                    </div>
                    <div className="atlas-tags">
                      <span className="atlas-tag atlas-tag-cat">
                        {entry.category === 'foundation' ? '地基' : ATLAS_CATEGORY_LABELS[entry.category]}
                      </span>
                      <span className={entryReady(entry) ? 'atlas-tag atlas-tag-ok' : 'atlas-tag atlas-tag-draft'}>
                        {entryReady(entry) ? '已上线' : '设计中'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="atlas-fab"
        disabled={!canCreate}
        onClick={() => {
          if (canCreate) setCreating(filter);
        }}
      >
        <img src={`${ADMIN_ICON}/icon-plus.svg`} alt="" />
        新增图鉴
      </button>

      {creating && token ? (
        <CreateDialog
          category={creating}
          token={token}
          onClose={() => setCreating(null)}
          onCreated={(entry) => {
            setEntries((list) => [...list, entry]);
            setSelectedId(entry.id);
          }}
        />
      ) : null}
    </div>
  );
}
