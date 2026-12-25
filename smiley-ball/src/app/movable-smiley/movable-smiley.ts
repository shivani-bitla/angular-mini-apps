import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MAX_SIZE, MIN_SIZE, MovableSmileyScene } from './movable-smiley-scene';

/** The smiley ball again, but you can drag it around and zoom it from 0.5x to 4x. */
@Component({
  selector: 'app-movable-smiley',
  templateUrl: './movable-smiley.html',
  styleUrl: './movable-smiley.less',
})
export class MovableSmiley {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private scene?: MovableSmileyScene;

  protected readonly minSize = MIN_SIZE;
  protected readonly maxSize = MAX_SIZE;
  protected readonly size = signal(1);
  /** False when the browser can't draw 3D, so the page can say so instead of showing a blank box. */
  protected readonly supported = signal(true);

  constructor() {
    // WebGL needs a real canvas in the page, so start only after the first render.
    afterNextRender(() => {
      if (!MovableSmileyScene.isSupported()) {
        this.supported.set(false);
        return;
      }
      this.scene = new MovableSmileyScene(this.canvas().nativeElement, {
        onSizeChange: (size) => this.size.set(size),
      });
    });
    inject(DestroyRef).onDestroy(() => this.scene?.dispose());
  }

  protected onSizeInput(event: Event): void {
    this.scene?.setSize(Number((event.target as HTMLInputElement).value));
  }

  protected bounce(): void {
    this.scene?.bounce();
  }

  protected spin(): void {
    this.scene?.spin();
  }

  protected reset(): void {
    this.scene?.reset();
  }
}
