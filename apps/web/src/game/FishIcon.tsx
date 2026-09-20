import { useId } from 'react';
import styles from './FishIcon.module.css';

/** 统一小鱼干图标（游戏文案 / 数量旁使用） */
export function FishIcon({
  size = 16,
  className = '',
  title = '小鱼干',
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  const gid = useId().replace(/:/g, '');
  return (
    <svg
      className={`${styles.icon}${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden={title ? undefined : true}
      role="img"
    >
      {title ? <title>{title}</title> : null}
      <ellipse cx="11" cy="12" rx="8.5" ry="5.2" fill={`url(#${gid})`} />
      <path d="M19.2 12c2.2 2.4 3.6 4.2 3.2 5.2-.5.4-2.2-.4-4-2.2" fill="#ff8fab" />
      <path d="M19.2 12c2.2-2.4 3.6-4.2 3.2-5.2-.5-.4-2.2.4-4 2.2" fill="#ff8fab" />
      <ellipse cx="7.2" cy="12" rx="2.2" ry="3.4" fill="#ffc1d5" opacity="0.85" />
      <circle cx="7.6" cy="11.2" r="1.05" fill="#3a2f38" />
      <circle cx="7.9" cy="10.9" r="0.35" fill="#fff" />
      <path
        d="M14.5 9.2c.9.6 1.5 1.5 1.5 2.8s-.6 2.2-1.5 2.8"
        fill="none"
        stroke="#fff"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.75"
      />
      <defs>
        <linearGradient id={gid} x1="3" y1="8" x2="20" y2="16">
          <stop offset="0%" stopColor="#ffc1d5" />
          <stop offset="55%" stopColor="#ff8fab" />
          <stop offset="100%" stopColor="#f06292" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** 图标 + 数量 */
export function FishCount({
  value,
  size = 15,
  className = '',
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  return (
    <span className={`${styles.count}${className ? ` ${className}` : ''}`}>
      <FishIcon size={size} />
      <span>{value}</span>
    </span>
  );
}
