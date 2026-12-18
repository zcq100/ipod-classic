import * as THREE from 'three';
import {edgePorts, flatPanel, shiftContour, wheelLayout} from './device-details.js';

import {deviceDimensions, faceDepth} from './dimensions.js';

const {width: caseWidth, height: caseHeight, cornerRadius} = deviceDimensions;

// 薄版后盖为平面加连续滚边；滚边宽度由实拍估算，并非官方尺寸。
function roundedProfile(faceZ, wallZ, rollWidth) {
  const rollDepth = Math.abs(wallZ - faceZ);
  const outward = Math.sign(faceZ - wallZ);
  const steps = 24;
  return Array.from({length: steps + 1}, (_, index) => {
    if (index === 0) return {z: faceZ, inset: rollWidth, normalR: 0, normalZ: outward};
    if (index === steps) return {z: wallZ, inset: 0, normalR: 1, normalZ: 0};
    const theta = index / steps * Math.PI / 2;
    const sin = Math.sin(theta), cos = Math.cos(theta);
    const dr = rollDepth * sin, dz = rollWidth * cos * outward;
    const norm = Math.hypot(dr, dz);
    return {
      z: wallZ + outward * rollDepth * cos, inset: rollWidth * (1 - sin),
      normalR: dr / norm, normalZ: dz / norm,
    };
  });
}

export function buildCaseGeometry() {
  const seamZ = faceDepth - 1.65;
  const back = roundedProfile(-faceDepth, -faceDepth + 3.05, 3.65);
  back.push({z: seamZ, inset: 0, normalR: 1, normalZ: 0});
  const front = roundedProfile(faceDepth, seamZ, 1.5).reverse();
  return {back: caseSurface(back, false), front: caseSurface(front, true)};
}

// 圆角矩形截面连接金属接缝与正背面的平面。
function caseSurface(profile, capAtFront) {
  const positions = [];
  const normals = [];
  const uv = [];
  const indices = [];
  const steps = 48;
  const ringSize = 4 * (steps + 1);
  for (const {z, inset, normalR, normalZ} of profile) {
    const radius = cornerRadius - inset;
    for (let corner = 0; corner < 4; corner++) {
      const centerX = (corner === 0 || corner === 3 ? 1 : -1) * (caseWidth / 2 - cornerRadius);
      const centerY = (corner < 2 ? 1 : -1) * (caseHeight / 2 - cornerRadius);
      for (let step = 0; step <= steps; step++) {
        const theta = (corner + step / steps) * Math.PI / 2;
        const cos = Math.cos(theta), sin = Math.sin(theta);
        const x = centerX + cos * radius;
        const y = centerY + sin * radius;
        positions.push(x, y, z);
        normals.push(cos * normalR, sin * normalR, normalZ);
        uv.push(.5 + x / caseWidth, .5 + y / caseHeight);
      }
    }
  }
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let i = 0; i < ringSize; i++) {
      // 后壳最末一段的顶边和底边由带开孔的平板替换，圆角保持完整。
      if (!capAtFront && ring === profile.length - 2 && (i === steps || i === 3 * (steps + 1) - 1)) continue;
      const lower = ring * ringSize + i;
      const next = ring * ringSize + (i + 1) % ringSize;
      indices.push(lower, next, next + ringSize, lower, next + ringSize, lower + ringSize);
    }
  }
  function appendPanel(panel) {
    const offset = positions.length / 3;
    const {position, normal} = panel.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i);
      positions.push(x, y, position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      uv.push(.5 + x / caseWidth, .5 + y / caseHeight);
    }
    for (const index of panel.index.array) indices.push(offset + index);
    panel.dispose();
  }
  if (capAtFront) {
    const start = (profile.length - 1) * ringSize * 3;
    const outline = Array.from({length: ringSize}, (_, i) => {
      const index = start + 3 * i;
      return new THREE.Vector2(positions[index], positions[index + 1]);
    });
    const wheel = wheelLayout(deviceDimensions);
    appendPanel(flatPanel(outline, [shiftContour(wheel.opening, 0, wheel.y)]).translate(0, 0, wheel.z));
  } else {
    const center = positions.length / 3;
    positions.push(0, 0, profile[0].z);
    normals.push(0, 0, -1);
    uv.push(.5, .5);
    for (let i = 0; i < ringSize; i++) indices.push(center, (i + 1) % ringSize, i);
    const halfWidth = caseWidth / 2 - cornerRadius;
    const wallStart = profile.at(-2).z, wallEnd = profile.at(-1).z;
    for (const edge of [1, -1]) {
      const outline = [[-halfWidth, wallStart], [halfWidth, wallStart], [halfWidth, wallEnd], [-halfWidth, wallEnd]]
        .map(([x, z]) => new THREE.Vector2(x, -edge * z));
      const holes = Object.values(edgePorts).filter(port => port.edge === edge)
        .map(port => shiftContour(port.opening, port.x, -edge * port.z));
      appendPanel(flatPanel(outline, holes).rotateX(-edge * Math.PI / 2).translate(0, edge * caseHeight / 2, 0));
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  mesh.setIndex(indices);
  return mesh;
}

export function studioEnvironment() {
  const width = 512;
  const height = 256;
  const data = new Uint16Array(width * height * 4);
  const panels = [
    {u: .15, v: .64, w: .12, h: .32, strength: 4.6, tint: [1, .96, .90]},
    {u: .69, v: .53, w: .05, h: .39, strength: 5.4, tint: [.78, .88, 1]},
    {u: .89, v: .72, w: .17, h: .11, strength: 2.9, tint: [.96, .98, 1]},
  ];
  // 棚灯的二维衰减可分离为横纵两个方向，避免首帧逐像素计算幂和指数。
  for (const panel of panels) {
    panel.horizontal = Float64Array.from({length: width}, (_, x) => {
      const dx = Math.abs(x / width - panel.u);
      return Math.exp(-2 * (Math.min(dx, 1 - dx) / panel.w) ** 6);
    });
  }
  const half = THREE.DataUtils.toHalfFloat;
  const alpha = half(1);
  const rows = new Float64Array(panels.length);
  for (let y = 0; y < height; y++) {
    const v = y / height;
    const value = .07 + .22 * v * v;
    for (let i = 0; i < panels.length; i++) {
      const {v: center, h, strength} = panels[i];
      rows[i] = Math.exp(-2 * (Math.abs(v - center) / h) ** 6) * strength;
    }
    for (let x = 0; x < width; x++) {
      let r = value, g = value, b = value * 1.07;
      for (let i = 0; i < panels.length; i++) {
        const {horizontal, tint} = panels[i];
        const weight = horizontal[x] * rows[i];
        r += weight * tint[0];
        g += weight * tint[1];
        b += weight * tint[2];
      }
      const index = 4 * (y * width + x);
      data[index] = half(r);
      data[index + 1] = half(g);
      data[index + 2] = half(b);
      data[index + 3] = alpha;
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
