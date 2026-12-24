import * as THREE from 'three';
import gsap from 'gsap';

const BALL_RADIUS = 1;
const FLOOR_Y = -BALL_RADIUS;

/**
 * The 3D scene: a yellow ball with a face that looks at the pointer,
 * blinks now and then, and bounces or spins when asked.
 * Plain TypeScript (no Angular) so the component stays small.
 */
export class SmileyScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  /** Moves up and down and squashes; holds the head. */
  private readonly body = new THREE.Group();
  /** Turns to look at the pointer; holds the ball and face. */
  private readonly head = new THREE.Group();
  private readonly eyes: THREE.Mesh[] = [];
  private readonly shadow: THREE.Mesh;

  private readonly pointer = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private blinkTimer?: ReturnType<typeof setTimeout>;
  private bouncing = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

    // Aim a little above the ball so there's headroom for the jump.
    this.camera.position.set(0, 0.8, 6);
    this.camera.lookAt(0, 0.5, 0);

    this.addLights();
    this.shadow = this.addFloor();
    this.buildSmiley();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('click', this.onClick);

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
    ]);
    this.eyes.forEach((eye) => gsap.killTweensOf(eye.scale));
    gsap.killTweensOf(this.shadow.scale);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('click', this.onClick);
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
   * A soft shadow straight under the ball. A blob is used instead of real shadows:
   * it's cheaper, and shrinking it while the ball is in the air reads as height.
   */
  private addFloor(): THREE.Mesh {
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 48),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.15 }),
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = FLOOR_Y + 0.001;
    this.scene.add(blob);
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
    this.scene.add(this.body);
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

  private readonly onPointerMove = (event: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.canvas.style.cursor = this.isOverBall() ? 'pointer' : 'default';
    this.lookAt(this.pointer.x, this.pointer.y);
  };

  private readonly onPointerLeave = (): void => this.lookAt(0, 0);

  private readonly onClick = (): void => {
    if (this.isOverBall()) this.bounce();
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
