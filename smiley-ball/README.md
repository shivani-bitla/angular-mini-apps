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

## How it's built

| File | What it does |
|---|---|
| `src/app/smiley-scene.ts` | All the 3D: renderer, camera, lights, the ball and face, pointer tracking, GSAP animations, clean-up |
| `src/app/app.ts` | The Angular page. Starts the scene after the first render and disposes of it on destroy |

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
