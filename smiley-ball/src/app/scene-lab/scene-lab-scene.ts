import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/** Everything you can switch on and off in the scene lab. */
export interface SceneSettings {
  /** Soft light from the whole sky: lights every side a little. */
  skyLight: boolean;
  /** One strong light from far away, like the sun: makes bright sides and shadows. */
  sunLight: boolean;
  /** Where the sun is, in degrees: 0 is sunrise on the left, 90 is noon, 180 is sunset on the right. */
  sunAngle: number;
  /** A small coloured bulb that orbits the ball. */
  lamp: boolean;
  /** Real shadows from the sun (costs more to draw than the blob in the other demos). */
  shadows: boolean;
  /** Fades far-away things into the background colour. */
  fog: boolean;
  /** Grid on the floor and the x / y / z arrows, to see where things are. */
  helpers: boolean;
  /** Background colour of the whole scene. */
  background: string;
}

export const DEFAULT_SETTINGS: SceneSettings = {
  skyLight: true,
  sunLight: true,
  sunAngle: 60,
  lamp: false,
  shadows: true,
  fog: false,
  helpers: false,
  background: '#1d2233',
};

/** How close and how far the camera may orbit, in world units. */
export const MIN_DISTANCE = 3;
export const MAX_DISTANCE = 25;

/**
 * A small world to learn what a Three.js scene is made of:
 * - a camera you orbit with the pointer (OrbitControls)
 * - three kinds of light: sky (HemisphereLight), sun (DirectionalLight), lamp (PointLight)
 * - real shadows, fog, a background colour, and helpers that show the axes
 * The smiley ball sits in the middle, with a few blocks around it so depth and fog are easy to see.
 */
export class SceneLabScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  private readonly controls: OrbitControls;

  private readonly sky = new THREE.HemisphereLight(0xdde6ff, 0x553322, 1);
  private readonly sun = new THREE.DirectionalLight(0xfff2d6, 2.5);
  private readonly lamp = new THREE.PointLight(0xff4fa3, 25, 8);
  private readonly lampBulb: THREE.Mesh;
  private readonly fog = new THREE.Fog(0x000000, 8, 26);
  private readonly helpers = new THREE.Group();

  private readonly resizeObserver: ResizeObserver;
  private readonly timer = new THREE.Timer();
  private settings: SceneSettings = { ...DEFAULT_SETTINGS };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    // Shadow maps: each light that casts shadows draws the scene from its own point of view.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // The camera starts up and to the side, looking at the ball.
    this.camera.position.set(6, 4, 9);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.5, 0);
    this.controls.enableDamping = true; // glide to a stop instead of halting
    this.controls.minDistance = MIN_DISTANCE;
    this.controls.maxDistance = MAX_DISTANCE;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05; // never go under the floor
    this.controls.update();

    this.addLights();
    this.lampBulb = this.addLampBulb();
    this.addFloor();
    this.addSmiley();
    this.addBlocks();
    this.addHelpers();
    this.apply(this.settings);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    this.timer.connect(document);
    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  /** True when the browser can draw WebGL (false in tests and some old devices). */
  static isSupported(): boolean {
    try {
      const canvas = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && canvas.getContext('webgl2'));
    } catch {
      return false;
    }
  }

  /** Change one or more settings; the next frame shows the result. */
  update(changes: Partial<SceneSettings>): void {
    this.settings = { ...this.settings, ...changes };
    this.apply(this.settings);
  }

  /** Put the camera back where it started. */
  resetCamera(): void {
    this.camera.position.set(6, 4, 9);
    this.controls.target.set(0, 0.5, 0);
    this.controls.update();
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.timer.dispose();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material: THREE.Material) => material.dispose());
      }
    });
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
  }

  /** Runs about 60 times a second. */
  private frame(time: number): void {
    this.timer.update(time);
    const seconds = this.timer.getElapsed();

    // The lamp circles the ball.
    this.lamp.position.set(Math.cos(seconds) * 2.6, 1.2, Math.sin(seconds) * 2.6);
    this.lampBulb.position.copy(this.lamp.position);

    this.controls.update(); // needed every frame for damping
    this.renderer.render(this.scene, this.camera);
  }

  /** Turn the settings into changes on the lights, renderer and scene. */
  private apply(s: SceneSettings): void {
    this.sky.visible = s.skyLight;
    this.sun.visible = s.sunLight;
    this.lamp.visible = s.lamp;
    this.lampBulb.visible = s.lamp;

    // The sun moves along an arc over the scene.
    const angle = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(s.sunAngle, 0, 180));
    this.sun.position.set(-Math.cos(angle) * 10, Math.sin(angle) * 10 + 0.5, 4);
    // Low sun is warm and dim, high sun is white and bright.
    const height = Math.sin(angle);
    this.sun.color.setHSL(0.1, 0.9 - height * 0.6, 0.55 + height * 0.15);
    this.sun.intensity = 0.8 + height * 2;

    this.sun.castShadow = s.shadows;

    const background = new THREE.Color(s.background);
    this.scene.background = background;
    this.fog.color.copy(background); // fog must match the background or the edges look wrong
    this.scene.fog = s.fog ? this.fog : null;

    this.helpers.visible = s.helpers;
  }

  private addLights(): void {
    this.scene.add(this.sky);

    this.sun.shadow.mapSize.set(1024, 1024);
    // The sun's shadow camera only covers this box, so keep it close around the scene.
    const shadowCamera = this.sun.shadow.camera;
    shadowCamera.left = -8;
    shadowCamera.right = 8;
    shadowCamera.top = 8;
    shadowCamera.bottom = -8;
    shadowCamera.near = 0.5;
    shadowCamera.far = 30;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);

    this.scene.add(this.lamp);
  }

  /** A tiny glowing ball that shows where the lamp is. */
  private addLampBulb(): THREE.Mesh {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xff4fa3 }),
    );
    this.scene.add(bulb);
    return bulb;
  }

  private addFloor(): void {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 64),
      new THREE.MeshStandardMaterial({ color: 0x3a4157, roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2; // circles are made standing up; lay it flat
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  /** The same smiley face as the other demos, built a little more simply. */
  private addSmiley(): void {
    const smiley = new THREE.Group();
    smiley.position.y = 1;

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 64),
      new THREE.MeshStandardMaterial({ color: 0xffcc22, roughness: 0.35, metalness: 0.05 }),
    );
    ball.castShadow = true;
    smiley.add(ball);

    const featureMaterial = new THREE.MeshStandardMaterial({ color: 0x2b1d0e, roughness: 0.6 });
    for (const x of [-0.32, 0.32]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 24), featureMaterial);
      const spot = new THREE.Vector3(x, 0.28, 1).normalize();
      eye.position.copy(spot);
      eye.lookAt(spot.clone().multiplyScalar(2));
      eye.scale.set(0.85, 1.35, 0.45);
      smiley.add(eye);
    }

    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = Math.PI * (1.15 + (0.7 * i) / 24);
      const p = new THREE.Vector3(Math.cos(t) * 0.5, Math.sin(t) * 0.42 + 0.05, 1);
      points.push(p.normalize().multiplyScalar(1.005));
    }
    smiley.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.045, 12),
        featureMaterial,
      ),
    );

    this.scene.add(smiley);
  }

  /** A ring of blocks at different distances, so depth, shadows and fog are easy to see. */
  private addBlocks(): void {
    const colors = [0x5ec2ff, 0xff7a59, 0x7ee081, 0xc792ea, 0xffd166];
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const distance = 4 + (i % 3) * 3.5;
      const height = 0.6 + (i % 4) * 0.5;
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, height, 0.8),
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6 }),
      );
      block.position.set(Math.cos(angle) * distance, height / 2, Math.sin(angle) * distance);
      block.rotation.y = angle;
      block.castShadow = true;
      block.receiveShadow = true;
      this.scene.add(block);
    }
  }

  /** A floor grid and the x (red), y (green), z (blue) arrows at the centre. */
  private addHelpers(): void {
    const grid = new THREE.GridHelper(30, 30, 0x8892b0, 0x4a5270);
    grid.position.y = 0.002;
    this.helpers.add(grid);
    const axes = new THREE.AxesHelper(2.5);
    axes.position.y = 0.01;
    this.helpers.add(axes);
    this.scene.add(this.helpers);
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
}
