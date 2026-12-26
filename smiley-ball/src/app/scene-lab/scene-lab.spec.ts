import { TestBed } from '@angular/core/testing';
import { SceneLab } from './scene-lab';
import { DEFAULT_SETTINGS, MAX_DISTANCE, MIN_DISTANCE } from './scene-lab-scene';

describe('SceneLab', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SceneLab] }).compileComponents();
  });

  it('starts with the sky, sun and shadows on, and the rest off', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      skyLight: true,
      sunLight: true,
      shadows: true,
      lamp: false,
      fog: false,
      helpers: false,
    });
  });

  it('keeps the camera between a near and far limit', () => {
    expect(MIN_DISTANCE).toBeGreaterThan(0);
    expect(MAX_DISTANCE).toBeGreaterThan(MIN_DISTANCE);
  });

  it('shows a switch for every setting, ticked to match the defaults', async () => {
    const fixture = TestBed.createComponent(SceneLab);
    await fixture.whenStable();
    const boxes = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    expect(boxes.length).toBe(6);
    expect([...boxes].map((box) => box.checked)).toEqual([true, true, false, true, false, false]);
  });

  // jsdom has no WebGL, which is the same as an old browser with 3D turned off.
  it('explains when 3D is not available and disables the controls', async () => {
    const fixture = TestBed.createComponent(SceneLab);
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.fallback')?.textContent).toContain("can't show 3D");
    page.querySelectorAll('button, input').forEach((el) => {
      expect((el as HTMLButtonElement | HTMLInputElement).disabled).toBe(true);
    });
  });
});
