import * as THREE from 'three';
import gsap from 'gsap';

const BALL_RADIUS = 1;
const FLOOR_Y = -BALL_RADIUS;

/** Smallest and largest size, as a multiple of the starting size. 4x is a hard limit. */
export const MIN_SIZE = 0.5;
export const MAX_SIZE = 4;

/** How far back and forward the ball can go on the floor. Sideways limits depend on the view. */
const MIN_Z = -6;
const MAX_Z = 2.5;
/** Pointer travel (px) after which a press counts as a drag, not a click. */
const DRAG_THRESHOLD = 4;
/** How far back the ball goes (world units) when you drag the full height of the scene upwards. */
const DEPTH_PER_SCREEN = 10;
const KEY_STEP = 0.25;

/** Keeps a size between MIN_SIZE and MAX_SIZE. Anything else (NaN included) falls back to 1. */
export function clampSize(size: number): number {
  if (!Number.isFinite(size)) return 1;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));
}

export interface MovableSmileyOptions {
  /** Called whenever the size changes (slider, wheel or keys), so the page can show it. */
  onSizeChange?: (size: number) => void;
}

/**
 * A copy of SmileyScene that you can also move and resize:
 * - drag the ball to move it around the floor (or use the arrow keys)
 * - scroll, press + / -, or call setSize() to zoom it from 0.5x to 4x its size
 * It still looks at the pointer, blinks, bounces and spins like the original.
 */
export class MovableSmileyScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  /**
   * Sits on the floor under the ball. Moving it moves the ball and its shadow;
   * scaling it resizes both, growing upwards so the ball never sinks into the floor.
   */
  private readonly base = new THREE.Group();
  /** Lifts the ball so its bottom touches the floor. */
  private readonly lift = new THREE.Group();
  /** Moves up and down and squashes; holds the head. */
  private readonly body = new THREE.Group();
  /** Turns to look at the pointer; holds the ball and face. */
  private readonly head = new THREE.Group();
  private readonly eyes: THREE.Mesh[] = [];
  private readonly shadow: THREE.Mesh;

  private readonly pointer = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();
  /** An upright plane through the ball, facing the camera: dragging sideways follows the pointer exactly. */
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly resizeObserver: ResizeObserver;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private blinkTimer?: ReturnType<typeof setTimeout>;
  private bouncing = false;
  private size = 1;

  /** Set while the ball is held down; null otherwise. */
  private drag: {
    pointerId: number;
    startX: number;
    startY: number;
    startZ: number;
    offsetX: number;
    moved: boolean;
  } | null = null;
  /** True right after a drag, so the click that ends it doesn't also bounce the ball. */
  private suppressClick = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: MovableSmileyOptions = {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

    // Aim a little above the ball so there's headroom for the jump.
    this.camera.position.set(0, 0.8, 6);
    this.camera.lookAt(0, 0.5, 0);

    this.addLights();
    this.base.position.y = FLOOR_Y;
    this.lift.position.y = BALL_RADIUS;
    this.shadow = this.addShadow();
    this.buildSmiley();
    this.base.add(this.lift);
    this.scene.add(this.base);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('click', this.onClick);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('keydown', this.onKeyDown);

    this.renderer.setAnimationLoop(() => this.renderer.render(this.scene, this.camera));
    this.scheduleBlink();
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

  /** The current size, as a multiple of the starting size. */
  getSize(): number {
    return this.size;
  }

  /** Zoom the ball to a size between 0.5x and 4x. Values outside that range are clamped. */
  setSize(size: number): void {
    const next = clampSize(size);
    if (next === this.size) return;
    this.size = next;
    // A bigger ball needs more room, so pull it back inside the view if needed.
    this.moveTo(this.base.position.x, this.base.position.z);
    gsap.to(this.base.scale, {
      x: next,
      y: next,
      z: next,
      duration: this.reducedMotion ? 0 : 0.25,
      ease: 'power2.out',
      overwrite: true,
    });
    this.options.onSizeChange?.(next);
  }

  /** Back to the middle of the floor at the starting size. */
  reset(): void {
    gsap.to(this.base.position, {
      x: 0,
      z: 0,
      duration: this.reducedMotion ? 0 : 0.4,
      ease: 'power2.out',
      overwrite: true,
    });
    this.setSize(1);
  }

  /** Jump up and land with a squash, then wobble back to round. */
  bounce(): void {
    if (this.bouncing) return;
    this.bouncing = true;
    const jump = this.reducedMotion ? 0.3 : 1.2;
    const body = this.body;
    const shadow = this.shadow;

    gsap
      .timeline({ onComplete: () => (this.bouncing = false) })
      // crouch before the jump
      .to(body.scale, { x: 1.15, y: 0.8, z: 1.15, duration: 0.12, ease: 'power2.out' })
      .to(body.position, { y: -0.2, duration: 0.12, ease: 'power2.out' }, '<')
      // up, stretched
      .to(body.position, { y: jump, duration: 0.35, ease: 'power2.out' })
      .to(body.scale, { x: 0.9, y: 1.15, z: 0.9, duration: 0.2 }, '<')
      .to(shadow.scale, { x: 0.5, y: 0.5, duration: 0.35, ease: 'power2.out' }, '<')
      .to(body.scale, { x: 1, y: 1, z: 1, duration: 0.15 }, '>-0.1')
      // down
      .to(body.position, { y: 0, duration: 0.3, ease: 'power2.in' })
      .to(shadow.scale, { x: 1, y: 1, duration: 0.3, ease: 'power2.in' }, '<')
      // land: squash, then settle with a wobble
      .to(body.scale, { x: 1.2, y: 0.78, z: 1.2, duration: 0.08, ease: 'power1.out' })
      .to(body.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'elastic.out(1, 0.35)' });

    this.squint();
  }

  /** One full turn around the vertical axis. */
  spin(): void {
    gsap.to(this.body.rotation, {
      y: this.body.rotation.y + Math.PI * 2,
      duration: this.reducedMotion ? 0.3 : 1,
      ease: 'power3.inOut',
    });
  }

  dispose(): void {
    clearTimeout(this.blinkTimer);
    gsap.killTweensOf([
      this.body.scale,
      this.body.position,
      this.body.rotation,
      this.head.rotation,
      this.base.scale,
      this.base.position,
    ]);
    this.eyes.forEach((eye) => gsap.killTweensOf(eye.scale));
    gsap.killTweensOf(this.shadow.scale);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('click', this.onClick);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('keydown', this.onKeyDown);
    this.renderer.setAnimationLoop(null);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      }
    });
    this.renderer.dispose();
  }

  private addLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 1.2));

    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 5, 4);
    this.scene.add(sun);
  }

  /**
   * A soft shadow straight under the ball. It lives in `base`, so it follows the ball
   * when it moves and grows with it when it's resized.
   */
  private addShadow(): THREE.Mesh {
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 48),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.15 }),
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.001;
    this.base.add(blob);
    return blob;
  }

  private buildSmiley(): void {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 64, 64),
      new THREE.MeshStandardMaterial({ color: 0xffcc22, roughness: 0.35, metalness: 0.05 }),
    );
    this.head.add(ball);

    const featureMaterial = new THREE.MeshStandardMaterial({ color: 0x2b1d0e, roughness: 0.6 });

    // Eyes: flattened spheres pressed onto the surface.
    for (const x of [-0.32, 0.32]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 24), featureMaterial);
      const spot = new THREE.Vector3(x, 0.28, 1).normalize().multiplyScalar(BALL_RADIUS);
      eye.position.copy(spot);
      eye.lookAt(spot.clone().multiplyScalar(2));
      eye.scale.set(0.85, 1.35, 0.45);
      this.eyes.push(eye);
      this.head.add(eye);
    }

    // Smile: a tube along an arc, every point pushed onto the sphere so it hugs the curve.
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = Math.PI * (1.15 + (0.7 * i) / 24); // a 126° arc below the centre
      const p = new THREE.Vector3(Math.cos(t) * 0.5, Math.sin(t) * 0.42 + 0.05, 1);
      points.push(p.normalize().multiplyScalar(BALL_RADIUS * 1.005));
    }
    const smile = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.045, 12),
      featureMaterial,
    );
    this.head.add(smile);

    // Rosy cheeks.
    const cheekMaterial = new THREE.MeshBasicMaterial({
      color: 0xff7a59,
      transparent: true,
      opacity: 0.35,
    });
    for (const x of [-0.58, 0.58]) {
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), cheekMaterial);
      const spot = new THREE.Vector3(x, -0.08, 0.8).normalize().multiplyScalar(BALL_RADIUS * 1.003);
      cheek.position.copy(spot);
      cheek.lookAt(spot.clone().multiplyScalar(2));
      this.head.add(cheek);
    }

    this.body.add(this.head);
    this.lift.add(this.body);
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Pull the camera back on narrow screens so the ball always fits.
    this.camera.position.z = width < height ? 6 / this.camera.aspect : 6;
    this.camera.lookAt(0, 0.5, 0);
    this.camera.updateProjectionMatrix();
  }

  private updatePointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  /** Where the pointer meets the upright plane through the ball, or null if it misses. */
  private dragPoint(): THREE.Vector3 | null {
    this.dragPlane.constant = -this.base.position.z;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.ray.intersectPlane(this.dragPlane, new THREE.Vector3());
  }

  /** Move the ball to a spot on the floor, keeping it inside the visible area. */
  private moveTo(x: number, z: number): void {
    const clampedZ = THREE.MathUtils.clamp(z, MIN_Z, MAX_Z);
    // Half the visible width at the ball's depth, minus the ball's own radius.
    const distance = this.camera.position.z - clampedZ;
    const halfWidth =
      distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect;
    const maxX = Math.max(0.5, halfWidth - BALL_RADIUS * this.size);
    this.base.position.x = THREE.MathUtils.clamp(x, -maxX, maxX);
    this.base.position.z = clampedZ;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.updatePointer(event);
    this.suppressClick = false;
    if (!this.isOverBall()) return;
    gsap.killTweensOf(this.base.position);
    const hit = this.dragPoint();
    if (!hit) return;
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startZ: this.base.position.z,
      offsetX: this.base.position.x - hit.x,
      moved: false,
    };
    this.canvas.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.updatePointer(event);
    const drag = this.drag;

    if (drag && drag.pointerId === event.pointerId) {
      if (
        !drag.moved &&
        Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > DRAG_THRESHOLD
      ) {
        drag.moved = true;
      }
      if (drag.moved) {
        // Up and down the screen moves the ball further away or closer.
        const height = this.canvas.getBoundingClientRect().height || 1;
        const z = drag.startZ + ((event.clientY - drag.startY) / height) * DEPTH_PER_SCREEN;
        this.moveTo(this.base.position.x, z);
        // Sideways follows the pointer, measured at the ball's new depth.
        const hit = this.dragPoint();
        if (hit) this.moveTo(hit.x + drag.offsetX, this.base.position.z);
        this.canvas.style.cursor = 'grabbing';
      }
    } else {
      this.canvas.style.cursor = this.isOverBall() ? 'grab' : 'default';
    }
    this.lookAt(this.pointer.x, this.pointer.y);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    this.suppressClick = drag.moved;
    this.drag = null;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.canvas.style.cursor = this.isOverBall() ? 'grab' : 'default';
  };

  private readonly onPointerLeave = (): void => {
    if (!this.drag) this.lookAt(0, 0);
  };

  private readonly onClick = (): void => {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    if (this.isOverBall()) this.bounce();
  };

  /** Scroll (or pinch on a trackpad) to zoom the ball in and out. */
  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.setSize(this.size * Math.exp(-event.deltaY * 0.0015));
  };

  /** Arrow keys move the ball, + and - zoom it, 0 resets. The canvas needs focus. */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const { x, z } = this.base.position;
    switch (event.key) {
      case 'ArrowLeft':
        this.moveTo(x - KEY_STEP, z);
        break;
      case 'ArrowRight':
        this.moveTo(x + KEY_STEP, z);
        break;
      case 'ArrowUp':
        this.moveTo(x, z - KEY_STEP);
        break;
      case 'ArrowDown':
        this.moveTo(x, z + KEY_STEP);
        break;
      case '+':
      case '=':
        this.setSize(this.size * 1.25);
        break;
      case '-':
      case '_':
        this.setSize(this.size / 1.25);
        break;
      case '0':
        this.reset();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  private isOverBall(): boolean {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObject(this.head, true).length > 0;
  }

  /** Turn the head towards a point in screen space (-1…1 on each axis). */
  private lookAt(x: number, y: number): void {
    gsap.to(this.head.rotation, {
      y: x * 0.7,
      x: -y * 0.5,
      duration: this.reducedMotion ? 0 : 0.6,
      ease: 'power2.out',
      overwrite: true,
    });
  }

  private scheduleBlink(): void {
    // Random gaps feel alive; a fixed rhythm feels mechanical.
    this.blinkTimer = setTimeout(
      () => {
        this.blink();
        this.scheduleBlink();
      },
      2000 + Math.random() * 3000,
    );
  }

  private blink(): void {
    this.eyes.forEach((eye) =>
      gsap.to(eye.scale, { y: 0.1, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.inOut' }),
    );
  }

  /** Happy squint while bouncing. */
  private squint(): void {
    this.eyes.forEach((eye) =>
      gsap
        .timeline()
        .to(eye.scale, { y: 0.35, duration: 0.1 })
        .to(eye.scale, { y: 1.35, duration: 0.25, delay: 0.9 }),
    );
  }
}
