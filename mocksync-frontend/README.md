# InterviewArena frontend

InterviewArena is a peer-to-peer technical interview practice app built with React, Vite, Tailwind CSS, and Axios.

## Run locally

```sh
npm install
npm run dev
```

The frontend expects the API at `http://127.0.0.1:8000`. Start the InterviewArena backend before signing in or creating an account.

## Available in this phase

- Email/password sign-in using the backend's OAuth2 form endpoint.
- Account creation with comma-separated skills and experience level.
- Token-backed profile loading and protected dashboard routes.
- API-backed dashboard statistics, upcoming sessions, received feedback, and peer leaderboard.
- Peer browsing, topic filtering, selected-peer booking, and open/auto-match slot creation.
- A personal slots list with open and matched status.
- Live interview room with WebRTC video, WebSocket chat/code sync, assigned questions, and peer feedback.

Run `npm run lint` and `npm run build` to validate the frontend.
