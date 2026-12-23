import type { CSSProperties } from 'react';
import { PostCropTransform } from '../types';

/**
 * Clamps percentage pan offsets proportionally to the active zoom scale
 * so a dragged photo stays framed inside the viewport cleanly.
 */
export function clampCropOffset(offsetPct: number, scale: number): number {
  const maxOffset = Math.max(0, ((Math.max(1, scale) - 1) / (2 * Math.max(1, scale))) * 100);
  return Math.max(-maxOffset, Math.min(maxOffset, Number(offsetPct.toFixed(2))));
}

/**
 * Returns consistent inline styles to render a post's saved crop/zoom/pan/fitMode
 * transform identically across composer previews, feed cards, explore, and profile grids.
 */
export function getCropMediaStyle(
  crop?: PostCropTransform,
  filterStyle?: string
): CSSProperties {
  const style: CSSProperties = {};
  if (filterStyle) {
    style.filter = filterStyle;
  }
  if (!crop) {
    return style;
  }
  style.objectFit = crop.fitMode === 'fit' ? 'contain' : 'cover';
  style.transformOrigin = 'center center';
  const scale = Number.isFinite(crop.scale) ? crop.scale : 1;
  const x = Number.isFinite(crop.offsetX) ? crop.offsetX : 0;
  const y = Number.isFinite(crop.offsetY) ? crop.offsetY : 0;
  if (scale !== 1 || x !== 0 || y !== 0) {
    style.transform = `translate(${x}%, ${y}%) scale(${scale})`;
  }
  return style;
}
