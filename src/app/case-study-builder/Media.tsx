import type { ImgHTMLAttributes } from 'react';
import { useReducedMotion } from './MotionKit';

/* An image slot's picture, or a looping video when the slot holds one (a timelapse, a prototype
   recording). Videos play silently on a loop; with Reduce Motion they wait for a click. */
/** Chrome won't play a video handed over as data:video/quicktime, though it plays the same H.264 .mov as MP4. Mac screen recordings are .mov, so label them MP4. */
export const playable = <T extends string | undefined>(src: T): T => (typeof src === 'string' && src.startsWith('data:video/quicktime') ? `data:video/mp4${src.slice(20)}` : src) as T;
export const isVideo = (src?: string) => !!src && (/^data:video\//.test(src) || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(src));

export function Media({ src, alt, className, style, draggable, loading: _loading, ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const reduce = useReducedMotion();
  if (isVideo(src)) return <video ref={el => { if (el) { el.muted = true; el.setAttribute("muted", ""); } }} className={`csb-media-video ${className ?? ""}`} style={style} src={playable(src)} aria-label={alt || undefined} muted loop playsInline autoPlay={!reduce} controls={reduce} preload="metadata" draggable={draggable} />;
  return <img src={src} alt={alt} className={className} style={style} draggable={draggable} loading={_loading} {...rest} />;
}
