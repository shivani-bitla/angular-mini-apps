import { TestBed } from '@angular/core/testing';
import { MovableSmiley } from './movable-smiley';
import { MAX_SIZE, MIN_SIZE, clampSize } from './movable-smiley-scene';

describe('clampSize', () => {
  it('never goes past 4x', () => {
    expect(MAX_SIZE).toBe(4);
    expect(clampSize(4)).toBe(4);
    expect(clampSize(10)).toBe(4);
    expect(clampSize(Infinity)).toBe(1);
  });

  it('never goes below the minimum', () => {
    expect(clampSize(0)).toBe(MIN_SIZE);
    expect(clampSize(-3)).toBe(MIN_SIZE);
  });

  it('keeps sizes in range and falls back to 1 for nonsense', () => {
    expect(clampSize(2.5)).toBe(2.5);
    expect(clampSize(Number.NaN)).toBe(1);
  });
});

describe('MovableSmiley', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MovableSmiley] }).compileComponents();
  });

  it('caps the size slider at 4x', async () => {
    const fixture = TestBed.createComponent(MovableSmiley);
    await fixture.whenStable();
    const slider = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    expect(slider?.max).toBe('4');
    expect(slider?.min).toBe(String(MIN_SIZE));
  });

  // jsdom has no WebGL, which is the same as an old browser with 3D turned off.
  it('explains when 3D is not available and disables the controls', async () => {
    const fixture = TestBed.createComponent(MovableSmiley);
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.fallback')?.textContent).toContain("can't show 3D");
    page.querySelectorAll('button, input').forEach((el) => {
      expect((el as HTMLButtonElement | HTMLInputElement).disabled).toBe(true);
    });
  });
});
