import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { SmileyScene } from './smiley-scene';
import { MovableSmiley } from './movable-smiley/movable-smiley';
import { SceneLab } from './scene-lab/scene-lab';

@Component({
  selector: 'app-root',
  imports: [MovableSmiley, SceneLab],
  templateUrl: './app.html',
  styleUrl: './app.less',
})
export class App {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private scene?: SmileyScene;

  /** False when the browser can't draw 3D, so the page can say so instead of showing a blank box. */
  protected readonly supported = signal(true);

  constructor() {
    // WebGL needs a real canvas in the page, so start only after the first render.
    afterNextRender(() => {
      if (!SmileyScene.isSupported()) {
        this.supported.set(false);
        return;
      }
      this.scene = new SmileyScene(this.canvas().nativeElement);
    });
    inject(DestroyRef).onDestroy(() => this.scene?.dispose());
  }

  protected bounce(): void {
    this.scene?.bounce();
  }

  protected spin(): void {
    this.scene?.spin();
  }
}
