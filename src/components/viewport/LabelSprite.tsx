import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

interface LabelSpriteProps {
  text: string;
  position: [number, number, number];
  accent?: string;
  bg?: string;
  textColor?: string;
  scale?: number;
}

/**
 * Pure GPU WebGL architectural mono label badge — zero DOM portals,
 * zero z-index bleed over modals, and zero React 19 unmount errors.
 */
export function LabelSprite({
  text,
  position,
  accent = 'rgba(255, 255, 255, 0.24)',
  bg = 'rgba(17, 17, 20, 0.92)',
  textColor = '#F4F3EE',
  scale = 1,
}: LabelSpriteProps) {
  const { texture, widthWorld, heightWorld } = useMemo(() => {
    const canvas = document.createElement('canvas');
    const font = '500 24px "IBM Plex Mono", monospace';
    const ctx = canvas.getContext('2d');
    let textW = 110;
    if (ctx) {
      ctx.font = font;
      textW = Math.ceil(ctx.measureText(text).width);
    }
    const padX = 22;
    const h = 48;
    const w = Math.max(92, textW + padX * 2);
    canvas.width = w;
    canvas.height = h;

    if (ctx) {
      const r = 8;
      ctx.clearRect(0, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(r, 2);
      ctx.lineTo(w - r, 2);
      ctx.quadraticCurveTo(w - 2, 2, w - 2, r);
      ctx.lineTo(w - 2, h - r);
      ctx.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
      ctx.lineTo(r, h - 2);
      ctx.quadraticCurveTo(2, h - 2, 2, h - r);
      ctx.lineTo(2, r);
      ctx.quadraticCurveTo(2, 2, r, 2);
      ctx.closePath();
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = accent;
      ctx.stroke();

      ctx.font = font;
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    const unit = 0.0082 * scale;
    return { texture: tex, widthWorld: w * unit, heightWorld: h * unit };
  }, [text, accent, bg, textColor, scale]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <sprite position={position} scale={[widthWorld, heightWorld, 1]} renderOrder={12}>
      <spriteMaterial map={texture} transparent depthTest={false} depthWrite={false} />
    </sprite>
  );
}
