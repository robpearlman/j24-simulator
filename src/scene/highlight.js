const GLOW = 0xffc21a;

/**
 * Lights up named parts of the model. Materials are shared between parts, so a
 * lit part gets its own copy and is given its original back afterwards.
 */
export function createHighlighter(j24) {
  let lit = [];

  function clear() {
    for (const { mesh, original } of lit) {
      mesh.material.dispose();
      mesh.material = original;
    }
    lit = [];
  }

  function set(names = []) {
    clear();
    for (const name of names) {
      const part = j24.parts.get(name);
      if (!part) continue;
      part.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const original = mesh.material;
        const material = original.clone();
        if (material.emissive) {
          material.emissive.setHex(GLOW);
          material.emissiveIntensity = 0.75;
        } else {
          material.color.setHex(GLOW);
        }
        mesh.material = material;
        lit.push({ mesh, original });
      });
    }
  }

  return { set, clear };
}
