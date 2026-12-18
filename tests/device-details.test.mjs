import assert from 'node:assert/strict';
import test from 'node:test';
import {Group, Mesh, MeshStandardMaterial, Raycaster, Vector3} from 'three';
import {addDeviceDetails, edgePorts, wheelLayout, wheelRecess} from '../src/device/device-details.js';
import {buildCaseGeometry} from '../src/device/geometry.js';
import {deviceDimensions} from '../src/device/dimensions.js';

function raycast(object, start, direction) {
  object.updateMatrixWorld(true);
  return new Raycaster(new Vector3(...start), new Vector3(...direction)).intersectObject(object);
}

const {height} = deviceDimensions;
const wheel = wheelLayout(deviceDimensions);
const edgeRay = (object, {edge, x, z}) => raycast(object, [x, edge * (height / 2 + 1), z], [0, -edge, 0]);

test('转盘和三处接口在机壳表面有真实开孔，旁边的面板保持封闭', () => {
  const shell = buildCaseGeometry();
  const front = new Mesh(shell.front);
  assert.equal(raycast(front, [0, wheel.y, wheel.z + 1], [0, 0, -1]).length, 0);
  assert.ok(raycast(front, [wheel.radius + 1, wheel.y, wheel.z + 1], [0, 0, -1]).length);
  const back = new Mesh(shell.back);
  for (const port of Object.values(edgePorts)) {
    assert.equal(edgeRay(back, port).length, 0);
    const panel = edgeRay(back, {...port, x: port.edge === 1 ? 0 : 20});
    assert.ok(panel.length);
    assert.ok(Math.abs(panel[0].point.y - port.edge * height / 2) < 1e-6);
  }
});

test('耳机孔、插槽和转盘接触面位于机壳表面之下', () => {
  const body = new Group();
  addDeviceDetails(body, deviceDimensions, new MeshStandardMaterial());
  const {headphone, hold, dock} = edgePorts;
  const jackFace = edgeRay(body, headphone)[0].point.y;
  assert.ok(Math.abs(jackFace - (height / 2 - 4.2)) < 1e-5);
  assert.ok(edgeRay(body, dock)[0].point.y > -height / 2);
  assert.ok(edgeRay(body, hold)[0].point.y > height / 2);
  const ringFace = raycast(body, [wheel.radius * .72, wheel.y, wheel.z + 1], [0, 0, -1])[0].point.z;
  assert.ok(Math.abs(ringFace - (wheel.z - wheelRecess)) < 1e-5);
});
