import * as THREE from 'three';
import {wheelRecess} from './dimensions.js';

export {wheelRecess};

function circle(radius) {
  return Array.from({length: 96}, (_, i) => {
    const angle = i * Math.PI / 48;
    return new THREE.Vector2(radius * Math.cos(angle), radius * Math.sin(angle));
  });
}

function roundedRect(width, height, radius) {
  const path = new THREE.Path();
  const w = width / 2, h = height / 2;
  path.moveTo(-w + radius, -h);
  path.lineTo(w - radius, -h).quadraticCurveTo(w, -h, w, -h + radius);
  path.lineTo(w, h - radius).quadraticCurveTo(w, h, w - radius, h);
  path.lineTo(-w + radius, h).quadraticCurveTo(-w, h, -w, h - radius);
  path.lineTo(-w, -h + radius).quadraticCurveTo(-w, -h, -w + radius, -h);
  return path.getPoints(8).slice(0, -1);
}

// 尺寸为毫米；耳机孔只挖 3.5 mm 内孔，外侧金属圈独立建模。
export const edgePorts = {
  headphone: {edge: 1, x: 22.6, z: .15, opening: circle(1.75)},
  hold: {edge: 1, x: -17.3, z: .15, opening: roundedRect(12.5, 3.25, 1.35)},
  dock: {edge: -1, x: 0, z: .9, opening: roundedRect(24.5, 3.4, .8)},
};

export function wheelLayout({height, depth, wheelDiameter, wheelTop, centerDiameter}) {
  const radius = wheelDiameter / 2;
  return {radius, centerRadius: centerDiameter / 2, y: height / 2 - wheelTop - radius,
    z: depth / 2, opening: circle(radius + .20)};
}

export function shiftContour(contour, x, y) {
  return contour.map(point => new THREE.Vector2(point.x + x, point.y + y));
}

// 面板与衬壁共用同一条开口轮廓，避免旋转时出现叠面或漏光。
export function flatPanel(outline, holes = []) {
  const shape = new THREE.Shape();
  shape.setFromPoints(outline);
  for (const hole of holes) {
    const path = new THREE.Path();
    path.setFromPoints(hole);
    shape.holes.push(path);
  }
  return new THREE.ShapeGeometry(shape);
}

function add(group, geometry, material) {
  group.add(new THREE.Mesh(geometry, material));
}

function wall(group, outer, z0, inner, z1, material) {
  const positions = [], indices = [];
  const count = outer.length;
  for (const [contour, z] of [[outer, z0], [inner, z1]]) {
    for (const {x, y} of contour) positions.push(x, y, z);
  }
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    indices.push(i, next, next + count, i, next + count, i + count);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  add(group, geometry, material);
}

function mountEdge(body, {edge, x, z}, height) {
  const group = new THREE.Group();
  group.position.set(x, edge * height / 2, z);
  group.rotation.x = -edge * Math.PI / 2;
  body.add(group);
  return group;
}

export function addDeviceDetails(body, dimensions, chrome) {
  const liner = new THREE.MeshStandardMaterial({color: 0x21242a, roughness: .7, metalness: .17, envMapIntensity: .3});
  const floor = new THREE.MeshBasicMaterial({color: 0x101215});
  const trim = new THREE.MeshStandardMaterial({color: 0xb8bdc2, metalness: .78, roughness: .31});
  const switchBody = new THREE.MeshStandardMaterial({color: 0xbcc0c3, metalness: .35, roughness: .56});
  const flag = new THREE.MeshStandardMaterial({color: 0xe44913, roughness: .7});
  const tongue = new THREE.MeshStandardMaterial({color: 0x343332, roughness: .68});
  const gold = new THREE.MeshStandardMaterial({color: 0xa28a56, metalness: .68, roughness: .48});
  const height = dimensions.height;

  function pocket(group, opening, inner, start, bevel, depth, rim) {
    wall(group, opening, start, inner, -bevel, rim);
    wall(group, inner, -bevel, inner, -depth, liner);
    add(group, flatPanel(inner).translate(0, 0, -depth), floor);
  }

  const jack = mountEdge(body, edgePorts.headphone, height);
  const collar = circle(2.44), collarTop = circle(2.20);
  wall(jack, collar, -.07, collarTop, .18, trim);
  wall(jack, collarTop, .18, edgePorts.headphone.opening, 0, trim);
  pocket(jack, edgePorts.headphone.opening, circle(1.72), 0, .22, 4.2, trim);

  const hold = mountEdge(body, edgePorts.hold, height);
  pocket(hold, edgePorts.hold.opening, roundedRect(12.18, 2.95, 1.20), 0, .16, .75, chrome);
  const flagShape = shiftContour(roundedRect(3, 2.65, 1.14), -4.37, 0);
  add(hold, flatPanel(flagShape).translate(0, 0, -.45), flag);
  const slider = shiftContour(roundedRect(10.18, 2.72, 1.16), 1, 0);
  const sliderTop = shiftContour(roundedRect(9.9, 2.44, 1.02), 1, 0);
  wall(hold, slider, -.62, slider, -.02, switchBody);
  wall(hold, slider, -.02, sliderTop, .14, switchBody);
  add(hold, flatPanel(sliderTop).translate(0, 0, .14), switchBody);

  const dock = mountEdge(body, edgePorts.dock, height);
  pocket(dock, edgePorts.dock.opening, roundedRect(23.94, 2.94, .63), 0, .28, 3.15, chrome);
  add(dock, new THREE.BoxGeometry(20.1, .64, 2.15).translate(0, .19, -2.0), tongue);
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(.24, .07, 1.48), gold, 30);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < pins.count; i++) {
    matrix.makeTranslation((i - 14.5) * .5, -.15, -1.84);
    pins.setMatrixAt(i, matrix);
  }
  dock.add(pins);

  const {radius, centerRadius, y, z, opening} = wheelLayout(dimensions);
  const wheel = new THREE.Group();
  wheel.position.set(0, y, z);
  body.add(wheel);
  const wheelRim = new THREE.MeshStandardMaterial({color: 0xadb4bb, metalness: .63, roughness: .42});
  const wheelFace = new THREE.MeshStandardMaterial({color: 0xe2e4e7, roughness: .67, envMapIntensity: .6});
  const selectFace = new THREE.MeshStandardMaterial({color: 0xbac1c7, metalness: .48, roughness: .57});
  pocket(wheel, opening, circle(radius + .045), 0, .15, .72, wheelRim);
  const wheelShoulder = circle(radius - .085), wheelSurface = circle(radius - .19);
  const innerGap = circle(centerRadius + .18);
  wall(wheel, wheelShoulder, -.64, wheelShoulder, -wheelRecess - .09, wheelFace);
  wall(wheel, wheelShoulder, -wheelRecess - .09, wheelSurface, -wheelRecess, wheelFace);
  add(wheel, flatPanel(wheelSurface, [innerGap]).translate(0, 0, -wheelRecess), wheelFace);
  wall(wheel, innerGap, -wheelRecess, circle(centerRadius + .07), -.38, wheelFace);
  wall(wheel, circle(centerRadius + .07), -.38, circle(centerRadius + .07), -.72, liner);

  const buttonShoulder = circle(centerRadius - .035), buttonTop = circle(centerRadius - .16);
  wall(wheel, buttonShoulder, -.65, buttonShoulder, -.28, selectFace);
  wall(wheel, buttonShoulder, -.28, buttonTop, -.12, selectFace);
  add(wheel, flatPanel(buttonTop).translate(0, 0, -.12), selectFace);

  return finish => {
    const black = finish === 'black';
    wheelRim.color.setHex(black ? 0x55595e : 0xadb4bb);
    wheelFace.color.setHex(black ? 0x27282a : 0xe2e4e7);
    selectFace.color.setHex(black ? 0x46494c : 0xbac1c7);
  };
}
