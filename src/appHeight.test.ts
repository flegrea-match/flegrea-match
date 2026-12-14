import { describe, expect, it } from 'vitest';
import { computeAppHeight } from './appHeight';

describe('altezza app iOS standalone', () => {
  it('usa il massimo tra innerHeight, clientHeight e visualViewport', () => {
    expect(
      computeAppHeight({
        innerWidth: 393,
        innerHeight: 780,
        clientHeight: 772,
        visualViewportHeight: 760,
        visualViewportOffsetTop: 24,
        standalone: false,
      }),
    ).toBe(784);
  });

  it('in standalone colma la banda safe-area usando lo schermo logico', () => {
    expect(
      computeAppHeight({
        innerWidth: 393,
        innerHeight: 818,
        clientHeight: 818,
        visualViewportHeight: 818,
        screenWidth: 393,
        screenHeight: 852,
        standalone: true,
      }),
    ).toBe(852);
  });

  it('non forza lo schermo intero per scarti enormi da split-screen', () => {
    expect(
      computeAppHeight({
        innerWidth: 820,
        innerHeight: 560,
        clientHeight: 560,
        screenWidth: 820,
        screenHeight: 1180,
        standalone: true,
      }),
    ).toBe(560);
  });

  it('in landscape usa il lato corto dello schermo', () => {
    expect(
      computeAppHeight({
        innerWidth: 852,
        innerHeight: 360,
        clientHeight: 360,
        screenWidth: 393,
        screenHeight: 852,
        standalone: true,
      }),
    ).toBe(393);
  });
});
