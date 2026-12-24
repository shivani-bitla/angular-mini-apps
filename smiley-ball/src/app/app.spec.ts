import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('shows the title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('h1')?.textContent).toContain('Smiley Ball');
  });

  // jsdom has no WebGL, which is the same as an old browser with 3D turned off.
  it('explains when 3D is not available and disables the buttons', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.fallback')?.textContent).toContain("can't show 3D");
    page.querySelectorAll('button').forEach((button) => expect(button.disabled).toBe(true));
  });
});
