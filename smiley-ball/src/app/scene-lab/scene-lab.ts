import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DEFAULT_SETTINGS, SceneLabScene, SceneSettings } from './scene-lab-scene';

type Toggle = 'skyLight' | 'sunLight' | 'lamp' | 'shadows' | 'fog' | 'helpers';

/** A small world to learn what a scene is made of: camera, lights, shadows, fog and background. */
@Component({
  selector: 'app-scene-lab',
  templateUrl: './scene-lab.html',
  styleUrl: './scene-lab.less',
})
export class SceneLab {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private scene?: SceneLabScene;

  protected readonly settings = signal<SceneSettings>({ ...DEFAULT_SETTINGS });
  /** False when the browser can't draw 3D, so the page can say so instead of showing a blank box. */
  protected readonly supported = signal(true);

  /** The switches shown under the scene, with what each one teaches. */
  protected readonly toggles: { key: Toggle; label: string; hint: string }[] = [
    { key: 'skyLight', label: 'Sky light', hint: 'HemisphereLight: soft light from all around' },
    { key: 'sunLight', label: 'Sun', hint: 'DirectionalLight: one strong light from far away' },
    { key: 'lamp', label: 'Lamp', hint: 'PointLight: a bulb that shines in every direction' },
    { key: 'shadows', label: 'Shadows', hint: 'castShadow and receiveShadow' },
    { key: 'fog', label: 'Fog', hint: 'Fog: far things fade into the background' },
    { key: 'helpers', label: 'Grid and axes', hint: 'GridHelper and AxesHelper' },
  ];

  constructor() {
    // WebGL needs a real canvas in the page, so start only after the first render.
    afterNextRender(() => {
      if (!SceneLabScene.isSupported()) {
        this.supported.set(false);
        return;
      }
      this.scene = new SceneLabScene(this.canvas().nativeElement);
    });
    inject(DestroyRef).onDestroy(() => this.scene?.dispose());
  }

  protected toggle(key: Toggle, event: Event): void {
    this.change({ [key]: (event.target as HTMLInputElement).checked });
  }

  protected setSunAngle(event: Event): void {
    this.change({ sunAngle: Number((event.target as HTMLInputElement).value) });
  }

  protected setBackground(event: Event): void {
    this.change({ background: (event.target as HTMLInputElement).value });
  }

  protected resetCamera(): void {
    this.scene?.resetCamera();
  }

  private change(changes: Partial<SceneSettings>): void {
    this.settings.update((current) => ({ ...current, ...changes }));
    this.scene?.update(changes);
  }
}
