# Smiley Ball

A 3D smiley ball made with Three.js inside an Angular 21 app.

- Follows your pointer (the head turns towards it)
- Blinks every few seconds
- Click the ball, or press **Bounce**, to make it jump with a squash and stretch
- **Spin** turns it all the way round
- Shows a message if the browser can't draw 3D (WebGL), and moves less if "reduce motion" is on

## Run

```bash
npm install
npm start        # http://localhost:4200
npm test
npm run build
```

## Deploy

Live at https://smiley-ball.pages.dev (Cloudflare Pages project `smiley-ball`).

```bash
npx wrangler login   # once, opens Cloudflare in the browser
npm run deploy       # builds, then uploads dist/smiley-ball/browser
```

## Move and zoom

Below the original ball there's a second one (`src/app/movable-smiley/`) that you can also move and resize:

- **Move:** drag the ball sideways to move it left and right, and up or down to move it further away or closer. Arrow keys work too once the scene has focus. It stays inside the visible area.
- **Zoom:** scroll over the scene, use the **Size** slider, or press `+` / `-`. Sizes go from 0.5x to a hard limit of 4x.
- **Reset** (or `0`) puts it back in the middle at 1x. Click without dragging still bounces it.

`movable-smiley-scene.ts` is a copy of `smiley-scene.ts` with two extra groups: `base` sits on the floor under
the ball and carries its position and size (so the ball grows upwards and the shadow follows it), and `lift`
raises the ball onto the floor. The bounce and spin animations are unchanged. `clampSize()` holds the 4x limit.

## Scene lab

The third demo (`src/app/scene-lab/`) is about the world around the ball rather than the ball itself:

- **Camera:** `OrbitControls` (from `three/addons`) lets you drag to look around and scroll or pinch to zoom, between 3 and 25 units away. It can't go under the floor.
- **Lights:** switch the sky light (`HemisphereLight`), the sun (`DirectionalLight`, with a slider for its position from sunrise to sunset) and a pink lamp (`PointLight`) that circles the ball.
- **Shadows:** real shadow maps. The ball and blocks have `castShadow`, the floor has `receiveShadow`.
- **Fog and background:** fog fades the far blocks into the background colour, which you can pick.
- **Grid and axes:** `GridHelper` and `AxesHelper` show the floor grid and the x (red), y (green) and z (blue) directions.

## How it's built

| File                      | What it does                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/app/smiley-scene.ts` | All the 3D: renderer, camera, lights, the ball and face, pointer tracking, GSAP animations, clean-up |
| `src/app/app.ts`          | The Angular page. Starts the scene after the first render and disposes of it on destroy              |

The face is made from meshes, not a painted texture:

- **Eyes**: flattened spheres placed on the ball's surface
- **Smile**: a tube along an arc. Each point is pushed onto the sphere so it follows the curve
- **Cheeks**: see-through circles

The shadow is a soft circle that shrinks while the ball is in the air. That's cheaper than real shadows,
and it makes the height easy to read.

Three.js makes the bundle about 750 kB, so the size budget in `angular.json` is raised to 1 MB (warning)
and 1.5 MB (error).

## Ideas for next steps

- Swap the face for a model from Blender or Poly Pizza (`GLTFLoader`)
- Moods: a surprised "O" mouth on click, or a wink
- Drag to throw the ball, with physics (`cannon-es` or `rapier`)
