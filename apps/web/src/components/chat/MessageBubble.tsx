import { useEffect, useRef, useState } from 'react';
import type { Message } from '@chat/types';
import { useAuthStore } from '@/store/auth';

const URL_REGEX = /(https?:\/\/[^\s<]+)/g;
const URL_TEST = /^https?:\/\//;
const IMAGE_FILE_EXT_RE = /\.(jpg|jpeg|png|gif|webp|bmp|heic|heif)(\?.*)?$/i;
const VIDEO_FILE_EXT_RE = /\.(mp4|webm|mov|m4v|avi|mkv)(\?.*)?$/i;

const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? '') + '/api';

type LinkPreviewData = { title: string; description?: string; url: string };
const linkPreviewCache = new Map<string, LinkPreviewData | null>();

function extractFirstUrl(content: string): string | null {
  URL_REGEX.lastIndex = 0;
  const match = URL_REGEX.exec(content);
  URL_REGEX.lastIndex = 0;
  return match ? match[1] : null;
}

function LinkPreviewCard({ url, isMine }: { url: string; isMine: boolean }) {
  const token = useAuthStore((s) => s.accessToken);
  const [preview, setPreview] = useState<LinkPreviewData | null | undefined>(
    linkPreviewCache.has(url) ? linkPreviewCache.get(url) : undefined
  );

  useEffect(() => {
    if (linkPreviewCache.has(url)) {
      setPreview(linkPreviewCache.get(url) ?? null);
      return;
    }
    fetch(`${API_BASE}/messages/link-preview?url=${encodeURIComponent(url)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json() as Promise<{ success: boolean; data?: LinkPreviewData }>)
      .then((res) => {
        const data = res.success && res.data ? res.data : null;
        linkPreviewCache.set(url, data);
        setPreview(data);
      })
      .catch(() => { linkPreviewCache.set(url, null); setPreview(null); });
  }, [url, token]);

  if (!preview) return null;

  const hostname = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } })();

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      style={{
        display: 'block',
        marginTop: 6,
        borderRadius: 8,
        padding: '7px 10px',
        background: isMine ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.10)',
        borderLeft: '3px solid rgba(255,255,255,0.45)',
        textDecoration: 'none',
        color: 'inherit',
      }}
    >
      <p style={{ fontSize: 10, opacity: 0.65, marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hostname}</p>
      <p style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{preview.title}</p>
      {preview.description && (
        <p style={{ fontSize: 11, opacity: 0.75, marginTop: 2, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {preview.description}
        </p>
      )}
    </a>
  );
}

export function renderMessageContent(content: string): React.ReactNode {
  const parts = content.split(URL_REGEX);
  if (parts.length === 1) return content;

  return parts.map((part, i) =>
    URL_TEST.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        style={{ color: '#00aff4', textDecoration: 'underline', wordBreak: 'break-all' }}
      >
        {part}
      </a>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

interface Props {
  message: Message;
  isMine: boolean;
  isConsecutive: boolean; // 같은 사람이 연속으로 보난 메시지
  timeFormat: 'ampm' | '24h';
  showNickname?: boolean;
  naverTheme?: boolean;
  naverDark?: boolean;
  oyTheme?: boolean;
  oyDark?: boolean;
  viewerTimeZone?: string;
  onImageClick?: (url: string) => void;
  onAvatarClick?: (url: string) => void;
  onLongPress?: (message: Message) => void;
  onReply?: (message: Message) => void;
  onJumpToMessage?: (messageId: number) => void;
}

type AttachmentKind = 'image' | 'video' | 'file' | null;

function getAttachmentKind(input: Pick<Message, 'fileUrl' | 'fileName' | 'fileMimeType'>): AttachmentKind {
  if (!input.fileUrl) return null;
  const mimeType = input.fileMimeType?.toLowerCase();
  if (mimeType) {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    return 'file';
  }
  const source = input.fileName ?? input.fileUrl;
  if (IMAGE_FILE_EXT_RE.test(source)) return 'image';
  if (VIDEO_FILE_EXT_RE.test(source)) return 'video';
  return 'file';
}

function formatFileSize(fileSize?: number): string {
  if (typeof fileSize !== 'number' || fileSize < 0) return '';
  if (fileSize < 1024) return `${fileSize}B`;
  if (fileSize < 1024 * 1024) return `${(fileSize / 1024).toFixed(1)}KB`;
  if (fileSize < 1024 * 1024 * 1024) return `${(fileSize / (1024 * 1024)).toFixed(1)}MB`;
  return `${(fileSize / (1024 * 1024 * 1024)).toFixed(1)}GB`;
}

function getFileNameFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const raw = parsed.pathname.split('/').pop() || 'download';
    return decodeURIComponent(raw);
  } catch {
    const raw = url.split('/').pop() || 'download';
    return raw.split('?')[0];
  }
}

async function handleDownload(url: string, fallbackName: string | undefined, e: React.MouseEvent<HTMLAnchorElement>) {
  e.preventDefault();
  e.stopPropagation();
  
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = (fallbackName && fallbackName.trim()) || getFileNameFromUrl(url);
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // 메모리 정리
    setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
  } catch (err) {
    console.error('Download failed:', err);
    // 실패 시 직접 링크로 시도
    const link = document.createElement('a');
    link.href = url;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

function getValidTimeZone(timeZone?: string): string | undefined {
  if (!timeZone?.trim()) return undefined;
  try {
    Intl.DateTimeFormat('ko-KR', { timeZone });
    return timeZone;
  } catch {
    return undefined;
  }
}

export function MessageBubble({ message, isMine, isConsecutive, timeFormat, showNickname = true, naverTheme, naverDark, oyTheme, oyDark, viewerTimeZone, onImageClick, onAvatarClick, onLongPress, onReply, onJumpToMessage }: Props) {
  const time = formatMessageTime(new Date(message.createdAt), timeFormat, message.senderTimeZone, message.senderLocalTime, viewerTimeZone);
  // 보낸 사람 본인을 제외한 읽음 수 (본인 읽음은 항상 있어서 무조건 읽음으로 표시되는 버그 방지)
  const readCount = (message.reads ?? []).filter((r) => r.userId !== message.senderId).length;
  const firstUrl = !message.fileUrl ? extractFirstUrl(message.content ?? '') : null;
  const attachmentKind = getAttachmentKind(message);
  const attachmentName = message.fileName || (message.fileUrl ? getFileNameFromUrl(message.fileUrl) : '');
  const attachmentSize = formatFileSize(message.fileSize);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  function startPress(e: React.TouchEvent) {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    longPressedRef.current = false;
    pressTimer.current = setTimeout(() => {
      longPressedRef.current = true;
      onLongPress?.(message);
    }, 500);
  }
  function cancelPress() {
    if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null; }
  }
  function handleTouchMove(e: React.TouchEvent) {
    const start = touchStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    if (Math.abs(touch.clientX - start.x) > 8 || Math.abs(touch.clientY - start.y) > 8) cancelPress();
  }
  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    cancelPress();
    touchStartRef.current = null;
    if (!start || !touch || longPressedRef.current) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 55 && Math.abs(dy) <= 40) {
      e.preventDefault();
      e.stopPropagation();
      onReply?.(message);
    }
  }

  return (
    <div className={`flex gap-3 ${isConsecutive ? 'mt-0.5' : 'mt-4'} ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* 아바타 */}
      {!isMine && (
        <div className="flex-shrink-0 w-9 h-9">
          {!isConsecutive ? (
            message.sender?.avatarUrl ? (
              <button
                type="button"
                onClick={() => onAvatarClick?.(message.sender!.avatarUrl!)}
                className="w-9 h-9 rounded-full overflow-hidden flex-shrink-0 p-0"
                style={{ background: 'transparent', cursor: onAvatarClick ? 'zoom-in' : 'default' }}
                aria-label={`${message.sender.username} 프로필 사진`}
              >
                <img
                  src={message.sender.avatarUrl}
                  alt={message.sender.username}
                  className="w-full h-full object-cover"
                />
              </button>
            ) : (
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold"
                style={{ background: stringToColor(message.sender?.username ?? '?'), color: '#fff' }}
              >
                {(message.sender?.username ?? '?')[0].toUpperCase()}
              </div>
            )
          ) : (
            <div className="w-9 h-9" /> // 연속 메시지는 아바타 자리만 유지
          )}
        </div>
      )}

      <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} max-w-[82%] sm:max-w-[70%] min-w-0`}>
        {/* 이름 (상대 첫 메시지만) */}
        {!isMine && !isConsecutive && showNickname && (
          <div className="flex items-baseline gap-2 mb-1 flex-row">
            <span className="text-sm font-semibold" style={{ color: stringToColor(message.sender?.username ?? '?') }}>
              {message.sender?.username}
            </span>
          </div>
        )}

        {/* 말풍선 */}
        <div className="flex items-end gap-1.5">
          {/* 읽음/시간 (내 메시지 왼쪽) */}
          {isMine && (
            <div
              className="flex flex-col items-end justify-end gap-0.5 mb-0.5"
              style={{ flexShrink: 0, whiteSpace: 'nowrap', lineHeight: 1.15 }}
            >
              <span className="text-[10px]" style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{time}</span>
              {readCount > 0 && (
                <span className="read-label text-[10px] font-medium" style={{ color: '#57f287', whiteSpace: 'nowrap' }}>읽음</span>
              )}
            </div>
          )}

          <div
            className="px-3.5 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words min-w-0"
            style={{
              overflowWrap: 'anywhere',
              background: isMine ? 'var(--bubble-mine)' : 'var(--bubble-other)',
              color: isMine ? '#fff' : 'var(--text-primary)',
              borderRadius: isMine
                ? (isConsecutive ? '18px 4px 18px 18px' : '18px 4px 18px 18px')
                : (isConsecutive ? '4px 18px 18px 18px' : '4px 18px 18px 18px'),
              padding: message.fileUrl ? '4px' : undefined,
              userSelect: 'none',
              WebkitUserSelect: 'none',
              WebkitTouchCallout: 'none',
            }}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onLongPress?.(message); }}
            onTouchStart={startPress}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={cancelPress}
            onTouchMove={handleTouchMove}
          >
            {message.replyTo && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => { if (message.replyTo?.id) onJumpToMessage?.(message.replyTo.id); }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && message.replyTo?.id) {
                    e.preventDefault();
                    onJumpToMessage?.(message.replyTo.id);
                  }
                }}
                className="mb-2 rounded-xl px-2.5 py-2 text-left"
                style={{
                  maxWidth: 260,
                  overflow: 'hidden',
                  // 부모 버블의 whitespace-pre-wrap / overflowWrap 상속 차단
                  whiteSpace: 'normal',
                  overflowWrap: 'normal',
                  background: (!isMine && naverTheme && !naverDark) || (!isMine && oyTheme && !oyDark)
                    ? 'rgba(0,0,0,0.07)'
                    : (isMine ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.10)'),
                  border: 'none',
                  borderLeft: (!isMine && naverTheme && !naverDark) || (!isMine && oyTheme && !oyDark)
                    ? '3px solid rgba(0,0,0,0.25)'
                    : '3px solid rgba(255,255,255,0.72)',
                  cursor: 'pointer',
                  display: 'block',
                  WebkitAppearance: 'none',
                  appearance: 'none',
                  boxShadow: (!isMine && naverTheme && !naverDark) || (!isMine && oyTheme && !oyDark)
                    ? 'inset 0 0 0 1px rgba(0,0,0,0.06)'
                    : 'inset 0 0 0 1px rgba(255,255,255,0.12)',
                }}
                title="원본 메시지로 이동"
                aria-label={`답장 대상: ${message.replyTo.sender?.username ?? `사용자${message.replyTo.senderId}`} — 원본 메시지로 이동`}
              >
                <p style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.3, marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: ((!isMine && naverTheme && !naverDark) || (!isMine && oyTheme && !oyDark)) ? '#333' : '#fff' }}>
                  {message.replyTo.sender?.username ?? `사용자${message.replyTo.senderId}`}에게 답장
                </p>
                <p style={{ fontSize: 11, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: ((!isMine && naverTheme && !naverDark) || (!isMine && oyTheme && !oyDark)) ? '#666' : 'rgba(255,255,255,0.78)' }}>
                  {message.replyTo.fileUrl
                    ? (message.replyTo.fileName ?? (getAttachmentKind(message.replyTo) === 'video' ? '[동영상]' : getAttachmentKind(message.replyTo) === 'image' ? '[사진]' : '[파일]'))
                    : (message.replyTo.content || '[메시지]')}
                </p>
              </div>
            )}

            {message.fileUrl ? (
              attachmentKind === 'video' ? (
                <div style={{ position: 'relative' }}>
                  <video
                    src={message.fileUrl}
                    controls
                    playsInline
                    preload="metadata"
                    onClick={(e) => e.stopPropagation()}
                    style={{ maxWidth: 220, maxHeight: 300, borderRadius: 14, display: 'block' }}
                  />
                  <a
                    href={message.fileUrl}
                    download
                    onClick={(e) => handleDownload(message.fileUrl!, message.fileName, e)}
                    style={{
                      position: 'absolute', bottom: 6, right: 6,
                      background: 'rgba(0,0,0,0.55)', borderRadius: 8, padding: '3px 6px',
                      color: '#fff', fontSize: 11, textDecoration: 'none', lineHeight: 1,
                      cursor: 'pointer',
                    }}
                    title="다운로드"
                  >
                    ↓
                  </a>
                </div>
              ) : attachmentKind === 'image' ? (
                <div style={{ position: 'relative' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={message.fileUrl}
                    alt="이미지"
                    onClick={() => onImageClick?.(message.fileUrl!)}
                    style={{ maxWidth: 220, maxHeight: 260, borderRadius: 14, display: 'block', objectFit: 'cover', cursor: onImageClick ? 'zoom-in' : 'default' }}
                  />
                  <a
                    href={message.fileUrl}
                    download
                    onClick={(e) => handleDownload(message.fileUrl!, message.fileName, e)}
                    style={{
                      position: 'absolute', bottom: 6, right: 6,
                      background: 'rgba(0,0,0,0.55)', borderRadius: 8, padding: '3px 6px',
                      color: '#fff', fontSize: 11, textDecoration: 'none', lineHeight: 1,
                      cursor: 'pointer',
                    }}
                    title="다운로드"
                  >
                    ↓
                  </a>
                </div>
              ) : (
                <a
                  href={message.fileUrl}
                  download
                  onClick={(e) => handleDownload(message.fileUrl!, message.fileName, e)}
                  style={{
                    display: 'block',
                    minWidth: 220,
                    maxWidth: 260,
                    borderRadius: 12,
                    padding: '10px 12px',
                    background: isMine ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.08)',
                    color: isMine ? '#fff' : 'var(--text-primary)',
                    textDecoration: 'none',
                  }}
                  title="파일 다운로드"
                >
                  <p style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    📎 {attachmentName || '첨부파일'}
                  </p>
                  <p style={{ fontSize: 11, opacity: 0.8, marginTop: 2, lineHeight: 1.3 }}>
                    {attachmentSize || '다운로드'}
                  </p>
                </a>
              )
            ) : <>
                {renderMessageContent(message.content ?? '')}
                {firstUrl && <LinkPreviewCard url={firstUrl} isMine={isMine} />}
              </>}
          </div>

          {/* 읽음/시간 (상대 메시지 오른쪽) — 연속/첫 메시지 모두 표시 */}
          {!isMine && (
            <span
              className="text-[10px] mb-0.5"
              style={{ color: 'var(--text-muted)', flexShrink: 0, whiteSpace: 'nowrap' }}
            >
              {time}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// 사용자 이름을 색상으로 변환 (항상 같은 색)
function stringToColor(str: string): string {
  const colors = ['#5865f2', '#57f287', '#e67e22', '#eb459e', '#ed4245', '#3ba55d', '#faa61a', '#00aff4'];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function computeFormattedTime(date: Date, mode: 'ampm' | '24h', timeZone?: string, senderLocalTime?: string): string {
  if (senderLocalTime && /^\d{2}:\d{2}$/.test(senderLocalTime)) {
    if (mode === '24h') return senderLocalTime;
    const [hourText, minuteText] = senderLocalTime.split(':');
    const hour = Number(hourText);
    const period = hour < 12 ? '오전' : '오후';
    const displayHour = hour % 12 || 12;
    return `${period} ${displayHour}:${minuteText}`;
  }

  const validTimeZone = getValidTimeZone(timeZone);
  try {
    if (mode === '24h') {
      return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: validTimeZone });
    }
    return date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: validTimeZone });
  } catch {
    return mode === '24h'
      ? date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
      : date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
}

function getTimeZoneOffsetMinutes(timeZone: string, date: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === 'year')?.value ?? '0');
  const month = Number(parts.find((part) => part.type === 'month')?.value ?? '1');
  const day = Number(parts.find((part) => part.type === 'day')?.value ?? '1');
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  const second = Number(parts.find((part) => part.type === 'second')?.value ?? '0');
  const utcFromTzClock = Date.UTC(year, month - 1, day, hour, minute, second);
  return Math.round((utcFromTzClock - date.getTime()) / 60000);
}

function formatClockMinutes(minutesOfDay: number, mode: 'ampm' | '24h'): string {
  const normalized = ((minutesOfDay % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = String(normalized % 60).padStart(2, '0');
  if (mode === '24h') {
    return `${String(hour24).padStart(2, '0')}:${minute}`;
  }
  const period = hour24 < 12 ? '오전' : '오후';
  const hour12 = hour24 % 12 || 12;
  return `${period} ${hour12}:${minute}`;
}

function convertSenderLocalToViewerTime(
  senderLocalTime: string | undefined,
  senderTimeZone: string,
  viewerTimeZone: string,
  referenceDate: Date,
  mode: 'ampm' | '24h',
): string | undefined {
  if (!senderLocalTime || !/^\d{2}:\d{2}$/.test(senderLocalTime)) return undefined;
  const [hourText, minuteText] = senderLocalTime.split(':');
  const senderMinutes = Number(hourText) * 60 + Number(minuteText);
  const senderOffset = getTimeZoneOffsetMinutes(senderTimeZone, referenceDate);
  const viewerOffset = getTimeZoneOffsetMinutes(viewerTimeZone, referenceDate);
  const viewerMinutes = senderMinutes - senderOffset + viewerOffset;
  return formatClockMinutes(viewerMinutes, mode);
}

function formatMessageTime(date: Date, mode: 'ampm' | '24h', timeZone?: string, senderLocalTime?: string, viewerTimeZone?: string): string {
  const senderTime = computeFormattedTime(date, mode, timeZone, senderLocalTime);
  const validViewerTZ = getValidTimeZone(viewerTimeZone);
  const validSenderTZ = getValidTimeZone(timeZone);

  // 항상 사용자(뷰어) 기준 시간을 우선으로 표기한다.
  if (validViewerTZ) {
    // 동일 시간대라면 createdAt 재계산보다 senderLocalTime(실제 보낸 시각)을 우선한다.
    if (validSenderTZ && validViewerTZ === validSenderTZ) {
      return senderTime;
    }
    const viewerTime = validSenderTZ
      ? (convertSenderLocalToViewerTime(senderLocalTime, validSenderTZ, validViewerTZ, date, mode)
        ?? computeFormattedTime(date, mode, validViewerTZ, undefined))
      : computeFormattedTime(date, mode, validViewerTZ, undefined);
    if (validSenderTZ && validViewerTZ !== validSenderTZ && viewerTime !== senderTime) {
      return `${viewerTime} (${senderTime})`;
    }
    return viewerTime;
  }

  return senderTime;
}
