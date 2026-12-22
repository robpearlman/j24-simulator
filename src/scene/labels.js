import * as THREE from 'three';

const FONT = '600 44px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** A text label that always faces the camera. Its height is 1 unit; scale it to size. */
export function createLabel(text, { background = 'rgba(9, 28, 42, 0.85)', color = '#ffffff' } = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = FONT;
  const width = Math.ceil(ctx.measureText(text).width) + 48;
  canvas.width = width;
  canvas.height = 72;
  ctx.font = FONT;
  ctx.fillStyle = background;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 72, 18);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, width / 2, 38);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: false,
  }));
  sprite.userData.aspect = width / 72;
  sprite.scale.set(width / 72, 1, 1);
  return sprite;
}

export function sizeLabel(sprite, height) {
  sprite.scale.set(height * sprite.userData.aspect, height, 1);
}
