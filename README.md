# Two Hearts Island

A two-player story adventure for phones. Episode 1: A place to call home.

One player taps **Create room** and shares the code or invite link. The other player joins on their own phone.

## Run it on your computer

```
npm install
npm start
```

Then open http://localhost:3000

## Put it online with Render

1. In Render, choose **New > Blueprint** and connect this repository. Render reads `render.yaml`.
2. Approve the free web service.
3. Open the `.onrender.com` link when the deploy finishes.

On the free plan the site sleeps after 15 minutes without visitors, and the next visit takes about a minute to load.

## Files

- `server.js`: serves the game and passes messages between the two players
- `public/index.html`: the game
- `public/room.js`: connects each phone to the server
