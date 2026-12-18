import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Component, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import * as THREE from 'three';
import grainURL from '../assets/aluminum-grain.webp?url';
import toneURL from '../assets/aluminum-tone.webp?url';
import forestURL from '../assets/forest-slope.hdr?url';
import engravingURL from '../assets/rear-engraving.svg?url';
import {addDeviceDetails} from './device-details.js';
import {cameraDistance, deviceDimensions, faceDepth} from './dimensions.js';
import {canTryHDROutput, subscribeToHDRDisplay} from './hdr-output.js';
import {buildCaseGeometry, studioEnvironment} from './geometry.js';
import {decodeRadianceHDR} from './radiance-hdr.js';
import {engravedRoughness, loadRearEngraving, polishedRoughness} from './rear-engraving.js';
import {afterPaintAndIdle} from './startup.js';

const radians = THREE.MathUtils.degToRad;
const chromeProperties = {color: 0xc7ccd2, roughness: polishedRoughness, metalness: 1, envMapIntensity: 1.10};
const cameraOptions = {position: [0, 0, cameraDistance], fov: 30, near: 2, far: 600};
const rendererOptions = {alpha: true, antialias: true};

// LCD 的白底放进 HDR 画布；菜单、输入框和按键仍是原来的 DOM。
const lcdWhite = new THREE.Color().setRGB(2.35, 2.35, 2.35);
function createLCDGeometry() {
  const {lcdWidth, lcdHeight, lcdTop, lcdCorner, height} = deviceDimensions;
  const left = -lcdWidth / 2, right = lcdWidth / 2;
  const top = height / 2 - lcdTop, bottom = top - lcdHeight;
  const r = lcdCorner;
  const shape = new THREE.Shape();
  shape.moveTo(left + r, bottom);
  shape.lineTo(right - r, bottom).quadraticCurveTo(right, bottom, right, bottom + r);
  shape.lineTo(right, top - r).quadraticCurveTo(right, top, right - r, top);
  shape.lineTo(left + r, top).quadraticCurveTo(left, top, left, top - r);
  shape.lineTo(left, bottom + r).quadraticCurveTo(left, bottom, left + r, bottom);
  return new THREE.ShapeGeometry(shape).translate(0, 0, faceDepth + .02);
}

function HDRLCD() {
  const geometry = useMemo(createLCDGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}><meshBasicMaterial color={lcdWhite} /></mesh>;
}

function Housing({rotation, finish, deviceRef, onReady, hdr, onHDRFailure}) {
  const {gl, scene, camera, size, setDpr, invalidate} = useThree();
  const chrome = useRef(null);
  const aluminum = useRef(null);
  const body = useRef(null);
  const details = useRef(null);
  const updateFinish = useRef(null);
  const waitingForFrame = useRef(true);
  const materialsReady = useRef({front: false, rear: false});
  const revealFrame = useRef(0);
  const shell = useMemo(buildCaseGeometry, []);
  const portChrome = useMemo(() => new THREE.MeshPhysicalMaterial(chromeProperties), []);
  const black = finish === 'black';

  useEffect(() => () => {
    shell.front.dispose();
    shell.back.dispose();
  }, [shell]);

  useLayoutEffect(() => {
    const group = details.current;
    updateFinish.current = addDeviceDetails(group, deviceDimensions, portChrome);
    return () => {
      const materials = new Set([portChrome]);
      group.traverse(object => {
        object.geometry?.dispose();
        if (object.material) materials.add(object.material);
        if (object.isInstancedMesh) object.dispose();
      });
      for (const material of materials) material.dispose();
      group.clear();
    };
  }, [portChrome]);

  useLayoutEffect(() => {
    updateFinish.current(finish);
    invalidate();
  }, [finish, invalidate]);

  useLayoutEffect(() => {
    function rotateMesh() {
      const {x, y} = rotation.angles;
      body.current.rotation.set(radians(-x), radians(y), 0);
      invalidate();
    }
    rotateMesh();
    rotation.listeners.add(rotateMesh);
    return () => { rotation.listeners.delete(rotateMesh); };
  }, [invalidate, rotation]);

  useLayoutEffect(() => {
    const deviceWidth = deviceRef.current?.getBoundingClientRect().width;
    if (!deviceWidth || !size.width || !size.height) return;
    // 以机身毫米数换算视角，让 WebGL 和 CSS 平面在任意屏幕尺寸下重合。
    const visibleHeight = size.height * deviceDimensions.width / deviceWidth;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(visibleHeight / (2 * cameraDistance)));
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    // HDR 还需半浮点缓冲和色调映射，单独限制渲染像素数，不影响 DOM 文字清晰度。
    const budget = hdr ? 650_000 : 1_000_000;
    setDpr(Math.min(hdr ? 1.75 : 2, Math.sqrt(budget / (size.width * size.height)), Math.max(1.25, window.devicePixelRatio)));
    invalidate();
  }, [camera, deviceRef, hdr, invalidate, setDpr, size.height, size.width]);

  useLayoutEffect(() => {
    if (!hdr) return;
    gl.toneMapping = THREE.CustomToneMapping;
    invalidate();
  }, [gl, hdr, invalidate]);

  useFrame(() => {
    if (!waitingForFrame.current || !materialsReady.current.front) return;
    const {x, y} = rotation.angles;
    const facing = Math.cos(radians(x)) * Math.cos(radians(y));
    // 在冷加载时已经翻到背面，也等森林反射和刻字准备好再接管。
    if (facing < -faceDepth / cameraDistance && !materialsReady.current.rear) return;
    waitingForFrame.current = false;
    // useFrame 在绘制前回调；到下一帧才显示已经绘制好的机身。
    revealFrame.current = requestAnimationFrame(() => onReady(hdr ? 'hdr' : 'sdr'));
  });

  useEffect(() => {
    if (hdr) {
      const previous = gl.onDeviceLost;
      gl.onDeviceLost = onHDRFailure;
      return () => {
        cancelAnimationFrame(revealFrame.current);
        gl.onDeviceLost = previous;
      };
    }
    const {domElement} = gl;
    function lost(event) {
      event.preventDefault();
      waitingForFrame.current = false;
      cancelAnimationFrame(revealFrame.current);
      onReady('css');
    }
    function restored() {
      waitingForFrame.current = true;
      invalidate();
    }
    domElement.addEventListener('webglcontextlost', lost);
    domElement.addEventListener('webglcontextrestored', restored);
    return () => {
      cancelAnimationFrame(revealFrame.current);
      domElement.removeEventListener('webglcontextlost', lost);
      domElement.removeEventListener('webglcontextrestored', restored);
    };
  }, [gl, hdr, invalidate, onReady, onHDRFailure]);

  useLayoutEffect(() => {
    const studio = studioEnvironment();
    const front = aluminum.current;
    const back = chrome.current;
    scene.environment = studio;
    // 只为后壳替换森林环境光，其余部件继续使用棚拍环境光。
    const controller = new AbortController();
    const loader = new THREE.TextureLoader();
    const anisotropy = Math.min(8, hdr ? gl.getMaxAnisotropy() : gl.capabilities.getMaxAnisotropy());
    let grain, tone, engraving;
    function loadFrontTexture(url, configure) {
      return loader.loadAsync(url).then(texture => {
        if (controller.signal.aborted) return texture.dispose();
        texture.anisotropy = anisotropy;
        configure(texture);
      }).catch(error => {
        if (!controller.signal.aborted) console.warn('前壳纹理不可用，使用基础材质。', error);
      });
    }
    Promise.all([
      loadFrontTexture(grainURL, texture => { grain = texture; }),
      loadFrontTexture(toneURL, texture => { tone = texture; tone.colorSpace = THREE.SRGBColorSpace; }),
    ]).then(() => {
      if (controller.signal.aborted) return;
      front.map = tone ?? null;
      front.bumpMap = grain ?? null;
      front.needsUpdate = true;
      materialsReady.current.front = true;
      invalidate();
    });
    const cancelRearAssets = afterPaintAndIdle(() => {
      const engravingReady = loadRearEngraving(engravingURL, anisotropy, controller.signal).then(maps => {
        if (!maps) return;
        engraving = maps;
        back.roughness = engravedRoughness;
        back.roughnessMap = maps.roughness;
        back.map = maps.reflectance;
        back.needsUpdate = true;
        invalidate();
      }).catch(error => {
        if (!controller.signal.aborted) console.warn('背壳刻印贴图不可用。', error);
      });
      const forestReady = fetch(forestURL, {signal: controller.signal})
        .then(response => {
          if (!response.ok) throw new Error(`森林 HDRI 加载失败（HTTP ${response.status}）`);
          return response.arrayBuffer();
        })
        .then(buffer => {
          if (controller.signal.aborted) return;
          portChrome.envMap = back.envMap = decodeRadianceHDR(buffer);
          portChrome.needsUpdate = back.needsUpdate = true;
          invalidate();
        })
        .catch(error => {
          if (!controller.signal.aborted) console.warn('森林 HDRI 不可用，保留棚拍环境光。', error);
        });
      Promise.all([engravingReady, forestReady]).then(() => {
        if (controller.signal.aborted) return;
        materialsReady.current.rear = true;
        invalidate();
      });
    });
    return () => {
      cancelRearAssets();
      controller.abort();
      scene.environment = null;
      back.envMap?.dispose();
      portChrome.envMap = back.envMap = null;
      back.map = back.roughnessMap = null;
      back.roughness = polishedRoughness;
      engraving?.roughness.dispose();
      engraving?.reflectance.dispose();
      front.map = front.bumpMap = null;
      studio.dispose();
      grain?.dispose();
      tone?.dispose();
    };
  }, [gl, hdr, scene, invalidate, portChrome]);

  return <>
    <hemisphereLight args={[0xf4f8ff, 0x575a61, .78]} />
    <directionalLight color={0xffffff} intensity={1.1} position={[-3, 5, 6]} />
    <group ref={body}>
      <mesh geometry={shell.back}>
        <meshPhysicalMaterial ref={chrome} {...chromeProperties} />
      </mesh>
      <mesh geometry={shell.front}>
        <meshStandardMaterial ref={aluminum} color={black ? 0x37383a : 0xc4c9cd} roughness={.78} metalness={.46} bumpScale={.22} envMapIntensity={.83} />
      </mesh>
      <group ref={details} />
      {hdr && <HDRLCD />}
    </group>
  </>;
}

class HDRBoundary extends Component {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const loadHDRRenderer = options => import('./hdr-renderer.js').then(module => module.createHDRRenderer(options));

export default memo(function DeviceScene(props) {
  const supported = useSyncExternalStore(subscribeToHDRDisplay, canTryHDROutput);
  const [hdrFailed, setHDRFailed] = useState(false);
  const hdr = supported && !hdrFailed;
  const {onReady} = props;
  const onHDRFailure = useCallback(() => setHDRFailed(true), []);
  useLayoutEffect(() => { onReady('loading'); }, [hdr, onReady]);

  // 浏览器会将画布锁定到第一次取得的上下文类型，回退时需要一张新画布。
  const canvas = <Canvas key={hdr ? 'hdr' : 'sdr'} id="model" aria-hidden="true"
    style={{position: 'absolute', width: '122%', height: '122%', pointerEvents: 'none'}}
    frameloop="demand" camera={cameraOptions} gl={hdr ? loadHDRRenderer : rendererOptions}>
    <Housing {...props} hdr={hdr} onHDRFailure={onHDRFailure} />
  </Canvas>;
  return hdr ? <HDRBoundary onFailure={onHDRFailure}>{canvas}</HDRBoundary> : canvas;
});
